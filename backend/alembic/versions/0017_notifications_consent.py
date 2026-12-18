"""Add notifications table, guardian consent timestamp and attempt question index.

Revision ID: 0017_notifications_consent
Revises: 0016_satellite_cms
Create Date: 2026-12-18
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0017_notifications_consent'
down_revision: Union[str, None] = '0016_satellite_cms'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'notifications' not in tables:
        op.create_table(
            'notifications',
            sa.Column('id', sa.String(length=60), primary_key=True),
            sa.Column('user_id', sa.String(length=50), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('type', sa.String(length=50), nullable=False, server_default='system'),
            sa.Column('title', sa.String(length=200), nullable=False),
            sa.Column('message', sa.Text(), nullable=False),
            sa.Column('link', sa.String(length=255), nullable=True),
            sa.Column('reference_type', sa.String(length=50), nullable=True),
            sa.Column('reference_id', sa.String(length=80), nullable=True),
            sa.Column('is_read', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('read_at', sa.DateTime(), nullable=True),
        )
        op.create_index('ix_notifications_user_id', 'notifications', ['user_id'], unique=False)
        op.create_index('ix_notifications_is_read', 'notifications', ['is_read'], unique=False)
        op.create_index('ix_notifications_created_at', 'notifications', ['created_at'], unique=False)

    user_columns = {c['name'] for c in insp.get_columns('users')}
    if 'guardian_consent_accepted_at' not in user_columns:
        op.add_column('users', sa.Column('guardian_consent_accepted_at', sa.DateTime(), nullable=True))

    attempt_columns = {c['name'] for c in insp.get_columns('attempts')}
    if 'question_index' not in attempt_columns:
        op.add_column(
            'attempts',
            sa.Column('question_index', sa.Integer(), nullable=False, server_default='0'),
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    attempt_columns = {c['name'] for c in insp.get_columns('attempts')}
    if 'question_index' in attempt_columns:
        op.drop_column('attempts', 'question_index')

    user_columns = {c['name'] for c in insp.get_columns('users')}
    if 'guardian_consent_accepted_at' in user_columns:
        op.drop_column('users', 'guardian_consent_accepted_at')

    if 'notifications' in tables:
        op.drop_index('ix_notifications_created_at', table_name='notifications')
        op.drop_index('ix_notifications_is_read', table_name='notifications')
        op.drop_index('ix_notifications_user_id', table_name='notifications')
        op.drop_table('notifications')
