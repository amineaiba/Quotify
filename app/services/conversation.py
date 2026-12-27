import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.exceptions import MessageNotSent
from app.models.business import Business, Client
from app.models.conversation import Channel, Conversation, Message, Sender
from app.models.quote import HAS_PRICE_LINES, Quote, QuoteStatus
from app.whatsapp.client import may_have_arrived, send_message

logger = logging.getLogger(__name__)

# WhatsApp allows free text only this long after the client's last message.
WRITE_WINDOW = timedelta(hours=24)


async def get_business_by_whatsapp_phone_number_id(
    session: AsyncSession, phone_number_id: str
) -> Business | None:
    stmt = select(Business).where(Business.whatsapp_phone_number_id == phone_number_id)
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def get_or_create_client(
    session: AsyncSession, business_id: uuid.UUID, phone_number: str, name: str | None = None
) -> Client:
    stmt = select(Client).where(
        Client.business_id == business_id, Client.phone_number == phone_number
    )
    result = await session.execute(stmt)
    client = result.scalar_one_or_none()
    if client is not None:
        return client

    client = Client(business_id=business_id, phone_number=phone_number, name=name)
    session.add(client)
    await session.commit()
    return client


async def get_conversation_by_id(
    session: AsyncSession, conversation_id: uuid.UUID
) -> Conversation | None:
    return await session.get(Conversation, conversation_id)


async def get_or_create_conversation(
    session: AsyncSession, business_id: uuid.UUID, client_id: uuid.UUID, channel: Channel
) -> Conversation:
    stmt = select(Conversation).where(
        Conversation.business_id == business_id,
        Conversation.client_id == client_id,
        Conversation.channel == channel,
    )
    result = await session.execute(stmt)
    conversation = result.scalar_one_or_none()
    if conversation is not None:
        return conversation

    conversation = Conversation(business_id=business_id, client_id=client_id, channel=channel)
    session.add(conversation)
    await session.commit()
    return conversation


async def get_conversation_history(
    session: AsyncSession, conversation_id: uuid.UUID
) -> list[Message]:
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at)
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def message_exists(session: AsyncSession, whatsapp_message_id: str) -> bool:
    stmt = select(Message.id).where(Message.whatsapp_message_id == whatsapp_message_id)
    result = await session.execute(stmt)
    return result.scalar_one_or_none() is not None


async def save_message(
    session: AsyncSession,
    conversation_id: uuid.UUID,
    sender: Sender,
    content: str,
    whatsapp_message_id: str | None = None,
) -> Message:
    message = Message(
        conversation_id=conversation_id,
        sender=sender,
        content=content,
        whatsapp_message_id=whatsapp_message_id,
    )
    session.add(message)
    # Keeps the inbox list's sort order cheap to read (no per-row subquery).
    # synchronize_session=False: nothing in this function holds a loaded
    # Conversation to keep in sync, and it avoids an extra SELECT.
    await session.execute(
        update(Conversation)
        .where(Conversation.id == conversation_id)
        .values(last_message_at=func.now())
        .execution_options(synchronize_session=False)
    )
    await session.commit()
    return message


async def get_conversation_for_business(
    session: AsyncSession, business_id: uuid.UUID, conversation_id: uuid.UUID
) -> Conversation | None:
    """Like get_conversation_by_id, but 404-safe: None if it's someone else's."""
    stmt = select(Conversation).where(
        Conversation.id == conversation_id, Conversation.business_id == business_id
    )
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def lock_conversation(
    session: AsyncSession, conversation_id: uuid.UUID
) -> Conversation | None:
    """The row as it is now. Until this transaction ends, nobody else can pause or resume it."""
    return await session.get(
        Conversation,
        conversation_id,
        # FOR NO KEY UPDATE: does not wait for a message or an order being added to it.
        with_for_update={"key_share": True},
        populate_existing=True,
    )


async def set_agent_paused(
    session: AsyncSession, business_id: uuid.UUID, conversation_id: uuid.UUID, paused: bool
) -> None:
    """Changes nothing when it already is so: resuming twice must not drop a new reply."""
    stmt = update(Conversation).where(
        Conversation.id == conversation_id, Conversation.business_id == business_id
    )
    if paused:
        stmt = stmt.where(Conversation.agent_paused_at.is_(None)).values(agent_paused_at=func.now())
    else:
        stmt = stmt.where(Conversation.agent_paused_at.is_not(None)).values(
            agent_paused_at=None, agent_resumed_at=func.clock_timestamp()
        )
    await session.execute(stmt)
    await session.commit()


def write_until(messages: list[Message]) -> datetime | None:
    """When WhatsApp stops accepting free text. None: the client never wrote."""
    asked = [m.created_at for m in messages if m.sender == Sender.client]
    return max(asked) + WRITE_WINDOW if asked else None


