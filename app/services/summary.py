import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func, or_, select
from sqlalchemy.dialects.postgresql import aggregate_order_by
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import Conversation
from app.models.order import Order, OrderStatus
from app.models.quote import HAS_PRICE_LINES, Quote, QuoteStatus
from app.schemas.summary import ChangesOut, SummaryOut


async def get_summary(session: AsyncSession, business_id: uuid.UUID) -> SummaryOut:
    today = datetime.now(ZoneInfo("Africa/Algiers")).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    quotes = (
        select(func.count())
        .select_from(Quote)
        .join(Conversation, Conversation.id == Quote.conversation_id)
        .where(Conversation.business_id == business_id)
    )
    held = quotes.where(Quote.status == QuoteStatus.pending)
    sent = quotes.where(
        HAS_PRICE_LINES,
        or_(
            and_(Quote.status == QuoteStatus.auto_sent, Quote.created_at >= today),
            and_(Quote.status == QuoteStatus.approved, Quote.reviewed_at >= today),
        ),
    )
    orders = (
        select(func.count())
        .select_from(Order)
        .where(
            Order.business_id == business_id,
            Order.status != OrderStatus.cancelled,
            Order.created_at >= today,
        )
    )
    return SummaryOut(
        held_count=await session.scalar(held),
        quotes_sent_today=await session.scalar(sent),
        orders_confirmed_today=await session.scalar(orders),
    )


def _digest(row_id, value):
    # State, not timestamps: two changes in the same second still differ.
    # shortcut: reads every row of the business, add a version counter when that gets slow.
    rows = func.string_agg(func.concat(row_id, value), aggregate_order_by(",", row_id))
    return select(func.coalesce(func.md5(rows), ""))


async def get_changes(session: AsyncSession, business_id: uuid.UUID) -> ChangesOut:
    mine = Conversation.business_id == business_id
    messages = _digest(
        Conversation.id,
        func.concat(Conversation.last_message_at, "/", Conversation.agent_paused_at),
    ).where(mine)
    quotes = (
        _digest(Quote.id, Quote.status)
        .join(Conversation, Conversation.id == Quote.conversation_id)
        .where(mine)
    )
    orders = _digest(Order.id, Order.status).where(Order.business_id == business_id)
    held = (
        select(Quote.id)
        .join(Conversation, Conversation.id == Quote.conversation_id)
        .where(mine, Quote.status == QuoteStatus.pending)
        .order_by(Quote.created_at.desc())
    )
    return ChangesOut(
        messages=await session.scalar(messages),
        quotes=await session.scalar(quotes),
        orders=await session.scalar(orders),
        held_ids=(await session.scalars(held)).all(),
    )
