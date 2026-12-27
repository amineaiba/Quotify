import uuid
from datetime import datetime
from typing import Self

from pydantic import BaseModel, model_validator

from app.models.conversation import Channel
from app.models.order import OrderStatus
from app.schemas.conversation import ClientOut, QuoteSummary


class OrderOut(BaseModel):
    id: uuid.UUID
    created_at: datetime
    status: OrderStatus
    client: ClientOut
    channel: Channel
    conversation_id: uuid.UUID
    quote_id: uuid.UUID
    quote: QuoteSummary


class OrderStatusUpdate(BaseModel):
    status: OrderStatus
    from_status: OrderStatus

    @model_validator(mode="after")
    def _one_side_is_confirmed(self) -> Self:
        if (self.status == OrderStatus.confirmed) == (self.from_status == OrderStatus.confirmed):
            raise ValueError("only a confirmed order can change, or go back to confirmed")
        return self
