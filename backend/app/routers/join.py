import time
import uuid
import secrets
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..auth_utils import (
    get_current_user_required,
    get_current_user_optional,
    create_access_token,
    create_refresh_token,
    hash_password,
)
from ..sanitizer import sanitize_text

router = APIRouter(tags=["student_join"])


# ==================== 1. PREVIEW CÔNG KHAI (PUBLIC PREVIEW) ====================

@router.get("/api/join/class/{code}", response_model=schemas.JoinClassPreviewOut)
def preview_classroom(
    code: str,
    db: Session = Depends(get_db),
):
    """
    Xem thông tin xem trước của Lớp học trước khi tham gia:
    - Endpoint công khai (không cần login).
    - Bảo mật riêng tư (Student Privacy): Tuyệt đối KHÔNG lộ danh sách bạn học hay điểm số.
    - Chỉ hiển thị: Tên lớp, Tên giáo viên, Khối lớp, và danh sách hoạt động đang mở.
    """
    clean_code = code.strip().upper()
    classroom = (
        db.query(models.Classroom)
        .filter(models.Classroom.class_code == clean_code, models.Classroom.status == "active")
        .first()
    )
    if not classroom:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mã lớp không tồn tại hoặc lớp học đã đóng!",
        )

    teacher_name = classroom.teacher.name if classroom.teacher else "Thầy/Cô giáo"

    # Lấy các hoạt động đang active
    activities = (
        db.query(models.ClassroomActivity)
        .filter(
            models.ClassroomActivity.classroom_id == classroom.id,
            models.ClassroomActivity.status == "active",
        )
        .all()
    )

    act_list = []
    for a in activities:
        act_list.append({
            "id": a.id,
            "title": a.title,
            "activity_code": a.activity_code,
            "source_type": a.source_type,
            "allow_guest": a.allow_guest,
            "max_attempts": a.max_attempts,
            "end_at": a.end_at.isoformat() if a.end_at else None,
        })

    return schemas.JoinClassPreviewOut(
        class_code=classroom.class_code,
        class_name=classroom.name,
        teacher_name=teacher_name,
        grade=classroom.grade,
        description=classroom.description,
        active_activities=act_list,
    )


@router.get("/api/join/activity/{code}", response_model=schemas.JoinActivityPreviewOut)
def preview_activity(
    code: str,
    db: Session = Depends(get_db),
):
    """
    Xem thông tin xem trước của một Hoạt động/Bài tập cụ thể:
    - Endpoint công khai (không cần login).
    """
    clean_code = code.strip().upper()
    act = (
        db.query(models.ClassroomActivity)
        .filter(models.ClassroomActivity.activity_code == clean_code)
        .first()
    )
    if not act:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mã hoạt động không tồn tại hoặc bài học đã kết thúc!",
        )

    classroom = db.get(models.Classroom, act.classroom_id)
    class_name = classroom.name if classroom else "Lớp học"
    teacher_name = act.teacher.name if act.teacher else "Thầy/Cô giáo"

    template_code = None
    game_title = None
    game_thumbnail = None
    exam_id = None
    exam_question_count = None
    exam_duration_minutes = None
    if act.source_type == "game":
        game = db.get(models.Game, act.source_id)
        if game:
            template_code = game.template_code
            game_title = game.title
            game_thumbnail = game.thumbnail
    elif act.source_type == "exam":
        exam = db.get(models.Exam, act.source_id)
        if exam and exam.status != "archived":
            exam_id = exam.id
            exam_question_count = len(exam.questions) or exam.question_count
            exam_duration_minutes = exam.duration_minutes
            template_code = "exam"

    return schemas.JoinActivityPreviewOut(
        activity_code=act.activity_code,
        title=act.title,
        activity_title=act.title,
        description=act.description,
        class_name=class_name,
        teacher_name=teacher_name,
        allow_guest=act.allow_guest,
        max_attempts=act.max_attempts,
        end_at=act.end_at,
        status=act.status,
        source_type=act.source_type,
        source_id=act.source_id,
        template_code=template_code,
        game_title=game_title,
        game_thumbnail=game_thumbnail,
        exam_id=exam_id,
        exam_question_count=exam_question_count,
        exam_duration_minutes=exam_duration_minutes,
    )


# ==================== 2. THAM GIA LỚP VÀ HOẠT ĐỘNG (JOIN EXECUTION) ====================

