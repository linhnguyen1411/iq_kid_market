import os
import re
import hmac
import time
import uuid
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .. import models, schemas, config, game_config
from ..database import get_db
from ..rate_limiter import rate_limit
from ..auth_utils import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    get_current_user_required,
    check_rate_limit,
    record_failed_login,
    clear_failed_login,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")
RESET_TOKEN_TTL_MINUTES = 15


def _child_summary(child: models.User) -> dict:
    return {
        "id": child.id,
        "nickname": child.name,
        "grade": child.grade,
        "avatar": child.avatar or "smile_tiger",
        "xp": child.xp or 0,
        "level": child.level or 1,
        "streak": child.streak or 0,
        "leaderboard_opt_in": bool(child.leaderboard_opt_in),
        "leaderboard_nickname": child.leaderboard_nickname,
        "parent_id": child.parent_id,
    }


def _build_auth_response(user: models.User, db: Session) -> dict:
    """Helper: Đóng gói Access Token + Refresh Token + Profile + Ví + Game đã mua + cờ tính năng."""
    token_payload = {"sub": user.id, "username": user.username, "role": user.role}
    access_token = create_access_token(token_payload)
    refresh_token = create_refresh_token(token_payload)

    wallet = user.wallet
    balance = wallet.balance if wallet else 0
    transactions = [
        {
            "id": t.id,
            "amount": t.amount,
            "type": t.type,
            "detail": t.detail,
            "date": t.created_at.isoformat(),
        }
        for t in (wallet.transactions if wallet else [])
    ]
    purchases = [p.game_id for p in user.purchases]

    children = []
    if user.role == "parent":
        kids = (
            db.query(models.User)
            .filter(models.User.parent_id == user.id)
            .order_by(models.User.created_at.asc())
            .all()
        )
        children = [_child_summary(k) for k in kids]

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": schemas.UserOut.model_validate(user).model_dump(),
        "wallet": {"balance": balance, "transactions": transactions},
        "purchases": purchases,
        "children": children,
        "features": {
            "paymentsEnabled": bool(config.PAYMENTS_ENABLED),
            "unlockAll": game_config.beta_unlock_all_enabled(db),
        },
    }


def create_child_profile(
    db: Session,
    parent: models.User,
    nickname: str,
    grade: int | None = 1,
    avatar: str | None = "smile_tiger",
    leaderboard_opt_in: bool = False,
    leaderboard_nickname: str | None = None,
) -> models.User:
    """Tạo hồ sơ con tối giản (biệt danh, không cần email/mật khẩu) thuộc tài khoản phụ huynh."""
    nick = re.sub(r"\s+", " ", (nickname or "").strip())[:30]
    if not nick:
        raise HTTPException(status_code=400, detail="Vui lòng nhập biệt danh cho con (không dùng tên thật).")
    try:
        grade_val = int(grade) if grade is not None else 1
    except (TypeError, ValueError):
        grade_val = 1
    grade_val = min(12, max(1, grade_val))
    child_id = f"u_child_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"
    lb_nick = None
    if leaderboard_opt_in:
        lb_nick = re.sub(r"\s+", " ", (leaderboard_nickname or nick).strip())[:30] or nick
    child = models.User(
        id=child_id,
        username=f"child_{uuid.uuid4().hex[:12]}",
        password_hash=None,
        name=nick,
        role="student",
        grade=grade_val,
        avatar=avatar or "smile_tiger",
        xp=0,
        level=1,
        streak=0,
        is_guest=False,
        parent_id=parent.id,
        consent_accepted_at=parent.consent_accepted_at,
        consent_version=parent.consent_version,
        leaderboard_opt_in=bool(leaderboard_opt_in),
        leaderboard_nickname=lb_nick,
    )
    db.add(child)
    db.flush()
    db.add(models.Wallet(user_id=child.id, balance=0))
    return child


