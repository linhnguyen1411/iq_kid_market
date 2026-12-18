import re
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth_utils import get_current_user_required
from ..database import get_db
from .auth import (
    _child_summary,
    _build_auth_response,
    _delete_user_and_data,
    create_child_profile,
)

router = APIRouter(prefix="/api/parent", tags=["parent"])


def get_parent_required(
    current_user: models.User = Depends(get_current_user_required),
) -> models.User:
    if current_user.role != "parent":
        raise HTTPException(
            status_code=403,
            detail="Tính năng này chỉ dành cho tài khoản phụ huynh.",
        )
    return current_user


def _get_owned_child(db: Session, parent: models.User, child_id: str) -> models.User:
    child = db.get(models.User, child_id)
    if not child or child.parent_id != parent.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ của con.")
    return child


@router.get("/children")
def list_children(
    parent: models.User = Depends(get_parent_required),
    db: Session = Depends(get_db),
):
    kids = (
        db.query(models.User)
        .filter(models.User.parent_id == parent.id)
        .order_by(models.User.created_at.asc())
        .all()
    )
    return [_child_summary(k) for k in kids]


@router.post("/children")
def add_child(
    body: schemas.ParentChildCreateIn,
    parent: models.User = Depends(get_parent_required),
    db: Session = Depends(get_db),
):
    lb_opt_in = bool(body.leaderboard_opt_in)
    if lb_opt_in:
        nick = re.sub(r"\s+", " ", (body.leaderboard_nickname or "").strip())[:30]
        if len(nick) < 2:
            raise HTTPException(
                status_code=400,
                detail="Vui lòng nhập biệt danh hiển thị (2-30 ký tự) khi bật bảng xếp hạng.",
            )
    child = create_child_profile(
        db,
        parent,
        body.nickname,
        grade=body.grade or 1,
        avatar=body.avatar or "smile_tiger",
        leaderboard_opt_in=lb_opt_in,
        leaderboard_nickname=body.leaderboard_nickname,
    )
    db.commit()
    db.refresh(child)
    return _child_summary(child)


@router.patch("/children/{child_id}")
def update_child(
    child_id: str,
    body: schemas.ParentChildUpdateIn,
    parent: models.User = Depends(get_parent_required),
    db: Session = Depends(get_db),
):
    child = _get_owned_child(db, parent, child_id)

    if body.nickname is not None:
        nick = re.sub(r"\s+", " ", body.nickname.strip())[:30]
        if not nick:
            raise HTTPException(status_code=400, detail="Biệt danh không được để trống.")
        child.name = nick
    if body.grade is not None:
        child.grade = min(12, max(1, int(body.grade)))
    if body.avatar is not None and body.avatar.strip():
        child.avatar = body.avatar.strip()

    if body.leaderboard_opt_in is not None:
        if body.leaderboard_opt_in:
            nick = re.sub(
                r"\s+",
                " ",
                (body.leaderboard_nickname or child.leaderboard_nickname or child.name or "").strip(),
            )[:30]
            if len(nick) < 2:
                raise HTTPException(
                    status_code=400,
                    detail="Vui lòng nhập biệt danh hiển thị (2-30 ký tự) khi bật bảng xếp hạng.",
                )
            child.leaderboard_opt_in = True
            child.leaderboard_nickname = nick
        else:
            # Tắt hiển thị ngay lập tức và xóa biệt danh công khai
            child.leaderboard_opt_in = False
            child.leaderboard_nickname = None
    elif body.leaderboard_nickname is not None and child.leaderboard_opt_in:
        nick = re.sub(r"\s+", " ", body.leaderboard_nickname.strip())[:30]
        if len(nick) < 2:
            raise HTTPException(status_code=400, detail="Biệt danh cần từ 2-30 ký tự.")
        child.leaderboard_nickname = nick

    db.commit()
    db.refresh(child)
    return _child_summary(child)


@router.delete("/children/{child_id}")
def delete_child(
    child_id: str,
    parent: models.User = Depends(get_parent_required),
    db: Session = Depends(get_db),
):
    child = _get_owned_child(db, parent, child_id)
    _delete_user_and_data(db, child)
    db.commit()
    return {"success": True, "message": "Đã xóa hồ sơ và toàn bộ dữ liệu học tập của con."}


@router.post("/children/{child_id}/enter")
def enter_child(
    child_id: str,
    parent: models.User = Depends(get_parent_required),
    db: Session = Depends(get_db),
):
    """Phụ huynh chuyển sang chơi/học dưới hồ sơ con (cấp token cho hồ sơ con)."""
    child = _get_owned_child(db, parent, child_id)
    data = _build_auth_response(child, db)
    data["entered_child"] = _child_summary(child)
    return data
