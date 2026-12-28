import hmac
import logging
from datetime import datetime

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.agent.graph import messages_to_history, run_agent
from app.core.config import get_settings
from app.core.rate_limit import is_rate_limited
from app.db.session import get_session, get_session_factory
from app.meta.signature import verify_signature
from app.models.business import AgentMode, Business
from app.models.conversation import Channel, Conversation, Sender
from app.models.quote import HoldReason, QuoteStatus
from app.schemas.agent import AgentReply
from app.services.conversation import (
    get_business_by_whatsapp_phone_number_id,
    get_conversation_history,
    get_or_create_client,
    get_or_create_conversation,
    lock_conversation,
    message_exists,
    save_message,
)
from app.services.quotes import save_quote
from app.whatsapp.client import send_message
from app.whatsapp.schemas import WebhookPayload, extract_text_messages

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("")
async def verify_webhook(
    hub_mode: str = Query(alias="hub.mode"),
    hub_verify_token: str = Query(alias="hub.verify_token"),
    hub_challenge: str = Query(alias="hub.challenge"),
) -> Response:
    """One-time handshake Meta does when the webhook URL is registered."""
    settings = get_settings()
    if hub_mode != "subscribe" or not hmac.compare_digest(
        hub_verify_token.encode(), settings.meta_verify_token.encode()
    ):
        raise HTTPException(status_code=403, detail="verify token mismatch")
    return Response(content=hub_challenge, media_type="text/plain")


@router.post("")
async def receive_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_session),
    session_factory: async_sessionmaker[AsyncSession] = Depends(get_session_factory),
) -> dict:
    settings = get_settings()
    raw_body = await request.body()
    header_sig = request.headers.get("X-Hub-Signature-256")

    if not verify_signature(raw_body, header_sig, settings.meta_app_secret):
        raise HTTPException(status_code=401, detail="bad signature")

    try:
        payload = WebhookPayload.model_validate_json(raw_body)
    except ValidationError as exc:
        logger.warning("ignoring webhook payload with unexpected shape: %s", exc)
        return {"status": "ignored"}
    inbound_messages = extract_text_messages(payload)

    for inbound in inbound_messages:
        business = await get_business_by_whatsapp_phone_number_id(session, inbound.phone_number_id)
        if business is None:
            logger.warning("no business for whatsapp_phone_number_id=%s", inbound.phone_number_id)
            continue

        if await message_exists(session, inbound.whatsapp_message_id):
            continue

        try:
            client = await get_or_create_client(
                session, business.id, inbound.from_number, name=inbound.contact_name
            )
            conversation = await get_or_create_conversation(
                session, business.id, client.id, Channel.whatsapp
            )
            message = await save_message(
                session,
                conversation.id,
                Sender.client,
                inbound.text,
                whatsapp_message_id=inbound.whatsapp_message_id,
            )
        except IntegrityError:
            # Meta sent overlapping retries of the same message — the
            # message_exists check above can't catch a race between two
            # concurrent deliveries. Whichever one lost the race just skips;
            # the winner already saved it and scheduled the reply.
            await session.rollback()
            continue

        background_tasks.add_task(
            _reply_to_message,
            conversation_id=conversation.id,
            business_id=business.id,
            asked_at=message.created_at,
            phone_number_id=inbound.phone_number_id,
            to_number=inbound.from_number,
            session_factory=session_factory,
        )

    return {"status": "ok"}


def pick_hold_reason(
    reply: AgentReply,
    *,
    mode: AgentMode,
    max_auto_quote_total: int | None,
    rate_limited: bool,
) -> HoldReason | None:
    if reply.bad_reply:
        return HoldReason.bad_reply
    if reply.price_mismatch:
        return HoldReason.price_mismatch
    if reply.asks_owner:
        return HoldReason.asks_owner
    if rate_limited:
        return HoldReason.rate_limited
    if mode == AgentMode.ask_always:
        return HoldReason.ask_always
    if mode == AgentMode.careful and reply.lines:
        return HoldReason.careful_mode
    if (
        max_auto_quote_total is not None
        and reply.lines
        and sum(line.total for line in reply.lines) > max_auto_quote_total
    ):
        return HoldReason.total_too_high
    return None


async def _reply_to_message(
    conversation_id,
    business_id,
    asked_at: datetime,
    phone_number_id: str,
    to_number: str,
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    """Runs after the HTTP response is sent — opens its own DB session,
    since the request's session is closed by then. Any failure here is
    logged, never re-raised: a crash here must not take down the process.
    A failed send is retried inside send_message, then logged with the quote id.

    A pause made while the agent prepares the reply drops it, with its order.
    """
    try:
        async with session_factory() as session:
            business = await session.get(Business, business_id)
            conversation = await session.get(Conversation, conversation_id)
            if not business.agent_enabled or not conversation.agent_may_answer(asked_at):
                return
            mode = business.agent_mode
            max_auto_quote_total = business.max_auto_quote_total

            history = messages_to_history(await get_conversation_history(session, conversation_id))
            try:
                reply = await run_agent(
                    session, history, conversation_id=conversation_id, business_id=business_id
                )
            except Exception:
                # The client did confirm: keep the order even when the reply fails.
                conversation = await lock_conversation(session, conversation_id)
                if conversation.agent_may_answer(asked_at):
                    await session.commit()
                raise

            rate_limited = await is_rate_limited(conversation_id)
            hold_reason = pick_hold_reason(
                reply,
                mode=mode,
                max_auto_quote_total=max_auto_quote_total,
                rate_limited=rate_limited,
            )

            # Locked until the first save below, so a pause comes before the reply or after it.
            conversation = await lock_conversation(session, conversation_id)
            if not conversation.agent_may_answer(asked_at):
                return

            status = QuoteStatus.pending if hold_reason else QuoteStatus.auto_sent
            # A sent reply without a price is only a message, never a quote.
            quote = None
            if hold_reason or reply.lines:
                quote = await save_quote(
                    session,
                    conversation_id,
                    reply.message,
                    reply.lines,
                    status,
                    hold_reason,
                )

            if status == QuoteStatus.auto_sent:
                await save_message(session, conversation_id, Sender.agent, reply.message)
                try:
                    await send_message(phone_number_id, to_number, reply.message)
                except httpx.HTTPError:
                    logger.exception(
                        "reply not delivered: quote_id=%s conversation_id=%s",
                        quote.id if quote else None,
                        conversation_id,
                    )
    except Exception:
        logger.exception("failed to reply to conversation_id=%s", conversation_id)
