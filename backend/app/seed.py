"""
Nạp dữ liệu khởi tạo vào Postgres:
  - User demo (học sinh, giáo viên, admin) + ví + giao dịch.
  - 5 game thật (100 màn chơi) + achievements + scratch courses, export nguyên vẹn từ seedData.ts -> seed_data.json,
    KHÔNG chép tay để tránh sai lệch nội dung tiếng Việt.

Chạy tay:  python -m app.seed
Tự chạy:  main.py gọi run_seed() khi khởi động nếu bảng users rỗng.
"""
import os
import sys
import json
from pathlib import Path
from datetime import datetime, timezone

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

from sqlalchemy.orm import Session
from . import models
from .auth_utils import hash_password

SEED_JSON_PATH = Path(__file__).parent / "seed_data.json"

DEFAULT_USERS = [
    {"id": "u1", "username": "kid_binh", "password_hash": hash_password("123456"),
     "name": "Thế Bình 🌟", "role": "student", "grade": 2, "avatar": "smile_tiger",
     "xp": 120, "level": 1, "streak": 3},
    {"id": "u2", "username": "giao_vien_lan", "password_hash": hash_password("123456"),
     "name": "Cô Lan Anh 👩‍🏫", "role": "teacher", "grade": None, "avatar": "logic_owl",
     "xp": 450, "level": 5, "streak": 0},
    {"id": "u3", "username": "kid_dung", "password_hash": hash_password("123456"),
     "name": "Minh Dũng 🦊", "role": "student", "grade": 3, "avatar": "cool_fox",
     "xp": 80, "level": 1, "streak": 1},
    {"id": "u_admin", "username": "admin", "password_hash": hash_password("123456"),
     "name": "Ban Quản Trị 🛡️", "role": "admin", "grade": None, "avatar": "brave_dragon",
     "xp": 0, "level": 1, "streak": 0},
]

DEFAULT_WALLETS = {
    "u1": {"balance": 90, "tx": [("tx_1", 90, "nạp tiền", "Được tặng ban đầu", "2026-06-22T10:00:00Z")]},
    "u2": {"balance": 500, "tx": [("tx_2", 500, "nạp tiền", "Nạp qua QR", "2026-06-22T08:00:00Z")]},
    "u3": {"balance": 1000, "tx": [("tx_3", 1000, "nạp tiền", "Được tặng ban đầu", "2026-06-22T07:15:00Z")]},
    "u_admin": {"balance": 0, "tx": []},
}

DEFAULT_PURCHASES = {
    "u1": ["g1"],
    "u2": ["g1", "g2", "g3"],
    "u3": ["g1", "g2"],
}

# Điểm cao mẫu để bảng xếp hạng có dữ liệu ngay từ đầu (username ảo, không gắn user_id thật)
DEMO_LEADERBOARD_ATTEMPTS = [
    {"id": "att_seed_1", "user_id": "u1", "game_id": "g1", "score": 280, "level_num": 5,
     "date": "2026-06-22T12:00:00"},
    {"id": "att_seed_2", "user_id": "u1", "game_id": "g2", "score": 120, "level_num": 2,
     "date": "2026-06-21T11:30:00"},
]


def _parse_dt(iso_str: str) -> datetime:
    return datetime.fromisoformat(iso_str.replace("Z", "+00:00")).replace(tzinfo=None)


