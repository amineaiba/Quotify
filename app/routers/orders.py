import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.users import current_active_business
from app.db.session import get_session
from app.models.business import Business
from app.schemas.conversation import QuoteSummary
from app.schemas.order import OrderOut, OrderStatusUpdate
from app.schemas.pricing import PriceBreakdown
from app.services.orders import (
    OrderRow,
    get_order_for_business,
    list_orders,
    set_order_status,
)

router = APIRouter()


def _quote_total(lines: list[dict]) -> int:
    return sum(line["total"] for line in lines)


def _to_out(row: OrderRow) -> OrderOut:
    return OrderOut(
        id=row.order.id,
        created_at=row.order.created_at,
        status=row.order.status,
        client=row.client,
        channel=row.conversation.channel,
        conversation_id=row.conversation.id,
        quote_id=row.quote.id,
        quote=QuoteSummary(
            status=row.quote.status,
            lines=[PriceBreakdown.model_validate(line) for line in row.quote.lines],
            subtotal=_quote_total(row.quote.lines),
        ),
    )


@router.get("", response_model=list[OrderOut])
async def list_orders_endpoint(
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> list[OrderOut]:
    rows = await list_orders(session, business.id)
    return [_to_out(row) for row in rows]


async def _order_or_404(
    session: AsyncSession, business_id: uuid.UUID, order_id: uuid.UUID
) -> OrderOut:
    row = await get_order_for_business(session, business_id, order_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return _to_out(row)


@router.get("/{order_id}", response_model=OrderOut)
async def get_order_endpoint(
    order_id: uuid.UUID,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> OrderOut:
    return await _order_or_404(session, business.id, order_id)


@router.patch("/{order_id}", response_model=OrderOut)
async def update_order_endpoint(
    order_id: uuid.UUID,
    body: OrderStatusUpdate,
    business: Business = Depends(current_active_business),
    session: AsyncSession = Depends(get_session),
) -> OrderOut:
    """Changes the status only. Nothing is sent to the client."""
    changed = await set_order_status(
        session, business.id, order_id, body.status, body.from_status
    )
    order = await _order_or_404(session, business.id, order_id)
    if not changed:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="order_changed")
    return order
