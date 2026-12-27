import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import Conversation
from app.models.order import Order, OrderStatus
from app.models.quote import HAS_PRICE_LINES, Quote, QuoteStatus
from app.schemas.summary import SummaryOut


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
            Order.status == OrderStatus.confirmed,
            Order.created_at >= today,
        )
    )
    return SummaryOut(
        held_count=await session.scalar(held),
        quotes_sent_today=await session.scalar(sent),
        orders_confirmed_today=await session.scalar(orders),
    )
