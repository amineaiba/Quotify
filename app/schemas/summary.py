from pydantic import BaseModel


class SummaryOut(BaseModel):
    held_count: int
    quotes_sent_today: int
    orders_confirmed_today: int
