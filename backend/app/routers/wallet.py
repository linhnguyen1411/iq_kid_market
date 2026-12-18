import os
import urllib.parse
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from .. import models, schemas, financial_service, idempotency_service, config
from ..database import get_db
from ..auth_utils import get_current_user_required, get_current_user_optional
from ..tx_utils import generate_unique_tx_id
from ..rate_limiter import rate_limit

router = APIRouter(tags=["wallet"])

# Cấu hình tài khoản ngân hàng thụ hưởng nhận nạp tiền qua VietQR.
# Không hardcode thông tin cá nhân: chỉ đọc từ biến môi trường khi được duyệt chính thức.
DEFAULT_BANK_ID = os.getenv("BANK_ID", "")
DEFAULT_BANK_NAME = os.getenv("BANK_NAME", "")
DEFAULT_ACCOUNT_NO = os.getenv("BANK_ACCOUNT_NO", "")
DEFAULT_ACCOUNT_NAME = os.getenv("BANK_ACCOUNT_NAME", "")

TOPUP_STATUSES = ("PENDING", "COMPLETED", "REJECTED", "CANCELLED", "EXPIRED")


def _require_payments_enabled():
    if not config.PAYMENTS_ENABLED:
        raise HTTPException(
            status_code=403,
            detail="Tính năng ví, nạp tiền và mua bằng Sao đang tắt trong giai đoạn học miễn phí.",
        )


def _bank_config() -> dict:
    return {
        "bank_id": (DEFAULT_BANK_ID or "").strip(),
        "bank_name": (DEFAULT_BANK_NAME or "").strip(),
        "account_no": (DEFAULT_ACCOUNT_NO or "").strip(),
        "account_name": (DEFAULT_ACCOUNT_NAME or "").strip(),
    }


def _is_bank_configured(cfg: Optional[dict] = None) -> bool:
    cfg = cfg or _bank_config()
    return bool(cfg["bank_id"] and cfg["account_no"] and cfg["account_name"])


def _build_qr_url(amount: int, transfer_content: str, cfg: Optional[dict] = None) -> str:
    cfg = cfg or _bank_config()
    encoded_content = urllib.parse.quote(transfer_content or "")
    encoded_holder = urllib.parse.quote(cfg["account_name"])
    return (
        f"https://img.vietqr.io/image/{cfg['bank_id']}-{cfg['account_no']}-compact2.png"
        f"?amount={amount}&addInfo={encoded_content}&accountName={encoded_holder}"
    )


def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.isoformat() if dt else None


def _resolve_actor_names(db: Session, user_ids: set[str]) -> dict[str, str]:
    clean = {uid for uid in user_ids if uid}
    if not clean:
        return {}
    rows = db.query(models.User.id, models.User.name).filter(models.User.id.in_(clean)).all()
    return {row[0]: row[1] for row in rows}


def _serialize_events(events, actor_names: dict[str, str]) -> list[dict]:
    return [
        {
            "id": ev.id,
            "action": ev.action,
            "actor_id": ev.actor_id,
            "actor_name": actor_names.get(ev.actor_id),
            "note": ev.note,
            "created_at": _iso(ev.created_at),
        }
        for ev in events
    ]


def _serialize_intent(
    intent: models.TopupIntent,
    *,
    user: Optional[models.User] = None,
    actor_names: Optional[dict[str, str]] = None,
    include_payment: bool = False,
    include_events: bool = False,
    events=None,
    cfg: Optional[dict] = None,
) -> dict:
    cfg = cfg or _bank_config()
    bank_configured = _is_bank_configured(cfg)
    actor_names = actor_names or {}
    data = {
        "tx_id": intent.id,
        "order_code": intent.id,
        "user_id": intent.user_id,
        "user_username": user.username if user else None,
        "user_name": user.name if user else None,
        "user_role": user.role if user else None,
        "amount": intent.cash_amount,
        "cash_amount": intent.cash_amount,
        "iq_star_amount": intent.iq_star_amount,
        "bonus_amount": intent.bonus_amount,
        "total_stars": intent.iq_star_amount + intent.bonus_amount,
        "status": intent.status,
        "payment_reference": intent.payment_reference,
        "transfer_content": intent.payment_reference,
        "created_by": intent.created_by,
        "created_by_name": actor_names.get(intent.created_by),
        "created_at": _iso(intent.created_at),
        "completed_at": _iso(intent.completed_at),
        "confirmed_by": intent.confirmed_by,
        "reviewed_by": intent.reviewed_by,
        "reviewed_by_name": actor_names.get(intent.reviewed_by),
        "reviewed_at": _iso(intent.reviewed_at),
        "review_note": intent.review_note,
        "bank_configured": bank_configured,
    }
    if include_payment and bank_configured and intent.status == "PENDING":
        data.update({
            "qr_url": _build_qr_url(intent.cash_amount, intent.payment_reference, cfg),
            "bank_name": cfg["bank_name"],
            "bank_account": cfg["account_no"],
            "account_holder": cfg["account_name"],
        })
    if include_events:
        ev_list = events if events is not None else intent.events
        data["events"] = _serialize_events(ev_list, actor_names)
    return data


