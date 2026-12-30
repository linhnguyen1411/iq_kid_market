from datetime import datetime
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, ForeignKey, DateTime, Text, JSON,
    UniqueConstraint, CheckConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(String(50), primary_key=True)  # "u1", "u2"...
    username = Column(String(50), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=True)  # Hash mật khẩu an toàn bằng bcrypt
    name = Column(String(150), nullable=False)
    role = Column(String(20), nullable=False, default="student", index=True)  # parent|student|teacher|creator|admin
    grade = Column(Integer, nullable=True, index=True)
    avatar = Column(String(50), default="smile_tiger")
    xp = Column(Integer, default=0, index=True)
    level = Column(Integer, default=1)
    streak = Column(Integer, default=0, index=True)
    last_active_date = Column(DateTime, nullable=True)
    is_guest = Column(Boolean, default=False, nullable=False, index=True)
    email = Column(String(200), nullable=True, index=True)
    phone = Column(String(30), nullable=True)
    parent_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    consent_accepted_at = Column(DateTime, nullable=True)
    consent_version = Column(String(30), nullable=True)
    guardian_consent_accepted_at = Column(DateTime, nullable=True)
    leaderboard_opt_in = Column(Boolean, default=False, nullable=False, index=True)
    leaderboard_nickname = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    wallet = relationship("Wallet", uselist=False, back_populates="user", cascade="all, delete-orphan")
    purchases = relationship("Purchase", foreign_keys="[Purchase.user_id]", back_populates="user", cascade="all, delete-orphan")
    attempts = relationship("Attempt", back_populates="user", cascade="all, delete-orphan")
    games_created = relationship("Game", back_populates="creator")
    questions = relationship("Question", back_populates="creator")
    topup_intents = relationship("TopupIntent", back_populates="user", cascade="all, delete-orphan")
    classroom_memberships = relationship("ClassroomMember", back_populates="user", cascade="all, delete-orphan")
    created_classrooms = relationship("Classroom", back_populates="teacher")
    activity_participations = relationship("ActivityParticipant", back_populates="user", cascade="all, delete-orphan")
    idempotency_keys = relationship("IdempotencyKey", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class Wallet(Base):
    __tablename__ = "wallets"

    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    balance = Column(Integer, default=0)
    currency = Column(String(10), default="VND")

    user = relationship("User", back_populates="wallet")
    transactions = relationship(
        "WalletTransaction", back_populates="wallet",
        cascade="all, delete-orphan", order_by="desc(WalletTransaction.created_at)"
    )

    __table_args__ = (
        CheckConstraint("balance >= 0", name="chk_wallet_balance_non_negative"),
    )


class WalletTransaction(Base):
    __tablename__ = "wallet_transactions"

    id = Column(String(50), primary_key=True)  # "tx_<timestamp>"
    wallet_user_id = Column(String(50), ForeignKey("wallets.user_id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)  # dương = nạp, âm = trừ
    type = Column(String(50))  # "nạp tiền" | "mua game" | "nhận doanh thu" | "doanh thu nền tảng"
    detail = Column(String(255))
    reference_type = Column(String(50), nullable=True, index=True)
    reference_id = Column(String(80), nullable=True, index=True)
    balance_before = Column(Integer, nullable=True)
    balance_after = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    wallet = relationship("Wallet", back_populates="transactions")

    __table_args__ = (
        CheckConstraint("amount != 0", name="chk_wallet_transaction_amount_non_zero"),
    )


class TopupIntent(Base):
    __tablename__ = "topup_intents"

    id = Column(String(60), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    cash_amount = Column(Integer, nullable=False)
    iq_star_amount = Column(Integer, nullable=False)
    bonus_amount = Column(Integer, default=0, nullable=False)
    status = Column(String(20), default="PENDING", nullable=False, index=True)  # PENDING | COMPLETED | REJECTED | CANCELLED | EXPIRED
    payment_reference = Column(String(100), nullable=True, index=True)
    created_by = Column(String(50), nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    confirmed_by = Column(String(50), nullable=True)
    reviewed_by = Column(String(50), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    review_note = Column(String(255), nullable=True)

    user = relationship("User", back_populates="topup_intents")
    events = relationship(
        "TopupOrderEvent",
        back_populates="intent",
        cascade="all, delete-orphan",
        order_by="TopupOrderEvent.created_at.asc()",
    )


class TopupOrderEvent(Base):
    """Nhật ký thao tác trên đơn nạp ví thủ công (tạo/duyệt/từ chối/hủy)."""
    __tablename__ = "topup_order_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    intent_id = Column(String(60), ForeignKey("topup_intents.id", ondelete="CASCADE"), nullable=False, index=True)
    action = Column(String(30), nullable=False)  # CREATED | APPROVED | REJECTED | CANCELLED | EXPIRED
    actor_id = Column(String(50), nullable=True, index=True)
    note = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    intent = relationship("TopupIntent", back_populates="events")


class IdempotencyKey(Base):
    """Bản ghi lưu vết Idempotency-Key cho các giao dịch tài chính chống trùng lặp."""
    __tablename__ = "idempotency_keys"

    id = Column(String(150), primary_key=True)  # "{user_id}:{key}"
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    key = Column(String(100), nullable=False)
    endpoint = Column(String(100), nullable=False)
    request_hash = Column(String(64), nullable=False)
    response_code = Column(Integer, nullable=True)
    response_body = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    expires_at = Column(DateTime, nullable=False)

    user = relationship("User", back_populates="idempotency_keys")

    __table_args__ = (
        UniqueConstraint("user_id", "key", name="uq_user_idempotency_key"),
    )


class Game(Base):
    __tablename__ = "games"

    id = Column(String(80), primary_key=True)
    title = Column(String(200), nullable=False)
    description = Column(Text)
    detailed_description = Column(Text)
    thumbnail = Column(String(20))
    price = Column(Integer, default=0, index=True)
    grade_from = Column(Integer, default=1, index=True)
    grade_to = Column(Integer, default=9, index=True)
    template_code = Column(String(50), nullable=False, index=True)  # matching|sequence|memory|quiz|...
    category = Column(String(50), default="iq", index=True)
    creator_id = Column(String(50), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    creator_name = Column(String(150), nullable=True)
    review_status = Column(String(30), default="approved", index=True)  # pending_review|approved|rejected
    review_feedback = Column(Text, nullable=True)
    is_published = Column(Boolean, default=True, index=True)
    is_seed = Column(Boolean, default=False)  # true = game gốc trong seedData, không cho xoá
    rating_avg = Column(Float, default=4.5, index=True)
    plays_count = Column(Integer, default=0)
    # Levels + questions lồng nhau, schema câu hỏi rất linh hoạt (10 loại game engine, mỗi loại field khác nhau)
    # -> lưu nguyên khối JSONB thay vì chuẩn hoá hết ra bảng con, tránh join phức tạp không cần thiết cho MVP.
    current_version_num = Column(Integer, default=1)
    levels = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    creator = relationship("User", back_populates="games_created")
    purchases = relationship("Purchase", back_populates="game", cascade="all, delete-orphan")
    attempts = relationship("Attempt", back_populates="game", cascade="all, delete-orphan")
    versions = relationship(
        "GameVersion",
        back_populates="game",
        cascade="all, delete-orphan",
        order_by="desc(GameVersion.version_num)",
    )


class GameVersion(Base):
    """
    Bản chụp snapshot phiên bản game bất biến (Immutable Published Snapshot)
    hoặc bản thảo đang soạn thảo (Draft Version).
    """
    __tablename__ = "game_versions"

    id = Column(String(80), primary_key=True)  # "gv_<game_id>_v<version_num>"
    game_id = Column(String(80), ForeignKey("games.id", ondelete="CASCADE"), nullable=False, index=True)
    version_num = Column(Integer, nullable=False)
    status = Column(String(30), nullable=False, default="draft", index=True)  # draft|pending_review|published|rejected|archived
    levels = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    detailed_description = Column(Text, nullable=True)
    price = Column(Integer, default=0)
    template_code = Column(String(50), nullable=False)
    category = Column(String(50), default="iq")
    quality_score = Column(Integer, nullable=True)
    changelog = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    published_at = Column(DateTime, nullable=True)

    game = relationship("Game", back_populates="versions")
    attempts = relationship("Attempt", back_populates="game_version")
    purchases = relationship("Purchase", back_populates="game_version")

    __table_args__ = (
        UniqueConstraint("game_id", "version_num", name="uq_game_version_num"),
    )


class GameCategory(Base):
    """Thể loại game — admin quản lý tại CMS (Chợ Game lọc theo code)."""
    __tablename__ = "game_categories"

    code = Column(String(50), primary_key=True)  # slug: iq, math, scratch...
    label = Column(String(150), nullable=False)
    icon = Column(String(20), default="🎮")
    description = Column(Text, nullable=True)
    sort_order = Column(Integer, default=0, index=True)
    is_active = Column(Boolean, default=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Purchase(Base):
    __tablename__ = "purchases"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    game_id = Column(String(80), ForeignKey("games.id", ondelete="CASCADE"), nullable=False, index=True)
    game_version_id = Column(String(80), ForeignKey("game_versions.id", ondelete="SET NULL"), nullable=True)
    purchased_price = Column(Integer, default=0)
    creator_id = Column(String(50), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    creator_revenue_share_percent = Column(Integer, default=80, nullable=False)
    creator_amount = Column(Integer, default=0, nullable=False)
    platform_amount = Column(Integer, default=0, nullable=False)
    currency = Column(String(10), default="VND", nullable=False)
    purchased_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", foreign_keys=[user_id], back_populates="purchases")
    creator = relationship("User", foreign_keys=[creator_id])
    game = relationship("Game", back_populates="purchases")
    game_version = relationship("GameVersion", back_populates="purchases")

    __table_args__ = (
        UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase"),
        CheckConstraint("purchased_price >= 0", name="chk_purchase_price_non_negative"),
        CheckConstraint("creator_amount >= 0", name="chk_purchase_creator_amount_non_negative"),
        CheckConstraint("platform_amount >= 0", name="chk_purchase_platform_amount_non_negative"),
        CheckConstraint("creator_amount + platform_amount = purchased_price", name="chk_purchase_split_sum"),
    )


class Attempt(Base):
    __tablename__ = "attempts"

    id = Column(String(50), primary_key=True)  # "att_<timestamp>"
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    game_id = Column(String(80), ForeignKey("games.id", ondelete="CASCADE"), nullable=False, index=True)
    game_version_id = Column(String(80), ForeignKey("game_versions.id", ondelete="SET NULL"), nullable=True)
    level_num = Column(Integer, nullable=False)
    question_index = Column(Integer, nullable=False, default=0, server_default="0")
    score = Column(Integer, default=0, index=True)
    completed = Column(Boolean, default=False)
    duration_secs = Column(Integer, default=0)
    activity_id = Column(String(50), ForeignKey("classroom_activities.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    user = relationship("User", back_populates="attempts")
    game = relationship("Game", back_populates="attempts")
    game_version = relationship("GameVersion", back_populates="attempts")
    activity = relationship("ClassroomActivity", back_populates="attempts")


class Achievement(Base):
    __tablename__ = "achievements"

    id = Column(String(30), primary_key=True)
    title = Column(String(150), nullable=False)
    description = Column(String(255))
    badge_code = Column(String(50))
    xp_bonus = Column(Integer, default=100)
    icon = Column(String(20))


class UserAchievement(Base):
    __tablename__ = "user_achievements"

    id = Column(String(100), primary_key=True)  # "ua_<uuid_hex>"
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    achievement_id = Column(String(30), ForeignKey("achievements.id", ondelete="CASCADE"), nullable=False)
    unlocked_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", backref="unlocked_achievements")
    achievement = relationship("Achievement")


class Notification(Base):
    """Thông báo trong ứng dụng (chuông) cho giáo viên/tác giả và người dùng."""
    __tablename__ = "notifications"

    id = Column(String(60), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(50), nullable=False, default="system")
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    link = Column(String(255), nullable=True)
    reference_type = Column(String(50), nullable=True)
    reference_id = Column(String(80), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    read_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="notifications")


class ScratchCourse(Base):
    __tablename__ = "scratch_courses"

    id = Column(String(30), primary_key=True)
    title = Column(String(200), nullable=False)
    description = Column(Text)
    thumbnail = Column(String(20))
    difficulty = Column(String(50), default="Cơ bản")
    total_lessons = Column(Integer, default=0)
    course_type = Column(String(50), default="algorithm_maze", nullable=True)
    price = Column(Integer, default=0)

    lessons = relationship(
        "ScratchLesson", back_populates="course",
        cascade="all, delete-orphan", order_by="ScratchLesson.lesson_num"
    )


class CoursePurchase(Base):
    __tablename__ = "course_purchases"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(String(30), ForeignKey("scratch_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    purchased_price = Column(Integer, default=0)
    purchased_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", backref="course_purchases")
    course = relationship("ScratchCourse")

    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uq_user_course_purchase"),
    )


class ScratchLesson(Base):
    __tablename__ = "scratch_lessons"

    id = Column(Integer, primary_key=True, autoincrement=True)
    course_id = Column(String(30), ForeignKey("scratch_courses.id", ondelete="CASCADE"), nullable=False)
    lesson_num = Column(Integer, nullable=False)
    title = Column(String(200), nullable=False)
    content = Column(Text)
    target_block_sequence = Column(Text)
    start_scene_json = Column(Text)
    xp_reward = Column(Integer, default=30)
    engine_type = Column(String(50), default="algorithm_maze", nullable=True)
    lesson_code = Column(String(80), nullable=True)
    status = Column(String(20), default="published", nullable=False, server_default="published")
    grade_level = Column(Integer, nullable=True)
    goal = Column(Text, nullable=True)
    hints_json = Column(Text, nullable=True)
    stage_config_json = Column(Text, nullable=True)

    course = relationship("ScratchCourse", back_populates="lessons")


class UserScratchProgress(Base):
    __tablename__ = "user_scratch_progress"

    id = Column(String(60), primary_key=True)  # "usp_<user_id>_<course_id>_<lesson_num>"
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(String(30), ForeignKey("scratch_courses.id", ondelete="CASCADE"), nullable=False)
    lesson_id = Column(Integer, ForeignKey("scratch_lessons.id", ondelete="CASCADE"), nullable=False)
    lesson_num = Column(Integer, nullable=False)
    completed = Column(Boolean, default=True)
    stars_earned = Column(Integer, default=3)
    submitted_sequence = Column(Text, nullable=True)
    completed_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", backref="scratch_progress")
    course = relationship("ScratchCourse")
    lesson = relationship("ScratchLesson")

    __table_args__ = (
        UniqueConstraint("user_id", "course_id", "lesson_num", name="uq_user_course_lesson"),
    )


class ScratchProject(Base):
    __tablename__ = "scratch_projects"

    id = Column(String(60), primary_key=True)  # "sp_<user_id>_<timestamp>"
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False, default="Dự Án Scratch Của Bé")
    description = Column(Text, nullable=True)
    thumbnail = Column(String(20), default="🐒")
    project_data = Column(Text, nullable=False)  # JSON string lưu workspace XML, sprite state, telemetry
    is_public = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", backref="scratch_projects")


class DailyQuest(Base):
    __tablename__ = "daily_quests"

    id = Column(String(50), primary_key=True)
    title = Column(String(150), nullable=False)
    description = Column(String(255), nullable=False)
    type = Column(String(40), nullable=False, unique=True, index=True)
    target_count = Column(Integer, nullable=False)
    xp_reward = Column(Integer, default=0)
    coin_reward = Column(Integer, default=0)
    is_active = Column(Boolean, default=True, nullable=False)


class UserDailyQuest(Base):
    __tablename__ = "user_daily_quests"
    __table_args__ = (
        UniqueConstraint("user_id", "quest_id", "quest_date", name="uq_user_daily_quest_day"),
    )

    id = Column(String(80), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    quest_id = Column(String(50), ForeignKey("daily_quests.id", ondelete="CASCADE"), nullable=False, index=True)
    current_progress = Column(Integer, default=0, nullable=False)
    status = Column(String(20), default="IN_PROGRESS", nullable=False, index=True)
    quest_date = Column(DateTime, nullable=False, index=True)

    quest = relationship("DailyQuest")
    user = relationship("User")


class UserDailySpin(Base):
    __tablename__ = "user_daily_spins"
    __table_args__ = (
        UniqueConstraint("user_id", "spin_date", name="uq_user_daily_spin_day"),
    )

    id = Column(String(80), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    spin_date = Column(DateTime, nullable=False, index=True)
    eligible = Column(Boolean, default=False, nullable=False)
    spun = Column(Boolean, default=False, nullable=False)
    reward_code = Column(String(40), nullable=True)
    reward_amount = Column(Integer, default=0, nullable=False)

    user = relationship("User")


class LoginRewardClaim(Base):
    __tablename__ = "login_reward_claims"
    __table_args__ = (
        UniqueConstraint("user_id", "claim_date", name="uq_login_reward_user_day"),
    )

    id = Column(String(80), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    claim_date = Column(DateTime, nullable=False, index=True)
    day_number = Column(Integer, nullable=False)
    coin_reward = Column(Integer, nullable=False)

    user = relationship("User")


class PasswordResetToken(Base):
    """Mã đặt lại mật khẩu dùng một lần (lưu hash SHA-256, hết hạn sau 15 phút)."""
    __tablename__ = "password_reset_tokens"

    id = Column(String(80), primary_key=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Question(Base):
    """
    Ngân hàng câu hỏi dùng chung (Canonical Reusable Content Layer).
    Lưu trữ câu hỏi độc lập với Game, có dual hash để chống trùng lặp,
    phân quyền sở hữu (creator_id), trạng thái phê duyệt (status),
    và phạm vi hiển thị (visibility: private / system).
    """
    __tablename__ = "questions"

    id = Column(String(80), primary_key=True)
    engine_code = Column(String(50), nullable=False, index=True)
    grade = Column(Integer, nullable=True, index=True)
    subject = Column(String(50), nullable=True, index=True)
    topic = Column(String(100), nullable=True, index=True)
    skill = Column(String(100), nullable=True)
    difficulty = Column(Integer, nullable=False, default=1, index=True)
    prompt = Column(Text, nullable=False)
    data = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict)
    content_hash = Column(String(64), nullable=False, index=True)
    normalized_hash = Column(String(64), nullable=False, index=True)
    creator_id = Column(String(50), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    source_game_id = Column(String(80), ForeignKey("games.id", ondelete="SET NULL"), nullable=True, index=True)
    source_game_version = Column(Integer, nullable=True)
    visibility = Column(String(20), nullable=False, default="private", index=True)
    status = Column(String(20), nullable=False, default="draft", index=True)
    usage_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    creator = relationship("User", back_populates="questions")
    source_game = relationship("Game")


class GameBlueprint(Base):
    """
    Game Blueprint (Công thức tạo game - Phase 5).
    Định nghĩa công thức sư phạm chuẩn (khối lớp, môn học, chủ đề, engine đích,
    số lượng câu hỏi mục tiêu, phân bổ độ khó) để tự động ghép Game từ Ngân hàng câu hỏi.
    """
    __tablename__ = "game_blueprints"

    id = Column(String(50), primary_key=True)
    title = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    grade = Column(Integer, nullable=False, index=True)
    subject = Column(String(50), nullable=False, index=True)
    topic = Column(String(100), nullable=False, index=True)
    target_engine = Column(String(30), nullable=False, index=True)
    total_questions = Column(Integer, default=10, nullable=False)
    rule_config = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class Classroom(Base):
    """Lớp học trực tuyến do Giáo viên/Tác giả (Teacher/Creator) quản lý."""
    __tablename__ = "classrooms"

    id = Column(String(50), primary_key=True)  # "cr_<ts>_<uuid4[:6]>"
    teacher_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    grade = Column(Integer, nullable=True, index=True)
    class_code = Column(String(10), unique=True, nullable=False, index=True)
    status = Column(String(20), default="active", nullable=False, index=True)  # active | archived
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    teacher = relationship("User", back_populates="created_classrooms")
    members = relationship("ClassroomMember", back_populates="classroom", cascade="all, delete-orphan")
    activities = relationship("ClassroomActivity", back_populates="classroom", cascade="all, delete-orphan")


class ClassroomMember(Base):
    """Học sinh thành viên của Lớp học (bảo đảm tính lũy đẳng idempotency qua unique classroom_id + user_id)."""
    __tablename__ = "classroom_members"

    id = Column(String(60), primary_key=True)  # "cm_<classroom_id>_<user_id>"
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    display_name = Column(String(150), nullable=False)
    joined_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    status = Column(String(20), default="active", nullable=False)  # active | blocked | left
    join_method = Column(String(30), default="code", nullable=False)  # code | url | manual

    classroom = relationship("Classroom", back_populates="members")
    user = relationship("User", back_populates="classroom_memberships")

    __table_args__ = (
        UniqueConstraint("classroom_id", "user_id", name="uq_classroom_member"),
    )


class ClassroomActivity(Base):
    """Hoạt động/Bài tập giao cho lớp học (khóa snapshot phiên bản GameVersion để bảo đảm nội dung bất biến)."""
    __tablename__ = "classroom_activities"

    id = Column(String(50), primary_key=True)  # "act_<ts>_<uuid4[:6]>"
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type = Column(String(30), default="game", nullable=False, index=True)  # game | training_course | question_set
    source_id = Column(String(80), nullable=False, index=True)
    snapshot_version_id = Column(String(80), ForeignKey("game_versions.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(20), default="active", nullable=False, index=True)  # draft | active | closed
    activity_code = Column(String(12), unique=True, nullable=False, index=True)
    allow_guest = Column(Boolean, default=True, nullable=False)
    leaderboard_enabled = Column(Boolean, default=True, nullable=False)
    max_attempts = Column(Integer, default=0, nullable=False)  # 0 = không giới hạn
    start_at = Column(DateTime, nullable=True)
    end_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    classroom = relationship("Classroom", back_populates="activities")
    teacher = relationship("User")
    snapshot_version = relationship("GameVersion")
    participants = relationship("ActivityParticipant", back_populates="activity", cascade="all, delete-orphan")
    attempts = relationship("Attempt", back_populates="activity")
    live_sessions = relationship("LiveSession", back_populates="activity", cascade="all, delete-orphan")



class ActivityParticipant(Base):
    """Tiến độ và kết quả làm bài của học sinh trong một hoạt động lớp học."""
    __tablename__ = "activity_participants"

    id = Column(String(80), primary_key=True)  # "ap_<activity_id>_<user_id>"
    activity_id = Column(String(50), ForeignKey("classroom_activities.id", ondelete="CASCADE"), nullable=False, index=True)
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    display_name = Column(String(150), nullable=False)
    status = Column(String(20), default="joined", nullable=False, index=True)  # joined | in_progress | completed
    score = Column(Integer, default=0, nullable=False)
    attempt_count = Column(Integer, default=0, nullable=False)
    first_attempt_at = Column(DateTime, nullable=True)
    last_attempt_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    teacher_feedback = Column(Text, nullable=True)
    teacher_graded_at = Column(DateTime, nullable=True)

    activity = relationship("ClassroomActivity", back_populates="participants")
    classroom = relationship("Classroom")
    user = relationship("User", back_populates="activity_participations")

    __table_args__ = (
        UniqueConstraint("activity_id", "user_id", name="uq_activity_participant"),
    )


class LiveSession(Base):
    """Phiên chơi trực tiếp của hoạt động lớp học (Classroom Live Session)."""
    __tablename__ = "live_sessions"

    id = Column(String(50), primary_key=True)  # "live_<activity_id>_<uuid4[:6]>"
    activity_id = Column(String(50), ForeignKey("classroom_activities.id", ondelete="CASCADE"), nullable=False, index=True)
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    session_code = Column(String(12), unique=True, nullable=False, index=True)
    status = Column(String(20), default="waiting", nullable=False, index=True)  # waiting | live | paused | ended
    current_level_num = Column(Integer, default=1, nullable=False)
    settings = Column(JSON, default=dict)
    started_at = Column(DateTime, nullable=True)
    ended_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    activity = relationship("ClassroomActivity", back_populates="live_sessions")
    classroom = relationship("Classroom")
    teacher = relationship("User")


class PlatformSetting(Base):
    """Tham số cấu hình hệ thống (Admin điều chỉnh linh hoạt, không hard-code)."""
    __tablename__ = "platform_settings"

    key = Column(String(50), primary_key=True)  # e.g. "classroom_enabled", "classroom_price_stars"
    value = Column(String(255), nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class SatelliteEvent(Base):
    """Sự kiện analytics của vệ tinh IQ Kids (đã loại dữ liệu cá nhân trẻ em)."""
    __tablename__ = "satellite_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    event_id = Column(String(128), unique=True, nullable=False, index=True)
    event_name = Column(String(64), nullable=False, index=True)
    service_key = Column(String(32), default="iqkids", nullable=False)
    page = Column(String(512), nullable=True)
    screen = Column(String(128), nullable=True)
    source = Column(String(64), nullable=True)
    channel = Column(String(64), nullable=True)
    utm_source = Column(String(128), nullable=True)
    utm_medium = Column(String(128), nullable=True)
    utm_campaign = Column(String(128), nullable=True)
    utm_content = Column(String(128), nullable=True)
    utm_term = Column(String(128), nullable=True)
    device_class = Column(String(32), nullable=True)
    client_timestamp = Column(String(64), nullable=True)
    session_id = Column(String(128), nullable=True)
    visitor_id = Column(String(128), nullable=True)
    metadata_json = Column(Text, nullable=True)
    is_test = Column(Boolean, default=False, nullable=False, index=True)
    test_reasons = Column(Text, nullable=True)
    delivery_state = Column(String(32), default="accepted", nullable=False)
    delivery_note = Column(Text, nullable=True)
    received_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)


class ServiceRuntimeConfig(Base):
    """Bộ nhớ cấu hình runtime từ CMS, có fallback khi CMS offline."""
    __tablename__ = "service_runtime_config"

    key = Column(String(120), primary_key=True)
    value_json = Column(Text, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class Exam(Base):
    """Đề ôn thi (30 câu trắc nghiệm, 25 phút) do Giáo viên/Admin tạo."""
    __tablename__ = "exams"

    id = Column(String(80), primary_key=True)  # "exm_<uuid12>"
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    subject = Column(String(50), nullable=True, index=True)
    grade = Column(Integer, nullable=True, index=True)
    creator_id = Column(String(50), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    duration_minutes = Column(Integer, nullable=False, default=25)
    question_count = Column(Integer, nullable=False, default=30)
    status = Column(String(20), nullable=False, default="published", index=True)  # published | archived
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    creator = relationship("User")
    questions = relationship(
        "ExamQuestion",
        back_populates="exam",
        cascade="all, delete-orphan",
        order_by="ExamQuestion.order_num",
    )
    attempts = relationship("ExamAttempt", back_populates="exam", cascade="all, delete-orphan")


class ExamQuestion(Base):
    """Câu hỏi đã chốt bản sao trong đề ôn thi (tự soạn hoặc chép từ ngân hàng câu hỏi)."""
    __tablename__ = "exam_questions"

    id = Column(String(80), primary_key=True)  # "exq_<uuid12>"
    exam_id = Column(String(80), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False, index=True)
    order_num = Column(Integer, nullable=False)
    source = Column(String(20), nullable=False, default="manual")  # manual | bank
    bank_question_id = Column(String(80), ForeignKey("questions.id", ondelete="SET NULL"), nullable=True, index=True)
    prompt = Column(Text, nullable=False)
    options = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list)
    answer_index = Column(Integer, nullable=False)
    explanation = Column(Text, nullable=True)
    points = Column(Integer, nullable=False, default=1)

    exam = relationship("Exam", back_populates="questions")

    __table_args__ = (
        UniqueConstraint("exam_id", "order_num", name="uq_exam_question_order"),
    )


class ExamAttempt(Base):
    """Một lượt làm đề ôn thi của học sinh (đồng hồ do server tính)."""
    __tablename__ = "exam_attempts"

    id = Column(String(80), primary_key=True)  # "exa_<uuid16>"
    exam_id = Column(String(80), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False, index=True)
    activity_id = Column(String(50), ForeignKey("classroom_activities.id", ondelete="SET NULL"), nullable=True, index=True)
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    display_name = Column(String(150), nullable=False)
    status = Column(String(20), nullable=False, default="in_progress", index=True)  # in_progress | submitted
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    submitted_at = Column(DateTime, nullable=True)
    auto_submitted = Column(Boolean, nullable=False, default=False)
    question_count = Column(Integer, nullable=False, default=0)
    correct_count = Column(Integer, nullable=False, default=0)
    score = Column(Float, nullable=False, default=0.0)  # thang điểm 10
    time_spent_sec = Column(Integer, nullable=False, default=0)

    exam = relationship("Exam", back_populates="attempts")
    answers = relationship("ExamAnswer", back_populates="attempt", cascade="all, delete-orphan")


class ExamAnswer(Base):
    """Đáp án học sinh đã chọn cho từng câu trong lượt làm đề ôn thi."""
    __tablename__ = "exam_answers"

    id = Column(String(80), primary_key=True)  # "exans_<uuid16>"
    attempt_id = Column(String(80), ForeignKey("exam_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_question_id = Column(String(80), ForeignKey("exam_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    selected_index = Column(Integer, nullable=True)
    is_correct = Column(Boolean, nullable=True)
    answered_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    attempt = relationship("ExamAttempt", back_populates="answers")

    __table_args__ = (
        UniqueConstraint("attempt_id", "exam_question_id", name="uq_exam_answer"),
    )


