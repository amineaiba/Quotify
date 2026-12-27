"""hold reasons for a wrong total and a question to the owner

Revision ID: b6d1f4a83e27
Revises: c5e2a8f17b36
"""

import sqlalchemy as sa

from alembic import op

revision = "b6d1f4a83e27"
down_revision = "c5e2a8f17b36"
branch_labels = None
depends_on = None


def _set_hold_reasons(*values: str) -> None:
    op.drop_constraint("hold_reason", "quotes", type_="check")
    op.create_check_constraint("hold_reason", "quotes", sa.column("hold_reason").in_(values))


def upgrade() -> None:
    _set_hold_reasons(
        "low_confidence", "rate_limited", "ask_always", "price_mismatch", "asks_owner"
    )


def downgrade() -> None:
    # The old constraint rejects the new reasons; those quotes stay held.
    op.execute(
        "UPDATE quotes SET hold_reason = 'low_confidence' "
        "WHERE hold_reason IN ('price_mismatch', 'asks_owner')"
    )
    _set_hold_reasons("low_confidence", "rate_limited", "ask_always")
