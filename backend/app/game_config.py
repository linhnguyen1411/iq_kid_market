"""Cấu hình màn chơi mặc định cho mọi bài học / game."""

from . import config

DEFAULT_LEVEL_COUNT = 20
FREE_LEVEL_COUNT = 5
# Giá mở khóa 15 màn còn lại khi AI tạo game (Sao IQ)
DEFAULT_UNLOCK_PRICE = 15
# Thưởng mặc định khi màn chơi không khai báo xp_reward / coin_reward
DEFAULT_LEVEL_XP_REWARD = 80
DEFAULT_LEVEL_COIN_REWARD = 20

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


def parse_level_free_flag(level) -> bool | None:
    """Đọc cờ is_free/isFree của một màn; trả None nếu màn không khai báo cờ."""
    if not isinstance(level, dict):
        return None
    for key in ("is_free", "isFree"):
        if key not in level or level.get(key) is None:
            continue
        raw = level.get(key)
        if isinstance(raw, bool):
            return raw
        if isinstance(raw, (int, float)):
            return bool(raw)
        if isinstance(raw, str):
            val = raw.strip().lower()
            if val in ("1", "true", "yes", "on"):
                return True
            if val in ("0", "false", "no", "off"):
                return False
    return None


def default_level_is_free(level_num: int) -> bool:
    return 1 <= int(level_num) <= FREE_LEVEL_COUNT


def is_level_free(
    level_num: int,
    db=None,
    *,
    is_free_flag: bool | None = None,
) -> bool:
    num = int(level_num)
    if num < 1:
        return False
    if all_content_unlocked(db):
        return True
    if is_free_flag is not None:
        return bool(is_free_flag)
    return default_level_is_free(num)


def can_access_level(
    level_num: int,
    is_purchased: bool,
    *,
    is_admin_preview: bool = False,
    is_creator: bool = False,
    db=None,
    is_free_flag: bool | None = None,
) -> bool:
    """Màn miễn phí theo cờ is_free của màn (hoặc 1–5 mặc định), hoặc người dùng đã mua."""
    num = int(level_num)
    if num < 1:
        return False
    if all_content_unlocked(db):
        return True
    if is_admin_preview or is_creator:
        return True
    if is_level_free(num, db, is_free_flag=is_free_flag):
        return True
    return bool(is_purchased)


def summarize_level_access(
    levels,
    *,
    all_levels_free: bool = False,
) -> dict[str, int]:
    """Đếm số màn mở miễn phí / khoá ví theo cờ is_free từng màn."""
    items = levels if isinstance(levels, list) else []
    total = len(items)
    if total == 0:
        return {"level_count": 0, "free_level_count": 0, "locked_level_count": 0}
    if all_levels_free:
        return {"level_count": total, "free_level_count": total, "locked_level_count": 0}
    free_count = 0
    for idx, lv in enumerate(items):
        if not isinstance(lv, dict):
            continue
        try:
            num = int(lv.get("level_num") or idx + 1)
        except (TypeError, ValueError):
            num = idx + 1
        flag = parse_level_free_flag(lv)
        is_free = flag if flag is not None else default_level_is_free(num)
        if is_free:
            free_count += 1
    return {
        "level_count": total,
        "free_level_count": free_count,
        "locked_level_count": total - free_count,
    }


def _non_negative_int(value, default: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        return default
    return parsed if parsed >= 0 else default


def level_xp_reward(level) -> int:
    """XP thưởng của một màn: dùng xp_reward đã cấu hình, mặc định 80."""
    if isinstance(level, dict) and level.get("xp_reward") is not None:
        return _non_negative_int(level.get("xp_reward"), DEFAULT_LEVEL_XP_REWARD)
    return DEFAULT_LEVEL_XP_REWARD


def level_coin_reward(level) -> int:
    """Sao thưởng khi hoàn thành toàn bộ game của một màn, mặc định 20."""
    if isinstance(level, dict) and level.get("coin_reward") is not None:
        return _non_negative_int(level.get("coin_reward"), DEFAULT_LEVEL_COIN_REWARD)
    return DEFAULT_LEVEL_COIN_REWARD


def total_level_xp(levels) -> int:
    """Tổng XP thưởng khi hoàn thành lần đầu tất cả màn của game."""
    if not isinstance(levels, list):
        return 0
    return sum(level_xp_reward(lv) for lv in levels if isinstance(lv, dict))


def is_text_pack_template(template_code: str) -> bool:
    return (template_code or "").strip().lower() in TEXT_PACK_TEMPLATES