@router.post("/register")
def register(body: schemas.RegisterIn, db: Session = Depends(get_db)):
    role = (body.role or "student").strip().lower()
    if role not in ("parent", "student", "teacher", "creator"):
        # Không cho phép tự đăng ký admin hoặc vai trò lạ: hạ về học sinh
        role = "student"

    # Đồng ý điều khoản & chính sách quyền riêng tư là bắt buộc với mọi tài khoản tự đăng ký
    if body.consent_accepted is not True:
        raise HTTPException(
            status_code=400,
            detail="Bạn cần đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư để tạo tài khoản.",
        )
    # Tài khoản học sinh cần thêm xác nhận riêng của cha/mẹ hoặc người giám hộ hợp pháp
    if role == "student" and body.guardian_consent_accepted is not True:
        raise HTTPException(
            status_code=400,
            detail="Cần xác nhận của cha/mẹ hoặc người giám hộ hợp pháp trước khi tạo tài khoản học sinh.",
        )

    if len(body.password) < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu phải có ít nhất 4 ký tự!")

    email_clean = (body.email or "").strip().lower()
    if role == "parent" and not EMAIL_RE.match(email_clean):
        raise HTTPException(status_code=400, detail="Phụ huynh cần cung cấp địa chỉ email hợp lệ để khôi phục tài khoản.")
    if email_clean and not EMAIL_RE.match(email_clean):
        raise HTTPException(status_code=400, detail="Địa chỉ email không hợp lệ!")

    username_clean = (body.username or "").strip().lower()
    if role == "parent" and not username_clean:
        local = re.sub(r"[^a-z0-9_.]", "", email_clean.split("@")[0]) or "phuhuynh"
        username_clean = f"ph_{local}"
        while db.query(models.User).filter(models.User.username == username_clean).first():
            username_clean = f"ph_{local}_{uuid.uuid4().hex[:4]}"
    if len(username_clean) < 3:
        raise HTTPException(status_code=400, detail="Tên đăng nhập phải có ít nhất 3 ký tự!")

    existing_username = db.query(models.User).filter(models.User.username == username_clean).first()
    if existing_username:
        raise HTTPException(status_code=400, detail="Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác!")
    if email_clean:
        existing_email = (
            db.query(models.User)
            .filter((models.User.email == email_clean) | (models.User.username == email_clean))
            .first()
        )
        if existing_email:
            raise HTTPException(status_code=400, detail="Email này đã được sử dụng cho tài khoản khác!")

    user_id = f"u_{int(time.time() * 1000)}_{uuid.uuid4().hex[:4]}"
    display_name = (body.name or "").strip()
    if not display_name:
        display_name = "Phụ huynh" if role == "parent" else f"Thành viên {username_clean}"
    now_dt = datetime.utcnow()

    new_user = models.User(
        id=user_id,
        username=username_clean,
        password_hash=hash_password(body.password),
        name=display_name,
        role=role,
        grade=body.grade if role == "student" else None,
        avatar=body.avatar or "smile_tiger",
        xp=0,
        level=1,
        streak=0,
        email=email_clean or None,
        phone=(body.phone or "").strip() or None,
        consent_accepted_at=now_dt if body.consent_accepted else None,
        consent_version=config.CONSENT_VERSION,
        guardian_consent_accepted_at=now_dt if (role == "student" and body.guardian_consent_accepted) else None,
        leaderboard_opt_in=False,
        leaderboard_nickname=None,
    )
    db.add(new_user)
    db.flush()

    db.add(models.Wallet(user_id=user_id, balance=0))
    db.flush()

    # Tạo hồ sơ con tối giản ngay khi đăng ký (nếu phụ huynh nhập biệt danh)
    if role == "parent" and (body.child_nickname or "").strip():
        create_child_profile(
            db,
            new_user,
            body.child_nickname,
            grade=body.child_grade or 1,
            avatar=body.child_avatar or "smile_tiger",
        )

    db.commit()
    db.refresh(new_user)

    return _build_auth_response(new_user, db)


@router.post("/login", dependencies=[Depends(rate_limit(max_requests=5, window_seconds=60))])
def login(
    request: Request,
    response: Response,
    body: schemas.LoginIn,
    db: Session = Depends(get_db),
):
    username_clean = body.username.strip().lower()

    # 1. Kiểm tra Rate Limit chống Brute-force theo username
    check_rate_limit(username_clean)

    # 2. Tìm user theo username, email hoặc id
    login_filters = [
        models.User.username == username_clean,
        models.User.id == username_clean,
    ]
    if "@" in username_clean:
        login_filters.append(models.User.email == username_clean)
    user = db.query(models.User).filter(or_(*login_filters)).first()
    if not user:
        record_failed_login(username_clean)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không chính xác!",
        )

    # 3. Kiểm tra mật khẩu (bắt buộc JWT login, không cho bypass tài khoản demo)
    if not user.password_hash or not verify_password(body.password, user.password_hash):
        record_failed_login(username_clean)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không chính xác!",
        )

    # 4. Đăng nhập thành công -> Xóa lịch sử thất bại
    clear_failed_login(username_clean)

    auth_data = _build_auth_response(user, db)

    # 5. Lưu Refresh Token vào HttpOnly Cookie tăng cường bảo mật chống XSS
    is_secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key="iqkids_refresh_token",
        value=auth_data["refresh_token"],
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=7 * 86400,
        path="/api/auth",
    )

    return auth_data


