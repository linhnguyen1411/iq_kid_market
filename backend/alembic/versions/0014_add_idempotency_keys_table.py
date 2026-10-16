"""Add idempotency_keys table for financial operations.

Revision ID: 0014_idempotency_keys
Revises: 0013_financial_invariants
Create Date: 2026-10-10
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision: str = '0014_idempotency_keys'
down_revision: Union[str, None] = '0013_financial_invariants'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'idempotency_keys' not in tables:
        op.create_table(
            'idempotency_keys',
            sa.Column('id', sa.String(length=150), primary_key=True),
            sa.Column('user_id', sa.String(length=50), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('key', sa.String(length=100), nullable=False),
            sa.Column('endpoint', sa.String(length=100), nullable=False),
            sa.Column('request_hash', sa.String(length=64), nullable=False),
            sa.Column('response_code', sa.Integer(), nullable=True),
            sa.Column('response_body', sa.JSON().with_variant(JSONB, 'postgresql'), nullable=False, server_default='{}'),
            sa.Column('created_at', sa.DateTime(), server_default=sa.text('CURRENT_TIMESTAMP'), nullable=False),
            sa.Column('expires_at', sa.DateTime(), nullable=False),
            sa.UniqueConstraint('user_id', 'key', name='uq_user_idempotency_key'),
        )
        op.create_index('ix_idempotency_keys_user_id', 'idempotency_keys', ['user_id'])
        op.create_index('ix_idempotency_keys_expires_at', 'idempotency_keys', ['expires_at'])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'idempotency_keys' in tables:
        op.drop_index('ix_idempotency_keys_expires_at', table_name='idempotency_keys')
        op.drop_index('ix_idempotency_keys_user_id', table_name='idempotency_keys')
        op.drop_table('idempotency_keys')
