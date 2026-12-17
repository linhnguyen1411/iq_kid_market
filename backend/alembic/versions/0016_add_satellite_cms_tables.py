"""Add satellite_events and service_runtime_config tables for CMS integration.

Revision ID: 0016_satellite_cms
Revises: 0015_teacher_feedback
Create Date: 2026-12-17
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0016_satellite_cms'
down_revision: Union[str, None] = '0015_teacher_feedback'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'satellite_events' not in tables:
        op.create_table(
            'satellite_events',
            sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column('event_id', sa.String(length=128), nullable=False),
            sa.Column('event_name', sa.String(length=64), nullable=False),
            sa.Column('service_key', sa.String(length=32), nullable=False, server_default='iqkids'),
            sa.Column('page', sa.String(length=512), nullable=True),
            sa.Column('screen', sa.String(length=128), nullable=True),
            sa.Column('source', sa.String(length=64), nullable=True),
            sa.Column('channel', sa.String(length=64), nullable=True),
            sa.Column('utm_source', sa.String(length=128), nullable=True),
            sa.Column('utm_medium', sa.String(length=128), nullable=True),
            sa.Column('utm_campaign', sa.String(length=128), nullable=True),
            sa.Column('utm_content', sa.String(length=128), nullable=True),
            sa.Column('utm_term', sa.String(length=128), nullable=True),
            sa.Column('device_class', sa.String(length=32), nullable=True),
            sa.Column('client_timestamp', sa.String(length=64), nullable=True),
            sa.Column('session_id', sa.String(length=128), nullable=True),
            sa.Column('visitor_id', sa.String(length=128), nullable=True),
            sa.Column('metadata_json', sa.Text(), nullable=True),
            sa.Column('is_test', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            sa.Column('test_reasons', sa.Text(), nullable=True),
            sa.Column('delivery_state', sa.String(length=32), nullable=False, server_default='accepted'),
            sa.Column('delivery_note', sa.Text(), nullable=True),
            sa.Column('received_at', sa.DateTime(), nullable=False),
        )
        op.create_index('ix_satellite_events_event_id', 'satellite_events', ['event_id'], unique=True)
        op.create_index('ix_satellite_events_event_name', 'satellite_events', ['event_name'], unique=False)
        op.create_index('ix_satellite_events_is_test', 'satellite_events', ['is_test'], unique=False)
        op.create_index('ix_satellite_events_received_at', 'satellite_events', ['received_at'], unique=False)

    if 'service_runtime_config' not in tables:
        op.create_table(
            'service_runtime_config',
            sa.Column('key', sa.String(length=120), primary_key=True),
            sa.Column('value_json', sa.Text(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
        )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'service_runtime_config' in tables:
        op.drop_table('service_runtime_config')
    if 'satellite_events' in tables:
        op.drop_index('ix_satellite_events_received_at', table_name='satellite_events')
        op.drop_index('ix_satellite_events_is_test', table_name='satellite_events')
        op.drop_index('ix_satellite_events_event_name', table_name='satellite_events')
        op.drop_index('ix_satellite_events_event_id', table_name='satellite_events')
        op.drop_table('satellite_events')
