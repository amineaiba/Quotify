import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from app.models.conversation import Channel, Sender
from app.models.quote import QuoteStatus
from app.schemas.pricing import PriceBreakdown

ConversationStatus = Literal["held", "quoted", "open"]


class ClientOut(BaseModel):
    name: str | None
    phone_number: str

    model_config = {"from_attributes": True}


class MessageOut(BaseModel):
    id: uuid.UUID
    sender: Sender
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class LastMessageOut(BaseModel):
    content: str
    sender: Sender
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationSummary(BaseModel):
    id: uuid.UUID
    channel: Channel
    client: ClientOut
    last_message: LastMessageOut | None
    status: ConversationStatus
    agent_paused: bool
    total: int | None


class QuoteSummary(BaseModel):
    status: QuoteStatus
    lines: list[PriceBreakdown]
    subtotal: int


class ConversationDetail(BaseModel):
    id: uuid.UUID
    channel: Channel
    client: ClientOut
    status: ConversationStatus
    agent_paused: bool
    write_until: datetime | None
    messages: list[MessageOut]
    latest_quote: QuoteSummary | None


class ConversationUpdate(BaseModel):
    agent_paused: bool


class MessageCreate(BaseModel):
    """The browser makes the id, so sending the same message again is safe."""

    id: uuid.UUID
    # 4096 is WhatsApp's limit for a text message.
    content: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4096)
    ]
