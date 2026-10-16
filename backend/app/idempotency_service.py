"""
Idempotency Service for IQ Kid Market (Phase T13.5).
Provides replay protection and duplicate mutation prevention for financial operations.
"""
import json
import hashlib
from datetime import datetime, timedelta
from typing import Any, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException
from . import models

IDEMPOTENCY_TTL_HOURS = 24


def compute_request_hash(payload: Any) -> str:
    """
    Tạo mã băm SHA-256 duy nhất từ payload yêu cầu.
    Chuẩn hóa JSON với sort_keys=True và loại bỏ khoảng trắng dư thừa.
    """
    if payload is None:
        raw_str = ""
    elif isinstance(payload, str):
        raw_str = payload
    elif isinstance(payload, dict):
        raw_str = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    elif hasattr(payload, "model_dump"):
        raw_str = json.dumps(payload.model_dump(), sort_keys=True, separators=(",", ":"))
    elif hasattr(payload, "dict"):
        raw_str = json.dumps(payload.dict(), sort_keys=True, separators=(",", ":"))
    else:
        raw_str = str(payload)

    return hashlib.sha256(raw_str.encode("utf-8")).hexdigest()


def check_and_acquire_idempotency(
    db: Session,
    user_id: str,
    key: Optional[str],
    endpoint: str,
    payload: Any,
) -> Tuple[Optional[models.IdempotencyKey], Optional[dict]]:
    """
    Kiểm tra và chiếm quyền xử lý Idempotency-Key:
    - Nếu key là None: Bỏ qua kiểm tra (backward compatibility, không bật replay cache).
    - Nếu key đã hoàn thành: Trả về (record, cached_response).
    - Nếu key payload bị thay đổi: Ném lỗi 422 Unprocessable Entity.
    - Nếu key đang được xử lý dở dang (in-flight): Ném lỗi 409 Conflict.
    - Nếu key mới: Thêm bản ghi in-flight vào session DB và trả về (record, None).
    """
    if not key or not key.strip():
        return None, None

    clean_key = key.strip()
    request_hash = compute_request_hash(payload)
    now = datetime.utcnow()
    record_id = f"{user_id}:{clean_key}"

    existing = (
        db.query(models.IdempotencyKey)
        .filter(models.IdempotencyKey.user_id == user_id, models.IdempotencyKey.key == clean_key)
        .with_for_update()
        .first()
    )

    if existing:
        # Kiểm tra hạn sử dụng (TTL 24h)
        if existing.expires_at and existing.expires_at < now:
            # Hết hạn -> cho phép ghi đè chu kỳ mới
            existing.endpoint = endpoint
            existing.request_hash = request_hash
            existing.response_code = None
            existing.response_body = {}
            existing.created_at = now
            existing.expires_at = now + timedelta(hours=IDEMPOTENCY_TTL_HOURS)
            db.flush()
            return existing, None

        # Kiểm tra payload khớp
        if existing.request_hash != request_hash:
            raise HTTPException(
                status_code=422,
                detail="Khóa Idempotency-Key không khớp với nội dung yêu cầu đã gửi trước đó!",
            )

        # Đã hoàn thành trước đó -> Replay cached response
        if existing.response_code is not None:
            return existing, {
                "status_code": existing.response_code,
                "body": existing.response_body,
            }

        # Đang in-flight xử lý
        raise HTTPException(
            status_code=409,
            detail="Giao dịch với Idempotency-Key này đang được xử lý, vui lòng chờ trong giây lát!",
        )

    # Key hoàn toàn mới -> Tạo bản ghi in-flight
    new_record = models.IdempotencyKey(
        id=record_id,
        user_id=user_id,
        key=clean_key,
        endpoint=endpoint,
        request_hash=request_hash,
        response_code=None,
        response_body={},
        created_at=now,
        expires_at=now + timedelta(hours=IDEMPOTENCY_TTL_HOURS),
    )
    db.add(new_record)
    try:
        db.flush()
    except IntegrityError:
        # Bị trùng khóa từ 1 concurrent request khác cùng lúc
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Giao dịch với Idempotency-Key này đang được xử lý đồng thời, vui lòng thử lại!",
        )

    return new_record, None


def attach_idempotency_response(
    record: Optional[models.IdempotencyKey],
    status_code: int,
    response_body: Any,
) -> None:
    """
    Gắn kết quả giao dịch thành công vào bản ghi IdempotencyKey trước khi commit.
    """
    if not record:
        return

    record.response_code = status_code
    if hasattr(response_body, "model_dump"):
        record.response_body = response_body.model_dump()
    elif isinstance(response_body, dict):
        record.response_body = response_body
    else:
        record.response_body = {"data": response_body}
