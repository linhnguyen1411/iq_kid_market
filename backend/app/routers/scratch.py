import json
import time
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from .. import models, schemas, game_config
from ..database import get_db
from ..auth_utils import require_roles, get_current_user_required, get_current_user_optional
from ..daily_quests import update_quest_progress, XP_PER_LEVEL
from ..exercise_evaluator import evaluate_exercise
from ..star_rewards import award_star_bonus
from ..stage_schema import (
    ENGINE_STAGE,
    LESSON_STATUSES,
    parse_hints,
    parse_json_text,
    validate_stage_config,
    validate_stage_lesson_meta,
)
from ..stage_evaluator import evaluate_stage_submission

router = APIRouter(tags=["scratch"])


def _is_content_staff(user) -> bool:
    return bool(user and user.role in ["admin", "teacher", "creator"])


def _lesson_status(lesson) -> str:
    return getattr(lesson, "status", None) or "published"


def _serialize_lesson(
    lesson,
    *,
    is_staff: bool,
    include_stage_config: bool = False,
    is_completed: bool = False,
    stars: int = 0,
    is_locked: bool = False,
    lock_reason: str | None = None,
) -> dict:
    engine_type = getattr(lesson, "engine_type", None) or "algorithm_maze"
    goal = getattr(lesson, "goal", None)
    description = lesson.content or (goal if engine_type == ENGINE_STAGE else "") or ""
    payload = {
        "id": lesson.id,
        "course_id": lesson.course_id,
        "lesson_num": lesson.lesson_num,
        "title": lesson.title,
        "content": lesson.content,
        "description": description,
        "start_scene_json": lesson.start_scene_json,
        "xp_reward": lesson.xp_reward,
        "engine_type": engine_type,
        "lesson_code": getattr(lesson, "lesson_code", None),
        "status": _lesson_status(lesson),
        "grade_level": getattr(lesson, "grade_level", None),
        "goal": goal,
        "hints": parse_hints(getattr(lesson, "hints_json", None)),
        "completed": is_completed,
        "stars": stars,
        "isLocked": is_locked,
        "lockReason": lock_reason,
    }
    if is_staff:
        payload["target_block_sequence"] = lesson.target_block_sequence
    if include_stage_config and engine_type == ENGINE_STAGE:
        parsed = parse_json_text(getattr(lesson, "stage_config_json", None), {})
        payload["stage_config"] = parsed if isinstance(parsed, dict) else {}
    return payload


def _resolve_hints(body, existing_hints: list[str]) -> tuple[list[str] | None, list[dict]]:
    errors: list[dict] = []
    if getattr(body, "hints", None) is not None:
        if not isinstance(body.hints, list) or any(not isinstance(h, str) for h in body.hints):
            errors.append({"field": "hints", "message": "Gợi ý phải là danh sách chuỗi văn bản"})
            return None, errors
        return body.hints, errors
    if getattr(body, "hints_json", None) is not None:
        try:
            parsed = json.loads(body.hints_json) if str(body.hints_json).strip() else []
        except Exception as exc:
            errors.append({"field": "hints", "message": f"JSON gợi ý không hợp lệ: {exc}"})
            return None, errors
        if not isinstance(parsed, list) or any(not isinstance(h, str) for h in parsed):
            errors.append({"field": "hints", "message": "Gợi ý phải là danh sách chuỗi văn bản"})
            return None, errors
        return parsed, errors
    return existing_hints, errors


def _resolve_stage_config(body, existing_config: dict | None) -> tuple[dict | None, list[dict]]:
    errors: list[dict] = []
    if getattr(body, "stage_config", None) is not None:
        if not isinstance(body.stage_config, dict):
            errors.append({"field": "stage_config", "message": "Cấu hình sân khấu phải là đối tượng JSON"})
            return None, errors
        return body.stage_config, errors
    if getattr(body, "stage_config_json", None) is not None:
        raw = body.stage_config_json
        try:
            parsed = json.loads(raw) if str(raw).strip() else None
        except Exception as exc:
            errors.append({"field": "stage_config", "message": f"JSON cấu hình không hợp lệ: {exc}"})
            return None, errors
        if not isinstance(parsed, dict):
            errors.append({"field": "stage_config", "message": "Cấu hình sân khấu phải là đối tượng JSON"})
            return None, errors
        return parsed, errors
    if existing_config is not None:
        return existing_config, errors
    errors.append({"field": "stage_config", "message": "Thiếu cấu hình sân khấu cho bài học"})
    return None, errors


def _validate_stage_lesson_payload(
    db: Session,
    *,
    title: str | None,
    goal: str | None,
    hints: list[str],
    status: str,
    config: dict | None,
    course: models.ScratchCourse,
    lesson_num: int,
    exclude_lesson_id: int | None = None,
) -> tuple[list[dict], list[dict]]:
    meta_errors = validate_stage_lesson_meta(
        title=title,
        goal=goal,
        hints=hints,
        status=status,
        for_publish=(status == "published"),
    )
    warnings: list[dict] = []
    if not isinstance(lesson_num, int) or lesson_num < 1:
        meta_errors.append({"field": "lesson_num", "message": "Thứ tự bài học phải là số nguyên dương"})
    else:
        conflict_q = db.query(models.ScratchLesson).filter_by(course_id=course.id, lesson_num=lesson_num)
        if exclude_lesson_id is not None:
            conflict_q = conflict_q.filter(models.ScratchLesson.id != exclude_lesson_id)
        if conflict_q.first() is not None:
            meta_errors.append(
                {"field": "lesson_num", "message": f"Bài số {lesson_num} đã tồn tại trong khóa học này"}
            )
    if config is None:
        meta_errors.append({"field": "stage_config", "message": "Thiếu cấu hình sân khấu cho bài học"})
        return meta_errors, warnings
    result = validate_stage_config(config, for_publish=(status == "published"))
    meta_errors.extend(result["errors"])
    warnings.extend(result["warnings"])
    return meta_errors, warnings


