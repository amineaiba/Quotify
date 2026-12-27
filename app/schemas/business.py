import uuid
from typing import Annotated

from fastapi_users import schemas
from pydantic import StringConstraints

from app.models.business import AgentMode

BusinessName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class BusinessRead(schemas.BaseUser[uuid.UUID]):
    name: str
    agent_enabled: bool
    agent_mode: AgentMode


class BusinessCreate(schemas.BaseUserCreate):
    name: BusinessName


class BusinessUpdate(schemas.BaseUserUpdate):
    # Not `| None`: an explicit null must be a 422, not a NOT NULL error.
    name: BusinessName = None
    agent_enabled: bool = None
    agent_mode: AgentMode = None
