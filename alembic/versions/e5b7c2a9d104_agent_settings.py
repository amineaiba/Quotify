"""agent settings on businesses

Revision ID: e5b7c2a9d104
Revises: c314cf091959
Create Date: 2026-12-27

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e5b7c2a9d104"
down_revision: str | Sequence[str] | None = "c314cf091959"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _set_hold_reasons(*values: str) -> None:
    op.drop_constraint("hold_reason", "quotes", type_="check")
    op.create_check_constraint("hold_reason", "quotes", sa.column("hold_reason").in_(values))


def upgrade() -> None:
    op.add_column(
        "businesses",
        sa.Column("agent_enabled", sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    op.add_column(
        "businesses",
        sa.Column(
            "agent_mode",
            sa.Enum(
                "ask_always", "careful", "balanced",
                name="agent_mode", native_enum=False, create_constraint=True, length=20,
            ),
            server_default="balanced",
            nullable=False,
        ),
    )
    _set_hold_reasons("low_confidence", "rate_limited", "ask_always")


def downgrade() -> None:
    # The old constraint rejects ask_always; those quotes stay held.
    op.execute("UPDATE quotes SET hold_reason = 'low_confidence' WHERE hold_reason = 'ask_always'")
    _set_hold_reasons("low_confidence", "rate_limited")
    op.drop_column("businesses", "agent_mode")
    op.drop_column("businesses", "agent_enabled")