# Danh mục các huy hiệu Scratch chuyên biệt (Phase 8)
SCRATCH_ACHIEVEMENT_DEFINITIONS = [
    {
        "id": "scratch_first_code",
        "title": "Bước Chân Đầu Tiên",
        "description": "Hoàn thành bài học Scratch Studio đầu tiên",
        "badge_code": "scratch_first_code",
        "xp_bonus": 100,
        "icon": "🐣",
    },
    {
        "id": "scratch_loop_wizard",
        "title": "Phù Thủy Vòng Lặp",
        "description": "Chinh phục bài học vòng lặp và tối ưu hóa khối lệnh Scratch",
        "badge_code": "scratch_loop_wizard",
        "xp_bonus": 150,
        "icon": "🔄",
    },
    {
        "id": "scratch_creator",
        "title": "Nhà Sáng Tạo Trẻ",
        "description": "Tạo và lưu ít nhất một dự án sáng tạo mới trong Scratch Studio",
        "badge_code": "scratch_creator",
        "xp_bonus": 120,
        "icon": "🎨",
    },
    {
        "id": "scratch_master",
        "title": "Bậc Thầy Scratch",
        "description": "Chinh phục toàn bộ 11 cấp độ trong lộ trình Scratch Studio",
        "badge_code": "scratch_master",
        "xp_bonus": 300,
        "icon": "👑",
    },
]


