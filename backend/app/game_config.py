"""Cấu hình màn chơi mặc định cho mọi bài học / game."""

from . import config

DEFAULT_LEVEL_COUNT = 20
FREE_LEVEL_COUNT = 5
# Giá mở khóa 15 màn còn lại khi AI tạo game (Sao IQ)
DEFAULT_UNLOCK_PRICE = 15
# Mỗi màn hoàn thành lần đầu được cộng 20 XP (mô hình XP thống nhất toàn hệ thống)
LEVEL_XP_REWARD = 20

BETA_UNLOCK_ALL_KEY = "beta_unlock_all"
BETA_UNLOCK_ALL_DEFAULT = True

# Thể loại chỉ dùng text/emoji/JSON — giáo viên import pack không cần upload media
TEXT_PACK_TEMPLATES = frozenset({
    "quiz",
    "matching",
    "sequence",
    "math",
    "memory",
    "language",
    "observation",
    "sorting",
    "flashcard",
    "coding",
})


def monetization_enabled() -> bool:
    return bool(config.PAYMENTS_ENABLED)


def beta_unlock_all_enabled(db=None) -> bool:
    """Giai đoạn beta: admin có thể bật/tắt mở khóa toàn bộ trò chơi và bài học."""
    if db is None:
        return BETA_UNLOCK_ALL_DEFAULT
    from . import models

    setting = (
        db.query(models.PlatformSetting)
        .filter(models.PlatformSetting.key == BETA_UNLOCK_ALL_KEY)
        .first()
    )
    if setting is None:
        return BETA_UNLOCK_ALL_DEFAULT
    return str(setting.value or "").strip().lower() in ("1", "true", "yes", "on")


def all_content_unlocked(db=None) -> bool:
    """Mọi nội dung đang mở miễn phí khi tắt thanh toán hoặc bật chế độ beta unlock-all."""
    if not monetization_enabled():
        return True
    return beta_unlock_all_enabled(db)


def is_level_free(level_num: int, db=None) -> bool:
    if all_content_unlocked(db):
        return int(level_num) >= 1
    return 1 <= int(level_num) <= FREE_LEVEL_COUNT


def can_access_level(
    level_num: int,
    is_purchased: bool,
    *,
    is_admin_preview: bool = False,
    is_creator: bool = False,
    db=None,
) -> bool:
    """Giai đoạn miễn phí/beta: mọi màn mở. Khi bật thanh toán: màn 1–5 mở, màn 6+ cần đã mua."""
    if all_content_unlocked(db):
        return int(level_num) >= 1
    if is_admin_preview or is_creator:
        return int(level_num) >= 1
    return is_level_free(level_num, db) or bool(is_purchased)


def is_text_pack_template(template_code: str) -> bool:
    return (template_code or "").strip().lower() in TEXT_PACK_TEMPLATES
