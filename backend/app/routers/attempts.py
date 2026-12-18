import time
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from .. import models, schemas
from ..database import get_db
from ..auth_utils import get_current_user_required, get_current_user_optional
from ..game_evaluator import evaluate_game_answer
from ..daily_quests import unlock_daily_spin, update_quest_progress, update_daily_streak, XP_PER_LEVEL
from ..game_config import (
    can_access_level,
    parse_level_free_flag,
    level_xp_reward,
    level_coin_reward,
    monetization_enabled,
)
from ..star_rewards import award_star_bonus
from .live import manager as live_manager
import asyncio


router = APIRouter(tags=["attempts"])


def _game_level_nums(game: models.Game | None, levels: list | None = None) -> set[int]:
    """Tập số màn trong game (level_num)."""
    target_levels = levels if levels is not None else (game.levels if game else [])
    if not target_levels or not isinstance(target_levels, list):
        return set()
    nums: set[int] = set()
    for i, lv in enumerate(target_levels):
        if not isinstance(lv, dict):
            continue
        raw = lv.get("level_num")
        nums.add(int(raw) if raw is not None else i + 1)
    return nums


def _game_completion_rewards(game: models.Game, levels: list | None = None) -> tuple[int, int]:
    """Tổng XP / xu thưởng khi hoàn thành toàn bộ game (chỉ cộng 1 lần)."""
    target_levels = levels if levels is not None else (game.levels or [])
    xp_total = 0
    coin_total = 0
    for lv in target_levels or []:
        if not isinstance(lv, dict):
            continue
        xp_total += level_xp_reward(lv)
        coin_total += level_coin_reward(lv)
    return xp_total, coin_total


def _level_best_score(
    db: Session,
    user_id: str,
    game_id: str,
    level_num: int,
    total_questions: int,
) -> int:
    """Tổng điểm tốt nhất theo từng câu của một màn (chỉ tính attempt đã hoàn thành)."""
    rows = (
        db.query(models.Attempt.question_index, models.Attempt.score)
        .filter(
            models.Attempt.user_id == user_id,
            models.Attempt.game_id == game_id,
            models.Attempt.level_num == level_num,
            models.Attempt.completed == True,  # noqa: E712
        )
        .all()
    )
    best_by_q: dict[int, int] = {}
    for q_idx_raw, q_score_raw in rows:
        try:
            idx = int(q_idx_raw or 0)
            val = int(q_score_raw or 0)
        except (TypeError, ValueError):
            continue
        if 0 <= idx < total_questions and (idx not in best_by_q or val > best_by_q[idx]):
            best_by_q[idx] = val
    return sum(best_by_q.get(i, 0) for i in range(total_questions))


def _level_questions(level: dict | None) -> list[dict]:
    if not isinstance(level, dict):
        return []
    raw = level.get("questions")
    if not isinstance(raw, list):
        return []
    return [q for q in raw if isinstance(q, dict)]


def _completed_level_nums(
    db: Session,
    user_id: str,
    game_id: str,
    game: models.Game | None = None,
    levels: list | None = None,
) -> set[int]:
    """Các màn đã hoàn thành: mọi câu của màn đều có ít nhất một attempt đúng."""
    game_obj = game or db.get(models.Game, game_id)
    target_levels = levels if levels is not None else (game_obj.levels if game_obj else [])
    if not target_levels or not isinstance(target_levels, list):
        return set()
    rows = (
        db.query(models.Attempt.level_num, models.Attempt.question_index)
        .filter(
            models.Attempt.user_id == user_id,
            models.Attempt.game_id == game_id,
            models.Attempt.completed == True,  # noqa: E712
        )
        .all()
    )
    done_by_level: dict[int, set[int]] = {}
    for level_num, q_idx in rows:
        try:
            lv_num = int(level_num)
            idx = int(q_idx or 0)
        except (TypeError, ValueError):
            continue
        done_by_level.setdefault(lv_num, set()).add(idx)
    completed: set[int] = set()
    for i, lv in enumerate(target_levels):
        if not isinstance(lv, dict):
            continue
        raw = lv.get("level_num")
        lv_num = int(raw) if raw is not None else i + 1
        q_count = max(1, len(_level_questions(lv)))
        if q_count and all(idx in done_by_level.get(lv_num, set()) for idx in range(q_count)):
            completed.add(lv_num)
    return completed


