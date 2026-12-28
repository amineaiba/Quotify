import uuid
from typing import Annotated

from fastapi_users import schemas
from pydantic import Field, StringConstraints

from app.models.business import AgentMode

BusinessName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
MaxAutoQuoteTotal = Annotated[int, Field(gt=0, le=2_147_483_647)]


class BusinessRead(schemas.BaseUser[uuid.UUID]):
    name: str
    agent_enabled: bool
    agent_mode: AgentMode
    max_auto_quote_total: int | None


class BusinessCreate(schemas.BaseUserCreate):
    name: BusinessName


class BusinessUpdate(schemas.BaseUserUpdate):
    # Not `| None`: an explicit null must be a 422, not a NOT NULL error.
    name: BusinessName = None
    agent_enabled: bool = None
    agent_mode: AgentMode = None
    max_auto_quote_total: MaxAutoQuoteTotal | None = None
