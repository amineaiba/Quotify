"""index the foreign keys the dashboard polls

Revision ID: a7d3e9b1c450
Revises: f3a9d17c5b82
"""

from alembic import op

revision = "a7d3e9b1c450"
down_revision = "f3a9d17c5b82"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_quotes_conversation_id", "quotes", ["conversation_id"])
    op.create_index("ix_orders_business_id", "orders", ["business_id"])


def downgrade() -> None:
    op.drop_index("ix_orders_business_id", "orders")
    op.drop_index("ix_quotes_conversation_id", "quotes")