@router.post("/api/join/class/{code}")
def join_classroom(
    code: str,
    body: schemas.JoinClassIn | None = None,
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Học sinh tham gia lớp học qua Mã lớp (Class Code):
    - Hỗ trợ học sinh đã đăng nhập hoặc tạo nhanh tài khoản Guest 1-click.
    - Tính lũy đẳng (Idempotency): Nếu đã là thành viên thì không tạo duplicate membership.
    """
    clean_code = code.strip().upper()
    classroom = (
        db.query(models.Classroom)
        .filter(models.Classroom.class_code == clean_code, models.Classroom.status == "active")
        .first()
    )
    if not classroom:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mã lớp không tồn tại hoặc lớp học đã bị đóng!",
        )

    auth_payload = {}
    if not current_user:
        raw_name = (body.guest_display_name or body.display_name) if body else None
        if not raw_name:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Vui lòng đăng nhập hoặc nhập tên học sinh để vào lớp!",
            )
        guest_uid = f"u_guest_{int(time.time()*1000)}_{uuid.uuid4().hex[:4]}"
        guest_user = models.User(
            id=guest_uid,
            username=f"guest_{int(time.time()*1000)}_{secrets.token_hex(2)}",
            password_hash=hash_password(secrets.token_urlsafe(16)),
            name=sanitize_text(raw_name),
            role="student",
            is_guest=True,
            xp=0,
            level=1,
            streak=0,
            avatar="avatar_cat",
        )
        db.add(guest_user)
        guest_wallet = models.Wallet(user_id=guest_uid, balance=0)
        db.add(guest_wallet)
        db.flush()
        current_user = guest_user
        auth_payload = {
            "access_token": create_access_token({"sub": guest_user.id, "username": guest_user.username, "role": guest_user.role}),
            "refresh_token": create_refresh_token({"sub": guest_user.id}),
            "user": schemas.UserOut.model_validate(guest_user).model_dump(),
        }

    if current_user and current_user.role == "teacher":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tài khoản Giáo viên không thể tham gia lớp học với vai trò học sinh. Vui lòng sử dụng Không gian Giáo viên để quản lý lớp học!",
        )

    # Kiểm tra xem đã là thành viên chưa (chống duplicate)
    existing_member = (
        db.query(models.ClassroomMember)
        .filter_by(classroom_id=classroom.id, user_id=current_user.id)
        .first()
    )
    if existing_member:
        if existing_member.status in ["removed", "blocked"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn đã bị giáo viên xóa khỏi lớp học này và không thể tham gia lại!",
            )
        return {
            "success": True,
            "message": f'Bạn đã là thành viên của lớp "{classroom.name}"!',
            "classroom_id": classroom.id,
            "class_name": classroom.name,
            "already_joined": True,
            "member_id": existing_member.id,
            **auth_payload,
        }

    display_name = (
        (body.display_name.strip() if body and body.display_name else None)
        or current_user.name
        or "Học sinh"
    )

    member_id = f"cm_{classroom.id}_{current_user.id}"
    new_member = models.ClassroomMember(
        id=member_id,
        classroom_id=classroom.id,
        user_id=current_user.id,
        display_name=display_name,
        joined_at=datetime.utcnow(),
        status="active",
        join_method="code",
    )
    db.add(new_member)
    db.commit()

    return {
        "success": True,
        "message": f'Chúc mừng bạn đã gia nhập lớp "{classroom.name}" thành công! 🎉',
        "classroom_id": classroom.id,
        "class_name": classroom.name,
        "already_joined": False,
        "member_id": member_id,
        **auth_payload,
    }


@router.post("/api/join/activity/{code}")
def join_activity(
    code: str,
    body: schemas.JoinActivityIn | None = None,
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Học sinh vào làm bài tập / hoạt động qua Mã hoạt động (Activity Code):
    1. Kiểm tra trạng thái hoạt động (active, chưa quá hạn end_at).
    2. Hỗ trợ học sinh đăng nhập hoặc tạo nhanh tài khoản Guest 1-click.
    3. Tự động ghi danh vào Lớp học chứa bài tập (nếu chưa phải thành viên).
    4. Ghi danh người tham gia (ActivityParticipant) - tính lũy đẳng.
    5. Tải nội dung màn chơi bất biến từ GameVersion snapshot (làm sạch đáp án).
    """
    clean_code = code.strip().upper()
    act = (
        db.query(models.ClassroomActivity)
        .filter(models.ClassroomActivity.activity_code == clean_code)
        .first()
    )
    if not act:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mã hoạt động không tồn tại!",
        )

    if act.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hoạt động này hiện đã đóng!",
        )

    now = datetime.utcnow()
    if act.end_at and now > act.end_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hoạt động này đã hết hạn nộp bài!",
        )

    auth_payload = {}
    if not current_user:
        raw_name = (body.guest_display_name or body.display_name) if body else None
        if not raw_name:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại!",
            )
        if not act.allow_guest:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Hoạt động này yêu cầu tài khoản chính thức. Vui lòng đăng nhập hoặc hoàn thiện tài khoản!",
            )
        guest_uid = f"u_guest_{int(time.time()*1000)}_{uuid.uuid4().hex[:4]}"
        guest_user = models.User(
            id=guest_uid,
            username=f"guest_{int(time.time()*1000)}_{secrets.token_hex(2)}",
            password_hash=hash_password(secrets.token_urlsafe(16)),
            name=sanitize_text(raw_name),
            role="student",
            is_guest=True,
            xp=0,
            level=1,
            streak=0,
            avatar="avatar_cat",
        )
        db.add(guest_user)
        guest_wallet = models.Wallet(user_id=guest_uid, balance=0)
        db.add(guest_wallet)
        db.flush()
        current_user = guest_user
        auth_payload = {
            "access_token": create_access_token({"sub": guest_user.id, "username": guest_user.username, "role": guest_user.role}),
            "refresh_token": create_refresh_token({"sub": guest_user.id}),
            "user": schemas.UserOut.model_validate(guest_user).model_dump(),
        }
    elif current_user.is_guest and not act.allow_guest:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hoạt động này yêu cầu tài khoản chính thức. Vui lòng đăng nhập hoặc hoàn thiện tài khoản!",
        )

    # 1. Tự động join classroom nếu chưa là thành viên
    classroom = db.get(models.Classroom, act.classroom_id)
    if not classroom:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học của hoạt động này!")

    existing_member = (
        db.query(models.ClassroomMember)
        .filter_by(classroom_id=act.classroom_id, user_id=current_user.id)
        .first()
    )
    if existing_member and existing_member.status in ["removed", "blocked"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn đã bị giáo viên xóa khỏi lớp học này và không thể tham gia bài tập!",
        )
    if not existing_member:
        new_member = models.ClassroomMember(
            id=f"cm_{act.classroom_id}_{current_user.id}",
            classroom_id=act.classroom_id,
            user_id=current_user.id,
            display_name=current_user.name or "Học sinh",
            joined_at=now,
            status="active",
            join_method="activity",
        )
        db.add(new_member)
        db.flush()

    # 2. Khởi tạo hoặc lấy bản ghi ActivityParticipant
    participant = (
        db.query(models.ActivityParticipant)
        .filter_by(activity_id=act.id, user_id=current_user.id)
        .first()
    )
    if not participant:
        participant = models.ActivityParticipant(
            id=f"ap_{act.id}_{current_user.id}",
            activity_id=act.id,
            classroom_id=act.classroom_id,
            user_id=current_user.id,
            display_name=current_user.name or "Học sinh",
            status="joined",
            score=0,
            attempt_count=0,
            first_attempt_at=None,
            last_attempt_at=None,
        )
        db.add(participant)
        db.commit()
    else:
        # Kiểm tra giới hạn số lần thử nếu có max_attempts
        if act.max_attempts > 0 and participant.attempt_count >= act.max_attempts:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bạn đã hết số lần làm bài cho hoạt động này (Tối đa {act.max_attempts} lần)!",
            )

    # 3. Tải nội dung màn chơi / đề ôn thi
    levels = []
    game_title = act.title
    template_code = "quiz"
    exam_id = None
    exam_question_count = None
    exam_duration_minutes = None

    if act.source_type == "exam":
        exam = db.get(models.Exam, act.source_id)
        if not exam or exam.status == "archived":
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Đề ôn thi không tồn tại hoặc đã bị lưu trữ!",
            )
        exam_id = exam.id
        exam_question_count = len(exam.questions) or exam.question_count
        exam_duration_minutes = exam.duration_minutes
        template_code = "exam"
    elif act.source_type == "game":
        game = db.get(models.Game, act.source_id)
        if game:
            game_title = game.title
            template_code = game.template_code

        # Ưu tiên lấy từ GameVersion snapshot cố định
        if act.snapshot_version_id:
            gv = db.get(models.GameVersion, act.snapshot_version_id)
            if gv and gv.levels:
                levels = gv.levels
                template_code = gv.template_code or template_code

        if not levels and game:
            levels = game.levels or []

        # BẮT BUỘC: Làm sạch toàn bộ đáp án đối với học sinh
        levels = schemas.sanitize_game_levels_for_learner(levels)

    return {
        "success": True,
        "activity_id": act.id,
        "activity_code": act.activity_code,
        "title": act.title,
        "classroom_id": act.classroom_id,
        "classroom_name": classroom.name,
        "source_type": act.source_type,
        "source_id": act.source_id,
        "template_code": template_code,
        "levels": levels,
        "exam_id": exam_id,
        "exam_question_count": exam_question_count,
        "exam_duration_minutes": exam_duration_minutes,
        "participant_id": participant.id,
        "attempt_count": participant.attempt_count,
        "max_attempts": act.max_attempts,
        "score": participant.score,
        **auth_payload,
    }


