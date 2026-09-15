"""Add course_purchases table, topup_intents table, and uq_user_game_purchase constraint.

Revision ID: 0011_purchases_and_topup
Revises: 0010_add_quality_score
Create Date: 2026-09-14
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0011_purchases_and_topup'
down_revision: Union[str, None] = '0010_add_quality_score'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    # 1. course_purchases table
    if 'course_purchases' not in tables:
        op.create_table(
            'course_purchases',
            sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('course_id', sa.String(length=30), nullable=False),
            sa.Column('purchased_price', sa.Integer(), nullable=True, server_default='0'),
            sa.Column('purchased_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['course_id'], ['scratch_courses.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('user_id', 'course_id', name='uq_user_course_purchase')
        )
        op.create_index('ix_course_purchases_user_id', 'course_purchases', ['user_id'])
        op.create_index('ix_course_purchases_course_id', 'course_purchases', ['course_id'])

    # 2. topup_intents table
    if 'topup_intents' not in tables:
        op.create_table(
            'topup_intents',
            sa.Column('id', sa.String(length=60), nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('cash_amount', sa.Integer(), nullable=False),
            sa.Column('iq_star_amount', sa.Integer(), nullable=False),
            sa.Column('bonus_amount', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='PENDING'),
            sa.Column('payment_reference', sa.String(length=100), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('completed_at', sa.DateTime(), nullable=True),
            sa.Column('confirmed_by', sa.String(length=50), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id')
        )
        op.create_index('ix_topup_intents_user_id', 'topup_intents', ['user_id'])
        op.create_index('ix_topup_intents_status', 'topup_intents', ['status'])
        op.create_index('ix_topup_intents_payment_reference', 'topup_intents', ['payment_reference'])

    # 3. uq_user_game_purchase unique constraint on purchases
    if 'purchases' in tables:
        constraints = [c['name'] for c in insp.get_unique_constraints('purchases')]
        if 'uq_user_game_purchase' not in constraints:
            op.create_unique_constraint('uq_user_game_purchase', 'purchases', ['user_id', 'game_id'])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    if 'purchases' in tables:
        constraints = [c['name'] for c in insp.get_unique_constraints('purchases')]
        if 'uq_user_game_purchase' in constraints:
            op.drop_constraint('uq_user_game_purchase', 'purchases', type_='unique')

    if 'topup_intents' in tables:
        op.drop_index('ix_topup_intents_payment_reference', table_name='topup_intents')
        op.drop_index('ix_topup_intents_status', table_name='topup_intents')
        op.drop_index('ix_topup_intents_user_id', table_name='topup_intents')
        op.drop_table('topup_intents')

    if 'course_purchases' in tables:
        op.drop_index('ix_course_purchases_course_id', table_name='course_purchases')
        op.drop_index('ix_course_purchases_user_id', table_name='course_purchases')
        op.drop_table('course_purchases')