def check_and_unlock_achievements(user: models.User, db: Session) -> list[dict]:
    """
    Mở khóa danh hiệu theo badge_code thật trong seed (không map nhầm theo id a1/a2…).

    - math_pro / memory_master / logic_king / real_iq_expert: clear hết màn game tương ứng
    - scratch_wizard: hoàn thành đủ bài trong khóa Scratch
    - daily_hunter: streak >= 3
    """
    existing_unlocked = {
        ua.achievement_id
        for ua in db.query(models.UserAchievement).filter_by(user_id=user.id).all()
    }
    all_achievements = db.query(models.Achievement).all()

    # badge_code -> game_id cần clear toàn bộ
    game_clear_badges = {
        "math_pro": "g2",          # Truy Tìm Quy Luật
        "memory_master": "g3",     # Vua Ghi Nhớ
        "logic_king": "g1",        # Ghép Cặp Thần Tốc
        "real_iq_expert": "g_iq_thuc_te",
    }

    cleared_cache: dict[str, bool] = {}

    def has_cleared_game(game_id: str) -> bool:
        if game_id not in cleared_cache:
            game = db.get(models.Game, game_id)
            required = _game_level_nums(game)
            if not required:
                cleared_cache[game_id] = False
            else:
                done = _completed_level_nums(db, user.id, game_id)
                cleared_cache[game_id] = required.issubset(done)
        return cleared_cache[game_id]

    def has_finished_scratch() -> bool:
        courses = db.query(models.ScratchCourse).all()
        if not courses:
            return False
        for course in courses:
            lessons = (
                db.query(models.ScratchLesson)
                .filter_by(course_id=course.id)
                .all()
            )
            if not lessons:
                continue
            done = {
                p.lesson_id
                for p in db.query(models.UserScratchProgress)
                .filter_by(user_id=user.id, completed=True)
                .all()
            }
            if all(l.id in done for l in lessons):
                return True
        return False

    new_unlocked = []

    for ach in all_achievements:
        if ach.id in existing_unlocked:
            continue

        code = (ach.badge_code or "").strip().lower()
        should_unlock = False

        if code in game_clear_badges:
            should_unlock = has_cleared_game(game_clear_badges[code])
        elif code == "scratch_wizard":
            should_unlock = has_finished_scratch()
        elif code == "daily_hunter":
            should_unlock = (user.streak or 0) >= 3
        # Không unlock theo id a1/a2… — seed badge khác với milestone first_game/xp_500 cũ

        if should_unlock:
            ua = models.UserAchievement(
                id=f"ua_{uuid.uuid4().hex}",
                user_id=user.id,
                achievement_id=ach.id,
                unlocked_at=datetime.utcnow(),
            )
            db.add(ua)
            bonus = int(ach.xp_bonus or 100)
            user.xp = (user.xp or 0) + bonus
            user.level = ((user.xp or 0) // XP_PER_LEVEL) + 1
            new_unlocked.append({
                "id": ach.id,
                "title": ach.title,
                "badge_code": ach.badge_code,
                "icon": ach.icon or "🏆",
                "xp_bonus": bonus,
                "description": ach.description,
            })

    return new_unlocked


@router.post("/api/attempts/submit", response_model=schemas.SubmitAttemptOut)
def submit_attempt(
    body: schemas.SubmitAttemptIn,
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Nộp điểm và kết quả màn chơi:
    1. Khách chưa đăng nhập (anonymous): chỉ chấm điểm server-side và trả phản hồi,
       KHÔNG ghi attempt, KHÔNG cộng XP/xu. Kèm guest=True, requiresAccount=True để UI mời tạo
       tài khoản lưu tiến trình mà không làm mất kết quả vừa chơi.
       (Tài khoản khách có token từ /api/auth/guest vẫn được lưu tiến trình như học sinh để
       giáo viên theo dõi lớp học.)
    2. Học sinh đã đăng nhập: chấm điểm server-side trung tâm bằng evaluate_game_answer.
       Đáp án sai trả HTTP 200 với isCorrect=False, feedback + hint và retryAllowed=True
       để trẻ được giải thích và thử lại (không phải dead-end).
    3. Mỗi màn hoàn thành lần đầu được +xp_reward đã cấu hình của màn (mặc định 80 XP),
       bị giảm còn 50% nếu trong màn từng trả lời sai.
    4. Giai đoạn miễn phí (PAYMENTS_ENABLED=false): không thưởng xu/Sao IQ, không đụng ví.
    """
    if current_user is not None and body.userId and body.userId != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Bạn không có quyền nộp bài thay cho tài khoản khác!",
        )
    is_guest_user = current_user is None
    is_guest_account = (not is_guest_user) and bool(getattr(current_user, "is_guest", False))
    user = current_user

    game = db.get(models.Game, body.gameId)
    if not game:
        raise HTTPException(status_code=404, detail="Không tìm thấy trò chơi yêu cầu!")

    owned = False
    is_creator = False
    is_admin = False
    if not is_guest_user:
        owned = (
            db.query(models.Purchase)
            .filter_by(user_id=user.id, game_id=body.gameId)
            .first()
            is not None
        )
        is_creator = bool(game.creator_id and user.id == game.creator_id)
        is_admin = (user.role == "admin")

    active_classroom_activity = None
    active_live_session = None
    if not is_guest_user and body.activityId:
        act = db.get(models.ClassroomActivity, body.activityId)
        if not act:
            raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động lớp học.")
        if act.status != "active":
            raise HTTPException(status_code=400, detail="Hoạt động lớp học đã đóng hoặc được lưu trữ, không thể nộp bài mới.")
        if act.source_id != body.gameId:
            raise HTTPException(status_code=400, detail="Hoạt động không khớp với trò chơi đang nộp bài.")
        mem = db.query(models.ClassroomMember).filter_by(classroom_id=act.classroom_id, user_id=user.id).first()
        if not mem or mem.status != "active":
            raise HTTPException(status_code=403, detail="Bạn không phải là thành viên hợp lệ của lớp học này hoặc đã bị xóa khỏi lớp.")
        active_classroom_activity = act

    if not is_guest_user and body.liveSessionId:
        live_s = db.get(models.LiveSession, body.liveSessionId)
        if not live_s or live_s.status == "ended":
            raise HTTPException(status_code=400, detail="Phiên chơi trực tiếp đã kết thúc!")
        if live_s.status == "paused":
            raise HTTPException(status_code=400, detail="Phiên chơi trực tiếp đang tạm dừng, vui lòng chờ giáo viên tiếp tục!")
        active_live_session = live_s
    elif active_classroom_activity:
        # Check if there is an active live session for this activity
        live_s = (
            db.query(models.LiveSession)
            .filter(
                models.LiveSession.activity_id == active_classroom_activity.id,
                models.LiveSession.status.in_(["waiting", "live", "paused"]),
            )
            .first()
        )
        if live_s:
            if live_s.status == "paused":
                raise HTTPException(status_code=400, detail="Phiên chơi trực tiếp đang tạm dừng, vui lòng chờ giáo viên tiếp tục!")
            active_live_session = live_s

    # 1. Xác định snapshot nội dung chuẩn để định vị màn chơi & chấm điểm
    if active_classroom_activity and active_classroom_activity.snapshot_version_id:
        gv = db.get(models.GameVersion, active_classroom_activity.snapshot_version_id)
        if gv and gv.levels:
            resolved_levels, effective_gv = gv.levels, gv
        else:
            resolved_levels, effective_gv = schemas.resolve_game_version_content(
                game,
                db,
                is_creator_or_admin=(is_creator or is_admin),
            )
    else:
        resolved_levels, effective_gv = schemas.resolve_game_version_content(
            game,
            db,
            is_creator_or_admin=(is_creator or is_admin),
        )

    level_data = None
    for lv in (resolved_levels or []):
        if isinstance(lv, dict) and lv.get("level_num") == body.levelNum:
            level_data = lv
            break
    if not level_data and isinstance(resolved_levels, list) and 0 <= body.levelNum - 1 < len(resolved_levels):
        candidate = resolved_levels[body.levelNum - 1]
        if isinstance(candidate, dict):
            level_data = candidate

    if not level_data:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy màn {body.levelNum} trong cấu trúc trò chơi!")

    level_free_flag = parse_level_free_flag(level_data)
    if not can_access_level(
        body.levelNum,
        owned or (active_classroom_activity is not None),
        is_admin_preview=is_admin,
        is_creator=is_creator,
        db=db,
        is_free_flag=level_free_flag,
    ):
        raise HTTPException(
            status_code=403,
            detail=f"Màn {body.levelNum} cần mở khóa bằng Sao IQ để tiếp tục.",
        )

    questions = _level_questions(level_data)
    total_questions = max(1, len(questions))
    req_q_index = body.questionIndex if isinstance(body.questionIndex, int) else 0
    question_index = req_q_index if 0 <= req_q_index < total_questions else 0
    target_q = questions[question_index] if len(questions) > question_index else {}
    q_type = target_q.get("question_type") or level_data.get("template_code") or game.template_code or "quiz"
    q_data = target_q.get("data") or level_data.get("data") or level_data or {}
    max_pts = int(target_q.get("points") or level_data.get("points") or 25)

    # Admin chơi thử: mở mọi màn, không ghi attempt / XP / xu / quest / bảng xếp hạng
    if not is_guest_user and user.role == "admin" and (body.preview or not body.submittedAnswer):
        preview_score = body.score if isinstance(body.score, int) and body.score > 0 else max_pts
        preview_completed = question_index >= total_questions - 1
        return {
            "success": True,
            "score": preview_score,
            "isCorrect": True,
            "starsEarned": 3,
            "feedback": "Chế độ chơi thử Admin.",
            "hint": None,
            "xpAwarded": 0,
            "newXp": user.xp or 0,
            "levelUp": False,
            "newLevel": user.level or 1,
            "newStreak": user.streak or 0,
            "coinReward": 0,
            "starBonus": 0,
            "newBalance": user.wallet.balance if user.wallet else 0,
            "unlockedAchievements": [],
            "message": "Chế độ chơi thử Admin — không tính XP, Sao hay bảng xếp hạng.",
            "gameCleared": False,
            "alreadyRewarded": False,
            "guest": False,
            "retryAllowed": False,
            "requiresAccount": False,
            "questionIndex": question_index,
            "totalQuestions": total_questions,
            "levelCompleted": preview_completed,
            "levelScore": preview_score if preview_completed else 0,
        }

    # 2. Server-side Grading trung tâm
    eval_result = evaluate_game_answer(
        question_type=q_type,
        question_data=q_data,
        submitted_answer=body.submittedAnswer,
        max_points=max_pts,
    )

    is_correct = eval_result.is_correct
    score = eval_result.score
    stars = eval_result.stars
    feedback = eval_result.feedback
    hint = eval_result.hint

    # Khách chưa đăng nhập: chấm điểm & trả kết quả ngay, không ghi DB, không cộng XP/xu
    if is_guest_user:
        guest_level_completed = bool(is_correct and question_index >= total_questions - 1)
        return {
            "success": is_correct,
            "score": score,
            "isCorrect": is_correct,
            "starsEarned": stars,
            "feedback": feedback,
            "hint": hint,
            "xpAwarded": 0,
            "newXp": 0,
            "levelUp": False,
            "newLevel": 1,
            "newStreak": 0,
            "coinReward": 0,
            "starBonus": 0,
            "newBalance": 0,
            "unlockedAchievements": [],
            "message": (
                feedback or "Chính xác! Bạn đã hoàn thành màn chơi."
                if is_correct
                else (feedback or "Đáp án chưa chính xác. Thử lại nhé!")
            ),
            "gameCleared": False,
            "alreadyRewarded": False,
            "guest": True,
            "retryAllowed": not is_correct,
            "requiresAccount": True,
            "questionIndex": question_index,
            "totalQuestions": total_questions,
            "levelCompleted": guest_level_completed,
            "levelScore": score if guest_level_completed and total_questions == 1 else 0,
        }

    now_dt = datetime.utcnow()
    attempt_id = f"att_{uuid.uuid4().hex}"

    # Ensure fresh user object attached to current db session
    user = db.get(models.User, current_user.id) or current_user
    try:
        db.refresh(user)
    except Exception:
        pass

    # Quy tắc: sai trước đó rồi mới đúng -> tối đa 50% điểm câu này và 50% XP màn
    latest_q_attempt = (
        db.query(models.Attempt)
        .filter(
            models.Attempt.user_id == user.id,
            models.Attempt.game_id == body.gameId,
            models.Attempt.level_num == body.levelNum,
            models.Attempt.question_index == question_index,
        )
        .order_by(models.Attempt.created_at.desc(), models.Attempt.id.desc())
        .first()
    )
    had_prior_wrong = bool(latest_q_attempt is not None and not latest_q_attempt.completed)
    if is_correct and had_prior_wrong:
        score = max(0, max_pts // 2)
        stars = min(stars, 2)

    # Kiểm tra tính lũy đẳng (Idempotency) nếu client gửi clientAttemptId
    if body.clientAttemptId:
        existing_attempt = (
            db.query(models.Attempt)
            .filter_by(
                user_id=user.id,
                game_id=body.gameId,
                level_num=body.levelNum,
                id=f"att_client_{body.clientAttemptId}",
            )
            .first()
        )
        if existing_attempt:
            idem_done = {
                int(r[0] or 0)
                for r in db.query(models.Attempt.question_index)
                .filter(
                    models.Attempt.user_id == user.id,
                    models.Attempt.game_id == body.gameId,
                    models.Attempt.level_num == body.levelNum,
                    models.Attempt.completed == True,  # noqa: E712
                )
                .all()
            }
            idem_level_completed = bool(
                existing_attempt.completed
                and all(idx in idem_done for idx in range(total_questions))
            )
            idem_level_score = _level_best_score(
                db, user.id, body.gameId, body.levelNum, total_questions
            )
            return {
                "success": existing_attempt.completed,
                "score": existing_attempt.score,
                "isCorrect": existing_attempt.completed,
                "starsEarned": 3 if existing_attempt.completed else 0,
                "feedback": "Kết quả đã được ghi nhận trước đó.",
                "hint": None,
                "xpAwarded": 0,
                "newXp": user.xp or 0,
                "levelUp": False,
                "newLevel": user.level or 1,
                "newStreak": user.streak or 0,
                "coinReward": 0,
                "starBonus": 0,
                "newBalance": user.wallet.balance if user.wallet else 0,
                "unlockedAchievements": [],
                "message": "Kết quả đã được ghi nhận trước đó (Idempotent).",
                "gameCleared": False,
                "alreadyRewarded": True,
                "guest": is_guest_account,
                "retryAllowed": False,
                "requiresAccount": is_guest_account,
                "questionIndex": question_index,
                "totalQuestions": total_questions,
                "levelCompleted": idem_level_completed,
                "levelScore": idem_level_score,
            }
        attempt_id = f"att_client_{body.clientAttemptId}"

    # 3. Tính toán trạng thái hoàn thành game trước lượt này
    required_levels = _game_level_nums(game, levels=resolved_levels)
    prior_completed = _completed_level_nums(db, user.id, body.gameId, game=game, levels=resolved_levels)
    had_full_clear = bool(required_levels) and required_levels.issubset(prior_completed)

    # 4. Ghi nhận lượt làm bài vào Database (gắn game_version_id của snapshot và activity_id nếu có)
    attempt = models.Attempt(
        id=attempt_id,
        user_id=user.id,
        game_id=body.gameId,
        game_version_id=effective_gv.id if effective_gv else None,
        activity_id=active_classroom_activity.id if active_classroom_activity else None,
        level_num=body.levelNum,
        question_index=question_index,
        score=score,
        completed=is_correct,
        duration_secs=body.duration or 15,
        created_at=now_dt,
    )
    db.add(attempt)

    level_best_by_q: dict[int, int] = {}
    for q_idx_raw, q_score_raw in (
        db.query(models.Attempt.question_index, models.Attempt.score)
        .filter(
            models.Attempt.user_id == user.id,
            models.Attempt.game_id == body.gameId,
            models.Attempt.level_num == body.levelNum,
            models.Attempt.completed == True,  # noqa: E712
            models.Attempt.id != attempt_id,
        )
        .all()
    ):
        try:
            idx = int(q_idx_raw or 0)
        except (TypeError, ValueError):
            continue
        if not (0 <= idx < total_questions):
            continue
        try:
            val = int(q_score_raw or 0)
        except (TypeError, ValueError):
            val = 0
        if idx not in level_best_by_q or val > level_best_by_q[idx]:
            level_best_by_q[idx] = val

    completed_q_indices = set(level_best_by_q.keys())
    if is_correct:
        completed_q_indices.add(question_index)
        prev_best = level_best_by_q.get(question_index)
        if prev_best is None or score > prev_best:
            level_best_by_q[question_index] = score
    all_questions_done = all(idx in completed_q_indices for idx in range(total_questions))
    level_just_completed = bool(is_correct and all_questions_done)
    level_score = sum(level_best_by_q.get(i, 0) for i in range(total_questions))
    effective_level_score = level_score if is_correct else max(level_score, score)

    participant = None
    if active_classroom_activity:
        participant = (
            db.query(models.ActivityParticipant)
            .filter_by(activity_id=active_classroom_activity.id, user_id=user.id)
            .first()
        )
        if participant:
            if active_classroom_activity.max_attempts > 0 and (participant.attempt_count or 0) >= active_classroom_activity.max_attempts:
                raise HTTPException(
                    status_code=400,
                    detail=f"Bạn đã hết số lần làm bài cho hoạt động này (Tối đa {active_classroom_activity.max_attempts} lần)!",
                )
            participant.attempt_count = (participant.attempt_count or 0) + 1
            if not participant.first_attempt_at:
                participant.first_attempt_at = now_dt
            participant.last_attempt_at = now_dt
            # P0 Best score semantics: max score across all attempts (tổng điểm tốt nhất cả màn)
            participant.score = max(participant.score or 0, effective_level_score)
            if level_just_completed:
                participant.status = "completed"
                if not participant.completed_at:
                    participant.completed_at = now_dt
            elif participant.status == "joined":
                participant.status = "in_progress"
        else:
            participant = models.ActivityParticipant(
                id=f"ap_{active_classroom_activity.id}_{user.id}",
                activity_id=active_classroom_activity.id,
                classroom_id=active_classroom_activity.classroom_id,
                user_id=user.id,
                display_name=mem.display_name if (mem and mem.display_name) else (user.display_name or user.username or "Học sinh"),
                status="completed" if level_just_completed else "in_progress",
                score=effective_level_score,
                attempt_count=1,
                first_attempt_at=now_dt,
                last_attempt_at=now_dt,
                completed_at=now_dt if level_just_completed else None,
            )
            db.add(participant)

    db.flush()

    # Nếu câu trả lời không đúng -> không cộng tiến trình, không thưởng
    if not is_correct:
        db.commit()

        # Publish post-commit live event if active live session exists
        if active_live_session:
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    loop.create_task(live_manager.broadcast(
                        active_live_session.id,
                        "participant.progress",
                        {
                            "user_id": user.id,
                            "display_name": user.name or user.username,
                            "score": effective_level_score,
                            "current_level": body.levelNum,
                            "is_correct": False,
                            "status": "in_progress",
                        },
                    ))
            except Exception:
                pass

        return {
            "success": False,
            "score": score,
            "isCorrect": False,
            "starsEarned": stars,
            "feedback": feedback,
            "hint": hint,
            "xpAwarded": 0,
            "newXp": user.xp or 0,
            "levelUp": False,
            "newLevel": user.level or 1,
            "newStreak": user.streak or 0,
            "coinReward": 0,
            "starBonus": 0,
            "newBalance": user.wallet.balance if user.wallet else 0,
            "unlockedAchievements": [],
            "message": feedback or "Đáp án chưa chính xác. Thử lại nhé!",
            "gameCleared": False,
            "alreadyRewarded": False,
            "guest": is_guest_account,
            "retryAllowed": True,
            "requiresAccount": is_guest_account,
            "questionIndex": question_index,
            "totalQuestions": total_questions,
            "levelCompleted": False,
            "levelScore": effective_level_score,
        }

    # Trả lời đúng nhưng màn còn câu phía sau -> ghi nhận câu, chưa cộng XP/streak
    if not level_just_completed:
        db.commit()
        if active_live_session:
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    loop.create_task(live_manager.broadcast(
                        active_live_session.id,
                        "participant.progress",
                        {
                            "user_id": user.id,
                            "display_name": user.name or user.username,
                            "score": level_score,
                            "current_level": body.levelNum,
                            "is_correct": True,
                            "status": "in_progress",
                        },
                    ))
            except Exception:
                pass
        return {
            "success": True,
            "score": score,
            "isCorrect": True,
            "starsEarned": stars,
            "feedback": feedback,
            "hint": hint,
            "xpAwarded": 0,
            "newXp": user.xp or 0,
            "levelUp": False,
            "newLevel": user.level or 1,
            "newStreak": user.streak or 0,
            "coinReward": 0,
            "starBonus": 0,
            "newBalance": user.wallet.balance if user.wallet else 0,
            "unlockedAchievements": [],
            "message": f"Chính xác! Câu {question_index + 1}/{total_questions} hoàn thành. Làm tiếp câu tiếp theo nhé!",
            "gameCleared": False,
            "alreadyRewarded": False,
            "guest": is_guest_account,
            "retryAllowed": False,
            "requiresAccount": is_guest_account,
            "questionIndex": question_index,
            "totalQuestions": total_questions,
            "levelCompleted": False,
            "levelScore": level_score,
        }

    level_had_wrong = (
        db.query(models.Attempt.id)
        .filter(
            models.Attempt.user_id == user.id,
            models.Attempt.game_id == body.gameId,
            models.Attempt.level_num == body.levelNum,
            models.Attempt.completed == False,  # noqa: E712
            models.Attempt.id != attempt_id,
        )
        .first()
        is not None
    )

    # 5. Khi hoàn thành đúng màn: cập nhật tiến trình quest và vòng quay may mắn
    update_quest_progress(db, user.id, "play_count")
    if score >= 100 or is_correct:
        if game and (game.category or "iq").lower() in {"iq", "math", "toán", "toan"}:
            update_quest_progress(db, user.id, "score_reach")
    unlock_daily_spin(db, user.id)

    # 6. Thưởng XP theo từng màn (chỉ lần đầu hoàn thành màn), đồng bộ với tổng XP hiển thị
    now_completed = prior_completed | {body.levelNum}
    first_level_clear = bool(body.levelNum) and body.levelNum not in prior_completed
    first_full_clear = (
        bool(required_levels)
        and required_levels.issubset(now_completed)
        and not had_full_clear
    )

    xp_reward = 0
    coin_reward = 0
    star_bonus = 0
    if first_level_clear:
        configured_xp = level_xp_reward(level_data)
        # Sai rồi mới đúng trong cùng màn -> chỉ nhận tối đa 50% XP của màn
        xp_reward = (configured_xp // 2) if level_had_wrong else configured_xp
    if monetization_enabled() and first_full_clear:
        # Khi bật thanh toán thật: thưởng thêm Sao một lần khi clear toàn bộ game
        _, coin_reward = _game_completion_rewards(game, levels=resolved_levels)

    old_level = user.level or 1
    if xp_reward:
        user.xp = (user.xp or 0) + xp_reward
        user.level = (user.xp // XP_PER_LEVEL) + 1
    level_up = (user.level or 1) > old_level

    wallet = user.wallet
    if first_level_clear or coin_reward:
        locked_wallet = (
            db.query(models.Wallet)
            .filter(models.Wallet.user_id == user.id)
            .with_for_update()
            .first()
        )
        if locked_wallet:
            wallet = locked_wallet
        if coin_reward:
            if wallet is None:
                wallet = models.Wallet(user_id=user.id, balance=0)
                db.add(wallet)
                db.flush()
            before_coin = wallet.balance or 0
            wallet.balance = before_coin + coin_reward
            db.add(models.WalletTransaction(
                id=f"tx_rew_{uuid.uuid4().hex[:12]}",
                wallet_user_id=wallet.user_id,
                amount=coin_reward,
                type="thưởng chơi game",
                detail=f"Thưởng hoàn thành toàn bộ game {body.gameId} (+{coin_reward} Sao)",
                reference_type="game_completion",
                reference_id=body.gameId,
                balance_before=before_coin,
                balance_after=wallet.balance,
                created_at=now_dt,
            ))
        if first_level_clear:
            star_bonus, _ = award_star_bonus(
                db,
                user,
                reason=f"Hoàn thành màn {body.levelNum} của game {body.gameId}",
                reference_type="game_level",
                reference_id=f"{body.gameId}:{body.levelNum}",
                now_dt=now_dt,
                wallet=wallet,
            )

    # 6. Cập nhật chuỗi ngày học liên tục (Daily Streak)
    new_streak = update_daily_streak(user, now_dt)

    # 7. Tự động kiểm tra và mở khóa Danh hiệu thành tích
    unlocked_achievements = check_and_unlock_achievements(user, db)

    db.commit()
    db.refresh(user)

    # Publish post-commit live event if active live session exists
    if active_live_session:
        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                effective_score = participant.score if participant else effective_level_score
                loop.create_task(live_manager.broadcast(
                    active_live_session.id,
                    "participant.progress",
                    {
                        "user_id": user.id,
                        "display_name": user.name or user.username,
                        "score": effective_score,
                        "current_level": body.levelNum,
                        "is_correct": True,
                        "status": "completed",
                    },
                ))
        except Exception:
            pass


    if first_full_clear:
        if monetization_enabled() and coin_reward:
            message = f"Hoàn thành toàn bộ game! Nhận +{xp_reward} XP và +{coin_reward} Sao 🎉"
        else:
            message = f"Chúc mừng bạn đã hoàn thành toàn bộ trò chơi! Nhận +{xp_reward} XP 🎉"
    elif first_level_clear:
        remaining = len(required_levels - now_completed) if required_levels else 0
        bonus_text = f" và +{star_bonus} Sao thưởng" if star_bonus else ""
        message = (
            f"Hoàn thành màn {body.levelNum}! Nhận +{xp_reward} XP{bonus_text}. "
            f"Còn {remaining} màn nữa để hoàn thành trò chơi."
            if remaining
            else f"Hoàn thành màn {body.levelNum}! Nhận +{xp_reward} XP{bonus_text}."
        )
    else:
        message = f"Hoàn thành màn {body.levelNum}! Bạn đã hoàn thành màn này trước đó nên không cộng thêm XP."

    if level_up:
        message += f" Chúc mừng bé đã thăng lên Cấp {user.level}! 🌟"

    return {
        "success": True,
        "score": score,
        "isCorrect": True,
        "starsEarned": stars,
        "feedback": feedback,
        "hint": hint,
        "xpAwarded": xp_reward,
        "newXp": user.xp,
        "levelUp": level_up,
        "newLevel": user.level,
        "newStreak": new_streak,
        "coinReward": coin_reward,
        "starBonus": star_bonus,
        "newBalance": wallet.balance if wallet else 0,
        "unlockedAchievements": unlocked_achievements,
        "message": message,
        "gameCleared": bool(first_full_clear),
        "alreadyRewarded": bool(had_full_clear),
        "guest": is_guest_account,
        "retryAllowed": False,
        "requiresAccount": is_guest_account,
        "questionIndex": question_index,
        "totalQuestions": total_questions,
        "levelCompleted": True,
        "levelScore": level_score,
    }


@router.get("/api/attempts/history")
def get_attempt_history(
    userId: str,
    gameId: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Lấy lịch sử làm bài của học sinh theo từng trò chơi.
    Bảo vệ IDOR: chỉ cho phép xem lịch sử của chính mình hoặc admin.
    """
    if current_user.id != userId and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Bạn không có quyền xem lịch sử chơi của tài khoản khác!",
        )

    q = db.query(models.Attempt).filter(models.Attempt.user_id == userId)
    if gameId:
        q = q.filter(models.Attempt.game_id == gameId)

    history = q.order_by(models.Attempt.created_at.desc()).limit(limit).all()

    return [
        {
            "id": att.id,
            "gameId": att.game_id,
            "levelNum": att.level_num,
            "score": att.score,
            "completed": att.completed,
            "durationSecs": att.duration_secs,
            "activityId": att.activity_id,
            "createdAt": att.created_at.isoformat() if att.created_at else None,
        }
        for att in history
    ]
