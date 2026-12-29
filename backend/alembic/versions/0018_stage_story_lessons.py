"""Add stage-story lesson configuration columns to scratch_lessons.

Revision ID: 0018_stage_story_lessons
Revises: 0017_notifications_consent
Create Date: 2026-12-25
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0018_stage_story_lessons'
down_revision: Union[str, None] = '0017_notifications_consent'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


STAGE_COLUMNS = [
    ('lesson_code', sa.String(length=80)),
    ('status', sa.String(length=20)),
    ('grade_level', sa.Integer()),
    ('goal', sa.Text()),
    ('hints_json', sa.Text()),
    ('stage_config_json', sa.Text()),
]


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if 'scratch_lessons' not in insp.get_table_names():
        return
    existing = {c['name'] for c in insp.get_columns('scratch_lessons')}
    for name, column_type in STAGE_COLUMNS:
        if name not in existing:
            if name == 'status':
                op.add_column(
                    'scratch_lessons',
                    sa.Column('status', sa.String(length=20), nullable=False, server_default='published'),
                )
            else:
                op.add_column('scratch_lessons', sa.Column(name, column_type, nullable=True))
    if 'status' not in existing:
        op.execute("UPDATE scratch_lessons SET status = 'published' WHERE status IS NULL")


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if 'scratch_lessons' not in insp.get_table_names():
        return
    existing = {c['name'] for c in insp.get_columns('scratch_lessons')}
    for name, _ in reversed(STAGE_COLUMNS):
        if name in existing:
            op.drop_column('scratch_lessons', name)
