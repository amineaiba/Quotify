import uuid

from pydantic import BaseModel


class SummaryOut(BaseModel):
    held_count: int
    quotes_sent_today: int
    orders_confirmed_today: int


class ChangesOut(BaseModel):
    """A version per thing: it differs whenever that thing changed."""

    messages: str
    quotes: str
    orders: str
    held_ids: list[uuid.UUID]
