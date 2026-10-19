import os
import time
import uuid
import urllib.parse
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from .. import models, schemas, financial_service, idempotency_service
from ..database import get_db
from ..auth_utils import get_current_user_required, get_current_user_optional
from ..tx_utils import generate_unique_tx_id
from ..rate_limiter import rate_limit

router = APIRouter(tags=["wallet"])

# Cấu hình tài khoản ngân hàng thụ hưởng nhận nạp tiền qua VietQR
DEFAULT_BANK_ID = os.getenv("BANK_ID", "TCB")  # Ngân hàng TMCP Kỹ thương Việt Nam (Techcombank)
DEFAULT_BANK_NAME = os.getenv("BANK_NAME", "Techcombank")
DEFAULT_ACCOUNT_NO = os.getenv("BANK_ACCOUNT_NO", "2628121220")
DEFAULT_ACCOUNT_NAME = os.getenv("BANK_ACCOUNT_NAME", "NGUYEN PHAN HOANG LINH")


# ---------- 1. Nạp tiền trực tiếp (Demo / Fast Topup) ----------
@router.post("/api/wallet/topup", dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))])
def topup_wallet(
    body: schemas.TopupIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Nạp tiền trực tiếp vào ví:
    Chỉ dành cho Quản trị viên (Admin) để cấp tiền, hoàn tiền, hoặc thử nghiệm.
    Học sinh / Người dùng thông thường không được phép tự tăng số dư ví.
    """
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng nạp tiền trực tiếp chỉ dành riêng cho Quản Trị Viên!",
        )

    if body.amount <= 0:
        raise HTTPException(status_code=400, detail="Số tiền nạp phải lớn hơn 0!")

    target_user_id = body.userId or current_user.id
    if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID:
        raise HTTPException(
            status_code=400,
            detail="Không thể nạp tiền trực tiếp vào tài khoản Kho Bạc Nền Tảng!",
        )

    wallet = (
        db.query(models.Wallet)
        .filter(models.Wallet.user_id == target_user_id)
        .with_for_update()
        .first()
    )
    if not wallet:
        raise HTTPException(status_code=404, detail="Không tìm thấy ví người dùng!")

    wallet.balance += body.amount
    tx_id = generate_unique_tx_id("TX_TOPUP")
    tx = models.WalletTransaction(
        id=tx_id,
        wallet_user_id=wallet.user_id,
        amount=body.amount,
        type="nạp tiền",
        detail=f'Nạp tiền qua hình thức {body.method or "Mô phỏng"} (+{body.amount:,} Sao IQ)',
    )
    db.add(tx)
    db.commit()
    db.refresh(wallet)

    transactions = [
        {
            "id": t.id,
            "amount": t.amount,
            "type": t.type,
            "detail": t.detail,
            "date": t.created_at.isoformat(),
        }
        for t in wallet.transactions
    ]
    return {
        "success": True,
        "balance": wallet.balance,
        "transactions": transactions,
        "message": f"Nạp thành công +{body.amount:,} Sao IQ vào ví IQ Kid! ✨",
    }


# Canonical conversion & bonus rates for Topup tiers (VND -> Stars, Bonus)
TIER_RATES: dict[int, tuple[int, int]] = {
    10000: (10, 0),      # 10k VND -> 10 stars, 0 bonus
    20000: (20, 0),      # 20k VND -> 20 stars, 0 bonus
    50000: (50, 5),      # 50k VND -> 50 stars + 5 bonus (+10%)
    100000: (100, 20),   # 100k VND -> 100 stars + 20 bonus (+20%)
    200000: (200, 50),   # 200k VND -> 200 stars + 50 bonus (+25%)
}


def calculate_topup_stars(cash_amount: int) -> tuple[int, int]:
    """Trả về (iq_star_amount, bonus_amount) dựa theo số tiền nạp VND."""
    if cash_amount in TIER_RATES:
        return TIER_RATES[cash_amount]
    base_stars = cash_amount // 1000 if cash_amount >= 1000 else cash_amount
    bonus = 0
    if cash_amount >= 200000:
        bonus = int(base_stars * 0.25)
    elif cash_amount >= 100000:
        bonus = int(base_stars * 0.20)
    elif cash_amount >= 50000:
        bonus = int(base_stars * 0.10)
    return base_stars, bonus


# ---------- 2. Tạo yêu cầu nạp tiền kèm sinh mã VietQR ----------
@router.post("/api/wallet/create-topup-intent", dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))])
def create_topup_intent(
    body: schemas.CreateTopupIntentIn,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Sinh mã giao dịch nạp tiền duy nhất, lưu TopupIntent vào CSDL và sinh URL VietQR.
    Server lưu trữ cấu trúc: (cash_amount, iq_star_amount, bonus_amount, status='PENDING').
    Hỗ trợ Idempotency-Key (T13.5) chống duplicate QR/intent khi retry.
    """
    if body.amount < 10000:
        raise HTTPException(status_code=400, detail="Số tiền nạp tối thiểu là 10.000đ!")

    target_user_id = body.userId or current_user.id
    if target_user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Bạn không thể tạo mã nạp tiền cho tài khoản khác!",
        )

    if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID:
        raise HTTPException(
            status_code=400,
            detail="Không thể tạo yêu cầu nạp tiền cho tài khoản Kho Bạc Nền Tảng!",
        )

    # Idempotency-Key Check & Replay
    idem_rec, cached = idempotency_service.check_and_acquire_idempotency(
        db=db,
        user_id=current_user.id,
        key=idempotency_key,
        endpoint="/api/wallet/create-topup-intent",
        payload=body,
    )
    if cached:
        return cached["body"]

    try:
        user = db.get(models.User, target_user_id)
        if not user:
            raise HTTPException(status_code=404, detail="Không tìm thấy người dùng!")

        base_stars, bonus_stars = calculate_topup_stars(body.amount)
        tx_id = generate_unique_tx_id("TOPUP_QR")
        transfer_content = f"IQKID {user.username} {tx_id[-8:]}"

        encoded_content = urllib.parse.quote(transfer_content)
        encoded_holder = urllib.parse.quote(DEFAULT_ACCOUNT_NAME)
        qr_url = (
            f"https://img.vietqr.io/image/{DEFAULT_BANK_ID}-{DEFAULT_ACCOUNT_NO}-compact2.png"
            f"?amount={body.amount}&addInfo={encoded_content}&accountName={encoded_holder}"
        )

        # Lưu TopupIntent kiên cố trong DB
        intent = models.TopupIntent(
            id=tx_id,
            user_id=user.id,
            cash_amount=body.amount,
            iq_star_amount=base_stars,
            bonus_amount=bonus_stars,
            status="PENDING",
            payment_reference=transfer_content,
            created_at=datetime.utcnow(),
        )
        db.add(intent)

        response_data = {
            "tx_id": tx_id,
            "amount": body.amount,
            "iq_star_amount": base_stars,
            "bonus_amount": bonus_stars,
            "total_stars": base_stars + bonus_stars,
            "qr_url": qr_url,
            "static_qr_url": "/techcombank_qr.png",
            "bank_name": DEFAULT_BANK_NAME,
            "bank_account": DEFAULT_ACCOUNT_NO,
            "account_holder": DEFAULT_ACCOUNT_NAME,
            "transfer_content": transfer_content,
        }

        if idem_rec:
            idempotency_service.attach_idempotency_response(idem_rec, 200, response_data)

        db.commit()
        db.refresh(intent)

        return response_data
    except HTTPException:
        db.rollback()
        raise


