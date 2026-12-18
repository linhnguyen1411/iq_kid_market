import hashlib
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session
from .. import models, schemas, config, game_config
from ..database import get_db

router = APIRouter(tags=["misc"])


@router.get("/api/features")
def get_public_features(db: Session = Depends(get_db)):
    """Cờ tính năng công khai cho frontend (không cần đăng nhập)."""
    return {
        "paymentsEnabled": bool(config.PAYMENTS_ENABLED),
        "unlockAll": game_config.beta_unlock_all_enabled(db),
        "hotline": config.HOTLINE,
        "brandName": config.BRAND_NAME,
        "brandOwner": config.BRAND_OWNER,
    }


def _public_rank_id(user_id: str) -> str:
    """Mã hiển thị ẩn danh cho bảng xếp hạng công khai (không lộ user id gốc của trẻ)."""
    return "anon_" + hashlib.sha256(f"iqkids_lb_{user_id}".encode("utf-8")).hexdigest()[:12]


@router.get("/api/scores/leaderboard")
def get_leaderboard(
    gameId: str | None = None,
    timeframe: str | None = "all_time",  # all_time | weekly | daily | monthly
    grade: int | None = None,
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """
    Bảng Xếp Hạng Đa Chiều:
    - Lọc theo trò chơi (gameId) hoặc bảng vinh danh toàn trường (XP & Streak).
    - Lọc theo khung thời gian (timeframe): Toàn thời gian (all_time), Tháng này (monthly), Tuần này (weekly), Hôm nay (daily).
    - Lọc theo Khối lớp (grade).
    """
    now = datetime.utcnow()

    # 1. Xếp hạng theo trò chơi cụ thể (Game-specific Leaderboard)
    # Quyền riêng tư trẻ em: chỉ hiển thị học sinh đã được phụ huynh bật đồng ý (opt-in),
    # dùng biệt danh (nickname) và KHÔNG công khai tên thật / username / khối lớp.
    if gameId and gameId != "all":
        q = (
            db.query(models.Attempt, models.User)
            .join(models.User, models.Attempt.user_id == models.User.id)
            .filter(models.Attempt.game_id == gameId)
            .filter(models.User.role == "student")
            .filter(models.User.leaderboard_opt_in == True)  # noqa: E712
        )

        if grade is not None:
            q = q.filter(models.User.grade == grade)

        if timeframe == "daily":
            start_date = now - timedelta(days=1)
            q = q.filter(models.Attempt.created_at >= start_date)
        elif timeframe == "weekly":
            start_date = now - timedelta(days=7)
            q = q.filter(models.Attempt.created_at >= start_date)
        elif timeframe == "monthly":
            start_date = now - timedelta(days=30)
            q = q.filter(models.Attempt.created_at >= start_date)

        rows = q.order_by(models.Attempt.score.desc(), models.Attempt.duration_secs.asc()).limit(limit).all()

        return [
            {
                "userId": _public_rank_id(user.id),
                "username": user.leaderboard_nickname or "Bạn nhỏ",
                "name": user.leaderboard_nickname or "Bạn nhỏ",
                "avatar": user.avatar or "smile_tiger",
                "grade": None,
                "gameId": attempt.game_id,
                "score": attempt.score,
                "levelNum": attempt.level_num,
                "xp": user.xp or 0,
                "streak": user.streak or 0,
                "level": user.level or 1,
                "date": attempt.created_at.isoformat() if attempt.created_at else None,
            }
            for attempt, user in rows
        ]

    # 2. Xếp hạng toàn diện theo Khung thời gian (Daily / Weekly / Monthly) hoặc Toàn thời gian (All-time)
    if timeframe in ("daily", "weekly", "monthly"):
        if timeframe == "daily":
            start_date = now - timedelta(days=1)
        elif timeframe == "weekly":
            start_date = now - timedelta(days=7)
        else:  # monthly
            start_date = now - timedelta(days=30)

        # Tổng hợp điểm Attempts hoàn thành trong khung thời gian
        score_subq = (
            db.query(
                models.Attempt.user_id.label("user_id"),
                func.sum(models.Attempt.score).label("period_score"),
            )
            .filter(models.Attempt.created_at >= start_date)
            .group_by(models.Attempt.user_id)
            .subquery()
        )

        q = (
            db.query(models.User, func.coalesce(score_subq.c.period_score, 0).label("score"))
            .join(score_subq, models.User.id == score_subq.c.user_id)
            .filter(models.User.role == "student")
            .filter(models.User.leaderboard_opt_in == True)  # noqa: E712
        )
        if grade is not None:
            q = q.filter(models.User.grade == grade)

        rows = (
            q.order_by(
                func.coalesce(score_subq.c.period_score, 0).desc(),
                models.User.streak.desc(),
                models.User.id.asc(),
            )
            .limit(limit)
            .all()
        )

        return [
            {
                "userId": _public_rank_id(u.id),
                "username": u.leaderboard_nickname or "Bạn nhỏ",
                "name": u.leaderboard_nickname or "Bạn nhỏ",
                "avatar": u.avatar or "smile_tiger",
                "grade": None,
                "gameId": "all",
                "score": int(period_score),
                "xp": u.xp or 0,
                "streak": u.streak or 0,
                "level": u.level or 1,
                "date": u.created_at.isoformat() if u.created_at else None,
            }
            for u, period_score in rows
        ]

    # Mặc định: Xếp hạng toàn thời gian theo tổng điểm XP & Cấp độ học sinh
    user_q = (
        db.query(models.User)
        .filter(models.User.role == "student")
        .filter(models.User.leaderboard_opt_in == True)  # noqa: E712
    )
    if grade is not None:
        user_q = user_q.filter(models.User.grade == grade)

    top_users = user_q.order_by(models.User.xp.desc(), models.User.streak.desc(), models.User.id.asc()).limit(limit).all()

    return [
        {
            "userId": _public_rank_id(u.id),
            "username": u.leaderboard_nickname or "Bạn nhỏ",
            "name": u.leaderboard_nickname or "Bạn nhỏ",
            "avatar": u.avatar or "smile_tiger",
            "grade": None,
            "gameId": "all",
            "score": u.xp or 0,
            "xp": u.xp or 0,
            "streak": u.streak or 0,
            "level": u.level or 1,
            "date": u.created_at.isoformat() if u.created_at else None,
        }
        for u in top_users
    ]


@router.get("/api/achievements")
def get_achievements(db: Session = Depends(get_db)):
    """Lấy danh sách tất cả các danh hiệu huy hiệu có trong hệ thống."""
    rows = db.query(models.Achievement).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "description": a.description,
            "badge_code": a.badge_code,
            "xp_bonus": a.xp_bonus,
            "icon": a.icon,
        }
        for a in rows
    ]