def check_and_unlock_scratch_achievements(db: Session, user: models.User) -> list[dict]:
    """Kiểm tra và tự động mở khóa các huy hiệu Scratch cho học sinh."""
    existing_unlocked_ids = {
        ua.achievement_id
        for ua in db.query(models.UserAchievement).filter_by(user_id=user.id).all()
    }

    completed_progresses = (
        db.query(models.UserScratchProgress)
        .filter_by(user_id=user.id, completed=True)
        .all()
    )
    total_completed = len(completed_progresses)

    sc4_completed = {
        p.lesson_num
        for p in completed_progresses
        if p.course_id == "sc4"
    }

    project_count = (
        db.query(models.ScratchProject)
        .filter_by(user_id=user.id)
        .count()
    )

    new_unlocked = []
    for defn in SCRATCH_ACHIEVEMENT_DEFINITIONS:
        ach_id = defn["id"]
        if ach_id in existing_unlocked_ids:
            continue

        should_unlock = False
        if ach_id == "scratch_first_code":
            should_unlock = len(sc4_completed) >= 1
        elif ach_id == "scratch_loop_wizard":
            should_unlock = 4 in sc4_completed
        elif ach_id == "scratch_creator":
            should_unlock = project_count >= 1
        elif ach_id == "scratch_master":
            should_unlock = len(sc4_completed) >= 11

        if should_unlock:
            ach = db.get(models.Achievement, ach_id)
            if not ach:
                ach = models.Achievement(**defn)
                db.add(ach)
                db.flush()

            ua = models.UserAchievement(
                id=f"ua_{uuid.uuid4().hex}",
                user_id=user.id,
                achievement_id=ach_id,
                unlocked_at=datetime.utcnow(),
            )
            db.add(ua)
            bonus = int(defn["xp_bonus"])
            user.xp = (user.xp or 0) + bonus
            user.level = ((user.xp or 0) // XP_PER_LEVEL) + 1
            new_unlocked.append({
                "id": ach_id,
                "title": defn["title"],
                "badge_code": defn["badge_code"],
                "icon": defn["icon"],
                "xp_bonus": bonus,
                "description": defn["description"],
            })

    if new_unlocked:
        db.commit()
        db.refresh(user)

    return new_unlocked


# ---------- 1. Danh sách tất cả các khóa học Scratch & Tiến độ học sinh ----------
@router.get("/api/scratch/courses")
def get_scratch_courses(
    userId: str | None = None,
    course_type: str | None = Query(None, alias="type"),
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Lấy danh sách khóa học Scratch.
    Nếu có truyền userId hoặc có Token đăng nhập: Tự động tính toán trạng thái
    (Hoàn thành / Đang học / Đang bị khóa) và số sao đạt được cho từng bài học.
    """
    is_admin = bool(current_user and current_user.role == "admin")
    is_admin_or_teacher = bool(current_user and current_user.role in ["admin", "teacher"])
    is_staff = _is_content_staff(current_user)
    target_user_id = userId if (is_admin and userId) else (current_user.id if current_user else None)
    query = db.query(models.ScratchCourse)
    if course_type:
        query = query.filter(models.ScratchCourse.course_type == course_type)
    courses = query.order_by(models.ScratchCourse.id).all()

    # Lấy toàn bộ tiến độ và danh sách khóa học user đã mua
    user_progress_map = {}
    purchased_course_ids = set()
    if target_user_id:
        progresses = db.query(models.UserScratchProgress).filter_by(user_id=target_user_id).all()
        for p in progresses:
            user_progress_map[(p.course_id, p.lesson_num)] = p
        
        course_purchases = db.query(models.CoursePurchase).filter_by(user_id=target_user_id).all()
        purchased_course_ids = {cp.course_id for cp in course_purchases}

    result = []
    for c in courses:
        visible_lessons = [
            l for l in sorted(c.lessons, key=lambda x: x.lesson_num)
            if is_staff or _lesson_status(l) == "published"
        ]
        if not visible_lessons and not is_staff:
            continue
        lessons_data = []
        previous_lesson_completed = True  # Bài 1 luôn mở khóa mặc định
        is_course_free = (c.price or 0) <= 0
        # Giai đoạn học miễn phí / beta unlock-all: mọi khóa học đều mở, không khóa theo mua khóa
        all_unlocked = game_config.all_content_unlocked(db)
        is_course_purchased = (
            all_unlocked
            or is_admin_or_teacher
            or is_course_free
            or (c.id in purchased_course_ids)
        )

        for l in visible_lessons:
            p = user_progress_map.get((c.id, l.lesson_num))
            is_completed = p.completed if p else False
            stars = p.stars_earned if p else 0

            if is_admin_or_teacher or all_unlocked:
                # Bypass toàn bộ cho Admin / Giáo viên hoặc giai đoạn beta unlock-all
                is_locked = False
                lock_reason = None
            elif l.lesson_num == 1:
                # Bài 1 luôn mở cho học sinh học thử miễn phí (Trial)
                is_locked = False
                lock_reason = None
            else:
                # Từ Bài 2 trở đi: Bắt buộc mua khóa học VÀ hoàn thành bài trước đó
                if not is_course_purchased:
                    is_locked = True
                    lock_reason = "need_purchase"
                elif not previous_lesson_completed:
                    is_locked = True
                    lock_reason = "need_previous"
                else:
                    is_locked = False
                    lock_reason = None

            lessons_data.append(
                _serialize_lesson(
                    l,
                    is_staff=is_staff,
                    include_stage_config=is_staff,
                    is_completed=is_completed,
                    stars=stars,
                    is_locked=is_locked,
                    lock_reason=lock_reason,
                )
            )

            # Cập nhật điều kiện mở khóa cho bài tiếp theo
            previous_lesson_completed = is_completed

        completed_lessons_count = sum(1 for item in lessons_data if item["completed"])
        progress_percent = int((completed_lessons_count / len(lessons_data) * 100)) if lessons_data else 0

        result.append({
            "id": c.id,
            "title": c.title,
            "description": c.description,
            "thumbnail": c.thumbnail,
            "difficulty": c.difficulty,
            "course_type": getattr(c, "course_type", None) or "algorithm_maze",
            "price": c.price or 0,
            "isPurchased": is_course_purchased,
            "total_lessons": len(visible_lessons),
            "completedLessons": completed_lessons_count,
            "progressPercent": progress_percent,
            "lessons": lessons_data,
        })

    return result


# ---------- 2. Chi tiết 1 khóa học Scratch ----------
@router.get("/api/scratch/courses/{course_id}")
def get_scratch_course_detail(
    course_id: str,
    userId: str | None = None,
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    course = db.get(models.ScratchCourse, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học Scratch!")

    is_admin = bool(current_user and current_user.role == "admin")
    is_admin_or_teacher = bool(current_user and current_user.role in ["admin", "teacher"])
    is_staff = _is_content_staff(current_user)
    target_user_id = userId if (is_admin and userId) else (current_user.id if current_user else None)

    user_progress_map = {}
    all_unlocked = game_config.all_content_unlocked(db)
    is_course_purchased = (
        all_unlocked
        or is_admin_or_teacher
        or (course.price or 0) <= 0
    )
    if target_user_id:
        progresses = db.query(models.UserScratchProgress).filter_by(user_id=target_user_id, course_id=course_id).all()
        for p in progresses:
            user_progress_map[p.lesson_num] = p
        
        if not is_course_purchased:
            is_course_purchased = bool(
                db.query(models.CoursePurchase).filter_by(user_id=target_user_id, course_id=course_id).first()
            )

    lessons_data = []
    previous_completed = True
    visible_lessons = [
        l for l in sorted(course.lessons, key=lambda x: x.lesson_num)
        if is_staff or _lesson_status(l) == "published"
    ]
    if not visible_lessons and not is_staff:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học Scratch!")

    for l in visible_lessons:
        p = user_progress_map.get(l.lesson_num)
        is_completed = p.completed if p else False
        stars = p.stars_earned if p else 0

        if is_admin_or_teacher or all_unlocked:
            is_locked = False
            lock_reason = None
        elif l.lesson_num == 1:
            is_locked = False
            lock_reason = None
        else:
            if not is_course_purchased:
                is_locked = True
                lock_reason = "need_purchase"
            elif not previous_completed:
                is_locked = True
                lock_reason = "need_previous"
            else:
                is_locked = False
                lock_reason = None

        lessons_data.append(
            _serialize_lesson(
                l,
                is_staff=is_staff,
                include_stage_config=is_staff,
                is_completed=is_completed,
                stars=stars,
                is_locked=is_locked,
                lock_reason=lock_reason,
            )
        )
        previous_completed = is_completed

    return {
        "id": course.id,
        "title": course.title,
        "description": course.description,
        "thumbnail": course.thumbnail,
        "difficulty": course.difficulty,
        "course_type": getattr(course, "course_type", None) or "algorithm_maze",
        "price": course.price or 0,
        "isPurchased": is_course_purchased,
        "total_lessons": len(visible_lessons),
        "lessons": lessons_data,
    }


# ---------- 3. Chi tiết 1 bài học Scratch cụ thể ----------
@router.get("/api/scratch/courses/{course_id}/lessons/{lesson_num}")
@router.get("/api/scratch/lessons/{course_id}/{lesson_num}")
def get_scratch_lesson(
    course_id: str,
    lesson_num: int,
    userId: str | None = None,
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    lesson = (
        db.query(models.ScratchLesson)
        .filter_by(course_id=course_id, lesson_num=lesson_num)
        .first()
    )
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học Scratch này!")

    is_admin = bool(current_user and current_user.role == "admin")
    is_admin_or_teacher = bool(current_user and current_user.role in ["admin", "teacher"])
    is_staff = _is_content_staff(current_user)
    target_user_id = userId if (is_admin and userId) else (current_user.id if current_user else None)

    if _lesson_status(lesson) != "published" and not is_staff:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học Scratch này!")

    # Kiểm tra điều kiện mở khóa cho học sinh
    if not is_admin_or_teacher and not game_config.all_content_unlocked(db) and lesson_num > 1:
        course = db.get(models.ScratchCourse, course_id)
        course_price = (course.price or 0) if course else 0
        if game_config.monetization_enabled() and course_price > 0:
            has_bought = False
            if target_user_id:
                has_bought = bool(
                    db.query(models.CoursePurchase).filter_by(user_id=target_user_id, course_id=course_id).first()
                )
            if not has_bought:
                raise HTTPException(
                    status_code=403,
                    detail="Bé cần mở khóa khóa học để xem nội dung bài học này!",
                )
        if target_user_id:
            prev_lesson = (
                db.query(models.ScratchLesson)
                .filter(models.ScratchLesson.course_id == course_id)
                .filter(models.ScratchLesson.lesson_num < lesson_num)
                .filter(models.ScratchLesson.status == "published")
                .order_by(models.ScratchLesson.lesson_num.desc())
                .first()
            )
            if prev_lesson:
                prev_prog = db.query(models.UserScratchProgress).filter_by(
                    user_id=target_user_id, course_id=course_id, lesson_num=prev_lesson.lesson_num
                ).first()
                if not prev_prog or not prev_prog.completed:
                    raise HTTPException(
                        status_code=403,
                        detail=f"Bé cần hoàn thành Bài {prev_lesson.lesson_num} trước khi vào bài này!",
                    )

    # Lấy trạng thái hoàn thành & sao nếu có user
    is_completed = False
    stars = 0
    if target_user_id:
        progress = (
            db.query(models.UserScratchProgress)
            .filter_by(user_id=target_user_id, course_id=course_id, lesson_num=lesson_num)
            .first()
        )
        if progress:
            is_completed = progress.completed
            stars = progress.stars_earned

    serialized = _serialize_lesson(
        lesson,
        is_staff=is_staff,
        include_stage_config=True,
        is_completed=is_completed,
        stars=stars,
    )
    serialized["course_id"] = lesson.course_id
    serialized["target_block_sequence"] = lesson.target_block_sequence if is_admin_or_teacher else None
    return serialized


# ---------- 4. Mua khóa học Scratch bằng ví xu ----------
@router.post("/api/scratch/courses/{course_id}/purchase")
def purchase_scratch_course(
    course_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    if game_config.beta_unlock_all_enabled(db):
        raise HTTPException(
            status_code=403,
            detail="Tất cả khóa học đang được mở miễn phí trong giai đoạn beta, bé không cần mua.",
        )
    if not game_config.monetization_enabled():
        raise HTTPException(
            status_code=403,
            detail="Tính năng mua khóa học bằng Sao đang tắt trong giai đoạn học miễn phí.",
        )

    course = db.get(models.ScratchCourse, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Khóa học Scratch không tồn tại!")

    course_price = course.price or 0
    if course_price <= 0:
        return {
            "success": True,
            "message": "Khóa học này hoàn toàn miễn phí!",
            "courseId": course_id,
            "isPurchased": True,
        }

    already = db.query(models.CoursePurchase).filter_by(
        user_id=current_user.id, course_id=course_id
    ).first()
    if already:
        return {
            "success": True,
            "message": "Bé đã sở hữu khóa học này rồi!",
            "courseId": course_id,
            "isPurchased": True,
        }

    wallet = (
        db.query(models.Wallet)
        .filter(models.Wallet.user_id == current_user.id)
        .with_for_update()
        .first()
    )
    if not wallet:
        raise HTTPException(status_code=404, detail="Không tìm thấy ví người dùng!")

    if wallet.balance < course_price:
        raise HTTPException(
            status_code=400,
            detail=f"Số dư trong ví ({wallet.balance:,} Sao IQ) không đủ để mua khóa học này ({course_price:,} Sao IQ). Vui lòng nạp thêm!",
        )

    wallet.balance -= course_price
    now_ts = int(time.time() * 1000)
    tx = models.WalletTransaction(
        id=f"tx_crs_{now_ts}",
        wallet_user_id=wallet.user_id,
        amount=-course_price,
        type="mua khóa học",
        detail=f'Mua khóa học "{course.title}"',
    )
    db.add(tx)
    db.add(models.CoursePurchase(user_id=current_user.id, course_id=course_id, purchased_price=course_price))
    db.commit()

    return {
        "success": True,
        "balance": wallet.balance,
        "newBalance": wallet.balance,
        "courseId": course_id,
        "isPurchased": True,
        "message": f'Chúc mừng bạn đã mở khóa thành công khóa học "{course.title}"! 🎉',
    }


# ---------- 5. Chấm điểm & Xác thực chuỗi khối lệnh Scratch ----------
@router.post("/api/scratch/lessons/submit", response_model=schemas.ScratchSubmitOut)
def submit_scratch_lesson(
    body: schemas.ScratchSubmitIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Xác thực chuỗi khối lệnh học sinh kéo thả trên sân khấu:
    1. Xác thực người dùng qua JWT Token (current_user).
    2. Kiểm tra điều kiện mở khóa (mua khóa học và làm bài tuần tự).
    3. So sánh chuỗi với target_block_sequence.
    4. Nếu đúng: Lưu UserScratchProgress.
       CHỈ THƯỞNG XP & Xu LẦN ĐẦU TIÊN để chống gian lận lặp lại.
    5. Nếu sai: Phản hồi gợi ý sửa lỗi logic.
    """
    user = current_user

    lesson = (
        db.query(models.ScratchLesson)
        .filter_by(course_id=body.courseId, lesson_num=body.lessonNum)
        .first()
    )
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học Scratch!")

    is_admin_or_teacher = bool(current_user.role in ["admin", "teacher"])
    is_staff = _is_content_staff(current_user)
    if _lesson_status(lesson) != "published" and not is_staff:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học Scratch!")

    # Kiểm tra điều kiện mua khóa học & hoàn thành bài trước cho học sinh
    if not is_admin_or_teacher and not game_config.all_content_unlocked(db) and body.lessonNum > 1:
        course = db.get(models.ScratchCourse, body.courseId)
        course_price = (course.price or 0) if course else 0
        if game_config.monetization_enabled() and course_price > 0:
            has_bought = db.query(models.CoursePurchase).filter_by(
                user_id=current_user.id, course_id=body.courseId
            ).first()
            if not has_bought:
                raise HTTPException(
                    status_code=403,
                    detail="Bé cần mở khóa khóa học để nộp bài học này!",
                )
        prev_lesson = (
            db.query(models.ScratchLesson)
            .filter(models.ScratchLesson.course_id == body.courseId)
            .filter(models.ScratchLesson.lesson_num < body.lessonNum)
            .filter(models.ScratchLesson.status == "published")
            .order_by(models.ScratchLesson.lesson_num.desc())
            .first()
        )
        if prev_lesson:
            prev_prog = db.query(models.UserScratchProgress).filter_by(
                user_id=current_user.id, course_id=body.courseId, lesson_num=prev_lesson.lesson_num
            ).first()
            if not prev_prog or not prev_prog.completed:
                raise HTTPException(
                    status_code=400,
                    detail=f"Bé cần hoàn thành Bài {prev_lesson.lesson_num} trước khi làm bài này!",
                )

    engine_type = getattr(lesson, "engine_type", None) or "algorithm_maze"
    checklist_results = None
    if engine_type == ENGINE_STAGE:
        is_correct, eval_message, hint, checklist_results = evaluate_stage_submission(
            lesson, body.submittedSequence
        )
    else:
        is_correct, eval_message, hint = evaluate_exercise(engine_type, body.submittedSequence, lesson)

    if not is_correct:
        return {
            "success": False,
            "message": eval_message,
            "hint": hint,
            "xpAwarded": 0,
            "coinAwarded": 0,
            "starBonus": 0,
            "newBalance": user.wallet.balance if user.wallet else 0,
            "nextLessonNum": None,
            "starsEarned": 0,
            "alreadyRewarded": False,
            "newXP": user.xp or 0,
            "newLevel": user.level or 1,
            "checklistResults": checklist_results,
        }

    # Chuẩn hóa chuỗi lưu lịch sử nộp bài
    if isinstance(body.submittedSequence, dict):
        saved_seq = json.dumps(body.submittedSequence, ensure_ascii=False)
    elif isinstance(body.submittedSequence, list):
        saved_seq = ",".join(str(s).strip() for s in body.submittedSequence)
    else:
        saved_seq = str(body.submittedSequence or "").strip()

    # Đánh dấu hoàn thành bài học
    now_dt = datetime.utcnow()
    progress = (
        db.query(models.UserScratchProgress)
        .filter_by(user_id=user.id, course_id=body.courseId, lesson_num=body.lessonNum)
        .first()
    )
    was_already_completed = bool(progress and progress.completed)

    if not progress:
        progress = models.UserScratchProgress(
            id=f"usp_{user.id}_{body.courseId}_{body.lessonNum}",
            user_id=user.id,
            course_id=body.courseId,
            lesson_id=lesson.id,
            lesson_num=body.lessonNum,
            completed=True,
            stars_earned=3,
            submitted_sequence=saved_seq,
            completed_at=now_dt,
        )
        db.add(progress)
    else:
        progress.completed = True
        progress.stars_earned = 3
        progress.submitted_sequence = saved_seq
        progress.completed_at = now_dt

    xp_gain = 0
    coin_gain = 0
    star_bonus = 0
    new_balance = None
    if not was_already_completed:
        update_quest_progress(db, user.id, "scratch_complete")
        # Thưởng XP cho học sinh (chỉ thưởng lần đầu tiên)
        xp_gain = lesson.xp_reward or 30
        user.xp = (user.xp or 0) + xp_gain
        user.level = ((user.xp or 0) // XP_PER_LEVEL) + 1

        # Tự động cộng ngẫu nhiên 1-5 Sao thưởng vào ví sau khi hoàn thành bài học lần đầu
        star_bonus, new_balance = award_star_bonus(
            db,
            user,
            reason=f'Hoàn thành bài học Scratch: "{lesson.title}"',
            reference_type="scratch_lesson",
            reference_id=f"{body.courseId}:{body.lessonNum}",
            now_dt=now_dt,
        )
        # Tương thích API cũ: coinAwarded phản ánh số Sao thưởng vừa nhận
        coin_gain = star_bonus

    db.commit()
    db.refresh(user)

    # Tự động kiểm tra và mở khóa huy hiệu Scratch
    check_and_unlock_scratch_achievements(db, user)

    # Kiểm tra xem có bài học tiếp theo hay không (chỉ tính bài đã xuất bản)
    next_lesson = (
        db.query(models.ScratchLesson)
        .filter(models.ScratchLesson.course_id == body.courseId)
        .filter(models.ScratchLesson.lesson_num > body.lessonNum)
        .filter(models.ScratchLesson.status == "published")
        .order_by(models.ScratchLesson.lesson_num.asc())
        .first()
    )

    message = (
        "Bạn đã hoàn thành thử thách này trước đó rồi! Luyện tập lại giúp nhớ lâu hơn nhé! 👍"
        if was_already_completed
        else eval_message
    )

    if new_balance is None:
        fresh_wallet = db.query(models.Wallet).filter(models.Wallet.user_id == user.id).first()
        new_balance = fresh_wallet.balance if fresh_wallet else 0

    return {
        "success": True,
        "message": message,
        "xpAwarded": xp_gain,
        "coinAwarded": coin_gain,
        "starBonus": star_bonus,
        "newBalance": new_balance,
        "nextLessonNum": next_lesson.lesson_num if next_lesson else None,
        "starsEarned": 3,
        "alreadyRewarded": was_already_completed,
        "newXP": user.xp or 0,
        "newLevel": user.level or 1,
        "checklistResults": checklist_results,
    }


# ---------- 5. Báo Cáo Năng Lực & Kỹ Năng Lập Trình Scratch (Phase 8) ----------
@router.get("/api/scratch/analytics", response_model=schemas.ScratchAnalyticsOut)
def get_scratch_analytics(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    API Báo Cáo Năng Lực & Kỹ Năng Lập Trình Scratch Studio (Phase 8):
    - Thống kê bài học hoàn thành, tổng số sao, số dự án, chuỗi ngày streak.
    - Đánh giá mức độ thông thạo (Mastery Percent) 8 nhóm kỹ năng cốt lõi.
    - Danh sách huy hiệu Scratch và trạng thái mở khóa.
    """
    user_id = current_user.id

    # 1. Tiến độ bài học
    progresses = (
        db.query(models.UserScratchProgress)
        .filter_by(user_id=user_id, completed=True)
        .all()
    )
    sc4_lessons = (
        db.query(models.ScratchLesson)
        .filter_by(course_id="sc4")
        .order_by(models.ScratchLesson.lesson_num)
        .all()
    )
    total_curriculum = len(sc4_lessons) or 11
    completed_sc4_nums = {p.lesson_num for p in progresses if p.course_id == "sc4"}
    total_completed_sc4 = len(completed_sc4_nums)
    completion_rate = int((total_completed_sc4 / total_curriculum) * 100) if total_curriculum else 0
    total_stars = sum(p.stars_earned or 0 for p in progresses)

    # 2. Số dự án
    project_count = db.query(models.ScratchProject).filter_by(user_id=user_id).count()

    # 3. Tính toán độ thành thạo 8 kỹ năng cốt lõi
    skills_mastery = [
        {
            "skill": "sequence",
            "title": "Thuật Toán Tuần Tự (Sequence)",
            "mastery_percent": 100 if 1 in completed_sc4_nums else (30 if project_count > 0 else 0),
            "level_required": 1,
        },
        {
            "skill": "events",
            "title": "Xử Lý Sự Kiện (Events)",
            "mastery_percent": 100 if 2 in completed_sc4_nums else (25 if 1 in completed_sc4_nums else 0),
            "level_required": 2,
        },
        {
            "skill": "motion",
            "title": "Chuyển Động & Tọa Độ (Motion)",
            "mastery_percent": 100 if 3 in completed_sc4_nums else (30 if 2 in completed_sc4_nums else 0),
            "level_required": 3,
        },
        {
            "skill": "loops",
            "title": "Vòng Lặp Tuần Hoàn (Loops)",
            "mastery_percent": 100 if 4 in completed_sc4_nums else 0,
            "level_required": 4,
        },
        {
            "skill": "conditionals",
            "title": "Cấu Trúc Điều Kiện (Conditionals)",
            "mastery_percent": 100 if 5 in completed_sc4_nums else 0,
            "level_required": 5,
        },
        {
            "skill": "variables",
            "title": "Biến Số & Dữ Liệu (Variables)",
            "mastery_percent": 100 if 6 in completed_sc4_nums else 0,
            "level_required": 6,
        },
        {
            "skill": "sensing",
            "title": "Cảm Biến Tương Tác (Sensing)",
            "mastery_percent": 100 if 7 in completed_sc4_nums else 0,
            "level_required": 7,
        },
        {
            "skill": "game_architecture",
            "title": "Kiến Trúc Game & Dự Án Hoàn Chỉnh",
            "mastery_percent": int(
                (sum(1 for n in (8, 9, 10, 11) if n in completed_sc4_nums) / 4) * 100
            ),
            "level_required": 11,
        },
    ]

    # 4. Huy hiệu thành tích Scratch
    unlocked_uas = {
        ua.achievement_id: ua.unlocked_at.isoformat() if ua.unlocked_at else None
        for ua in db.query(models.UserAchievement).filter_by(user_id=user_id).all()
    }

    badges = []
    for defn in SCRATCH_ACHIEVEMENT_DEFINITIONS:
        ach_id = defn["id"]
        is_unlocked = ach_id in unlocked_uas
        badges.append({
            "id": ach_id,
            "title": defn["title"],
            "description": defn["description"],
            "icon": defn["icon"],
            "badge_code": defn["badge_code"],
            "xp_bonus": defn["xp_bonus"],
            "unlocked": is_unlocked,
            "unlocked_at": unlocked_uas.get(ach_id),
        })

    return {
        "total_completed_lessons": total_completed_sc4,
        "total_curriculum_lessons": total_curriculum,
        "completion_rate": completion_rate,
        "total_stars": total_stars,
        "total_projects": project_count,
        "streak_days": current_user.streak or 1,
        "xp_earned": current_user.xp or 0,
        "skills_mastery": skills_mastery,
        "badges": badges,
    }


# ---------- 6. API Quản lý dành cho Giáo viên / Admin ----------
@router.post("/api/admin/scratch/courses")
def create_scratch_course(
    body: schemas.CreateScratchCourseIn,
    current_user: models.User = Depends(require_roles(["admin", "teacher", "creator"])),
    db: Session = Depends(get_db),
):
    course_id = body.id or f"course_scratch_{int(time.time()*1000)}"
    course = models.ScratchCourse(
        id=course_id,
        title=body.title,
        description=body.description,
        thumbnail=body.thumbnail or "🐒",
        difficulty=body.difficulty or "Cơ bản",
        course_type=body.course_type or "algorithm_maze",
        total_lessons=0,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return {"success": True, "course": course}


def _raise_validation_error(errors: list[dict], warnings: list[dict] | None = None):
    summary = errors[0]["message"] if errors else "Dữ liệu bài học chưa hợp lệ"
    raise HTTPException(
        status_code=422,
        detail={
            "message": f"Không thể lưu bài học: {summary}",
            "errors": errors,
            "warnings": warnings or [],
        },
    )


@router.post("/api/admin/scratch/stage/validate")
def validate_scratch_stage_lesson(
    body: schemas.ValidateStageLessonIn,
    current_user: models.User = Depends(require_roles(["admin", "teacher", "creator"])),
    db: Session = Depends(get_db),
):
    status = body.status or "draft"
    hints = body.hints if body.hints is not None else []
    errors = validate_stage_lesson_meta(
        title=body.title,
        goal=body.goal,
        hints=hints,
        status=status,
        for_publish=(status == "published"),
    )
    warnings: list[dict] = []
    if body.stage_config is None:
        errors.append({"field": "stage_config", "message": "Thiếu cấu hình sân khấu cho bài học"})
    else:
        result = validate_stage_config(body.stage_config, for_publish=(status == "published"))
        errors.extend(result["errors"])
        warnings.extend(result["warnings"])

    lesson_num = body.lesson_num if body.lesson_num is not None else 1
    if not isinstance(lesson_num, int) or lesson_num < 1:
        errors.append({"field": "lesson_num", "message": "Thứ tự bài học phải là số nguyên dương"})
    elif body.course_id:
        course = db.get(models.ScratchCourse, body.course_id)
        if course is not None:
            conflict_q = db.query(models.ScratchLesson).filter_by(
                course_id=course.id, lesson_num=lesson_num
            )
            if body.lesson_id is not None:
                conflict_q = conflict_q.filter(models.ScratchLesson.id != body.lesson_id)
            if conflict_q.first() is not None:
                errors.append(
                    {"field": "lesson_num", "message": f"Bài số {lesson_num} đã tồn tại trong khóa học này"}
                )

    return {"valid": len(errors) == 0, "errors": errors, "warnings": warnings}


@router.post("/api/admin/scratch/lessons")
def create_scratch_lesson(
    body: schemas.CreateScratchLessonIn,
    current_user: models.User = Depends(require_roles(["admin", "teacher", "creator"])),
    db: Session = Depends(get_db),
):
    course = db.get(models.ScratchCourse, body.course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học Scratch để thêm bài học!")

    engine_type = body.engine_type or "algorithm_maze"
    max_num = max((l.lesson_num for l in course.lessons), default=0)
    lesson_num = body.lesson_num if body.lesson_num is not None else max_num + 1
    content = body.content or (
        "" if engine_type == ENGINE_STAGE else "Hướng dẫn giải thuật lập trình kéo thả"
    )
    xp_reward = body.xp_reward if body.xp_reward is not None else 30

    warnings: list[dict] = []
    hints: list[str] = []
    stage_config: dict | None = None
    status = body.status or ("draft" if engine_type == ENGINE_STAGE else "published")

    if engine_type == ENGINE_STAGE:
        hints, hint_errors = _resolve_hints(body, [])
        config, config_errors = _resolve_stage_config(body, None)
        errors = hint_errors + config_errors
        if errors:
            _raise_validation_error(errors, warnings)
        errors, warnings = _validate_stage_lesson_payload(
            db,
            title=body.title,
            goal=body.goal,
            hints=hints or [],
            status=status,
            config=config,
            course=course,
            lesson_num=lesson_num,
        )
        if errors:
            _raise_validation_error(errors, warnings)
        stage_config = config
    else:
        meta_errors = validate_stage_lesson_meta(
            title=body.title, goal=body.goal, hints=body.hints, status=status, for_publish=False
        )
        if meta_errors:
            _raise_validation_error(meta_errors)
        if body.hints is not None:
            hints = [h for h in body.hints if isinstance(h, str)]
        elif body.hints_json:
            hints, hint_errors = _resolve_hints(body, [])
            if hint_errors:
                _raise_validation_error(hint_errors)

    lesson = models.ScratchLesson(
        course_id=body.course_id,
        lesson_num=lesson_num,
        title=body.title,
        content=content,
        target_block_sequence=body.target_block_sequence,
        start_scene_json=body.start_scene_json or '{"cat_pos":[0,0],"star_pos":[2,0]}',
        xp_reward=xp_reward,
        engine_type=engine_type,
        lesson_code=body.lesson_code,
        status=status,
        grade_level=body.grade_level,
        goal=body.goal,
        hints_json=json.dumps(hints, ensure_ascii=False) if hints else None,
        stage_config_json=json.dumps(stage_config, ensure_ascii=False) if stage_config is not None else None,
    )
    db.add(lesson)
    db.flush()
    course.total_lessons = (
        db.query(models.ScratchLesson).filter_by(course_id=body.course_id).count()
    )
    db.commit()
    db.refresh(lesson)
    return {
        "success": True,
        "lesson": _serialize_lesson(lesson, is_staff=True, include_stage_config=True),
        "warnings": warnings,
    }


@router.put("/api/admin/scratch/lessons/{lesson_id}")
def update_scratch_lesson(
    lesson_id: int,
    body: schemas.UpdateScratchLessonIn,
    current_user: models.User = Depends(require_roles(["admin", "teacher", "creator"])),
    db: Session = Depends(get_db),
):
    lesson = db.get(models.ScratchLesson, lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học Scratch!")

    course = db.get(models.ScratchCourse, lesson.course_id)
    engine_type = body.engine_type if body.engine_type is not None else (getattr(lesson, "engine_type", None) or "algorithm_maze")
    final_title = body.title if body.title is not None else lesson.title
    final_goal = body.goal if body.goal is not None else getattr(lesson, "goal", None)
    final_status = body.status if body.status is not None else _lesson_status(lesson)
    final_num = body.lesson_num if body.lesson_num is not None else lesson.lesson_num

    warnings: list[dict] = []
    hints: list[str] | None = None
    stage_config: dict | None = None

    if engine_type == ENGINE_STAGE:
        existing_hints = parse_hints(getattr(lesson, "hints_json", None))
        existing_config = parse_json_text(getattr(lesson, "stage_config_json", None), None)
        if not isinstance(existing_config, dict):
            existing_config = None
        hints, hint_errors = _resolve_hints(body, existing_hints)
        config, config_errors = _resolve_stage_config(body, existing_config if lesson.engine_type == ENGINE_STAGE else None)
        errors = hint_errors + config_errors
        if errors:
            _raise_validation_error(errors, warnings)
        errors, warnings = _validate_stage_lesson_payload(
            db,
            title=final_title,
            goal=final_goal,
            hints=hints or [],
            status=final_status,
            config=config,
            course=course,
            lesson_num=final_num,
            exclude_lesson_id=lesson.id,
        )
        if errors:
            _raise_validation_error(errors, warnings)
        stage_config = config
    else:
        meta_errors = validate_stage_lesson_meta(
            title=final_title, goal=final_goal, hints=body.hints, status=final_status, for_publish=False
        )
        if meta_errors:
            _raise_validation_error(meta_errors)
        if body.hints is not None:
            hints = [h for h in body.hints if isinstance(h, str)]
        elif body.hints_json is not None:
            hints, hint_errors = _resolve_hints(body, parse_hints(getattr(lesson, "hints_json", None)))
            if hint_errors:
                _raise_validation_error(hint_errors)
        if body.stage_config is not None or body.stage_config_json is not None:
            stage_config, config_errors = _resolve_stage_config(body, None)
            if config_errors:
                _raise_validation_error(config_errors)

    if body.title is not None:
        lesson.title = body.title
    if body.content is not None:
        lesson.content = body.content
    if body.target_block_sequence is not None:
        lesson.target_block_sequence = body.target_block_sequence
    if body.start_scene_json is not None:
        lesson.start_scene_json = body.start_scene_json
    if body.xp_reward is not None:
        lesson.xp_reward = body.xp_reward
    lesson.engine_type = engine_type
    if body.lesson_num is not None:
        lesson.lesson_num = body.lesson_num
    if body.lesson_code is not None:
        lesson.lesson_code = body.lesson_code
    if body.status is not None:
        lesson.status = body.status
    if body.grade_level is not None:
        lesson.grade_level = body.grade_level
    if body.goal is not None:
        lesson.goal = body.goal
    if hints is not None:
        lesson.hints_json = json.dumps(hints, ensure_ascii=False) if hints else None
    if stage_config is not None:
        lesson.stage_config_json = json.dumps(stage_config, ensure_ascii=False)

    db.commit()
    db.refresh(lesson)
    return {
        "success": True,
        "lesson": _serialize_lesson(lesson, is_staff=True, include_stage_config=True),
        "warnings": warnings,
    }


@router.delete("/api/admin/scratch/courses/{course_id}")
def delete_scratch_course(
    course_id: str,
    current_user: models.User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    course = db.get(models.ScratchCourse, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học để xóa!")

    db.delete(course)
    db.commit()
    return {"success": True, "message": f'Đã xóa khóa học "{course.title}" thành công!'}


@router.delete("/api/admin/scratch/lessons/{lesson_id}")
def delete_scratch_lesson(
    lesson_id: int,
    current_user: models.User = Depends(require_roles(["admin", "teacher"])),
    db: Session = Depends(get_db),
):
    lesson = db.get(models.ScratchLesson, lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học Scratch để xóa!")

    course_id = lesson.course_id
    course = db.get(models.ScratchCourse, course_id)
    db.delete(lesson)
    db.flush()
    if course:
        course.total_lessons = (
            db.query(models.ScratchLesson).filter_by(course_id=course_id).count()
        )
    db.commit()
    return {"success": True, "message": f'Đã xóa bài học "{lesson.title}" thành công!'}