# ---------- 3. Xác nhận giao dịch nạp tiền thành công (Webhook / Admin) ----------
@router.post("/api/wallet/confirm-topup")
def confirm_topup(
    body: schemas.ConfirmTopupIn,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Xác nhận nạp tiền tự động (Atomic Wallet Credit theo Trust Boundary của TopupIntent).
    Server hoàn toàn quyết định số tiền cộng và tài khoản đích từ bản ghi TopupIntent,
    ngăn chặn triệt để hành vi Client giả mạo amount / bonus / userId.
    Hỗ trợ Idempotency-Key (T13.5) chống duplicate webhook/admin confirmation.
    """
    if not current_user:
        raise HTTPException(
            status_code=401,
            detail="Bạn cần đăng nhập để xác nhận giao dịch!",
        )
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng xác nhận nạp tiền chỉ dành riêng cho Quản Trị Viên!",
        )

    # Idempotency-Key Check & Replay
    idem_rec, cached = idempotency_service.check_and_acquire_idempotency(
        db=db,
        user_id=current_user.id,
        key=idempotency_key,
        endpoint="/api/wallet/confirm-topup",
        payload=body,
    )
    if cached:
        return cached["body"]

    try:
        # 1. Tìm TopupIntent trong CSDL (theo tx_id hoặc payment_reference)
        intent = db.get(models.TopupIntent, body.tx_id)
        if not intent:
            intent = (
                db.query(models.TopupIntent)
                .filter(models.TopupIntent.payment_reference == body.tx_id)
                .first()
            )

        if not intent:
            raise HTTPException(
                status_code=404,
                detail="Không tìm thấy yêu cầu nạp tiền (TopupIntent) tương ứng!",
            )

        # 2. Anti-Replay: kiểm tra nếu giao dịch đã hoàn tất hoặc hết hạn
        if intent.status == "COMPLETED":
            raise HTTPException(
                status_code=400,
                detail="Giao dịch nạp tiền này đã được xác nhận hoàn tất trước đó! (Chống lặp giao dịch)",
            )
        if intent.status != "PENDING":
            raise HTTPException(
                status_code=400,
                detail=f"Trạng thái giao dịch không hợp lệ để xác nhận: {intent.status}",
            )

        # 3. Khóa bi quan hàng Ví người dùng (FOR UPDATE)
        wallet = (
            db.query(models.Wallet)
            .filter(models.Wallet.user_id == intent.user_id)
            .with_for_update()
            .first()
        )
        if not wallet:
            raise HTTPException(status_code=404, detail="Không tìm thấy ví người dùng!")

        total_stars = intent.iq_star_amount + intent.bonus_amount
        wallet.balance += total_stars

        # 4. Cập nhật Intent trạng thái COMPLETED
        intent.status = "COMPLETED"
        intent.completed_at = datetime.utcnow()
        intent.confirmed_by = current_user.id

        tx_id_wallet = generate_unique_tx_id("TX_TOPUP")
        tx = models.WalletTransaction(
            id=tx_id_wallet,
            wallet_user_id=wallet.user_id,
            amount=total_stars,
            type="nạp tiền",
            detail=f"Xác nhận VietQR ({intent.cash_amount:,}đ -> +{intent.iq_star_amount} Sao IQ + Thưởng {intent.bonus_amount} Sao)",
        )
        db.add(tx)

        response_data = {
            "success": True,
            "balance": wallet.balance,
            "starsCredited": total_stars,
            "bonusCredited": intent.bonus_amount,
            "message": f"Đã xác nhận nạp thành công +{total_stars:,} Sao IQ vào ví!",
        }

        if idem_rec:
            idempotency_service.attach_idempotency_response(idem_rec, 200, response_data)

        db.commit()
        db.refresh(wallet)

        return response_data
    except HTTPException:
        db.rollback()
        raise


# ---------- 4. Thống kê thu nhập dành cho Tác giả / Giáo viên (Creator Revenue) ----------
@router.get("/api/wallet/creator-earnings")
def get_creator_earnings(
    creatorId: str | None = None,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Lấy tổng doanh thu, số lượt bán và chi tiết thu nhập của Creator/Teacher.
    Bảo vệ IDOR: chỉ cho phép xem thu nhập của chính mình hoặc Quản trị viên.
    """
    target_id = creatorId or current_user.id
    if current_user.id != target_id and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Bạn không có quyền xem thu nhập của tác giả khác!",
        )

    creator = db.get(models.User, target_id)
    if not creator:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin tác giả!")

    # 1. Lấy ví của creator
    wallet = creator.wallet
    available_balance = wallet.balance if wallet else 0

    # 2. Lấy danh sách giao dịch nhận doanh thu (amount > 0, type == "nhận doanh thu")
    earnings_txs = (
        db.query(models.WalletTransaction)
        .filter(
            models.WalletTransaction.wallet_user_id == target_id,
            models.WalletTransaction.type == "nhận doanh thu",
        )
        .order_by(models.WalletTransaction.created_at.desc())
        .all()
    )

    total_revenue = sum(t.amount for t in earnings_txs)

    # 3. Phân tích chi tiết số lượt mua theo từng game do creator tạo ra
    games_created = db.query(models.Game).filter(models.Game.creator_id == target_id).all()
    game_breakdown = []
    total_sales_count = 0

    for g in games_created:
        purchases = db.query(models.Purchase).filter(models.Purchase.game_id == g.id).all()
        purchases_count = len(purchases)
        game_revenue = sum(p.creator_amount for p in purchases)
        total_sales_count += purchases_count
        game_breakdown.append({
            "gameId": g.id,
            "title": g.title,
            "thumbnail": g.thumbnail,
            "price": g.price,
            "salesCount": purchases_count,
            "creatorEarnings": game_revenue,
            "playsCount": g.plays_count or 0,
        })

    return {
        "creatorId": creator.id,
        "creatorName": creator.name,
        "availableBalance": available_balance,
        "totalRevenue": total_revenue,
        "totalSalesCount": total_sales_count,
        "recentEarnings": [
            {
                "id": t.id,
                "amount": t.amount,
                "detail": t.detail,
                "date": t.created_at.isoformat(),
            }
            for t in earnings_txs[:10]
        ],
        "gameBreakdown": game_breakdown,
    }