def run_seed(db: Session, force: bool = False) -> None:
    if not force and db.query(models.User).count() > 0:
        print("[seed] DB đã có dữ liệu, bỏ qua seed.")
        return

    print("[seed] Đang nạp dữ liệu khởi tạo...")

    # ---- Users + Wallets ----
    for u in DEFAULT_USERS:
        db.merge(models.User(**u))

    for user_id, w in DEFAULT_WALLETS.items():
        db.merge(models.Wallet(user_id=user_id, balance=w["balance"]))
        for tx_id, amount, tx_type, detail, date_str in w["tx"]:
            db.merge(models.WalletTransaction(
                id=tx_id, wallet_user_id=user_id, amount=amount, type=tx_type,
                detail=detail, created_at=_parse_dt(date_str),
            ))

    db.flush()

    # ---- Purchases mặc định ----
    for user_id, game_ids in DEFAULT_PURCHASES.items():
        for game_id in game_ids:
            exists = db.query(models.Purchase).filter_by(user_id=user_id, game_id=game_id).first()
            if not exists:
                db.add(models.Purchase(user_id=user_id, game_id=game_id, purchased_price=0))

    # ---- Games / Achievements / Scratch courses (từ seed_data.json export) ----
    if SEED_JSON_PATH.exists():
        seed = json.loads(SEED_JSON_PATH.read_text(encoding="utf-8"))

        for g in seed["games"]:
            db.merge(models.Game(
                id=g["id"],
                title=g["title"],
                description=g.get("description"),
                detailed_description=g.get("detailed_description"),
                thumbnail=g.get("thumbnail"),
                price=g.get("price", 0),
                grade_from=g.get("grade_from", 1),
                grade_to=g.get("grade_to", 9),
                template_code=g["template_code"],
                category=g.get("category", "iq"),
                creator_id=None,
                creator_name=None,
                review_status="approved",
                is_published=g.get("is_published", True),
                # Không nạp số liệu mẫu giả (lượt chơi, đánh giá) như dữ liệu thật
                rating_avg=0,
                plays_count=0,
                is_seed=True,
                levels=g.get("levels", []),
            ))

        for a in seed["achievements"]:
            db.merge(models.Achievement(
                id=a["id"], title=a["title"], description=a.get("description"),
                badge_code=a.get("badge_code"), xp_bonus=a.get("xp_bonus", 100), icon=a.get("icon"),
            ))

        for c in seed["scratch_courses"]:
            db.merge(models.ScratchCourse(
                id=c["id"], title=c["title"], description=c.get("description"),
                thumbnail=c.get("thumbnail"), difficulty=c.get("difficulty", "Cơ bản"),
                total_lessons=c.get("total_lessons", len(c.get("lessons", []))),
                course_type=c.get("course_type", "algorithm_maze"),
                price=c.get("price", 0),
            ))
            db.flush()
            for l in c.get("lessons", []):
                existing = db.query(models.ScratchLesson).filter_by(
                    course_id=c["id"], lesson_num=l["lesson_num"]
                ).first()
                if not existing:
                    db.add(models.ScratchLesson(
                        course_id=c["id"], lesson_num=l["lesson_num"], title=l["title"],
                        content=l.get("content"), target_block_sequence=l.get("target_block_sequence"),
                        start_scene_json=l.get("start_scene_json"), xp_reward=l.get("xp_reward", 30),
                        engine_type=l.get("engine_type", "algorithm_maze"),
                    ))
                else:
                    existing.title = l["title"]
                    existing.content = l.get("content")
                    existing.target_block_sequence = l.get("target_block_sequence")
                    existing.start_scene_json = l.get("start_scene_json")
                    existing.xp_reward = l.get("xp_reward", 30)
                    existing.engine_type = l.get("engine_type", "algorithm_maze")
            db.flush()
    else:
        print(f"[seed] CẢNH BÁO: không tìm thấy {SEED_JSON_PATH}, bỏ qua games/achievements/scratch courses.")

    # ---- Demo attempts cho leaderboard có dữ liệu ----
    for att in DEMO_LEADERBOARD_ATTEMPTS:
        exists = db.get(models.Attempt, att["id"])
        if not exists:
            db.add(models.Attempt(
                id=att["id"], user_id=att["user_id"], game_id=att["game_id"],
                level_num=att["level_num"], score=att["score"], completed=True,
                duration_secs=60, created_at=_parse_dt(att["date"]),
            ))

    # ---- Game Blueprints & Categories ----
    ensure_game_categories(db)
    ensure_game_blueprints(db)

    # ---- Daily Quests mặc định ----
    from .daily_quests import QUEST_DEFINITIONS
    for q in QUEST_DEFINITIONS:
        db.merge(models.DailyQuest(**q))

    db.commit()
    print("[seed] Hoàn tất.")