def _family_ids(db: Session, parent: models.User) -> list[str]:
    child_ids = [
        row[0]
        for row in db.query(models.User.id).filter(models.User.parent_id == parent.id).all()
    ]
    return [parent.id] + child_ids


def _lock_topup_intent(db: Session, tx_id: str) -> Optional[models.TopupIntent]:
    return (
        db.query(models.TopupIntent)
        .filter(models.TopupIntent.id == tx_id)
        .with_for_update()
        .first()
    )


def _credit_topup_intent(
    db: Session,
    admin_user: models.User,
    intent: models.TopupIntent,
    note: Optional[str] = None,
):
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

    # Chốt chống cộng ví hai lần kể cả khi hai request duyệt chạy song song.
    existing_tx = (
        db.query(models.WalletTransaction)
        .filter(
            models.WalletTransaction.reference_type == "topup_intent",
            models.WalletTransaction.reference_id == intent.id,
        )
        .first()
    )
    if existing_tx:
        raise HTTPException(
            status_code=400,
            detail="Giao dịch nạp tiền này đã được xác nhận hoàn tất trước đó! (Chống lặp giao dịch)",
        )

    wallet = (
        db.query(models.Wallet)
        .filter(models.Wallet.user_id == intent.user_id)
        .with_for_update()
        .first()
    )
    if not wallet:
        raise HTTPException(status_code=404, detail="Không tìm thấy ví người dùng!")

    now = datetime.utcnow()
    total_stars = intent.iq_star_amount + intent.bonus_amount
    balance_before = wallet.balance
    wallet.balance = balance_before + total_stars

    clean_note = (note or "").strip()[:255]
    intent.status = "COMPLETED"
    intent.completed_at = now
    intent.confirmed_by = admin_user.id
    intent.reviewed_by = admin_user.id
    intent.reviewed_at = now
    if clean_note:
        intent.review_note = clean_note

    tx = models.WalletTransaction(
        id=generate_unique_tx_id("TX_TOPUP"),
        wallet_user_id=wallet.user_id,
        amount=total_stars,
        type="nạp tiền",
        detail=(
            f"Duyệt nạp thủ công ({intent.cash_amount:,}đ -> "
            f"+{intent.iq_star_amount} Sao IQ + Thưởng {intent.bonus_amount} Sao)"
        ),
        reference_type="topup_intent",
        reference_id=intent.id,
        balance_before=balance_before,
        balance_after=wallet.balance,
    )
    db.add(tx)
    db.add(models.TopupOrderEvent(
        intent_id=intent.id,
        action="APPROVED",
        actor_id=admin_user.id,
        note=clean_note or "Admin duyệt và cộng ví",
        created_at=now,
    ))
    return wallet, total_stars


def _credit_response(wallet: models.Wallet, intent: models.TopupIntent, total_stars: int) -> dict:
    return {
        "success": True,
        "balance": wallet.balance,
        "starsCredited": total_stars,
        "bonusCredited": intent.bonus_amount,
        "message": f"Đã xác nhận nạp thành công +{total_stars:,} Sao IQ vào ví!",
    }


