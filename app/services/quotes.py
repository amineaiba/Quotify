import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import func, select, update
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
    lines: list[PriceBreakdown],
    status: QuoteStatus,
    hold_reason: HoldReason | None = None,
) -> Quote:
    quote = Quote(
        conversation_id=conversation_id,
        draft_message=draft_message,
        lines=[line.model_dump(mode="json") for line in lines] or None,
        status=status,
        hold_reason=hold_reason,
    )
    session.add(quote)
    await session.commit()
    return quote


async def sent_quotes(
    session: AsyncSession, conversation_id: uuid.UUID, limit: int = 1
) -> list[Quote]:
    """The priced quotes the client received, last one first."""
    stmt = (
        select(Quote)
        .where(
            Quote.conversation_id == conversation_id,
            Quote.status.in_((QuoteStatus.auto_sent, QuoteStatus.approved)),
            HAS_PRICE_LINES,
        )
        # An approved quote is sent when reviewed, not when drafted.
        .order_by(func.coalesce(Quote.reviewed_at, Quote.created_at).desc(), Quote.id.desc())
        .limit(limit)
    )
    return list((await session.execute(stmt)).scalars().all())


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
    return any(_to_int(n) == amount for n in _NUMBER_RE.findall(message))


_CURRENCY_RE = re.compile(r"(?:[.,]00)?[\s*]*(?:DA|DZD|dinars?|دج|د\.ج|دينار)\b", re.IGNORECASE)
_TOTAL_RE = re.compile(r"(?:total|المجموع)[\s:=*]*$", re.IGNORECASE)
_WORD_RE = re.compile(r"\s*[^\W\d_]")


def _to_int(number: str) -> int:
    return int(re.sub(r"\D", "", number))


def _stated_prices(message: str) -> tuple[set[int], int | None]:
    """Every amount written with a currency or right after "total", and the last such total."""
    prices: set[int] = set()
    last_total = None
    for match in _NUMBER_RE.finditer(message):
        if match[0] == "00":  # the decimals of "9 500,00 DA"
            continue
        has_currency = _CURRENCY_RE.match(message, match.end())
        # "Total 500 flyers": a quantity, not a total.
        is_total = _TOTAL_RE.search(message[: match.start()]) and (
            has_currency or not _WORD_RE.match(message, match.end())
        )
        if has_currency or is_total:
            prices.add(_to_int(match[0]))
        if is_total:
            last_total = _to_int(match[0])
    return prices, last_total


def gives_price(message: str, lines: list[PriceBreakdown]) -> bool:
    """False when the lines were priced but the message says nothing of it.

    A number as large as a line total counts too: it can be a price without its currency.
    """
    prices, _ = _stated_prices(message)
    lowest = min((line.total for line in lines), default=0)
    return bool(prices) or any(_to_int(n) >= lowest for n in _NUMBER_RE.findall(message))


def prices_match(
    message: str, lines: list[PriceBreakdown], last_sent: list[PriceBreakdown]
) -> bool:
    """Whether "ok" to this message would order what it says.

    A message with a price must state the total of its lines, or of the last quote sent
    if it has none, and no amount from anywhere else.
    """
    prices, _ = _stated_prices(message)
    if not prices and not lines:
        return True
    source = lines or last_sent
    total = sum(line.total for line in source)
    known = {total} | {line.total for line in source} | {line.unit_price for line in source}
    return bool(source) and total in prices and prices <= known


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
    if lines:
        total = sum(line["total"] for line in lines)
        _, stated_total = _stated_prices(message)
        if not _mentions_amount(message, total) or stated_total not in (None, total):
            raise MessageTotalMismatch()
    values: dict = {
        "final_message": message,
        "status": QuoteStatus.approved,
        "reviewed_at": datetime.now(UTC),
    }
    if line_totals is not None and lines:
        values["lines"] = lines
    # Atomic status check prevents concurrent approvals from double-sending.
    updated_id = (
        await session.execute(
            update(Quote)
            .where(Quote.id == quote.id, Quote.status == QuoteStatus.pending)
            .values(**values)
            .returning(Quote.id)
        )
    ).scalar_one_or_none()
    if updated_id is None:
        raise QuoteNotPending()
    await session.commit()
    await session.refresh(quote)
    return quote


async def reject_quote(session: AsyncSession, quote: Quote) -> Quote:
    updated_id = (
        await session.execute(
            update(Quote)
            .where(Quote.id == quote.id, Quote.status == QuoteStatus.pending)
            .values(status=QuoteStatus.rejected, reviewed_at=datetime.now(UTC))
            .returning(Quote.id)
        )
    ).scalar_one_or_none()
    if updated_id is None:
        raise QuoteNotPending()
    await session.commit()
    await session.refresh(quote)
    return quote
