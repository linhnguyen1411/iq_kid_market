"""Financial invariants, platform treasury, and immutable purchase snapshots.

Revision ID: 0013_financial_invariants
Revises: 0012_classroom_and_activities
Create Date: 2026-10-03
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0013_financial_invariants'
down_revision: Union[str, None] = '0012_classroom_and_activities'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    # 1. Wallets table constraints
    if 'wallets' in tables:
        # Check existing negative balances
        res = bind.execute(sa.text("SELECT COUNT(*) FROM wallets WHERE balance < 0")).scalar()
        if res and res > 0:
            raise RuntimeError(f"Cannot apply non-negative constraint: {res} wallets have balance < 0")

        # Add check constraint for non-negative balance
        op.create_check_constraint(
            'chk_wallet_balance_non_negative',
            'wallets',
            'balance >= 0'
        )

    # 2. WalletTransactions table columns & constraints
    if 'wallet_transactions' in tables:
        tx_cols = [c['name'] for c in insp.get_columns('wallet_transactions')]

        if 'reference_type' not in tx_cols:
            op.add_column('wallet_transactions', sa.Column('reference_type', sa.String(length=50), nullable=True))
            op.create_index('ix_wallet_transactions_reference_type', 'wallet_transactions', ['reference_type'])

        if 'reference_id' not in tx_cols:
            op.add_column('wallet_transactions', sa.Column('reference_id', sa.String(length=80), nullable=True))
            op.create_index('ix_wallet_transactions_reference_id', 'wallet_transactions', ['reference_id'])

        if 'balance_before' not in tx_cols:
            op.add_column('wallet_transactions', sa.Column('balance_before', sa.Integer(), nullable=True))

        if 'balance_after' not in tx_cols:
            op.add_column('wallet_transactions', sa.Column('balance_after', sa.Integer(), nullable=True))

        # Check existing zero-amount transactions
        res_zero = bind.execute(sa.text("SELECT COUNT(*) FROM wallet_transactions WHERE amount = 0")).scalar()
        if res_zero and res_zero > 0:
            raise RuntimeError(f"Cannot apply non-zero constraint: {res_zero} transactions have amount == 0")

        op.create_check_constraint(
            'chk_wallet_transaction_amount_non_zero',
            'wallet_transactions',
            'amount != 0'
        )

    # 3. System Treasury Account
    if 'users' in tables:
        bind.execute(sa.text("""
            INSERT INTO users (id, username, name, role, password_hash, is_guest)
            VALUES ('system_treasury', 'system_treasury', 'Kho Bạc Nền Tảng (Treasury)', 'system', '', false)
            ON CONFLICT (id) DO NOTHING;
        """))

    if 'wallets' in tables:
        bind.execute(sa.text("""
            INSERT INTO wallets (user_id, balance, currency)
            VALUES ('system_treasury', 0, 'VND')
            ON CONFLICT (user_id) DO NOTHING;
        """))

    # 4. Purchases table columns & immutable snapshot
    if 'purchases' in tables:
        purchase_cols = [c['name'] for c in insp.get_columns('purchases')]

        if 'creator_id' not in purchase_cols:
            op.add_column('purchases', sa.Column('creator_id', sa.String(length=50), nullable=True))
            op.create_foreign_key(
                'fk_purchases_creator_id_users',
                'purchases', 'users',
                ['creator_id'], ['id'],
                ondelete='SET NULL'
            )
            op.create_index('ix_purchases_creator_id', 'purchases', ['creator_id'])

        if 'creator_revenue_share_percent' not in purchase_cols:
            op.add_column('purchases', sa.Column('creator_revenue_share_percent', sa.Integer(), nullable=False, server_default='80'))

        if 'creator_amount' not in purchase_cols:
            op.add_column('purchases', sa.Column('creator_amount', sa.Integer(), nullable=False, server_default='0'))

        if 'platform_amount' not in purchase_cols:
            op.add_column('purchases', sa.Column('platform_amount', sa.Integer(), nullable=False, server_default='0'))

        if 'currency' not in purchase_cols:
            op.add_column('purchases', sa.Column('currency', sa.String(length=10), nullable=False, server_default='VND'))

        # Safe historical data backfill
        # a) Backfill creator_id from games
        bind.execute(sa.text("""
            UPDATE purchases p
            SET creator_id = g.creator_id
            FROM games g
            WHERE p.game_id = g.id
              AND g.creator_id IS NOT NULL
              AND g.creator_id != 'system'
              AND g.creator_id != p.user_id;
        """))

        # b) Backfill creator_amount and platform_amount for purchases with price > 0 and eligible creator
        bind.execute(sa.text("""
            UPDATE purchases
            SET creator_amount = (purchased_price * 80) / 100,
                platform_amount = purchased_price - ((purchased_price * 80) / 100),
                creator_revenue_share_percent = 80
            WHERE purchased_price > 0 AND creator_id IS NOT NULL;
        """))

        # c) Backfill purchases with price > 0 but NO eligible creator (100% platform revenue)
        bind.execute(sa.text("""
            UPDATE purchases
            SET creator_amount = 0,
                platform_amount = purchased_price,
                creator_revenue_share_percent = 80
            WHERE purchased_price > 0 AND creator_id IS NULL;
        """))

        # d) Backfill purchases with price == 0
        bind.execute(sa.text("""
            UPDATE purchases
            SET creator_amount = 0,
                platform_amount = 0,
                creator_revenue_share_percent = 80
            WHERE purchased_price = 0;
        """))

        # Add constraints for purchases
        op.create_check_constraint(
            'chk_purchase_price_non_negative',
            'purchases',
            'purchased_price >= 0'
        )
        op.create_check_constraint(
            'chk_purchase_creator_amount_non_negative',
            'purchases',
            'creator_amount >= 0'
        )
        op.create_check_constraint(
            'chk_purchase_platform_amount_non_negative',
            'purchases',
            'platform_amount >= 0'
        )
        op.create_check_constraint(
            'chk_purchase_split_sum',
            'purchases',
            'creator_amount + platform_amount = purchased_price'
        )

    # 5. Platform settings: add creator_revenue_share_percent default
    if 'platform_settings' in tables:
        bind.execute(sa.text("""
            INSERT INTO platform_settings (key, value, description)
            VALUES ('creator_revenue_share_percent', '80', 'Tỷ lệ chia sẻ doanh thu cho tác giả game (%)')
            ON CONFLICT (key) DO NOTHING;
        """))


def downgrade() -> None:
    # Drop constraints and columns in reverse order
    try:
        op.drop_constraint('chk_purchase_split_sum', 'purchases', type_='check')
        op.drop_constraint('chk_purchase_platform_amount_non_negative', 'purchases', type_='check')
        op.drop_constraint('chk_purchase_creator_amount_non_negative', 'purchases', type_='check')
        op.drop_constraint('chk_purchase_price_non_negative', 'purchases', type_='check')
        op.drop_constraint('fk_purchases_creator_id_users', 'purchases', type_='foreignkey')
        op.drop_index('ix_purchases_creator_id', table_name='purchases')
        op.drop_column('purchases', 'currency')
        op.drop_column('purchases', 'platform_amount')
        op.drop_column('purchases', 'creator_amount')
        op.drop_column('purchases', 'creator_revenue_share_percent')
        op.drop_column('purchases', 'creator_id')
    except Exception:
        pass

    try:
        op.drop_constraint('chk_wallet_transaction_amount_non_zero', 'wallet_transactions', type_='check')
        op.drop_index('ix_wallet_transactions_reference_id', table_name='wallet_transactions')
        op.drop_index('ix_wallet_transactions_reference_type', table_name='wallet_transactions')
        op.drop_column('wallet_transactions', 'balance_after')
        op.drop_column('wallet_transactions', 'balance_before')
        op.drop_column('wallet_transactions', 'reference_id')
        op.drop_column('wallet_transactions', 'reference_type')
    except Exception:
        pass

    try:
        op.drop_constraint('chk_wallet_balance_non_negative', 'wallets', type_='check')
    except Exception:
        pass
