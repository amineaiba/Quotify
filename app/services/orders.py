import uuid
from dataclasses import dataclass

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import EarlierQuoteLeftOut, NoConfirmableQuote, OrderAlreadyExists
from app.models.business import Client
from app.models.conversation import Conversation
from app.models.order import Order, OrderStatus
from app.models.quote import Quote
from app.services.quotes import sent_quotes


async def confirm_order(session: AsyncSession, conversation_id: uuid.UUID) -> Order:
    """Creates an Order from the priced quote the client received last.

    Refused when the quote before it, not ordered, has items that this one lacks.
    Not committed: the order is stored together with the reply that announces it.
    """
    quotes = await sent_quotes(session, conversation_id, limit=2)
    if not quotes:
        raise NoConfirmableQuote()
    quote, *earlier = quotes

    ordered = set(
        await session.scalars(
            select(Order.quote_id).where(Order.quote_id.in_([q.id for q in quotes]))
        )
    )
    if quote.id in ordered:
        raise OrderAlreadyExists()

    item_ids = {line["item_id"] for line in quote.lines}
    left_out = [
        line["name"]
        for q in earlier
        if q.id not in ordered
        for line in q.lines
        if line["item_id"] not in item_ids
    ]
    if left_out:
        raise EarlierQuoteLeftOut(left_out)

    conversation = await session.get(Conversation, conversation_id)
    order = Order(
        business_id=conversation.business_id,
        conversation_id=conversation_id,
        quote_id=quote.id,
        status=OrderStatus.confirmed,
    )
    try:
        async with session.begin_nested():
            session.add(order)
    except IntegrityError as err:
        raise OrderAlreadyExists() from err
    return order


async def set_order_status(
    session: AsyncSession,
    business_id: uuid.UUID,
    order_id: uuid.UUID,
    status: OrderStatus,
    from_status: OrderStatus,
) -> bool:
    """False if the order is no longer `from_status`. One UPDATE, so two writers can't both win."""
    stmt = (
        update(Order)
        .where(
            Order.id == order_id, Order.business_id == business_id, Order.status == from_status
        )
        .values(status=status)
    )
    result = await session.execute(stmt)
    await session.commit()
    return result.rowcount == 1


@dataclass
class OrderRow:
    order: Order
    conversation: Conversation
    client: Client
    quote: Quote


async def list_orders(session: AsyncSession, business_id: uuid.UUID) -> list[OrderRow]:
    stmt = (
        select(Order, Conversation, Client, Quote)
        .join(Conversation, Conversation.id == Order.conversation_id)
        .join(Client, Client.id == Conversation.client_id)
        .join(Quote, Quote.id == Order.quote_id)
        .where(Order.business_id == business_id)
        .order_by(Order.created_at.desc())
    )
    result = await session.execute(stmt)
    return [
        OrderRow(order=o, conversation=c, client=cl, quote=q) for o, c, cl, q in result.all()
    ]


async def get_order_for_business(
    session: AsyncSession, business_id: uuid.UUID, order_id: uuid.UUID
) -> OrderRow | None:
    stmt = (
        select(Order, Conversation, Client, Quote)
        .join(Conversation, Conversation.id == Order.conversation_id)
        .join(Client, Client.id == Conversation.client_id)
        .join(Quote, Quote.id == Order.quote_id)
        .where(Order.business_id == business_id, Order.id == order_id)
    )
    result = await session.execute(stmt)
    row = result.first()
    if row is None:
        return None
    o, c, cl, q = row
    return OrderRow(order=o, conversation=c, client=cl, quote=q)
