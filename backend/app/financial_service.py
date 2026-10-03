"""
Financial Service module for IQ Kid Market (Phases T13.1 - T13.3)
Centralizes integer arithmetic, platform treasury management, atomic wallet mutations,
and revenue share calculations.
"""
from typing import Tuple, Optional
import time
import uuid
from sqlalchemy.orm import Session
from fastapi import HTTPException
from . import models

SYSTEM_TREASURY_USER_ID = "system_treasury"
DEFAULT_CREATOR_REVENUE_SHARE_PERCENT = 80


def ensure_platform_treasury(db: Session) -> models.Wallet:
    """Đảm bảo tài khoản và ví Kho Bạc Nền Tảng (System Platform Treasury) luôn tồn tại."""
    treasury_user = db.get(models.User, SYSTEM_TREASURY_USER_ID)
    if not treasury_user:
        treasury_user = models.User(
            id=SYSTEM_TREASURY_USER_ID,
            username=SYSTEM_TREASURY_USER_ID,
            name="Kho Bạc Nền Tảng (Treasury)",
            role="system",
            password_hash="",
            is_guest=False,
        )
        db.add(treasury_user)
        db.flush()

    treasury_wallet = db.query(models.Wallet).filter(models.Wallet.user_id == SYSTEM_TREASURY_USER_ID).first()
    if not treasury_wallet:
        treasury_wallet = models.Wallet(
            user_id=SYSTEM_TREASURY_USER_ID,
            balance=0,
            currency="VND",
        )
        db.add(treasury_wallet)
        db.flush()

    return treasury_wallet


def get_creator_revenue_share_percent(db: Session) -> int:
    """
    Lấy tỷ lệ chia sẻ doanh thu cho creator từ PlatformSetting.
    Mặc định: 80% nếu chưa cấu hình.
    Đảm bảo 0 <= share <= 100.
    """
    setting = db.query(models.PlatformSetting).filter_by(key="creator_revenue_share_percent").first()
    if setting and setting.value:
        try:
            val = int(setting.value)
            if 0 <= val <= 100:
                return val
        except (ValueError, TypeError):
            pass
    return DEFAULT_CREATOR_REVENUE_SHARE_PERCENT


def calculate_revenue_split(price: int, share_percent: int) -> Tuple[int, int]:
    """
    Tính toán phân chia doanh thu hoàn toàn bằng phép toán số nguyên (Integer Arithmetic):
    creator_amount = floor(price * share_percent / 100) = (price * share_percent) // 100
    platform_amount = price - creator_amount
    Bảo toàn tiền tệ tuyệt đối: creator_amount + platform_amount == price.
    Tuyệt đối không dùng số thực (float), không làm mất mát bất kỳ Sao IQ nào.
    """
    if price <= 0:
        return 0, 0
    if share_percent <= 0:
        return 0, price
    if share_percent >= 100:
        return price, 0

    creator_amount = (price * share_percent) // 100
    platform_amount = price - creator_amount
    return creator_amount, platform_amount


def atomic_wallet_debit(
    db: Session,
    wallet: models.Wallet,
    amount: int,
    tx_type: str,
    detail: str,
    reference_type: Optional[str] = None,
    reference_id: Optional[str] = None,
) -> models.WalletTransaction:
    """
    Thực hiện trừ tiền nguyên tử từ ví.
    Bắt buộc:
    - amount > 0
    - wallet.balance >= amount
    - snapshot balance_before & balance_after
    - ghi log WalletTransaction
    """
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Số tiền trừ ví phải lớn hơn 0!")
    if wallet.balance < amount:
        raise HTTPException(
            status_code=400,
            detail=f"Số dư trong ví ({wallet.balance:,} Sao IQ) không đủ ({amount:,} Sao IQ). Vui lòng nạp thêm!",
        )

    now_ts = int(time.time() * 1000)
    entropy = uuid.uuid4().hex[:6]
    tx_id = f"tx_deb_{now_ts}_{entropy}"

    balance_before = wallet.balance
    wallet.balance -= amount
    balance_after = wallet.balance

    tx = models.WalletTransaction(
        id=tx_id,
        wallet_user_id=wallet.user_id,
        amount=-amount,
        type=tx_type,
        detail=detail,
        reference_type=reference_type,
        reference_id=reference_id,
        balance_before=balance_before,
        balance_after=balance_after,
    )
    db.add(tx)
    return tx


def atomic_wallet_credit(
    db: Session,
    wallet: models.Wallet,
    amount: int,
    tx_type: str,
    detail: str,
    reference_type: Optional[str] = None,
    reference_id: Optional[str] = None,
) -> Optional[models.WalletTransaction]:
    """
    Thực hiện cộng tiền nguyên tử vào ví.
    Bắt buộc:
    - amount >= 0
    - Nếu amount == 0: không tạo giao dịch rác (bảo đảm CheckConstraint amount != 0)
    - snapshot balance_before & balance_after
    - ghi log WalletTransaction
    """
    if amount < 0:
        raise HTTPException(status_code=400, detail="Số tiền cộng ví không được là số âm!")
    if amount == 0:
        return None

    now_ts = int(time.time() * 1000)
    entropy = uuid.uuid4().hex[:6]
    tx_id = f"tx_crd_{now_ts}_{entropy}"

    balance_before = wallet.balance
    wallet.balance += amount
    balance_after = wallet.balance

    tx = models.WalletTransaction(
        id=tx_id,
        wallet_user_id=wallet.user_id,
        amount=amount,
        type=tx_type,
        detail=detail,
        reference_type=reference_type,
        reference_id=reference_id,
        balance_before=balance_before,
        balance_after=balance_after,
    )
    db.add(tx)
    return tx
