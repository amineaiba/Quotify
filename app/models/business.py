import enum
import secrets
import uuid
from datetime import datetime

from fastapi_users_db_sqlalchemy import SQLAlchemyBaseUserTableUUID
from sqlalchemy import DateTime, Enum, ForeignKey, Integer, UniqueConstraint, func, true
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class AgentMode(enum.StrEnum):
    ask_always = "ask_always"
    careful = "careful"
    balanced = "balanced"


class Business(SQLAlchemyBaseUserTableUUID, Base):
    __tablename__ = "businesses"

    name: Mapped[str] = mapped_column(nullable=False)
    api_key: Mapped[str] = mapped_column(
        unique=True, nullable=False, default=lambda: secrets.token_urlsafe(32)
    )
    whatsapp_phone_number_id: Mapped[str | None] = mapped_column(unique=True, nullable=True)
    agent_enabled: Mapped[bool] = mapped_column(default=True, server_default=true(), nullable=False)
    agent_mode: Mapped[AgentMode] = mapped_column(
        Enum(AgentMode, name="agent_mode", native_enum=False, create_constraint=True, length=20),
        default=AgentMode.balanced,
        server_default=AgentMode.balanced,
        nullable=False,
    )
    max_auto_quote_total: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    clients: Mapped[list["Client"]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )


class Client(Base):
    __tablename__ = "clients"
    __table_args__ = (UniqueConstraint("business_id", "phone_number"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    business_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False
    )
    phone_number: Mapped[str] = mapped_column(nullable=False)
    name: Mapped[str | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    business: Mapped["Business"] = relationship(back_populates="clients")
