import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, PositiveInt, StringConstraints

from app.models.quote import HoldReason, QuoteStatus
from app.schemas.conversation import ClientOut
from app.schemas.pricing import PriceBreakdown


class QuoteListItem(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    client: ClientOut
    draft_message: str
    status: QuoteStatus
    hold_reason: HoldReason | None
    lines: list[PriceBreakdown]
    subtotal: int | None
    created_at: datetime
    client_message: str | None


class QuoteApproveRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4096)]
    line_totals: list[PositiveInt] | None = None


class QuoteActionResponse(BaseModel):
    id: uuid.UUID
    status: QuoteStatus
    final_message: str | None
    reviewed_at: datetime
    subtotal: int | None
