import os


def _env(name: str, default: str = "") -> str:
    return (os.getenv(name, default) or default).strip()


def _env_bool(name: str, default: str = "false") -> bool:
    return _env(name, default).lower() in ("1", "true", "yes", "on")


# Giai đoạn học miễn phí: mặc định TẮT toàn bộ ví, xu, nạp tiền, mở khóa trả phí.
# Chỉ bật lại khi có xác nhận riêng và cấu hình thanh toán thật đã được duyệt.
PAYMENTS_ENABLED = _env_bool("IQKIDS_FEATURE_PAYMENTS", "false")
CONSENT_VERSION = _env("IQKIDS_CONSENT_VERSION", "2026-12-17")

# Tạm ẩn môn khỏi thư viện/trang chủ theo môi trường (CSV mã danh mục, vd "english").
# Chỉ ẩn với khách/người học; dữ liệu game, tiến độ và admin giữ nguyên.
HIDDEN_CATEGORY_CODES = frozenset(
    code.strip().lower()
    for code in _env("IQKIDS_HIDDEN_CATEGORIES").split(",")
    if code.strip()
)


SERVICE_KEY = _env("IQKIDS_SERVICE_KEY", "iqkids")
SERVICE_VERSION = _env("IQKIDS_VERSION", "1.0.0")
APP_ENV = (
    _env("IQKIDS_ENV") or _env("APP_ENV") or _env("ENV") or _env("ENVIRONMENT") or "development"
).lower()
PUBLIC_URL = _env("IQKIDS_PUBLIC_URL", "https://iqkids.houseandlife.vn").rstrip("/")
ADMIN_URL = (_env("IQKIDS_ADMIN_URL") or f"{PUBLIC_URL}/admin").rstrip("/")
BRAND_NAME = _env("IQKIDS_BRAND_NAME", "IQ Kids")
BRAND_OWNER = _env("IQKIDS_BRAND_OWNER", "House & Life")
HOTLINE = _env("IQKIDS_HOTLINE", "0905 777 594 (Mr. Linh)")

CMS_CONTRACT_VERSION = "2026-12-satellite-v1"
CMS_BASE_URL = _env("CMS_BASE_URL").rstrip("/")
CMS_SATELLITE_TOKEN = _env("CMS_SATELLITE_TOKEN")
CMS_CALLBACK_SECRET = _env("CMS_CALLBACK_SECRET")
CMS_TIMEOUT_SECONDS = float(_env("CMS_TIMEOUT_SECONDS", "2.5") or "2.5")
CMS_CACHE_TTL_SECONDS = int(_env("CMS_CACHE_TTL_SECONDS", "300") or "300")

TIMEZONE_NAME = "Asia/Saigon"
SAIGON_OFFSET_HOURS = 7
