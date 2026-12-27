import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidLineTotals, MessageTotalMismatch, QuoteNotPending
from app.models.business import Client
from app.models.conversation import Conversation, Message, Sender
from app.models.quote import HAS_PRICE_LINES, HoldReason, Quote, QuoteStatus
from app.schemas.pricing import PriceBreakdown


async def save_quote(
    session: AsyncSession,
    conversation_id: uuid.UUID,
    draft_message: str,
    confidence: int | None,
    lines: list[PriceBreakdown],
    status: QuoteStatus,
    hold_reason: HoldReason | None = None,
) -> Quote:
    quote = Quote(
        conversation_id=conversation_id,
        draft_message=draft_message,
        confidence=confidence,
        lines=[line.model_dump(mode="json") for line in lines] or None,
        status=status,
        hold_reason=hold_reason,
    )
    session.add(quote)
    await session.commit()
    return quote


@dataclass
class QuoteRow:
    quote: Quote
    conversation: Conversation
    client: Client
    client_message: str | None


def _quote_rows_query(business_id: uuid.UUID):
    client_message = (
        select(Message.content)
        .where(
            Message.conversation_id == Quote.conversation_id,
            Message.sender == Sender.client,
            Message.created_at <= Quote.created_at,
        )
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(1)
        .correlate(Quote)
        .scalar_subquery()
    )
    return (
        select(Quote, Conversation, Client, client_message)
        .join(Conversation, Conversation.id == Quote.conversation_id)
        .join(Client, Client.id == Conversation.client_id)
        .where(Conversation.business_id == business_id)
    )


async def list_quotes(
    session: AsyncSession, business_id: uuid.UUID, status: QuoteStatus | None = None
) -> list[QuoteRow]:
    stmt = _quote_rows_query(business_id).order_by(Quote.created_at.desc(), Quote.id.desc())
    if status is not None:
        stmt = stmt.where(Quote.status == status)
    if status != QuoteStatus.pending:
        stmt = stmt.where(HAS_PRICE_LINES)
    result = await session.execute(stmt)
    return [QuoteRow(*row) for row in result.all()]


async def get_quote_for_business(
    session: AsyncSession, business_id: uuid.UUID, quote_id: uuid.UUID
) -> QuoteRow | None:
    stmt = _quote_rows_query(business_id).where(Quote.id == quote_id)
    result = await session.execute(stmt)
    row = result.first()
    return None if row is None else QuoteRow(*row)


# Grouped thousands ("11 000", "11.000") first, else a plain run of digits.
_NUMBER_RE = re.compile(r"(?<!\d)(?:\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?!\d)|\d+)")


def _mentions_amount(message: str, amount: int) -> bool:
    return any(int(re.sub(r"\D", "", n)) == amount for n in _NUMBER_RE.findall(message))


async def approve_quote(
    session: AsyncSession, quote: Quote, message: str, line_totals: list[int] | None = None
) -> Quote:
    if quote.status != QuoteStatus.pending:
        raise QuoteNotPending()
    lines = quote.lines or []
    if line_totals is not None:
        if len(line_totals) != len(lines):
            raise InvalidLineTotals()
        lines = [{**line, "total": total} for line, total in zip(lines, line_totals, strict=True)]
    if lines and not _mentions_amount(message, sum(line["total"] for line in lines)):
        raise MessageTotalMismatch()
    if line_totals is not None and lines:
        quote.lines = lines
    quote.final_message = message
    quote.status = QuoteStatus.approved
    quote.reviewed_at = datetime.now(UTC)
    await session.commit()
    return quote


async def reject_quote(session: AsyncSession, quote: Quote) -> Quote:
    if quote.status != QuoteStatus.pending:
        raise QuoteNotPending()
    quote.status = QuoteStatus.rejected
    quote.reviewed_at = datetime.now(UTC)
    await session.commit()
    return quote
