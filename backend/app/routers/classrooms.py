import time
import uuid
import secrets
from datetime import datetime, timedelta
import io
import csv
from fastapi import APIRouter, Depends, HTTPException, status, Response
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, func, case

from .. import models, schemas
from ..database import get_db
from ..auth_utils import get_current_user_required, require_roles
from ..sanitizer import sanitize_text
from ..default_templates import build_default_level, default_thumbnail

router = APIRouter(prefix="/api/teacher", tags=["teacher_classrooms"])

# Bộ ký tự an toàn loại bỏ các ký tự dễ gây nhầm lẫn: O/0, I/1, L
SAFE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_code(length: int = 6) -> str:
    """Sinh chuỗi ngẫu nhiên từ SAFE_ALPHABET."""
    return "".join(secrets.choice(SAFE_ALPHABET) for _ in range(length))


def generate_unique_class_code(db: Session) -> str:
    """Sinh mã lớp duy nhất (collision check)."""
    for _ in range(20):
        code = _generate_code(6)
        exists = db.query(models.Classroom).filter(models.Classroom.class_code == code).first()
        if not exists:
            return code
    # Fallback nếu collision cao
    return f"{_generate_code(4)}{int(time.time()) % 1000:03d}"


def generate_unique_activity_code(db: Session) -> str:
    """Sinh mã hoạt động duy nhất (collision check)."""
    for _ in range(20):
        code = f"ACT{_generate_code(5)}"
        exists = db.query(models.ClassroomActivity).filter(models.ClassroomActivity.activity_code == code).first()
        if not exists:
            return code
    return f"ACT{int(time.time() * 1000) % 1000000:06d}"


# ==================== 1. QUẢN LÝ LỚP HỌC (CLASSROOMS) ====================

