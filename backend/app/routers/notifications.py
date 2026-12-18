import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth_utils import get_current_user_required
from ..database import get_db

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def create_notification(
    db: Session,
    *,
    user_id: str,
    title: str,
    message: str,
    notif_type: str = "system",
    link: str | None = None,
    reference_type: str | None = None,
    reference_id: str | None = None,
) -> models.Notification:
    notif = models.Notification(
        id=f"ntf_{uuid.uuid4().hex[:16]}",
        user_id=user_id,
        type=notif_type,
        title=title,
        message=message,
        link=link,
        reference_type=reference_type,
        reference_id=reference_id,
        is_read=False,
        created_at=datetime.utcnow(),
    )
    db.add(notif)
    return notif


def _notification_dict(n: models.Notification) -> dict:
    return {
        "id": n.id,
        "type": n.type,
        "title": n.title,
        "message": n.message,
        "link": n.link,
        "reference_type": n.reference_type,
        "reference_id": n.reference_id,
        "is_read": bool(n.is_read),
        "created_at": n.created_at.isoformat() if n.created_at else None,
        "read_at": n.read_at.isoformat() if n.read_at else None,
    }


@router.get("")
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    base_q = db.query(models.Notification).filter(models.Notification.user_id == current_user.id)
    unread_count = base_q.filter(models.Notification.is_read == False).count()  # noqa: E712
    rows = (
        base_q.order_by(models.Notification.created_at.desc(), models.Notification.id.desc())
        .limit(limit)
        .all()
    )
    return {
        "unread_count": unread_count,
        "items": [_notification_dict(n) for n in rows],
    }


@router.post("/read-all")
def mark_all_notifications_read(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    now_dt = datetime.utcnow()
    updated = (
        db.query(models.Notification)
        .filter(
            models.Notification.user_id == current_user.id,
            models.Notification.is_read == False,  # noqa: E712
        )
        .update({"is_read": True, "read_at": now_dt}, synchronize_session=False)
    )
    db.commit()
    return {"success": True, "updated": updated, "unread_count": 0}


@router.post("/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(models.Notification)
        .filter(
            models.Notification.id == notification_id,
            models.Notification.user_id == current_user.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông báo.")
    if not notif.is_read:
        notif.is_read = True
        notif.read_at = datetime.utcnow()
        db.commit()
    unread_count = (
        db.query(models.Notification)
        .filter(
            models.Notification.user_id == current_user.id,
            models.Notification.is_read == False,  # noqa: E712
        )
        .count()
    )
    return {"success": True, "notification": _notification_dict(notif), "unread_count": unread_count}
