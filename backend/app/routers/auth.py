import os
import hmac
import time
import uuid
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from sqlalchemy.orm import Session

from .. import models, schemas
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


def _build_auth_response(user: models.User, db: Session) -> dict:
    """Helper: Đóng gói Access Token + Refresh Token + Profile + Ví + Game đã mua."""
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

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": schemas.UserOut.model_validate(user).model_dump(),
        "wallet": {"balance": balance, "transactions": transactions},
        "purchases": purchases,
    }


@router.post("/register")
def register(body: schemas.RegisterIn, db: Session = Depends(get_db)):
    # 1. Kiểm tra username hợp lệ
    username_clean = body.username.strip().lower()
    if len(username_clean) < 3:
        raise HTTPException(status_code=400, detail="Tên đăng nhập phải có ít nhất 3 ký tự!")

    if len(body.password) < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu phải có ít nhất 4 ký tự!")

    # 2. Kiểm tra trùng username
    existing_user = db.query(models.User).filter(models.User.username == username_clean).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác!")

    # 3. Tạo User ID mới
    user_id = f"u_{int(time.time() * 1000)}_{uuid.uuid4().hex[:4]}"

    # Phân bổ quà tặng khởi đầu theo vai trò
    # Phân bổ quà tặng khởi đầu theo vai trò (không còn role phụ huynh)
    if (body.role or "").strip().lower() == "parent":
        raise HTTPException(
            status_code=400,
            detail="Vai trò phụ huynh đã ngừng hỗ trợ. Vui lòng đăng ký tài khoản học sinh (có ví xu).",
        )
    role = body.role if body.role in ["student", "teacher", "creator"] else "student"
    initial_balance = 0
    initial_xp = 100 if role == "student" else 0

    new_user = models.User(
        id=user_id,
        username=username_clean,
        password_hash=hash_password(body.password),
        name=body.name.strip() or f"Thành viên {username_clean}",
        role=role,
        grade=body.grade if role == "student" else None,
        avatar=body.avatar or "smile_tiger",
        xp=initial_xp,
        level=1,
        streak=1 if role == "student" else 0,
    )
    db.add(new_user)
    db.flush()

    # 4. Khởi tạo Ví tiền với số dư 0 Token
    new_wallet = models.Wallet(user_id=user_id, balance=initial_balance)
    db.add(new_wallet)
    db.flush()

    # 5. Mặc định mở khóa game nhập môn g1 cho học sinh
    if role == "student":
        db.add(models.Purchase(user_id=user_id, game_id="g1", purchased_price=0))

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

    # 2. Tìm user theo username hoặc id
    user = (
        db.query(models.User)
        .filter((models.User.username == username_clean) | (models.User.id == username_clean))
        .first()
    )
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


@router.post("/reset-password", dependencies=[Depends(rate_limit(max_requests=5, window_seconds=60))])
def reset_password(body: schemas.ResetPasswordIn, db: Session = Depends(get_db)):
    """Đặt lại mật khẩu cho tài khoản thông qua Mã PIN bảo vệ phụ huynh an toàn."""
    username_clean = body.username.strip().lower()
    check_rate_limit(f"reset_{username_clean}")

    env = os.getenv("ENV", os.getenv("ENVIRONMENT", "development")).lower()
    parent_pin_env = os.getenv("PARENT_RESET_PIN")

    if env in ("production", "prod"):
        if not parent_pin_env or len(parent_pin_env) < 6:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tính năng đặt lại mật khẩu qua PIN tĩnh không khả dụng trên môi trường Production.",
            )
        valid_pin = parent_pin_env
    else:
        valid_pin = parent_pin_env or "1234"

    user = (
        db.query(models.User)
        .filter((models.User.username == username_clean) | (models.User.id == username_clean))
        .first()
    )

    # Chống User Enumeration & timing attack: so sánh hmac
    pin_matches = hmac.compare_digest(str(body.parent_pin or ""), valid_pin)
    if not user or not pin_matches:
        record_failed_login(f"reset_{username_clean}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thông tin xác thực hoặc tài khoản không hợp lệ.",
        )

    if len(body.new_password) < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu mới phải có ít nhất 4 ký tự!")

    user.password_hash = hash_password(body.new_password)
    clear_failed_login(f"reset_{username_clean}")
    db.commit()

    return {"success": True, "message": "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay."}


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
        xp=100,
        level=1,
        streak=1,
        is_guest=True,
    )
    db.add(new_guest)
    db.flush()

    new_wallet = models.Wallet(user_id=user_id, balance=0)
    db.add(new_wallet)
    db.add(models.Purchase(user_id=user_id, game_id="g1", purchased_price=0))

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
