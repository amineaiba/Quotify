"""done order status

Revision ID: f3a9d17c5b82
Revises: e5b7c2a9d104
Create Date: 2026-12-27

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f3a9d17c5b82"
down_revision: str | Sequence[str] | None = "e5b7c2a9d104"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _set_statuses(*values: str) -> None:
    op.drop_constraint("order_status", "orders", type_="check")
    op.create_check_constraint("order_status", "orders", sa.column("status").in_(values))


def upgrade() -> None:
    _set_statuses("confirmed", "done", "cancelled")


def downgrade() -> None:
    # The old constraint rejects done; a done order was a confirmed one.
    op.execute("UPDATE orders SET status = 'confirmed' WHERE status = 'done'")
    _set_statuses("confirmed", "cancelled")