@router.get("/api/achievements/user/{user_id}")
def get_user_achievements(user_id: str, db: Session = Depends(get_db)):
    """
    Lấy danh sách toàn bộ huy hiệu kèm trạng thái đã mở khóa và % tiến độ của học sinh.
    """
    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy học sinh!")

    all_achievements = db.query(models.Achievement).all()
    user_achievements = {
        ua.achievement_id: ua.unlocked_at
        for ua in db.query(models.UserAchievement).filter_by(user_id=user_id).all()
    }

    # Thống kê tiến độ theo đúng badge_code seed
    from .attempts import _completed_level_nums, _game_level_nums

    game_clear_badges = {
        "math_pro": "g2",
        "memory_master": "g3",
        "logic_king": "g1",
        "real_iq_expert": "g_iq_thuc_te",
    }

    result = []
    for ach in all_achievements:
        is_unlocked = ach.id in user_achievements
        unlocked_at = user_achievements[ach.id].isoformat() if is_unlocked and user_achievements[ach.id] else None

        progress = 0
        if is_unlocked:
            progress = 100
        else:
            code = (ach.badge_code or "").strip().lower()
            if code in game_clear_badges:
                game = db.get(models.Game, game_clear_badges[code])
                required = _game_level_nums(game)
                done = _completed_level_nums(db, user_id, game_clear_badges[code]) if required else set()
                progress = min(100, int((len(done & required) / len(required)) * 100)) if required else 0
            elif code == "scratch_wizard":
                total = db.query(models.ScratchLesson).count() or 1
                done = (
                    db.query(models.UserScratchProgress)
                    .filter_by(user_id=user_id, completed=True)
                    .count()
                )
                progress = min(100, int((done / total) * 100))
            elif code == "daily_hunter":
                progress = min(100, int(((user.streak or 0) / 3) * 100))

        result.append({
            "id": ach.id,
            "title": ach.title,
            "description": ach.description,
            "badge_code": ach.badge_code,
            "icon": ach.icon or "🏆",
            "xp_bonus": ach.xp_bonus or 100,
            "unlocked": is_unlocked,
            "unlocked_at": unlocked_at,
            "progress_percent": progress,
        })

    return result