@router.post("/refresh")
def refresh_token(
    request: Request,
    response: Response,
    body: schemas.TokenRefreshIn | None = None,
    db: Session = Depends(get_db),
):
    """Cấp lại cặp Access Token & Refresh Token mới bằng Refresh Token hợp lệ (từ Body hoặc HttpOnly Cookie)."""
    raw_token = None
    if body and body.refresh_token:
        raw_token = body.refresh_token
    else:
        raw_token = request.cookies.get("iqkids_refresh_token")

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Không tìm thấy Refresh Token hợp lệ. Vui lòng đăng nhập lại!",
        )

    payload = decode_refresh_token(raw_token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh Token đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại!",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Token không hợp lệ!")

    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng tương ứng!")

    token_payload = {"sub": user.id, "username": user.username, "role": user.role}
    new_access_token = create_access_token(token_payload)
    new_refresh_token = create_refresh_token(token_payload)

    is_secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key="iqkids_refresh_token",
        value=new_refresh_token,
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=7 * 86400,
        path="/api/auth",
    )

    return {
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer",
    }


@router.post("/logout")
def logout(response: Response):
    """Đăng xuất: Xóa HttpOnly Cookie Refresh Token."""
    response.delete_cookie(key="iqkids_refresh_token", path="/api/auth")
    return {"success": True, "message": "Đăng xuất thành công!"}


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@router.post("/password/forgot", dependencies=[Depends(rate_limit(max_requests=5, window_seconds=60))])
def forgot_password(body: schemas.ForgotPasswordIn, db: Session = Depends(get_db)):
    """
    Yêu cầu đặt lại mật khẩu qua email/username. Luôn trả phản hồi trung tính để tránh
    dò tìm tài khoản. Ở môi trường staging/preview (không phải production) trả kèm mã
    đặt lại một lần để kiểm thử luồng mà không cần dịch vụ gửi email.
    """
    identifier = (body.identifier or "").strip().lower()
    check_rate_limit(f"forgot_{identifier}")
    generic_message = "Nếu tài khoản tồn tại, hướng dẫn đặt lại mật khẩu đã được tạo. Vui lòng kiểm tra email của bạn."

    user = None
    if identifier:
        user = (
            db.query(models.User)
            .filter(
                (models.User.username == identifier)
                | (models.User.email == identifier)
                | (models.User.id == identifier)
            )
            .first()
        )
    if not user or not user.password_hash:
        return {"success": True, "message": generic_message}

    now_dt = datetime.utcnow()
    # Vô hiệu hóa các mã cũ chưa dùng
    db.query(models.PasswordResetToken).filter(
        models.PasswordResetToken.user_id == user.id,
        models.PasswordResetToken.used_at.is_(None),
    ).update({"used_at": now_dt}, synchronize_session=False)

    raw_token = secrets.token_urlsafe(32)
    db.add(models.PasswordResetToken(
        id=f"prt_{uuid.uuid4().hex}",
        user_id=user.id,
        token_hash=_hash_reset_token(raw_token),
        expires_at=now_dt + timedelta(minutes=RESET_TOKEN_TTL_MINUTES),
        created_at=now_dt,
    ))
    db.commit()

    response_data = {"success": True, "message": generic_message}
    if config.APP_ENV != "production":
        response_data["dev_reset_token"] = raw_token
        response_data["expires_in_minutes"] = RESET_TOKEN_TTL_MINUTES
    return response_data


@router.post("/password/reset", dependencies=[Depends(rate_limit(max_requests=10, window_seconds=60))])
def reset_password_with_token(body: schemas.ResetPasswordTokenIn, db: Session = Depends(get_db)):
    """Đặt lại mật khẩu bằng mã dùng một lần (hết hạn sau 15 phút)."""
    if len(body.new_password or "") < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu mới phải có ít nhất 4 ký tự!")
    token_hash = _hash_reset_token((body.token or "").strip())
    record = (
        db.query(models.PasswordResetToken)
        .filter(models.PasswordResetToken.token_hash == token_hash)
        .first()
    )
    now_dt = datetime.utcnow()
    if not record or record.used_at is not None or record.expires_at < now_dt:
        raise HTTPException(status_code=400, detail="Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.")
    user = db.get(models.User, record.user_id)
    if not user:
        raise HTTPException(status_code=400, detail="Không tìm thấy tài khoản tương ứng.")
    user.password_hash = hash_password(body.new_password)
    record.used_at = now_dt
    db.commit()
    return {"success": True, "message": "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay."}


