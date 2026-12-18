"""Thưởng Sao ngẫu nhiên (1-5 Sao) khi hoàn thành bài học lần đầu."""

import random
import uuid
from datetime import datetime

from . import models

STAR_BONUS_MIN = 1
STAR_BONUS_MAX = 5


def roll_star_bonus() -> int:
    return random.randint(STAR_BONUS_MIN, STAR_BONUS_MAX)


def award_star_bonus(
    db,
    user,
    *,
    reason: str,
    reference_type: str | None = None,
    reference_id: str | None = None,
    now_dt: datetime | None = None,
    wallet=None,
) -> tuple[int, int]:
    """Cộng ngẫu nhiên 1-5 Sao vào ví và ghi nhật ký giao dịch. Trả về (sao_thưởng, số_dư_mới)."""
    bonus = roll_star_bonus()
    if wallet is None:
        wallet = (
            db.query(models.Wallet)
            .filter(models.Wallet.user_id == user.id)
            .with_for_update()
            .first()
        )
    if wallet is None:
        wallet = models.Wallet(user_id=user.id, balance=0)
        db.add(wallet)
        db.flush()
    before = wallet.balance or 0
    wallet.balance = before + bonus
    db.add(
        models.WalletTransaction(
            id=f"tx_star_{uuid.uuid4().hex[:12]}",
            wallet_user_id=wallet.user_id,
            amount=bonus,
            type="thưởng hoàn thành bài học",
            detail=f"{reason} (+{bonus} Sao)",
            reference_type=reference_type,
            reference_id=reference_id,
            balance_before=before,
            balance_after=wallet.balance,
            created_at=now_dt or datetime.utcnow(),
        )
    )
    return bonus, wallet.balance
