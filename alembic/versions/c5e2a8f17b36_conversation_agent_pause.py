"""pause the agent for one conversation

Revision ID: c5e2a8f17b36
Revises: a7d3e9b1c450
"""

import sqlalchemy as sa

from alembic import op

revision = "c5e2a8f17b36"
down_revision = "a7d3e9b1c450"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for name in ("agent_paused_at", "agent_resumed_at"):
        op.add_column("conversations", sa.Column(name, sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("conversations", "agent_resumed_at")
    op.drop_column("conversations", "agent_paused_at")