def ensure_admin_user(db: Session) -> None:
    """Đảm bảo tài khoản admin luôn tồn tại (kể cả khi DB đã seed từ trước)."""
    admin = db.query(models.User).filter((models.User.username == "admin") | (models.User.id == "u_admin")).first()
    if admin:
        changed = False
        if admin.role != "admin":
            admin.role = "admin"
            changed = True
        if admin.username != "admin":
            admin.username = "admin"
            changed = True
        if changed:
            db.commit()
    else:
        admin_data = next(u for u in DEFAULT_USERS if u["username"] == "admin")
        db.add(models.User(**admin_data))
        db.commit()
        print("[seed] Đã tạo tài khoản admin mặc định (admin / 123456).")

    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == "u_admin").first()
    if not wallet:
        db.add(models.Wallet(user_id="u_admin", balance=0))
        db.commit()

    # Kho Bạc Nền Tảng (System Platform Treasury)
    treasury_user = db.query(models.User).filter(models.User.id == "system_treasury").first()
    if not treasury_user:
        db.add(models.User(
            id="system_treasury",
            username="system_treasury",
            name="Kho Bạc Nền Tảng (Treasury)",
            role="system",
            password_hash="",
            is_guest=False,
        ))
        db.commit()

    treasury_wallet = db.query(models.Wallet).filter(models.Wallet.user_id == "system_treasury").first()
    if not treasury_wallet:
        db.add(models.Wallet(user_id="system_treasury", balance=0, currency="VND"))
        db.commit()

    # Cài đặt nền tảng mặc định (Platform Settings)
    default_settings = [
        ("classroom_enabled", "true", "Cho phép tính năng Lớp học trực tuyến"),
        ("classroom_price_stars", "0", "Chi phí mở lớp học (0 = miễn phí)"),
        ("classroom_max_students", "50", "Số lượng học sinh tối đa mỗi lớp"),
        ("creator_revenue_share_percent", "80", "Tỷ lệ chia sẻ doanh thu cho tác giả game (%)"),
        ("beta_unlock_all", "true", "Giai đoạn beta: mở khóa toàn bộ trò chơi và bài học miễn phí"),
    ]
    for s_key, s_val, s_desc in default_settings:
        existing_setting = db.query(models.PlatformSetting).filter(models.PlatformSetting.key == s_key).first()
        if not existing_setting:
            db.add(models.PlatformSetting(key=s_key, value=s_val, description=s_desc))
    db.commit()

    # Không tự động chuyển tài khoản phụ huynh thành học sinh:
    # vai trò parent là chủ tài khoản hợp lệ, quản lý hồ sơ con qua /api/parent.


DEFAULT_GAME_CATEGORIES = [
    {
        "code": "iq",
        "label": "Tư Duy IQ Não Bộ",
        "icon": "🧠",
        "description": "Rèn luyện tư duy logic, nhận biết hình ảnh và giải đố.",
        "sort_order": 1,
    },
    {
        "code": "math",
        "label": "Toán Học Logic",
        "icon": "🔢",
        "description": "Phép tính, dãy số và bài toán tương tác.",
        "sort_order": 2,
    },
    {
        "code": "scratch",
        "label": "Lập Trình & Thuật Toán",
        "icon": "💻",
        "description": "Học tư duy thuật toán, mê cung logic và lập trình kéo thả khối lệnh Scratch.",
        "sort_order": 3,
    },
    {
        "code": "vietnamese",
        "label": "Tiếng Việt & Ngôn Ngữ",
        "icon": "📖",
        "description": "Từ vựng, đọc hiểu và ngôn ngữ.",
        "sort_order": 4,
    },
    {
        "code": "english",
        "label": "Tiếng Anh Tiểu Học",
        "icon": "🇬🇧",
        "description": "Từ vựng tiếng Anh, ghép từ, phát âm và ngữ pháp cơ bản theo chuẩn SGK.",
        "sort_order": 5,
    },
]