# ---------- 1. Nạp tiền trực tiếp đã được thay bằng luồng duyệt đơn thủ công ----------
@router.post("/api/wallet/topup", dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))])
def topup_wallet(
    body: schemas.TopupIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Chặn nạp trực tiếp để mọi khoản cộng ví đều đi qua đơn nạp thủ công có mã đơn,
    người tạo và nhật ký duyệt của quản trị viên.
    """
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng nạp tiền trực tiếp chỉ dành riêng cho Quản Trị Viên!",
        )
    _require_payments_enabled()
    raise HTTPException(
        status_code=400,
        detail="Nạp trực tiếp đã được thay bằng luồng duyệt đơn nạp thủ công trong CMS.",
    )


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


def _create_topup_order(
    body: schemas.CreateTopupIntentIn,
    idempotency_key: Optional[str],
    current_user: models.User,
    db: Session,
    endpoint: str,
) -> dict:
    """
    Tạo đơn nạp ví thủ công ở trạng thái PENDING kèm mã đơn duy nhất.
    Chỉ phụ huynh (cho ví mình/hồ sơ con) hoặc admin được tạo; trẻ không tự tạo đơn.
    Thông tin ngân hàng/QR chỉ sinh khi đã cấu hình tài khoản nhận tiền chính thức.
    """
    _require_payments_enabled()

    if current_user.role not in ("parent", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Chỉ tài khoản phụ huynh mới có thể tạo yêu cầu nạp ví cho con.",
        )

    if body.amount < 10000:
        raise HTTPException(status_code=400, detail="Số tiền nạp tối thiểu là 10.000đ!")

    target_user_id = body.userId or current_user.id
    if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID:
        raise HTTPException(
            status_code=400,
            detail="Không thể tạo yêu cầu nạp tiền cho tài khoản Kho Bạc Nền Tảng!",
        )

    target = db.get(models.User, target_user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng!")

    if current_user.role == "parent":
        if target.id != current_user.id and target.parent_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Bạn chỉ có thể tạo yêu cầu nạp tiền cho ví của mình hoặc hồ sơ con.",
            )

    bank_cfg = _bank_config()
    if not _is_bank_configured(bank_cfg):
        raise HTTPException(
            status_code=503,
            detail="Chưa cấu hình tài khoản nhận tiền chính thức.",
        )

    idem_rec, cached = idempotency_service.check_and_acquire_idempotency(
        db=db,
        user_id=current_user.id,
        key=idempotency_key,
        endpoint=endpoint,
        payload=body,
    )
    if cached:
        return cached["body"]

    try:
        base_stars, bonus_stars = calculate_topup_stars(body.amount)
        tx_id = generate_unique_tx_id("TOPUP_QR")
        transfer_content = f"IQKID {target.username} {tx_id[-8:]}"
        for _ in range(5):
            exists = (
                db.query(models.TopupIntent.id)
                .filter(models.TopupIntent.payment_reference == transfer_content)
                .first()
            )
            if not exists:
                break
            tx_id = generate_unique_tx_id("TOPUP_QR")
            transfer_content = f"IQKID {target.username} {tx_id[-8:]}"

        now = datetime.utcnow()
        intent = models.TopupIntent(
            id=tx_id,
            user_id=target.id,
            created_by=current_user.id,
            cash_amount=body.amount,
            iq_star_amount=base_stars,
            bonus_amount=bonus_stars,
            status="PENDING",
            payment_reference=transfer_content,
            created_at=now,
        )
        db.add(intent)
        db.flush()
        db.add(models.TopupOrderEvent(
            intent_id=intent.id,
            action="CREATED",
            actor_id=current_user.id,
            note="Tạo đơn nạp ví thủ công",
            created_at=now,
        ))
        db.flush()

        actor_names = {current_user.id: current_user.name}
        response_data = _serialize_intent(
            intent,
            user=target,
            actor_names=actor_names,
            include_payment=True,
            include_events=True,
            events=list(intent.events),
            cfg=bank_cfg,
        )

        if idem_rec:
            idempotency_service.attach_idempotency_response(idem_rec, 200, response_data)

        db.commit()
        return response_data
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


# ---------- 2. Luồng tạo đơn nạp thủ công cho phụ huynh (và alias tương thích) ----------
@router.post("/api/wallet/topup-orders", dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))])
def create_topup_order(
    body: schemas.CreateTopupIntentIn,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    return _create_topup_order(body, idempotency_key, current_user, db, "/api/wallet/topup-orders")


@router.post("/api/wallet/create-topup-intent", dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))])
def create_topup_intent(
    body: schemas.CreateTopupIntentIn,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Alias tương thích của create topup order — cùng luồng thủ công, cùng kiểm soát quyền."""
    return _create_topup_order(body, idempotency_key, current_user, db, "/api/wallet/create-topup-intent")


# ---------- 3. Phụ huynh: tổng quan ví gia đình, danh sách đơn, hủy đơn chờ ----------
@router.get("/api/wallet/overview")
def get_wallet_overview(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    _require_payments_enabled()
    if current_user.role != "parent":
        raise HTTPException(
            status_code=403,
            detail="Tính năng ví gia đình chỉ dành cho tài khoản phụ huynh.",
        )

    family_ids = _family_ids(db, current_user)
    family_users = db.query(models.User).filter(models.User.id.in_(family_ids)).all()
    order_index = {uid: idx for idx, uid in enumerate(family_ids)}
    family_users.sort(key=lambda u: order_index.get(u.id, 999))

    wallets = []
    for u in family_users:
        wallet = db.query(models.Wallet).filter(models.Wallet.user_id == u.id).first()
        transactions = sorted(
            (wallet.transactions if wallet else []),
            key=lambda t: t.created_at,
            reverse=True,
        )[:30]
        wallets.append({
            "user_id": u.id,
            "name": u.name,
            "username": u.username,
            "role": u.role,
            "is_child": u.parent_id == current_user.id,
            "balance": wallet.balance if wallet else 0,
            "transactions": [
                {
                    "id": t.id,
                    "amount": t.amount,
                    "type": t.type,
                    "detail": t.detail,
                    "date": _iso(t.created_at),
                }
                for t in transactions
            ],
        })

    bank_cfg = _bank_config()
    bank_configured = _is_bank_configured(bank_cfg)
    tiers = [
        {
            "amount": amount,
            "stars": base,
            "bonus": bonus,
            "total": base + bonus,
        }
        for amount, (base, bonus) in sorted(TIER_RATES.items())
    ]
    return {
        "payments_enabled": True,
        "bank_configured": bank_configured,
        "bank_missing_message": None if bank_configured else "Chưa cấu hình tài khoản nhận tiền chính thức.",
        "tiers": tiers,
        "wallets": wallets,
    }


@router.get("/api/wallet/topup-orders")
def list_topup_orders_for_parent(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    _require_payments_enabled()
    if current_user.role != "parent":
        raise HTTPException(
            status_code=403,
            detail="Tính năng này chỉ dành cho tài khoản phụ huynh.",
        )

    family_ids = _family_ids(db, current_user)
    intents = (
        db.query(models.TopupIntent)
        .filter(models.TopupIntent.user_id.in_(family_ids))
        .order_by(models.TopupIntent.created_at.desc())
        .limit(100)
        .all()
    )
    user_map = {
        u.id: u
        for u in db.query(models.User).filter(models.User.id.in_(set(i.user_id for i in intents))).all()
    } if intents else {}
    actor_ids: set[str] = set()
    for i in intents:
        actor_ids.add(i.created_by)
        actor_ids.add(i.reviewed_by)
        for ev in i.events:
            actor_ids.add(ev.actor_id)
    actor_names = _resolve_actor_names(db, actor_ids)
    bank_cfg = _bank_config()
    return {
        "bank_configured": _is_bank_configured(bank_cfg),
        "orders": [
            _serialize_intent(
                intent,
                user=user_map.get(intent.user_id),
                actor_names=actor_names,
                include_payment=True,
                include_events=True,
                cfg=bank_cfg,
            )
            for intent in intents
        ],
    }


@router.post("/api/wallet/topup-orders/{tx_id}/cancel")
def cancel_topup_order(
    tx_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    _require_payments_enabled()
    if current_user.role != "parent":
        raise HTTPException(
            status_code=403,
            detail="Chỉ phụ huynh mới có thể hủy đơn nạp ví.",
        )

    intent = _lock_topup_intent(db, tx_id)
    if not intent or intent.user_id not in _family_ids(db, current_user):
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn nạp tiền.")
    if intent.status != "PENDING":
        raise HTTPException(
            status_code=400,
            detail="Chỉ có thể hủy đơn đang chờ duyệt.",
        )

    now = datetime.utcnow()
    intent.status = "CANCELLED"
    intent.reviewed_by = current_user.id
    intent.reviewed_at = now
    intent.review_note = "Phụ huynh đã hủy đơn"
    db.add(models.TopupOrderEvent(
        intent_id=intent.id,
        action="CANCELLED",
        actor_id=current_user.id,
        note=intent.review_note,
        created_at=now,
    ))
    db.flush()

    target = db.get(models.User, intent.user_id)
    actor_names = _resolve_actor_names(db, {intent.created_by, intent.reviewed_by})
    response = _serialize_intent(
        intent,
        user=target,
        actor_names=actor_names,
        include_events=True,
    )
    db.commit()
    return {"success": True, "message": "Đã hủy đơn nạp ví.", "order": response}


# ---------- 4. Admin: danh sách đơn nạp thủ công (lọc/tìm kiếm/phân trang) ----------
@router.get("/api/admin/topups")
def admin_list_topups(
    status: Optional[str] = None,
    search: str = "",
    limit: int = 20,
    offset: int = 0,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    _require_payments_enabled()
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng duyệt nạp tiền chỉ dành cho Quản trị viên.",
        )

    limit = max(1, min(int(limit or 20), 100))
    offset = max(0, int(offset or 0))
    status_filter = (status or "all").strip().upper()
    if status_filter != "ALL" and status_filter not in TOPUP_STATUSES:
        raise HTTPException(status_code=400, detail="Trạng thái lọc không hợp lệ.")

    count_rows = (
        db.query(models.TopupIntent.status, func.count(models.TopupIntent.id))
        .group_by(models.TopupIntent.status)
        .all()
    )
    counts = {s: 0 for s in TOPUP_STATUSES}
    for st, cnt in count_rows:
        counts[st] = cnt
    counts["all"] = sum(counts[s] for s in TOPUP_STATUSES)

    q = db.query(models.TopupIntent, models.User).join(
        models.User, models.TopupIntent.user_id == models.User.id
    )
    if status_filter != "ALL":
        q = q.filter(models.TopupIntent.status == status_filter)
    term = (search or "").strip()
    if term:
        like = f"%{term}%"
        q = q.filter(
            or_(
                models.TopupIntent.id.ilike(like),
                models.TopupIntent.payment_reference.ilike(like),
                models.User.username.ilike(like),
                models.User.name.ilike(like),
            )
        )

    total = q.count()
    rows = (
        q.order_by(models.TopupIntent.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    intent_ids = [intent.id for intent, _ in rows]
    events_map: dict[str, list] = {iid: [] for iid in intent_ids}
    if intent_ids:
        events = (
            db.query(models.TopupOrderEvent)
            .filter(models.TopupOrderEvent.intent_id.in_(intent_ids))
            .order_by(models.TopupOrderEvent.created_at.asc())
            .all()
        )
        for ev in events:
            events_map[ev.intent_id].append(ev)

    actor_ids: set[str] = set()
    for intent, _ in rows:
        actor_ids.add(intent.created_by)
        actor_ids.add(intent.reviewed_by)
        actor_ids.add(intent.confirmed_by)
        for ev in events_map.get(intent.id, []):
            actor_ids.add(ev.actor_id)
    actor_names = _resolve_actor_names(db, actor_ids)

    bank_cfg = _bank_config()
    items = [
        _serialize_intent(
            intent,
            user=user,
            actor_names=actor_names,
            include_payment=False,
            include_events=True,
            events=events_map.get(intent.id, []),
            cfg=bank_cfg,
        )
        for intent, user in rows
    ]
    return {
        "items": items,
        "total": total,
        "limit": limit,
        "offset": offset,
        "counts": counts,
        "statuses": list(TOPUP_STATUSES),
        "bank_configured": _is_bank_configured(bank_cfg),
    }


@router.post("/api/admin/topups/{tx_id}/approve")
def admin_approve_topup(
    tx_id: str,
    body: Optional[schemas.TopupOrderActionIn] = None,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    _require_payments_enabled()
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng duyệt nạp tiền chỉ dành cho Quản trị viên.",
        )

    note = ((body.note if body else None) or "").strip()
    idem_rec, cached = idempotency_service.check_and_acquire_idempotency(
        db=db,
        user_id=current_user.id,
        key=idempotency_key,
        endpoint="/api/admin/topups/approve",
        payload={"tx_id": tx_id, "note": note},
    )
    if cached:
        return cached["body"]

    try:
        intent = _lock_topup_intent(db, tx_id)
        if not intent:
            raise HTTPException(status_code=404, detail="Không tìm thấy đơn nạp tiền.")
        wallet, total_stars = _credit_topup_intent(db, current_user, intent, note or None)
        db.flush()

        target = db.get(models.User, intent.user_id)
        actor_names = _resolve_actor_names(db, {intent.created_by, intent.reviewed_by, current_user.id})
        response_data = _credit_response(wallet, intent, total_stars)
        response_data["order"] = _serialize_intent(
            intent,
            user=target,
            actor_names=actor_names,
            include_events=True,
        )

        if idem_rec:
            idempotency_service.attach_idempotency_response(idem_rec, 200, response_data)

        db.commit()
        db.refresh(wallet)
        response_data["balance"] = wallet.balance
        return response_data
    except HTTPException:
        db.rollback()
        raise


@router.post("/api/admin/topups/{tx_id}/reject")
def admin_reject_topup(
    tx_id: str,
    body: schemas.TopupOrderRejectIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    _require_payments_enabled()
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng duyệt nạp tiền chỉ dành cho Quản trị viên.",
        )

    reason = (body.reason or "").strip()
    if len(reason) < 2:
        raise HTTPException(status_code=400, detail="Vui lòng nhập lý do từ chối đơn nạp tiền.")

    try:
        intent = _lock_topup_intent(db, tx_id)
        if not intent:
            raise HTTPException(status_code=404, detail="Không tìm thấy đơn nạp tiền.")
        if intent.status == "COMPLETED":
            raise HTTPException(
                status_code=400,
                detail="Không thể từ chối đơn đã được duyệt và cộng ví.",
            )
        if intent.status != "PENDING":
            raise HTTPException(
                status_code=400,
                detail=f"Chỉ có thể từ chối đơn đang chờ duyệt (trạng thái hiện tại: {intent.status}).",
            )

        now = datetime.utcnow()
        intent.status = "REJECTED"
        intent.reviewed_by = current_user.id
        intent.reviewed_at = now
        intent.review_note = reason[:255]
        db.add(models.TopupOrderEvent(
            intent_id=intent.id,
            action="REJECTED",
            actor_id=current_user.id,
            note=intent.review_note,
            created_at=now,
        ))
        db.flush()

        target = db.get(models.User, intent.user_id)
        actor_names = _resolve_actor_names(db, {intent.created_by, intent.reviewed_by})
        response = _serialize_intent(
            intent,
            user=target,
            actor_names=actor_names,
            include_events=True,
        )
        db.commit()
        return {"success": True, "message": "Đã từ chối đơn nạp tiền.", "order": response}
    except HTTPException:
        db.rollback()
        raise


# ---------- 5. Xác nhận giao dịch nạp tiền thành công (Admin — tương thích) ----------
@router.post("/api/wallet/confirm-topup")
def confirm_topup(
    body: schemas.ConfirmTopupIn,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Admin xác nhận đơn nạp thủ công (Atomic Wallet Credit theo Trust Boundary của TopupIntent).
    Server hoàn toàn quyết định số tiền cộng và tài khoản đích từ bản ghi TopupIntent,
    ngăn chặn triệt để hành vi Client giả mạo amount / bonus / userId.
    Hỗ trợ Idempotency-Key (T13.5) chống duplicate webhook/admin confirmation.
    """
    _require_payments_enabled()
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
        found = db.get(models.TopupIntent, body.tx_id)
        if not found:
            found = (
                db.query(models.TopupIntent)
                .filter(models.TopupIntent.payment_reference == body.tx_id)
                .first()
            )
        if not found:
            raise HTTPException(
                status_code=404,
                detail="Không tìm thấy yêu cầu nạp tiền (TopupIntent) tương ứng!",
            )

        intent = _lock_topup_intent(db, found.id)
        if not intent:
            raise HTTPException(
                status_code=404,
                detail="Không tìm thấy yêu cầu nạp tiền (TopupIntent) tương ứng!",
            )

        wallet, total_stars = _credit_topup_intent(db, current_user, intent, None)
        response_data = _credit_response(wallet, intent, total_stars)

        if idem_rec:
            idempotency_service.attach_idempotency_response(idem_rec, 200, response_data)

        db.commit()
        db.refresh(wallet)
        response_data["balance"] = wallet.balance
        return response_data
    except HTTPException:
        db.rollback()
        raise


# ---------- 6. Thống kê thu nhập dành cho Tác giả / Giáo viên (Creator Revenue) ----------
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
    _require_payments_enabled()
    target_id = creatorId or current_user.id
    if current_user.id != target_id and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Bạn không có quyền xem thu nhập của tác giả khác!",
        )

    creator = db.get(models.User, target_id)
    if not creator:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin tác giả!")

    wallet = creator.wallet
    available_balance = wallet.balance if wallet else 0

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
