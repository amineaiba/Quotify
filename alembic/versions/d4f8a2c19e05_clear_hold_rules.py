"""clear hold rules replace confidence score

Revision ID: d4f8a2c19e05
Revises: b6d1f4a83e27
Create Date: 2026-12-28
"""

import sqlalchemy as sa

from alembic import op

revision = "d4f8a2c19e05"
down_revision = "b6d1f4a83e27"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("hold_reason", "quotes", type_="check")
    op.execute("UPDATE quotes SET hold_reason = NULL WHERE hold_reason = 'low_confidence'")
    op.create_check_constraint(
        "hold_reason",
        "quotes",
        sa.column("hold_reason").in_(
            (
                "rate_limited",
                "ask_always",
                "careful_mode",
                "total_too_high",
                "price_mismatch",
                "asks_owner",
                "bad_reply",
            )
        ),
    )
    op.drop_column("quotes", "confidence")
    op.add_column("businesses", sa.Column("max_auto_quote_total", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("businesses", "max_auto_quote_total")
    op.add_column("quotes", sa.Column("confidence", sa.Integer(), nullable=True))
    op.drop_constraint("hold_reason", "quotes", type_="check")
    op.execute(
        "UPDATE quotes SET hold_reason = 'low_confidence' "
        "WHERE hold_reason IN ('bad_reply', 'careful_mode', 'total_too_high')"
    )
    op.create_check_constraint(
        "hold_reason",
        "quotes",
        sa.column("hold_reason").in_(
            ("low_confidence", "rate_limited", "ask_always", "price_mismatch", "asks_owner")
        ),
    )