@router.post("/classes", response_model=schemas.ClassroomOut)
def create_classroom(
    body: schemas.ClassroomCreateIn,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Tạo lớp học mới:
    - Bắt buộc vai trò teacher.
    - Tự động sinh mã class_code 6 ký tự an toàn (không O/0, I/1).
    - Kiểm tra cấu hình mở lớp từ platform_settings (nếu có phí thì trừ ví xu của giáo viên).
    """
    clean_name = sanitize_text(body.name)
    if not clean_name:
        raise HTTPException(status_code=400, detail="Tên lớp học không được để trống!")

    clean_desc = sanitize_text(body.description) if body.description else None

    # Kiểm tra cấu hình trả phí mở lớp từ platform_settings
    price_setting = db.query(models.PlatformSetting).filter_by(key="classroom_price_stars").first()
    price_stars = int(price_setting.value) if price_setting and price_setting.value.isdigit() else 0

    if price_stars > 0:
        wallet = (
            db.query(models.Wallet)
            .filter(models.Wallet.user_id == current_user.id)
            .with_for_update()
            .first()
        )
        if not wallet or wallet.balance < price_stars:
            raise HTTPException(
                status_code=400,
                detail=f"Số dư ví ({wallet.balance if wallet else 0} Sao IQ) không đủ để mở lớp học (cần {price_stars} Sao IQ).",
            )
        wallet.balance -= price_stars
        tx = models.WalletTransaction(
            id=f"tx_class_{int(time.time()*1000)}_{uuid.uuid4().hex[:4]}",
            wallet_user_id=wallet.user_id,
            amount=-price_stars,
            type="mở lớp học",
            detail=f'Mở lớp học "{clean_name}"',
            created_at=datetime.utcnow(),
        )
        db.add(tx)

    classroom_id = f"cr_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"
    class_code = generate_unique_class_code(db)

    classroom = models.Classroom(
        id=classroom_id,
        teacher_id=current_user.id,
        name=clean_name,
        description=clean_desc,
        grade=body.grade,
        class_code=class_code,
        status="active",
        created_at=datetime.utcnow(),
    )
    db.add(classroom)
    db.commit()
    db.refresh(classroom)

    return schemas.ClassroomOut(
        id=classroom.id,
        teacher_id=classroom.teacher_id,
        name=classroom.name,
        description=classroom.description,
        grade=classroom.grade,
        class_code=classroom.class_code,
        status=classroom.status,
        created_at=classroom.created_at,
        member_count=0,
        active_activities_count=0,
    )


@router.get("/classes", response_model=list[schemas.ClassroomOut])
def list_my_classrooms(
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Lấy danh sách toàn bộ lớp học do chính giáo viên sở hữu (IDOR isolation).
    Tối ưu truy vấn N+1 bằng aggregation group_by.
    """
    q = db.query(models.Classroom)
    if current_user.role != "admin":
        q = q.filter(models.Classroom.teacher_id == current_user.id)

    classrooms = q.order_by(models.Classroom.created_at.desc()).all()
    if not classrooms:
        return []

    c_ids = [c.id for c in classrooms]
    member_counts = {}
    activity_counts = {}

    for cid, cnt in (
        db.query(models.ClassroomMember.classroom_id, func.count(models.ClassroomMember.id))
        .filter(models.ClassroomMember.classroom_id.in_(c_ids), models.ClassroomMember.status == "active")
        .group_by(models.ClassroomMember.classroom_id)
        .all()
    ):
        member_counts[cid] = cnt

    for cid, cnt in (
        db.query(models.ClassroomActivity.classroom_id, func.count(models.ClassroomActivity.id))
        .filter(models.ClassroomActivity.classroom_id.in_(c_ids), models.ClassroomActivity.status == "active")
        .group_by(models.ClassroomActivity.classroom_id)
        .all()
    ):
        activity_counts[cid] = cnt

    result = []
    for c in classrooms:
        result.append(
            schemas.ClassroomOut(
                id=c.id,
                teacher_id=c.teacher_id,
                name=c.name,
                description=c.description,
                grade=c.grade,
                class_code=c.class_code,
                status=c.status,
                created_at=c.created_at,
                member_count=member_counts.get(c.id, 0),
                active_activities_count=activity_counts.get(c.id, 0),
            )
        )

    return result


@router.get("/classes/{classroom_id}", response_model=schemas.ClassroomDetailOut)
def get_classroom_detail(
    classroom_id: str,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Chi tiết lớp học: thành viên và hoạt động.
    Bảo vệ IDOR: Chỉ chủ lớp hoặc Admin mới xem được danh sách học sinh.
    Tối ưu truy vấn N+1 bằng aggregation group_by.
    """
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập lớp học này!")

    members = (
        db.query(models.ClassroomMember)
        .options(joinedload(models.ClassroomMember.user))
        .filter_by(classroom_id=c.id)
        .order_by(models.ClassroomMember.joined_at.desc())
        .all()
    )

    activities = (
        db.query(models.ClassroomActivity)
        .filter_by(classroom_id=c.id)
        .order_by(models.ClassroomActivity.created_at.desc())
        .all()
    )

    member_outs = [
        schemas.ClassroomMemberOut(
            id=m.id,
            classroom_id=m.classroom_id,
            user_id=m.user_id,
            display_name=m.display_name,
            joined_at=m.joined_at,
            status=m.status,
            join_method=m.join_method,
            username=m.user.username if m.user else None,
            is_guest=m.user.is_guest if m.user else False,
        )
        for m in members
    ]

    a_ids = [a.id for a in activities]
    part_stats = {}
    if a_ids:
        stats = (
            db.query(
                models.ActivityParticipant.activity_id,
                func.count(models.ActivityParticipant.id).label("p_count"),
                func.count(case((models.ActivityParticipant.status == "completed", 1))).label("done_count"),
                func.coalesce(func.avg(models.ActivityParticipant.score), 0.0).label("avg_score"),
            )
            .filter(models.ActivityParticipant.activity_id.in_(a_ids))
            .group_by(models.ActivityParticipant.activity_id)
            .all()
        )
        for row in stats:
            part_stats[row.activity_id] = {
                "p_count": row.p_count,
                "done_count": row.done_count,
                "avg_score": float(row.avg_score),
            }

    activity_outs = []
    for a in activities:
        st = part_stats.get(a.id, {"p_count": 0, "done_count": 0, "avg_score": 0.0})
        activity_outs.append(
            schemas.ClassroomActivityOut(
                id=a.id,
                classroom_id=a.classroom_id,
                teacher_id=a.teacher_id,
                source_type=a.source_type,
                source_id=a.source_id,
                snapshot_version_id=a.snapshot_version_id,
                title=a.title,
                description=a.description,
                status=a.status,
                activity_code=a.activity_code,
                allow_guest=a.allow_guest,
                leaderboard_enabled=a.leaderboard_enabled,
                max_attempts=a.max_attempts,
                start_at=a.start_at,
                end_at=a.end_at,
                created_at=a.created_at,
                participant_count=st["p_count"],
                completed_count=st["done_count"],
                average_score=round(st["avg_score"], 1),
            )
        )

    active_members_count = len([m for m in members if m.status == "active"])
    active_activities_count = len([a for a in activities if a.status == "active"])

    classroom_out = schemas.ClassroomOut(
        id=c.id,
        teacher_id=c.teacher_id,
        name=c.name,
        description=c.description,
        grade=c.grade,
        class_code=c.class_code,
        status=c.status,
        created_at=c.created_at,
        member_count=active_members_count,
        active_activities_count=active_activities_count,
    )

    return schemas.ClassroomDetailOut(
        classroom=classroom_out,
        members=member_outs,
        activities=activity_outs,
    )


@router.patch("/classes/{classroom_id}", response_model=schemas.ClassroomOut)
def update_classroom(
    classroom_id: str,
    body: schemas.ClassroomUpdateIn,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """Cập nhật thông tin lớp học (chỉ chủ lớp hoặc admin)."""
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền sửa lớp học này!")

    if body.name is not None:
        name = sanitize_text(body.name)
        if not name:
            raise HTTPException(status_code=400, detail="Tên lớp học không được để trống!")
        c.name = name

    if body.description is not None:
        c.description = sanitize_text(body.description)

    if body.grade is not None:
        c.grade = int(body.grade)

    if body.status is not None:
        if body.status in ["active", "archived"]:
            c.status = body.status

    db.commit()
    db.refresh(c)

    m_count = db.query(models.ClassroomMember).filter_by(classroom_id=c.id, status="active").count()
    act_count = db.query(models.ClassroomActivity).filter_by(classroom_id=c.id, status="active").count()

    return schemas.ClassroomOut(
        id=c.id,
        teacher_id=c.teacher_id,
        name=c.name,
        description=c.description,
        grade=c.grade,
        class_code=c.class_code,
        status=c.status,
        created_at=c.created_at,
        member_count=m_count,
        active_activities_count=act_count,
    )


@router.delete("/classes/{classroom_id}")
def archive_classroom(
    classroom_id: str,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """Lưu trữ lớp học (soft delete/archive)."""
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền lưu trữ lớp học này!")

    c.status = "archived"
    db.commit()
    return {"success": True, "message": f'Đã lưu trữ lớp học "{c.name}" thành công!'}


@router.post("/classes/{classroom_id}/regenerate-code")
def regenerate_class_code(
    classroom_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """
    Tạo mới mã lớp (Regenerate Class Code):
    - Vô hiệu hóa mã cũ, sinh mã mới collision-safe.
    - Học sinh đã vào lớp vẫn giữ nguyên.
    - IDOR check: Chỉ giáo viên sở hữu lớp hoặc Admin mới được phép.
    """
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if current_user.role != "admin" and c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền quản lý lớp học này!")

    new_code = generate_unique_class_code(db)
    c.class_code = new_code
    db.commit()
    db.refresh(c)

    return {
        "success": True,
        "class_code": new_code,
        "message": "Mã lớp đã được tạo mới thành công!",
    }


@router.delete("/classes/{classroom_id}/members/{user_id}")
def remove_classroom_member(
    classroom_id: str,
    user_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """
    Xóa học sinh khỏi lớp học (Soft removal):
    - status = 'removed'
    - Bảo toàn User, Attempt, ActivityParticipant
    - Ngăn chặn IDOR: Chỉ giáo viên sở hữu lớp mới được xóa.
    - Học sinh không thể tự gọi xóa thành viên khác.
    """
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if current_user.role != "admin" and c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền quản lý lớp học này!")

    member = (
        db.query(models.ClassroomMember)
        .filter_by(classroom_id=classroom_id, user_id=user_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Không tìm thấy học sinh trong lớp học!")

    member.status = "removed"
    db.commit()

    return {
        "success": True,
        "message": f'Đã xóa học sinh "{member.display_name}" khỏi lớp học.',
    }


@router.patch("/classes/{classroom_id}/members/{user_id}", response_model=schemas.ClassroomMemberOut)
def update_classroom_member(
    classroom_id: str,
    user_id: str,
    body: schemas.ClassroomMemberUpdateIn,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """
    Cập nhật tên hiển thị cục bộ của học sinh trong lớp học:
    - Chỉ đổi ClassroomMember.display_name (không sửa global User.name)
    - Đồng bộ display_name trong ActivityParticipant thuộc lớp này.
    - IDOR check: Chỉ giáo viên sở hữu lớp mới được sửa.
    """
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if current_user.role != "admin" and c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền quản lý lớp học này!")

    member = (
        db.query(models.ClassroomMember)
        .options(joinedload(models.ClassroomMember.user))
        .filter_by(classroom_id=classroom_id, user_id=user_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Không tìm thấy học sinh trong lớp học!")

    if body.display_name is not None:
        clean_name = sanitize_text(body.display_name.strip())
        if not clean_name:
            raise HTTPException(status_code=400, detail="Tên hiển thị không được để trống!")
        member.display_name = clean_name

        # Cập nhật tên trong các activity participant của lớp
        participants = (
            db.query(models.ActivityParticipant)
            .filter_by(classroom_id=classroom_id, user_id=user_id)
            .all()
        )
        for p in participants:
            p.display_name = clean_name

    db.commit()
    db.refresh(member)

    return schemas.ClassroomMemberOut(
        id=member.id,
        classroom_id=member.classroom_id,
        user_id=member.user_id,
        display_name=member.display_name,
        joined_at=member.joined_at,
        status=member.status,
        join_method=member.join_method,
        username=member.user.username if member.user else None,
        is_guest=member.user.is_guest if member.user else False,
    )


# ==================== 2. HOẠT ĐỘNG LỚP HỌC (ACTIVITIES) ====================

@router.post("/classes/{classroom_id}/activities", response_model=schemas.ClassroomActivityOut)
def create_classroom_activity(
    classroom_id: str,
    body: schemas.ClassroomActivityCreateIn,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Giao bài cho lớp (Tạo hoạt động mới):
    1. Kiểm tra quyền sở hữu lớp học.
    2. Kiểm tra quyền sử dụng nội dung (game do chính teacher tạo, hoặc game marketplace đã mua, hoặc game seed/public).
    3. KHÓA BẢN CHỤP NỘI DUNG BẤT BIẾN (IMMUTABLE SNAPSHOT):
       - Tìm bản ghi GameVersion published hiện hành.
       - Gắn snapshot_version_id = published_gv.id.
       - Nếu sau này tác giả sửa game, bản chụp của Activity hoàn toàn không thay đổi!
    4. Sinh mã activity_code duy nhất.
    """
    classroom = db.get(models.Classroom, classroom_id)
    if not classroom:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if classroom.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền giao bài vào lớp học này!")

    clean_title = sanitize_text(body.title)
    if not clean_title:
        raise HTTPException(status_code=400, detail="Tiêu đề hoạt động không được để trống!")

    # Chống click đúp (Double-submit Idempotency):
    # Nếu trong 5 giây vừa qua giáo viên đã tạo hoạt động giống hệt cho cùng lớp và cùng nguồn, trả về bản ghi đó
    recent_threshold = datetime.utcnow() - timedelta(seconds=5)
    recent_dup = (
        db.query(models.ClassroomActivity)
        .filter(
            models.ClassroomActivity.classroom_id == classroom.id,
            models.ClassroomActivity.teacher_id == current_user.id,
            models.ClassroomActivity.source_id == body.source_id,
            models.ClassroomActivity.title == clean_title,
            models.ClassroomActivity.created_at >= recent_threshold,
        )
        .first()
    )
    if recent_dup:
        return schemas.ClassroomActivityOut(
            id=recent_dup.id,
            classroom_id=recent_dup.classroom_id,
            teacher_id=recent_dup.teacher_id,
            source_type=recent_dup.source_type,
            source_id=recent_dup.source_id,
            snapshot_version_id=recent_dup.snapshot_version_id,
            title=recent_dup.title,
            description=recent_dup.description,
            status=recent_dup.status,
            activity_code=recent_dup.activity_code,
            allow_guest=recent_dup.allow_guest,
            leaderboard_enabled=recent_dup.leaderboard_enabled,
            max_attempts=recent_dup.max_attempts,
            start_at=recent_dup.start_at,
            end_at=recent_dup.end_at,
            created_at=recent_dup.created_at,
            participant_count=0,
            completed_count=0,
            average_score=0.0,
        )

    if body.source_type == "exam":
        raise HTTPException(
            status_code=400,
            detail="Đề ôn thi cần được giao từ mục Ôn thi để cấu hình thời gian làm bài và theo dõi kết quả!",
        )

    snapshot_version_id = None
    source_type = body.source_type
    source_id = body.source_id

    if body.new_game:
        # Giáo viên soạn bài trực tiếp ngay tại màn hình lớp học
        ng = body.new_game
        game_title = sanitize_text(ng.get("title") or body.title)
        template_code = (ng.get("template_code") or "quiz").strip()
        category = (ng.get("category") or "iq").strip()
        levels = ng.get("levels") or []
        if not levels:
            levels = [build_default_level(template_code)]

        ts = int(time.time() * 1000)
        game_id = f"custom_g_{ts}_{uuid.uuid4().hex[:4]}"
        new_game_obj = models.Game(
            id=game_id,
            title=game_title,
            description=sanitize_text(ng.get("description") or body.description or "Bài tập tự soạn của giáo viên"),
            thumbnail=default_thumbnail(template_code),
            category=category,
            template_code=template_code,
            price=0,
            grade_from=classroom.grade or 1,
            grade_to=classroom.grade or 5,
            creator_id=current_user.id,
            creator_name=current_user.name or "Giáo viên",
            review_status="approved",
            is_published=True,
            current_version_num=1,
            levels=levels,
            created_at=datetime.utcnow(),
        )
        db.add(new_game_obj)
        db.flush()

        # Tạo GameVersion snapshot bất biến cho bài tập này
        gv_id = f"gv_{new_game_obj.id}_v1_{uuid.uuid4().hex[:6]}"
        gv = models.GameVersion(
            id=gv_id,
            game_id=new_game_obj.id,
            version_num=1,
            status="published",
            title=new_game_obj.title,
            description=new_game_obj.description,
            levels=levels,
            template_code=template_code,
            category=category,
            published_at=datetime.utcnow(),
        )
        db.add(gv)
        db.flush()

        source_type = "game"
        source_id = new_game_obj.id
        snapshot_version_id = gv.id
    elif body.source_type == "game":
        if not body.source_id:
            raise HTTPException(status_code=400, detail="Vui lòng chọn trò chơi hoặc soạn bài tập mới!")
        game = db.get(models.Game, body.source_id)
        if not game:
            raise HTTPException(status_code=404, detail="Không tìm thấy trò chơi để giao bài!")

        # Kiểm tra quyền: game của chính mình HOẶC game đã mua HOẶC game seed/public
        is_creator = bool(game.creator_id and game.creator_id == current_user.id)
        is_seed_or_public = bool(game.is_seed or game.is_published)
        is_purchased = (
            db.query(models.Purchase)
            .filter_by(user_id=current_user.id, game_id=game.id)
            .first()
            is not None
        )

        if not (is_creator or is_seed_or_public or is_purchased):
            raise HTTPException(
                status_code=403,
                detail="Bạn chưa sở hữu hoặc không có quyền sử dụng trò chơi này để giao bài!",
            )

        # Lấy bản GameVersion published hiện hành
        published_gv = (
            db.query(models.GameVersion)
            .filter_by(game_id=game.id, status="published")
            .order_by(models.GameVersion.version_num.desc())
            .first()
        )
        if published_gv:
            snapshot_version_id = published_gv.id
        else:
            # Fallback nếu game chưa có GameVersion published:
            # Kiểm tra xem đã có GameVersion nào khác của game này chưa (ví dụ draft / pending_review)
            existing_gv = (
                db.query(models.GameVersion)
                .filter_by(game_id=game.id)
                .order_by(models.GameVersion.version_num.desc())
                .first()
            )
            if existing_gv:
                # Nếu đã có GameVersion draft/pending_review thì xuất bản nó làm snapshot
                existing_gv.status = "published"
                existing_gv.published_at = datetime.utcnow()
                db.flush()
                snapshot_version_id = existing_gv.id
            else:
                gv_id = f"gv_{game.id}_v1_{uuid.uuid4().hex[:6]}"
                new_snapshot = models.GameVersion(
                    id=gv_id,
                    game_id=game.id,
                    version_num=1,
                    status="published",
                    title=game.title,
                    description=game.description,
                    levels=game.levels or [],
                    template_code=game.template_code or "quiz",
                    category=game.category or "iq",
                    published_at=datetime.utcnow(),
                )
                db.add(new_snapshot)
                db.flush()
                snapshot_version_id = new_snapshot.id

    activity_id = f"act_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"
    activity_code = generate_unique_activity_code(db)

    activity = models.ClassroomActivity(
        id=activity_id,
        classroom_id=classroom.id,
        teacher_id=current_user.id,
        source_type=source_type,
        source_id=source_id,
        snapshot_version_id=snapshot_version_id,
        title=clean_title,
        description=sanitize_text(body.description) if body.description else None,
        status="active",
        activity_code=activity_code,
        allow_guest=body.allow_guest,
        leaderboard_enabled=body.leaderboard_enabled,
        max_attempts=max(0, body.max_attempts or 0),
        start_at=body.start_at or datetime.utcnow(),
        end_at=body.end_at,
        created_at=datetime.utcnow(),
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)

    return schemas.ClassroomActivityOut(
        id=activity.id,
        classroom_id=activity.classroom_id,
        teacher_id=activity.teacher_id,
        source_type=activity.source_type,
        source_id=activity.source_id,
        snapshot_version_id=activity.snapshot_version_id,
        title=activity.title,
        description=activity.description,
        status=activity.status,
        activity_code=activity.activity_code,
        allow_guest=activity.allow_guest,
        leaderboard_enabled=activity.leaderboard_enabled,
        max_attempts=activity.max_attempts,
        start_at=activity.start_at,
        end_at=activity.end_at,
        created_at=activity.created_at,
        participant_count=0,
        completed_count=0,
        average_score=0.0,
    )


@router.get("/activities/{activity_id}", response_model=schemas.ClassroomActivityDetailOut)
def get_activity_detail(
    activity_id: str,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Xem kết quả và danh sách học sinh tham gia hoạt động (Teacher analytics).
    Bảo vệ IDOR: Chỉ giáo viên tạo bài hoặc Admin mới được xem.
    """
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xem kết quả hoạt động này!")

    classroom = db.get(models.Classroom, act.classroom_id)
    classroom_name = classroom.name if classroom else "Lớp học"
    teacher_name = act.teacher.name if act.teacher else "Giáo viên"

    participants = (
        db.query(models.ActivityParticipant)
        .options(joinedload(models.ActivityParticipant.user))
        .filter_by(activity_id=act.id)
        .order_by(models.ActivityParticipant.score.desc(), models.ActivityParticipant.attempt_count.asc())
        .all()
    )

    recent_attempts = (
        db.query(models.Attempt.user_id, models.Attempt.score)
        .filter(models.Attempt.activity_id == act.id)
        .order_by(models.Attempt.created_at.desc())
        .all()
    )
    latest_score_map = {}
    for uid, sc in recent_attempts:
        if uid not in latest_score_map:
            latest_score_map[uid] = sc

    participant_outs = []
    for p in participants:
        participant_outs.append(
            schemas.ActivityParticipantOut(
                id=p.id,
                activity_id=p.activity_id,
                classroom_id=p.classroom_id,
                user_id=p.user_id,
                display_name=p.display_name,
                status=p.status,
                score=p.score,
                best_score=p.score,
                latest_score=latest_score_map.get(p.user_id, p.score),
                attempt_count=p.attempt_count,
                first_attempt_at=p.first_attempt_at,
                last_attempt_at=p.last_attempt_at,
                completed_at=p.completed_at,
                is_guest=p.user.is_guest if p.user else False,
            )
        )
    done_count = len([p for p in participants if p.status == "completed"])
    avg_score = (sum(p.score for p in participants) / len(participants)) if participants else 0.0

    # Thông tin xem trước game
    game_preview = None
    if act.source_type == "game":
        game = db.get(models.Game, act.source_id)
        if game:
            game_preview = {
                "id": game.id,
                "title": game.title,
                "template_code": game.template_code,
                "thumbnail": game.thumbnail,
                "total_levels": len(game.levels) if game.levels else 1,
            }

    act_out = schemas.ClassroomActivityOut(
        id=act.id,
        classroom_id=act.classroom_id,
        teacher_id=act.teacher_id,
        source_type=act.source_type,
        source_id=act.source_id,
        snapshot_version_id=act.snapshot_version_id,
        title=act.title,
        description=act.description,
        status=act.status,
        activity_code=act.activity_code,
        allow_guest=act.allow_guest,
        leaderboard_enabled=act.leaderboard_enabled,
        max_attempts=act.max_attempts,
        start_at=act.start_at,
        end_at=act.end_at,
        created_at=act.created_at,
        participant_count=len(participants),
        completed_count=done_count,
        average_score=round(avg_score, 1),
    )

    return schemas.ClassroomActivityDetailOut(
        activity=act_out,
        classroom_name=classroom_name,
        teacher_name=teacher_name,
        participants=participant_outs,
        game_preview=game_preview,
    )


@router.patch("/activities/{activity_id}", response_model=schemas.ClassroomActivityOut)
def update_activity(
    activity_id: str,
    body: schemas.ClassroomActivityUpdateIn,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """Cập nhật thông tin/cấu hình hoạt động."""
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền sửa hoạt động này!")

    if body.title is not None:
        title = sanitize_text(body.title)
        if not title:
            raise HTTPException(status_code=400, detail="Tiêu đề hoạt động không được để trống!")
        act.title = title

    if body.description is not None:
        act.description = sanitize_text(body.description)

    if body.status is not None:
        if body.status in ["draft", "active", "closed", "archived"]:
            act.status = body.status

    if body.allow_guest is not None:
        act.allow_guest = body.allow_guest

    if body.leaderboard_enabled is not None:
        act.leaderboard_enabled = body.leaderboard_enabled

    if body.max_attempts is not None:
        act.max_attempts = max(0, body.max_attempts)

    if body.end_at is not None:
        act.end_at = body.end_at

    db.commit()
    db.refresh(act)

    p_count = db.query(models.ActivityParticipant).filter_by(activity_id=act.id).count()
    done_count = db.query(models.ActivityParticipant).filter_by(activity_id=act.id, status="completed").count()

    return schemas.ClassroomActivityOut(
        id=act.id,
        classroom_id=act.classroom_id,
        teacher_id=act.teacher_id,
        source_type=act.source_type,
        source_id=act.source_id,
        snapshot_version_id=act.snapshot_version_id,
        title=act.title,
        description=act.description,
        status=act.status,
        activity_code=act.activity_code,
        allow_guest=act.allow_guest,
        leaderboard_enabled=act.leaderboard_enabled,
        max_attempts=act.max_attempts,
        start_at=act.start_at,
        end_at=act.end_at,
        created_at=act.created_at,
        participant_count=p_count,
        completed_count=done_count,
        average_score=0.0,
    )


@router.post("/activities/{activity_id}/close")
def close_activity(
    activity_id: str,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """Đóng hoạt động, không cho nộp bài thêm."""
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền đóng hoạt động này!")

    act.status = "closed"
    db.commit()
    return {"success": True, "message": f'Đã đóng hoạt động "{act.title}" thành công!'}


@router.post("/activities/{activity_id}/reopen")
def reopen_activity(
    activity_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Mở lại hoạt động đã đóng hoặc lưu trữ (chuyển sang 'active')."""
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if current_user.role != "admin" and act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền mở lại hoạt động này!")

    act.status = "active"
    db.commit()
    return {"success": True, "status": "active", "message": f'Đã mở lại hoạt động "{act.title}" thành công!'}


@router.post("/activities/{activity_id}/archive")
def archive_activity(
    activity_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Lưu trữ hoạt động (chuyển sang 'archived', chỉ đọc)."""
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if current_user.role != "admin" and act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền lưu trữ hoạt động này!")

    act.status = "archived"
    db.commit()
    return {"success": True, "status": "archived", "message": f'Đã lưu trữ hoạt động "{act.title}" thành công!'}


@router.get("/activities/{activity_id}/progress-matrix", response_model=schemas.ActivityProgressMatrixOut)
def get_activity_progress_matrix(
    activity_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """
    Ma trận tiến độ học tập của hoạt động:
    - Trả về TOÀN BỘ học sinh active trong lớp.
    - Phân loại rõ: NOT_STARTED, IN_PROGRESS, COMPLETED.
    - Điểm cao nhất (best_score) và điểm lần gần nhất (latest_score).
    - Thống kê tổng hợp số lượng và điểm trung bình.
    """
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if current_user.role != "admin" and act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xem ma trận tiến độ hoạt động này!")

    c = db.get(models.Classroom, act.classroom_id)

    # Lấy toàn bộ học sinh active trong lớp
    members = (
        db.query(models.ClassroomMember)
        .options(joinedload(models.ClassroomMember.user))
        .filter_by(classroom_id=act.classroom_id, status="active")
        .order_by(models.ClassroomMember.joined_at.asc())
        .all()
    )

    participants = {
        p.user_id: p
        for p in (
            db.query(models.ActivityParticipant)
            .options(joinedload(models.ActivityParticipant.user))
            .filter_by(activity_id=act.id)
            .all()
        )
    }

    # Lấy điểm lần làm bài gần nhất của từng học sinh cho activity này
    recent_attempts = (
        db.query(models.Attempt.user_id, models.Attempt.score)
        .filter(models.Attempt.activity_id == act.id)
        .order_by(models.Attempt.created_at.desc())
        .all()
    )
    latest_score_map = {}
    for uid, sc in recent_attempts:
        if uid not in latest_score_map:
            latest_score_map[uid] = sc

    items = []
    for m in members:
        p = participants.get(m.user_id)
        u = m.user
        if p:
            if p.status == "completed":
                item_status = "COMPLETED"
            elif p.status == "in_progress" or (p.attempt_count and p.attempt_count > 0):
                item_status = "IN_PROGRESS"
            else:
                item_status = "NOT_STARTED"
            best_score = p.score
            latest_score = latest_score_map.get(m.user_id, p.score)
            attempt_count = p.attempt_count or 0
            first_attempt_at = p.first_attempt_at
            last_attempt_at = p.last_attempt_at
            completed_at = p.completed_at
        else:
            item_status = "NOT_STARTED"
            best_score = None
            latest_score = None
            attempt_count = 0
            first_attempt_at = None
            last_attempt_at = None
            completed_at = None

        items.append(
            schemas.ActivityProgressItemOut(
                user_id=m.user_id,
                display_name=m.display_name,
                username=u.username if u else None,
                is_guest=u.is_guest if u else False,
                status=item_status,
                best_score=best_score,
                latest_score=latest_score,
                attempt_count=attempt_count,
                first_attempt_at=first_attempt_at,
                last_attempt_at=last_attempt_at,
                completed_at=completed_at,
            )
        )

    total_students = len(members)
    completed_count = sum(1 for i in items if i.status == "COMPLETED")
    in_progress_count = sum(1 for i in items if i.status == "IN_PROGRESS")
    not_started_count = sum(1 for i in items if i.status == "NOT_STARTED")
    scores = [i.best_score for i in items if i.best_score is not None]
    avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0

    return schemas.ActivityProgressMatrixOut(
        activity_id=act.id,
        activity_title=act.title,
        classroom_id=act.classroom_id,
        classroom_name=c.name if c else "",
        max_attempts=act.max_attempts,
        total_students=total_students,
        completed_count=completed_count,
        in_progress_count=in_progress_count,
        not_started_count=not_started_count,
        average_score=avg_score,
        items=items,
    )


# ==================== 3. MA TRẬN TIẾN ĐỘ, CHẤM BÀI & THỐNG KÊ LỚP HỌC ====================

@router.get("/classes/{classroom_id}/matrix")
def get_classroom_matrix(
    classroom_id: str,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Ma trận tiến độ học tập và sổ điểm toàn diện của lớp học (Student x Activity Matrix).
    Cung cấp:
    - Bảng 2 chiều: Học sinh x Từng bài tập đã giao (điểm, trạng thái, số lần làm)
    - Chỉ số tổng quan lớp (tỷ lệ hoàn thành, điểm TB, phân loại học lực)
    - Xếp hạng top học sinh chăm chỉ & điểm cao
    """
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập lớp học này!")

    members = (
        db.query(models.ClassroomMember)
        .filter_by(classroom_id=c.id)
        .order_by(models.ClassroomMember.joined_at.asc())
        .all()
    )

    activities = (
        db.query(models.ClassroomActivity)
        .filter_by(classroom_id=c.id)
        .order_by(models.ClassroomActivity.created_at.asc())
        .all()
    )

    participants = (
        db.query(models.ActivityParticipant)
        .filter_by(classroom_id=c.id)
        .all()
    )

    part_map = {(p.user_id, p.activity_id): p for p in participants}

    activity_summaries = []
    for a in activities:
        a_parts = [p for p in participants if p.activity_id == a.id]
        a_completed = [p for p in a_parts if p.status == "completed"]
        a_avg = (sum(p.score for p in a_completed) / len(a_completed)) if a_completed else 0.0
        activity_summaries.append({
            "id": a.id,
            "title": a.title,
            "activity_code": a.activity_code,
            "status": a.status,
            "participant_count": len(a_parts),
            "completed_count": len(a_completed),
            "average_score": round(a_avg, 1),
            "created_at": a.created_at.isoformat() if a.created_at else None,
        })

    student_rows = []
    total_completed_all = 0
    all_scores = []
    distribution = {"excellent": 0, "good": 0, "average": 0, "poor": 0, "not_started": 0}

    for m in members:
        user = db.get(models.User, m.user_id)
        is_guest = bool(user and user.is_guest)
        m_grades = {}
        m_scores = []
        completed_count = 0

        for a in activities:
            p = part_map.get((m.user_id, a.id))
            if p:
                if p.status == "completed":
                    completed_count += 1
                    total_completed_all += 1
                    m_scores.append(p.score)
                    all_scores.append(p.score)
                m_grades[a.id] = {
                    "score": p.score,
                    "status": p.status,
                    "attempt_count": p.attempt_count,
                    "completed_at": p.completed_at.isoformat() if p.completed_at else None,
                    "last_attempt_at": p.last_attempt_at.isoformat() if p.last_attempt_at else None,
                    "teacher_feedback": p.teacher_feedback,
                    "teacher_graded_at": p.teacher_graded_at.isoformat() if p.teacher_graded_at else None,
                }
            else:
                m_grades[a.id] = {
                    "score": 0,
                    "status": "not_started",
                    "attempt_count": 0,
                    "completed_at": None,
                    "last_attempt_at": None,
                    "teacher_feedback": None,
                    "teacher_graded_at": None,
                }

        m_avg = (sum(m_scores) / len(m_scores)) if m_scores else 0.0

        if completed_count == 0:
            distribution["not_started"] += 1
            perf_label = "Chưa làm bài"
        elif m_avg >= 90:
            distribution["excellent"] += 1
            perf_label = "Xuất sắc"
        elif m_avg >= 75:
            distribution["good"] += 1
            perf_label = "Giỏi"
        elif m_avg >= 50:
            distribution["average"] += 1
            perf_label = "Khá"
        else:
            distribution["poor"] += 1
            perf_label = "Cần cố gắng"

        student_rows.append({
            "user_id": m.user_id,
            "member_id": m.id,
            "display_name": m.display_name,
            "username": user.username if user else "",
            "is_guest": is_guest,
            "joined_at": m.joined_at.isoformat() if m.joined_at else None,
            "completed_count": completed_count,
            "total_activities": len(activities),
            "completion_rate": round((completed_count / len(activities) * 100), 1) if activities else 0.0,
            "average_score": round(m_avg, 1),
            "performance_label": perf_label,
            "grades": m_grades,
        })

    student_rows.sort(key=lambda s: (s["average_score"], s["completed_count"]), reverse=True)

    possible_completions = len(members) * len(activities)
    overall_completion_rate = (
        round((total_completed_all / possible_completions * 100), 1) if possible_completions > 0 else 0.0
    )
    overall_avg_score = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0.0

    return {
        "classroom": {
            "id": c.id,
            "name": c.name,
            "grade": c.grade,
            "description": c.description,
            "class_code": c.class_code,
            "status": c.status,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "member_count": len(members),
            "activity_count": len(activities),
        },
        "activities": activity_summaries,
        "students": student_rows,
        "summary": {
            "total_students": len(members),
            "total_activities": len(activities),
            "overall_completion_rate": overall_completion_rate,
            "overall_average_score": overall_avg_score,
            "performance_distribution": distribution,
            "top_students": student_rows[:5] if student_rows else [],
        },
    }


@router.get("/classes/{classroom_id}/export-matrix")
def export_classroom_matrix_csv(
    classroom_id: str,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Xuất sổ điểm và bảng ma trận tiến độ học tập lớp ra file CSV (UTF-8 BOM hỗ trợ Excel tiếng Việt).
    """
    c = db.get(models.Classroom, classroom_id)
    if not c:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")

    if c.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xuất sổ điểm lớp học này!")

    matrix_data = get_classroom_matrix(classroom_id, current_user, db)

    output = io.StringIO()
    # Thêm UTF-8 BOM để Excel hiển thị tiếng Việt có dấu chuẩn 100%
    output.write("\ufeff")

    writer = csv.writer(output)
    writer.writerow([f"SỔ ĐIỂM VÀ TIẾN ĐỘ HỌC TẬP - LỚP: {c.name.upper()} (MÃ: {c.class_code})"])
    writer.writerow([f"Ngày xuất: {datetime.now().strftime('%d/%m/%Y %H:%M')}", f"Khối lớp: {c.grade or 'Tiểu học'}"])
    writer.writerow([])

    # Header hàng cột
    header = ["STT", "Họ và tên học sinh", "Tên đăng nhập", "Loại tài khoản", "Số bài hoàn thành", "Điểm trung bình", "Xếp loại"]
    activities = matrix_data["activities"]
    for a in activities:
        header.append(f"{a['title']} (Mã: {a['activity_code']})")
    writer.writerow(header)

    for idx, s in enumerate(matrix_data["students"], start=1):
        row = [
            idx,
            s["display_name"],
            s["username"],
            "Khách" if s["is_guest"] else "Chính thức",
            f"{s['completed_count']}/{s['total_activities']}",
            s["average_score"],
            s["performance_label"],
        ]
        for a in activities:
            g = s["grades"].get(a["id"])
            if g and g["status"] == "completed":
                row.append(g["score"])
            elif g and g["status"] == "in_progress":
                row.append("Đang làm")
            else:
                row.append("Chưa nộp")
        writer.writerow(row)

    csv_bytes = output.getvalue().encode("utf-8-sig")
    safe_filename = f"SoDiem_{c.class_code}_{datetime.now().strftime('%Y%m%d')}.csv"

    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'},
    )


@router.post("/activities/{activity_id}/grade/{user_id}")
def grade_participant(
    activity_id: str,
    user_id: str,
    body: schemas.TeacherGradeIn,
    current_user: models.User = Depends(require_roles(["teacher"])),
    db: Session = Depends(get_db),
):
    """
    Giáo viên chấm bài / chỉnh sửa điểm số và gửi lời nhận xét cho học sinh.
    """
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động!")

    if act.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền chấm bài cho hoạt động này!")

    p = db.query(models.ActivityParticipant).filter_by(activity_id=act.id, user_id=user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài nộp của học sinh này!")

    if body.score is not None:
        p.score = max(0, min(100, body.score))
        p.status = "completed"

    if body.teacher_feedback is not None:
        p.teacher_feedback = sanitize_text(body.teacher_feedback)

    p.teacher_graded_at = datetime.utcnow()
    db.commit()
    db.refresh(p)

    return {
        "success": True,
        "message": f'Đã cập nhật điểm và lời nhận xét cho học sinh "{p.display_name}" thành công!',
        "participant": schemas.ActivityParticipantOut.model_validate(p),
    }