def ensure_game_categories(db: Session) -> None:
    """Luôn đảm bảo có danh mục thể loại mặc định (upsert nhẹ label/icon)."""
    for row in DEFAULT_GAME_CATEGORIES:
        existing = db.get(models.GameCategory, row["code"])
        if existing:
            existing.label = row["label"]
            existing.icon = row.get("icon") or existing.icon
            if row.get("description"):
                existing.description = row["description"]
            if existing.sort_order is None:
                existing.sort_order = row.get("sort_order", 0)
        else:
            db.add(
                models.GameCategory(
                    code=row["code"],
                    label=row["label"],
                    icon=row.get("icon", "🎮"),
                    description=row.get("description"),
                    sort_order=row.get("sort_order", 0),
                    is_active=True,
                )
            )
    db.commit()


DEFAULT_GAME_BLUEPRINTS = [
    {
        "id": "bp_math_g1_count",
        "title": "Toán 1: Đếm số và So sánh lượng (1-20)",
        "description": "Công thức rèn luyện kỹ năng đếm, nhận biết mặt số và so sánh số lượng đồ vật trong phạm vi 20.",
        "grade": 1,
        "subject": "math",
        "topic": "Đếm số và So sánh",
        "target_engine": "quiz",
        "total_questions": 10,
        "rule_config": {
            "difficulty_distribution": {"1": 6, "2": 4, "3": 0},
            "time_limit_sec": 30,
            "rewards": {"xp": 80, "coins": 20},
        },
        "is_active": True,
    },
    {
        "id": "bp_math_g2_addition",
        "title": "Toán 2: Bảng cộng trừ có nhớ trong phạm vi 100",
        "description": "Công thức thực hành phép cộng và phép trừ có nhớ với các số tự nhiên có 2 chữ số.",
        "grade": 2,
        "subject": "math",
        "topic": "Phép cộng trừ có nhớ",
        "target_engine": "math",
        "total_questions": 10,
        "rule_config": {
            "difficulty_distribution": {"1": 4, "2": 4, "3": 2},
            "time_limit_sec": 45,
            "rewards": {"xp": 100, "coins": 25},
        },
        "is_active": True,
    },
    {
        "id": "bp_viet_g3_vocab",
        "title": "Tiếng Việt 3: Mở rộng vốn từ & Luyện từ và câu",
        "description": "Công thức củng cố vốn từ ngữ chỉ sự vật, hoạt động, đặc điểm và ghép câu hoàn chỉnh.",
        "grade": 3,
        "subject": "vietnamese",
        "topic": "Mở rộng vốn từ",
        "target_engine": "matching",
        "total_questions": 10,
        "rule_config": {
            "difficulty_distribution": {"1": 4, "2": 4, "3": 2},
            "time_limit_sec": 40,
            "rewards": {"xp": 100, "coins": 25},
        },
        "is_active": True,
    },
    {
        "id": "bp_sci_g4_nature",
        "title": "Khoa học 4: Động thực vật & Môi trường sống",
        "description": "Công thức khám phá thế giới tự nhiên, phân loại động thực vật và chuỗi thức ăn sinh thái.",
        "grade": 4,
        "subject": "science",
        "topic": "Tự nhiên và Môi trường sống",
        "target_engine": "quiz",
        "total_questions": 10,
        "rule_config": {
            "difficulty_distribution": {"1": 3, "2": 4, "3": 3},
            "time_limit_sec": 30,
            "rewards": {"xp": 120, "coins": 30},
        },
        "is_active": True,
    },
    {
        "id": "bp_logic_g5_sequence",
        "title": "Logic 5: Quy luật dãy số & Tư duy trừu tượng",
        "description": "Công thức thử thách tư duy phân tích dãy số quy luật, hình học trực quan và suy luận logic.",
        "grade": 5,
        "subject": "logic",
        "topic": "Quy luật dãy số",
        "target_engine": "sequence",
        "total_questions": 10,
        "rule_config": {
            "difficulty_distribution": {"1": 2, "2": 5, "3": 3},
            "time_limit_sec": 60,
            "rewards": {"xp": 150, "coins": 35},
        },
        "is_active": True,
    },
]