@router.post("/reset-password")
def reset_password_legacy():
    """Endpoint cũ dùng mã PIN tĩnh đã được gỡ bỏ để bảo đảm an toàn."""
    raise HTTPException(
        status_code=410,
        detail="Phương thức đặt lại mật khẩu cũ đã ngừng hỗ trợ. Vui lòng dùng chức năng Quên mật khẩu.",
    )


@router.put("/privacy-settings")
def update_privacy_settings(
    body: schemas.PrivacySettingsIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Bật/tắt hiển thị trên bảng xếp hạng công khai (chỉ dùng biệt danh)."""
    if body.leaderboard_opt_in:
        nick = re.sub(r"\s+", " ", (body.leaderboard_nickname or "").strip())[:30]
        if len(nick) < 2:
            raise HTTPException(
                status_code=400,
                detail="Vui lòng nhập biệt danh (2-30 ký tự, không dùng tên thật) khi bật bảng xếp hạng.",
            )
        current_user.leaderboard_opt_in = True
        current_user.leaderboard_nickname = nick
    else:
        # Tắt ngay lập tức và xóa biệt danh công khai
        current_user.leaderboard_opt_in = False
        current_user.leaderboard_nickname = None
    db.commit()
    db.refresh(current_user)
    return {
        "success": True,
        "leaderboard_opt_in": bool(current_user.leaderboard_opt_in),
        "leaderboard_nickname": current_user.leaderboard_nickname,
        "user": schemas.UserOut.model_validate(current_user).model_dump(),
    }


def _delete_user_and_data(db: Session, user: models.User) -> None:
    """Xóa sạch người dùng và toàn bộ dữ liệu cá nhân liên quan (dùng cho xóa tài khoản)."""
    children = db.query(models.User).filter(models.User.parent_id == user.id).all()
    for child in children:
        _delete_user_and_data(db, child)
    uid = user.id
    for model, col in (
        (models.Attempt, models.Attempt.user_id),
        (models.Purchase, models.Purchase.user_id),
        (models.UserAchievement, models.UserAchievement.user_id),
        (models.UserScratchProgress, models.UserScratchProgress.user_id),
        (models.ScratchProject, models.ScratchProject.user_id),
        (models.CoursePurchase, models.CoursePurchase.user_id),
        (models.ClassroomMember, models.ClassroomMember.user_id),
        (models.ActivityParticipant, models.ActivityParticipant.user_id),
        (models.UserDailyQuest, models.UserDailyQuest.user_id),
        (models.UserDailySpin, models.UserDailySpin.user_id),
        (models.LoginRewardClaim, models.LoginRewardClaim.user_id),
        (models.PasswordResetToken, models.PasswordResetToken.user_id),
        (models.Notification, models.Notification.user_id),
    ):
        db.query(model).filter(col == uid).delete(synchronize_session=False)
    topup_intent_ids = [
        row[0] for row in db.query(models.TopupIntent.id).filter(models.TopupIntent.user_id == uid).all()
    ]
    if topup_intent_ids:
        db.query(models.TopupOrderEvent).filter(
            models.TopupOrderEvent.intent_id.in_(topup_intent_ids)
        ).delete(synchronize_session=False)
    db.query(models.TopupIntent).filter(models.TopupIntent.user_id == uid).delete(synchronize_session=False)
    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == uid).first()
    if wallet:
        db.query(models.WalletTransaction).filter(
            models.WalletTransaction.wallet_user_id == uid
        ).delete(synchronize_session=False)
        db.delete(wallet)
    # Gỡ liên kết dữ liệu tạo bởi tài khoản (giữ nội dung chung nhưng ẩn danh)
    db.query(models.Game).filter(models.Game.creator_id == uid).update(
        {"creator_id": None}, synchronize_session=False
    )
    db.query(models.Question).filter(models.Question.creator_id == uid).update(
        {"creator_id": None}, synchronize_session=False
    )
    db.delete(user)


@router.delete("/account")
def delete_account(
    body: schemas.DeleteAccountIn | None = None,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Xóa tài khoản và toàn bộ dữ liệu học tập liên quan (bao gồm hồ sơ con)."""
    if current_user.role == "admin":
        raise HTTPException(status_code=400, detail="Không thể tự xóa tài khoản quản trị viên.")
    if current_user.password_hash:
        if not body or not body.password or not verify_password(body.password, current_user.password_hash):
            raise HTTPException(status_code=400, detail="Mật khẩu xác nhận không chính xác.")
    user_id = current_user.id
    _delete_user_and_data(db, current_user)
    db.commit()
    return {"success": True, "message": "Tài khoản và toàn bộ dữ liệu liên quan đã được xóa.", "userId": user_id}


@router.get("/me")
def get_current_user_profile(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    return _build_auth_response(current_user, db)


@router.post("/change-password")
def change_password(
    body: schemas.ChangePasswordIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    user = current_user

    if user.password_hash and not verify_password(body.old_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Mật khẩu cũ không chính xác!")

    if len(body.new_password) < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu mới phải có ít nhất 4 ký tự!")

    user.password_hash = hash_password(body.new_password)
    db.commit()

    return {"success": True, "message": "Đổi mật khẩu thành công!"}


@router.put("/profile")
@router.post("/profile")
def update_profile_auth(
    body: schemas.UpdateProfileIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    user = current_user

    if body.name:
        user.name = body.name
    if body.avatar:
        user.avatar = body.avatar
    if body.grade is not None:
        user.grade = int(body.grade)

    db.commit()
    db.refresh(user)
    return {"success": True, "user": schemas.UserOut.model_validate(user).model_dump()}


@router.post("/guest")
def register_guest(
    request: Request,
    response: Response,
    body: schemas.GuestRegisterIn,
    db: Session = Depends(get_db),
):
    """
    Tạo tài khoản Guest 1-click cho học sinh tham gia nhanh qua Class Code/URL:
    - Sinh User ID và Username nội bộ duy nhất.
    - Gán vai trò student, cờ is_guest = True.
    - Cấp Ví Sao IQ (số dư 0), mở khóa game nhập môn g1.
    - Cấp bộ đôi JWT Access Token + Refresh Token (HttpOnly Cookie).
    - Toàn bộ tiến trình học tập, cúp, điểm số đều được lưu trữ vĩnh viễn trên bản ghi này.
    """
    clean_name = (body.display_name or "").strip()
    if not clean_name:
        clean_name = "Học sinh mới"
    if len(clean_name) > 100:
        clean_name = clean_name[:100]

    ts = int(time.time() * 1000)
    entropy = uuid.uuid4().hex[:6]
    user_id = f"u_guest_{ts}_{entropy}"
    guest_username = f"guest_{ts}_{entropy[:4]}"
    temp_password = uuid.uuid4().hex

    new_guest = models.User(
        id=user_id,
        username=guest_username,
        password_hash=hash_password(temp_password),
        name=clean_name,
        role="student",
        grade=1,
        avatar="smile_tiger",
        xp=0,
        level=1,
        streak=1,
        is_guest=True,
        leaderboard_opt_in=False,
    )
    db.add(new_guest)
    db.flush()

    new_wallet = models.Wallet(user_id=user_id, balance=0)
    db.add(new_wallet)

    db.commit()
    db.refresh(new_guest)

    auth_data = _build_auth_response(new_guest, db)

    is_secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key="iqkids_refresh_token",
        value=auth_data["refresh_token"],
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=7 * 86400,
        path="/api/auth",
    )

    return auth_data


@router.post("/complete-account")
def complete_account(
    request: Request,
    response: Response,
    body: schemas.CompleteAccountIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Nâng cấp tài khoản Guest thành Tài khoản Chính thức (Registered User):
    - Đặt username chính thức và mật khẩu cá nhân.
    - Cập nhật is_guest = False.
    - Giữ nguyên 100% user.id, ví xu, cúp, điểm số, và thành viên lớp học. Tuyệt đối không tạo user thứ hai!
    """
    # Nâng cấp tài khoản Guest thành tài khoản chính thức: giữ nguyên tiến trình, không tạo user mới
    clean_username = body.username.strip().lower()
    if len(clean_username) < 3:
        raise HTTPException(status_code=400, detail="Tên đăng nhập phải có ít nhất 3 ký tự!")

    if len(body.password) < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu phải có ít nhất 4 ký tự!")

    # Kiểm tra trùng username với người dùng khác
    existing = (
        db.query(models.User)
        .filter(models.User.username == clean_username, models.User.id != current_user.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác!")

    current_user.username = clean_username
    current_user.password_hash = hash_password(body.password)
    current_user.is_guest = False
    if body.name and body.name.strip():
        current_user.name = body.name.strip()

    db.commit()
    db.refresh(current_user)

    auth_data = _build_auth_response(current_user, db)

    is_secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key="iqkids_refresh_token",
        value=auth_data["refresh_token"],
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=7 * 86400,
        path="/api/auth",
    )

    return {
        **auth_data,
        "message": "Chúc mừng bạn đã hoàn thiện tài khoản thành công! Dữ liệu học tập đã được lưu vĩnh viễn.",
    }