async def write_to_client(
    session: AsyncSession,
    business: Business,
    conversation_id: uuid.UUID,
    message_id: uuid.UUID,
    content: str,
) -> Message | None:
    """Sends the owner's message and pauses the agent, both or neither.

    None if the conversation is not theirs. The lock makes requests take turns,
    so a second one with the same `message_id` finds the message stored.
    """
    if await get_conversation_for_business(session, business.id, conversation_id) is None:
        return None
    conversation = await lock_conversation(session, conversation_id)
    stored = await session.get(Message, message_id)
    if stored is not None:
        if stored.conversation_id != conversation_id:
            raise MessageNotSent("message_id_taken")
        return stored

    if not business.whatsapp_phone_number_id:
        raise MessageNotSent("no_whatsapp_number")
    until = write_until(await get_conversation_history(session, conversation_id))
    if until is None or until <= datetime.now(UTC):
        raise MessageNotSent("outside_24_hours")
    client = await session.get(Client, conversation.client_id)

    if not conversation.agent_paused:
        conversation.agent_paused_at = func.now()
    message = Message(
        id=message_id, conversation_id=conversation_id, sender=Sender.staff, content=content
    )
    try:
        async with session.begin_nested():
            session.add(message)
            conversation.last_message_at = func.now()
            await session.flush()
            await send_message(
                business.whatsapp_phone_number_id, client.phone_number, content, attempts=1
            )
    except httpx.HTTPError as err:
        logger.warning("owner message not sent: conversation_id=%s %r", conversation_id, err)
        if not may_have_arrived(err):
            await session.rollback()
            raise MessageNotSent("not_sent") from err
        # The client may be reading it, so the agent stays quiet.
        await session.commit()
        raise MessageNotSent("maybe_sent") from err
    await session.commit()
    return message


def _shown_quotes():
    """Per conversation, rank 1 is the quote to show: the held reply if any, else the
    latest priced quote. `was_quoted` says whether a priced quote was ever sent."""
    sent = Quote.status.in_((QuoteStatus.auto_sent, QuoteStatus.approved))
    ranked = (
        select(
            Quote,
            func.row_number()
            .over(
                partition_by=Quote.conversation_id,
                order_by=(
                    (Quote.status == QuoteStatus.pending).desc(),
                    Quote.created_at.desc(),
                    Quote.id.desc(),
                ),
            )
            .label("rn"),
            func.bool_or(and_(sent, HAS_PRICE_LINES))
            .over(partition_by=Quote.conversation_id)
            .label("was_quoted"),
        )
        .where(or_(Quote.status == QuoteStatus.pending, HAS_PRICE_LINES))
        .subquery()
    )
    return ranked, aliased(Quote, ranked)


def _conversation_status(quote: Quote | None, was_quoted: bool | None) -> str:
    if quote is not None and quote.status == QuoteStatus.pending:
        return "held"
    return "quoted" if was_quoted else "open"


@dataclass
class ConversationSummaryRow:
    conversation: Conversation
    client: Client
    last_message: Message | None
    latest_quote: Quote | None
    status: str


async def list_conversations(
    session: AsyncSession, business_id: uuid.UUID
) -> list[ConversationSummaryRow]:
    """One conversation per row, newest thread first.

    Latest message and shown quote per conversation come from the same
    query (a window function each, not a subquery per row) rather than
    N+1 lookups.
    """
    message_order = (Message.created_at.desc(), Message.id.desc())
    message_row_number = func.row_number().over(
        partition_by=Message.conversation_id, order_by=message_order
    )
    message_rank = select(Message, message_row_number.label("rn")).subquery()
    latest_message = aliased(Message, message_rank)

    quote_rank, latest_quote = _shown_quotes()

    stmt = (
        select(Conversation, Client, latest_message, latest_quote, quote_rank.c.was_quoted)
        .join(Client, Client.id == Conversation.client_id)
        .outerjoin(
            latest_message,
            (message_rank.c.conversation_id == Conversation.id) & (message_rank.c.rn == 1),
        )
        .outerjoin(
            latest_quote,
            (quote_rank.c.conversation_id == Conversation.id) & (quote_rank.c.rn == 1),
        )
        .where(Conversation.business_id == business_id)
        .order_by(Conversation.last_message_at.desc().nulls_last())
    )
    result = await session.execute(stmt)
    return [
        ConversationSummaryRow(
            conversation=conv,
            client=cl,
            last_message=msg,
            latest_quote=quote,
            status=_conversation_status(quote, was_quoted),
        )
        for conv, cl, msg, quote, was_quoted in result.all()
    ]


@dataclass
class ConversationThread:
    conversation: Conversation
    client: Client
    messages: list[Message]
    latest_quote: Quote | None
    status: str


async def get_conversation_thread(
    session: AsyncSession, business_id: uuid.UUID, conversation_id: uuid.UUID
) -> ConversationThread | None:
    conversation = await get_conversation_for_business(session, business_id, conversation_id)
    if conversation is None:
        return None

    client = await session.get(Client, conversation.client_id)
    messages = await get_conversation_history(session, conversation_id)
    quote_rank, shown = _shown_quotes()
    stmt = select(shown, quote_rank.c.was_quoted).where(
        quote_rank.c.conversation_id == conversation_id, quote_rank.c.rn == 1
    )
    row = (await session.execute(stmt)).first()
    latest_quote, was_quoted = row if row else (None, False)
    return ConversationThread(
        conversation=conversation,
        client=client,
        messages=messages,
        latest_quote=latest_quote,
        status=_conversation_status(latest_quote, was_quoted),
    )