# ==================== 3. HỌC SINH TRA CỨU LỚP & BÀI ĐANG HỌC ====================

@router.get("/api/student/classrooms")
def get_student_classrooms(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Lấy danh sách các lớp học mà học sinh hiện tại đang là thành viên."""
    memberships = (
        db.query(models.ClassroomMember)
        .filter_by(user_id=current_user.id, status="active")
        .order_by(models.ClassroomMember.joined_at.desc())
        .all()
    )

    result = []
    for m in memberships:
        c = m.classroom
        if not c or c.status != "active":
            continue
        teacher_name = c.teacher.name if c.teacher else "Giáo viên"
        active_activities = (
            db.query(models.ClassroomActivity)
            .filter_by(classroom_id=c.id, status="active")
            .count()
        )
        result.append({
            "id": c.id,
            "classroom_id": c.id,
            "name": c.name,
            "class_name": c.name,
            "description": c.description,
            "grade": c.grade,
            "class_code": c.class_code,
            "teacher_name": teacher_name,
            "joined_at": m.joined_at.isoformat() if m.joined_at else None,
            "active_activities_count": active_activities,
        })

    return result


@router.get("/api/student/activities")
def get_student_activities(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Lấy danh sách các bài tập/hoạt động được giao cho học sinh này."""
    # Lấy các lớp mà học sinh tham gia
    class_ids = [
        m.classroom_id
        for m in db.query(models.ClassroomMember.classroom_id)
        .filter_by(user_id=current_user.id, status="active")
        .all()
    ]
    if not class_ids:
        return []

    activities = (
        db.query(models.ClassroomActivity)
        .filter(
            models.ClassroomActivity.classroom_id.in_(class_ids),
            models.ClassroomActivity.status == "active",
        )
        .order_by(models.ClassroomActivity.created_at.desc())
        .all()
    )

    result = []
    exam_cache: dict = {}
    for a in activities:
        p = (
            db.query(models.ActivityParticipant)
            .filter_by(activity_id=a.id, user_id=current_user.id)
            .first()
        )
        c = a.classroom
        item = {
            "activity_id": a.id,
            "activity_code": a.activity_code,
            "title": a.title,
            "description": a.description,
            "source_type": a.source_type,
            "source_id": a.source_id,
            "classroom_id": a.classroom_id,
            "classroom_name": c.name if c else "",
            "teacher_name": a.teacher.name if a.teacher else "",
            "status": a.status,
            "end_at": a.end_at.isoformat() if a.end_at else None,
            "my_status": p.status if p else "not_started",
            "my_score": p.score if p else 0,
            "my_attempt_count": p.attempt_count if p else 0,
            "max_attempts": a.max_attempts,
            "completed_at": p.completed_at.isoformat() if (p and p.completed_at) else None,
            "teacher_feedback": p.teacher_feedback if p else None,
            "teacher_graded_at": p.teacher_graded_at.isoformat() if (p and p.teacher_graded_at) else None,
        }

        if a.source_type == "exam":
            exam = exam_cache.get(a.source_id)
            if exam is None:
                exam = db.get(models.Exam, a.source_id)
                exam_cache[a.source_id] = exam or False
            if exam:
                item["exam_id"] = exam.id
                item["exam_question_count"] = len(exam.questions) or exam.question_count
                item["exam_duration_minutes"] = exam.duration_minutes
            submitted_attempts = (
                db.query(models.ExamAttempt)
                .filter_by(
                    exam_id=a.source_id,
                    activity_id=a.id,
                    user_id=current_user.id,
                    status="submitted",
                )
                .order_by(models.ExamAttempt.submitted_at.desc())
                .all()
            )
            if submitted_attempts:
                scores = [at.score for at in submitted_attempts]
                item["exam_best_score"] = max(scores)
                item["exam_latest_score"] = scores[0]
                item["my_score"] = int(round(max(scores)))

        result.append(item)

    return result


@router.get("/api/join/my-classes")
def get_my_classes_alias(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Alias tương thích cho học sinh lấy danh sách lớp đã tham gia."""
    return get_student_classrooms(current_user, db)


@router.get("/api/join/my-activities")
def get_my_activities_alias(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Alias tương thích cho học sinh lấy danh sách bài tập được giao."""
    return get_student_activities(current_user, db)