def ensure_game_blueprints(db: Session) -> None:
    """Đảm bảo các Blueprint Presets tiêu chuẩn (GDPT K-5) luôn có sẵn."""
    for row in DEFAULT_GAME_BLUEPRINTS:
        existing = db.get(models.GameBlueprint, row["id"])
        if not existing:
            db.add(
                models.GameBlueprint(
                    id=row["id"],
                    title=row["title"],
                    description=row.get("description"),
                    grade=row["grade"],
                    subject=row["subject"],
                    topic=row["topic"],
                    target_engine=row["target_engine"],
                    total_questions=row.get("total_questions", 10),
                    rule_config=row.get("rule_config", {}),
                    is_active=row.get("is_active", True),
                )
            )
    db.commit()


def ensure_scratch_catalog(db: Session) -> None:
    """Đảm bảo các khóa học Scratch, bài học, huy hiệu và nhiệm vụ mới luôn được đồng bộ khi khởi động."""
    if not SEED_JSON_PATH.exists():
        return

    try:
        seed = json.loads(SEED_JSON_PATH.read_text(encoding="utf-8"))

        for a in seed.get("achievements", []):
            existing = db.get(models.Achievement, a["id"])
            if not existing:
                db.add(models.Achievement(
                    id=a["id"], title=a["title"], description=a.get("description"),
                    badge_code=a.get("badge_code"), xp_bonus=a.get("xp_bonus", 100), icon=a.get("icon"),
                ))
            else:
                existing.title = a["title"]
                existing.description = a.get("description")
                existing.badge_code = a.get("badge_code")
                existing.xp_bonus = a.get("xp_bonus", 100)
                existing.icon = a.get("icon")

        for c in seed.get("scratch_courses", []):
            db.merge(models.ScratchCourse(
                id=c["id"], title=c["title"], description=c.get("description"),
                thumbnail=c.get("thumbnail"), difficulty=c.get("difficulty", "Cơ bản"),
                total_lessons=c.get("total_lessons", len(c.get("lessons", []))),
                course_type=c.get("course_type", "algorithm_maze"),
                price=c.get("price", 0),
            ))
            db.flush()
            for l in c.get("lessons", []):
                existing = db.query(models.ScratchLesson).filter_by(
                    course_id=c["id"], lesson_num=l["lesson_num"]
                ).first()
                if not existing:
                    db.add(models.ScratchLesson(
                        course_id=c["id"], lesson_num=l["lesson_num"], title=l["title"],
                        content=l.get("content"), target_block_sequence=l.get("target_block_sequence"),
                        start_scene_json=l.get("start_scene_json"), xp_reward=l.get("xp_reward", 30),
                        engine_type=l.get("engine_type", "algorithm_maze"),
                    ))
                else:
                    existing.title = l["title"]
                    existing.content = l.get("content")
                    existing.target_block_sequence = l.get("target_block_sequence")
                    existing.start_scene_json = l.get("start_scene_json")
                    existing.xp_reward = l.get("xp_reward", 30)
                    existing.engine_type = l.get("engine_type", "algorithm_maze")
            db.flush()

        from .daily_quests import QUEST_DEFINITIONS
        for q in QUEST_DEFINITIONS:
            db.merge(models.DailyQuest(**q))

        db.commit()
    except Exception as e:
        print(f"[seed_catalog] Lỗi cập nhật scratch catalog: {e}")
        db.rollback()
def cleanup_demo_metrics(db: Session) -> None:
    """Đặt lại chỉ số mẫu giả (lượt chơi/đánh giá) của game seed về 0 để không hiển thị như số liệu thật."""
    try:
        changed = (
            db.query(models.Game)
            .filter(models.Game.is_seed == True)  # noqa: E712
            .filter((models.Game.plays_count != 0) | (models.Game.rating_avg != 0))
            .update({"plays_count": 0, "rating_avg": 0}, synchronize_session=False)
        )
        # Tài khoản seed demo không tự bật bảng xếp hạng công khai
        db.query(models.User).filter(models.User.id.in_(["u1", "u3"])).update(
            {"leaderboard_opt_in": False, "leaderboard_nickname": None},
            synchronize_session=False,
        )
        if changed:
            db.commit()
    except Exception as e:
        print(f"[seed_cleanup] Bỏ qua dọn chỉ số mẫu: {e}")
        db.rollback()


if __name__ == "__main__":
    from .database import SessionLocal, engine, Base
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        run_seed(session, force=True)
        ensure_admin_user(session)
