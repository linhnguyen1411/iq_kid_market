"""Add teacher_feedback and teacher_graded_at to activity_participants.

Revision ID: 0015_teacher_feedback
Revises: 0014_idempotency_keys
Create Date: 2026-10-19
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0015_teacher_feedback'
down_revision: Union[str, None] = '0014_idempotency_keys'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'activity_participants' in tables:
        columns = [c['name'] for c in insp.get_columns('activity_participants')]
        if 'teacher_feedback' not in columns:
            op.add_column('activity_participants', sa.Column('teacher_feedback', sa.Text(), nullable=True))
        if 'teacher_graded_at' not in columns:
            op.add_column('activity_participants', sa.Column('teacher_graded_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'activity_participants' in tables:
        columns = [c['name'] for c in insp.get_columns('activity_participants')]
        if 'teacher_graded_at' in columns:
            op.drop_column('activity_participants', 'teacher_graded_at')
        if 'teacher_feedback' in columns:
            op.drop_column('activity_participants', 'teacher_feedback')
