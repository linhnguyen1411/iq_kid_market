from __future__ import annotations

import copy
import json
import threading
import time
from datetime import date, datetime, time as dt_time, timedelta, timezone
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit

from fastapi import HTTPException
from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from . import cms_client, config
from .analytics_adapter import SERVICE_EVENTS, SHARED_EVENTS, analytics_totals
from .cms_client import CMSError
from .models import Attempt, SatelliteEvent, ServiceRuntimeConfig, User

SAIGON_TZ = timezone(timedelta(hours=config.SAIGON_OFFSET_HOURS))
SEED_USERNAMES = ("kid_binh", "giao_vien_lan", "kid_dung", "admin")

PLACEMENTS: dict[str, dict[str, str]] = {
    "iqkids:parent-article-end": {
        "intent": "end_article",
        "page_type": "parent_article_end",
        "label": "Cuối bài viết cho phụ huynh",
        "description": "Cuối trang/bài viết dành cho phụ huynh (sách, đồ học tập cho trẻ). Không nhắm mục tiêu vào trẻ em.",
    },
    "iqkids:result": {
        "intent": "result",
        "page_type": "game_result",
        "label": "Kết quả học tập",
        "description": "Màn hình kết quả sau khi trẻ hoàn thành game/bài học, nội dung dành cho phụ huynh; không hiển thị trong lúc trẻ đang chơi.",
    },
}
PLACEMENT_CODES = tuple(PLACEMENTS.keys())

_satellite_lock = threading.Lock()
_config_cache: dict = {
    "result": None,
    "fetched_at": 0.0,
    "fetched_at_iso": None,
    "last_failure_at": 0.0,
    "failure_kind": None,
}
_placement_cache: dict[str, dict] = {}
_health_cache: dict = {"cms": None, "at": 0.0}


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _saigon_iso(value: datetime | None = None) -> str:
    target = value or datetime.now(timezone.utc)
    if target.tzinfo is None:
        target = target.replace(tzinfo=timezone.utc)
    return target.astimezone(SAIGON_TZ).isoformat(timespec="seconds")


def _now_iso() -> str:
    return _iso(datetime.now(timezone.utc)) or ""


def _clean(value: object, limit: int) -> str | None:
    if value is None:
        return None
    text_value = str(value).strip()
    if not text_value:
        return None
    return text_value[:limit]


def _parse_iso(value: object) -> datetime | None:
    if value is None:
        return None
    raw = str(value).strip()
    if not raw:
        return None
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _safe_public_url(value: object) -> str:
    if not isinstance(value, str):
        return ""
    candidate = value.strip()
    if not candidate or len(candidate) > 512:
        return ""
    parsed = urlsplit(candidate)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return ""
    return candidate.rstrip("/")


def _safe_image_url(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    candidate = value.strip()
    if not candidate or len(candidate) > 1024:
        return None
    parsed = urlsplit(candidate)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return candidate[:512]


# ---------------------------------------------------------------------------
# Manifest
# ---------------------------------------------------------------------------


def build_manifest() -> dict:
    base = config.PUBLIC_URL or ""
    api_prefix = f"{base}/api" if base else "/api"
    analytics_events = [
        {"name": name, "scope": "shared", "description": description}
        for name, description in SHARED_EVENTS.items()
    ]
    analytics_events += [
        {"name": name, "scope": "service", "description": description}
        for name, description in SERVICE_EVENTS.items()
    ]
    all_event_names = list(SHARED_EVENTS.keys()) + list(SERVICE_EVENTS.keys())
    placements = [
        {
            "placementCode": code,
            "code": code,
            "intent": meta["intent"],
            "page_type": meta["page_type"],
            "label": meta["label"],
            "description": meta["description"],
            "enabled": True,
        }
        for code, meta in PLACEMENTS.items()
    ]
    is_production = config.APP_ENV in ("production", "prod")
    cms_configured = cms_client.is_configured()
    status = "live" if is_production else "staging"
    if not is_production:
        data_state = "demo"
    elif cms_configured:
        data_state = "real"
    else:
        data_state = "not_connected"
    return {
        "serviceKey": config.SERVICE_KEY,
        "service_key": config.SERVICE_KEY,
        "displayName": config.BRAND_NAME,
        "display_name": config.BRAND_NAME,
        "description": "Nền tảng học mà chơi cho trẻ: game giáo dục, lập trình Scratch và lớp học trực tuyến.",
        "version": config.SERVICE_VERSION,
        "status": status,
        "data_state": data_state,
        "dataState": data_state,
        "apiVersion": "v1",
        "contractVersion": config.CMS_CONTRACT_VERSION,
        "publicUrl": config.PUBLIC_URL or None,
        "public_url": config.PUBLIC_URL or None,
        "adminUrl": config.ADMIN_URL or None,
        "admin_url": config.ADMIN_URL or None,
        "healthUrl": f"{api_prefix}/health",
        "health_url": f"{api_prefix}/health",
        "manifestUrl": f"{api_prefix}/service-manifest",
        "manifest_url": f"{api_prefix}/service-manifest",
        "summaryUrl": f"{api_prefix}/cms/summary",
        "summary_url": f"{api_prefix}/cms/summary",
        "endpoints": {
            "manifest": "/api/service-manifest",
            "wellKnownManifest": "/.well-known/house-life-service.json",
            "health": "/api/health",
            "config": "/api/cms/config",
            "summary": "/api/cms/summary",
            "analyticsEvents": "/api/cms/analytics/events",
            "affiliatePlacement": "/api/affiliate/placements/{placementCode}",
            "affiliateClick": "/api/affiliate/click",
            "cmsConfigCallback": "/api/cms/config",
        },
        "capabilities": [
            "analytics",
            "affiliate_placements",
            "learning_games",
            "scratch_courses",
            "classrooms",
        ],
        "analyticsEvents": analytics_events,
        "analytics_events": all_event_names,
        "affiliatePlacementCodes": list(PLACEMENT_CODES),
        "affiliatePlacements": placements,
        "affiliate_placements": [
            {
                "code": item["placementCode"],
                "label": item["label"],
                "intent": item["intent"],
                "page_type": item["page_type"],
                "enabled": item["enabled"],
            }
            for item in placements
        ],
        "dataStates": {
            "connected": "CMS reachable and active real, unexpired, in-stock deals are shown.",
            "demo": "CMS returned demo-flagged data; labelled demo, not clickable, never shown in production.",
            "empty": "CMS reachable with no active eligible deals; safe empty state.",
            "not_connected": "CMS not configured or unreachable; slot hidden with safe empty state.",
            "disabled": "Placement disabled by CMS config.",
        },
        "analytics": {
            "endpoint": "/api/cms/analytics/events",
            "method": "POST",
            "idempotencyHeader": "Idempotency-Key",
            "sharedEvents": list(SHARED_EVENTS.keys()),
            "serviceEvents": list(SERVICE_EVENTS.keys()),
            "testSeparation": (
                "Smoke, seed, staging-host, localhost-origin and internal test events are marked "
                "is_test and excluded from real metrics; test events are not forwarded to CMS real metrics."
            ),
        },
        "cms": {
            "configured": cms_configured,
            "contractVersion": config.CMS_CONTRACT_VERSION,
        },
    }


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------


def _cms_dependency_health() -> dict:
    if not cms_client.is_configured():
        return {"status": "not_configured", "configured": False}
    with _satellite_lock:
        cached = _health_cache.get("cms")
        cached_at = _health_cache.get("at", 0.0)
    if cached is not None and time.time() - cached_at < 15.0:
        return dict(cached)
    started = time.monotonic()
    path = f"/api/public/satellites/{config.SERVICE_KEY}/config"
    try:
        cms_client.cms_request_json(
            "GET",
            path,
            timeout=min(config.CMS_TIMEOUT_SECONDS, 1.5),
        )
        status = "connected"
    except CMSError as exc:
        if exc.kind == "http":
            status = "not_connected" if exc.status in (404, 405) else "error"
        elif exc.kind == "invalid_response":
            status = "error"
        else:
            status = "unreachable"
    result = {
        "status": status,
        "configured": True,
        "latencyMs": int((time.monotonic() - started) * 1000),
    }
    with _satellite_lock:
        _health_cache["cms"] = result
        _health_cache["at"] = time.time()
    return dict(result)


def build_health(db: Session) -> tuple[dict, int]:
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "error"

    cms_dep = _cms_dependency_health()
    cms_status = cms_dep.get("status") or "not_configured"
    if db_status != "ok":
        overall = "offline"
    elif cms_dep.get("configured") and cms_status != "connected":
        overall = "degraded"
    else:
        overall = "online"

    payload = {
        "service_key": config.SERVICE_KEY,
        "serviceKey": config.SERVICE_KEY,
        "status": overall,
        "version": config.SERVICE_VERSION,
        "checked_at": _saigon_iso(),
        "checkedAt": _now_iso(),
        "dependencies": {
            "database": db_status,
            "cms": cms_status,
        },
        "dependencies_detail": {
            "database": {"status": db_status},
            "cms": cms_dep,
        },
    }
    return payload, (200 if db_status == "ok" else 503)


# ---------------------------------------------------------------------------
# Runtime config (CMS-controlled, cached with safe fallback)
# ---------------------------------------------------------------------------


def _local_default_config() -> dict:
    return {
        "serviceKey": config.SERVICE_KEY,
        "brand": {
            "name": config.BRAND_NAME,
            "owner": config.BRAND_OWNER,
            "hotline": config.HOTLINE,
        },
        "publicUrl": config.PUBLIC_URL,
        "adminUrl": config.ADMIN_URL,
        "serviceStatus": "active",
        "featureFlags": {
            "affiliatePlacements": False,
            "learningGames": True,
            "scratchStudio": True,
            "classrooms": True,
        },
        "contentPlanState": "not_connected",
        "affiliatePlacements": {
            code: {
                "placementCode": code,
                "enabled": False,
                "label": meta["label"],
                "intent": meta["intent"],
            }
            for code, meta in PLACEMENTS.items()
        },
        "updatedAt": None,
    }


def _normalize_cms_config(raw: dict) -> dict:
    base = _local_default_config()
    flags_in = raw.get("featureFlags")
    if flags_in is None:
        flags_in = raw.get("feature_flags")
    flags = dict(base["featureFlags"])
    flags["affiliatePlacements"] = True
    if isinstance(flags_in, dict):
        for key, value in flags_in.items():
            if isinstance(key, str) and isinstance(value, bool) and len(key) <= 64:
                flags[key] = value

    placements_in = raw.get("affiliatePlacements")
    if placements_in is None:
        placements_in = raw.get("affiliate_placements")
    placements: dict[str, dict] = {}
    for code, meta in PLACEMENTS.items():
        enabled = bool(flags.get("affiliatePlacements", True))
        entry = None
        if isinstance(placements_in, dict):
            entry = placements_in.get(code)
        elif isinstance(placements_in, list):
            entry = next(
                (
                    item
                    for item in placements_in
                    if isinstance(item, dict)
                    and (item.get("placementCode") == code or item.get("code") == code)
                ),
                None,
            )
        if isinstance(entry, dict):
            if "enabled" in entry:
                enabled = bool(entry.get("enabled"))
            elif "isEnabled" in entry:
                enabled = bool(entry.get("isEnabled"))
        placements[code] = {
            "placementCode": code,
            "enabled": enabled,
            "label": meta["label"],
            "intent": meta["intent"],
        }

    service_status = str(
        raw.get("serviceStatus") or raw.get("service_status") or "active"
    ).strip().lower()
    if service_status not in ("active", "paused", "disabled"):
        service_status = "active"
    if service_status != "active":
        for entry in placements.values():
            entry["enabled"] = False

    brand_in = raw.get("brand") if isinstance(raw.get("brand"), dict) else {}
    brand = {
        "name": _clean(brand_in.get("name"), 120) or base["brand"]["name"],
        "owner": _clean(brand_in.get("owner"), 120) or base["brand"]["owner"],
        "hotline": _clean(brand_in.get("hotline"), 60) or base["brand"]["hotline"],
    }
    return {
        "serviceKey": config.SERVICE_KEY,
        "brand": brand,
        "publicUrl": _safe_public_url(raw.get("publicUrl") or raw.get("public_url"))
        or base["publicUrl"],
        "adminUrl": _safe_public_url(raw.get("adminUrl") or raw.get("admin_url"))
        or base["adminUrl"],
        "serviceStatus": service_status,
        "featureFlags": flags,
        "contentPlanState": _clean(
            raw.get("contentPlanState") or raw.get("content_plan_state"), 64
        )
        or "unknown",
        "affiliatePlacements": placements,
        "updatedAt": _clean(raw.get("updatedAt") or raw.get("updated_at"), 40),
    }


def _merge_config(base: dict, patch: dict) -> dict:
    result = copy.deepcopy(base)
    for key, value in patch.items():
        if key in ("service_key", "serviceKey"):
            continue
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            merged = dict(result[key])
            merged.update(value)
            result[key] = merged
        else:
            result[key] = value
    return result


def _config_response(
    cfg: dict,
    *,
    state: str,
    cms_configured: bool,
    cms_reachable: bool,
    source: str,
    fetched_at: str | None,
    cached: bool,
    stale: bool,
    note: str | None,
) -> dict:
    return {
        **cfg,
        "connection": {
            "state": state,
            "cmsConfigured": cms_configured,
            "cmsReachable": cms_reachable,
            "source": source,
            "fetchedAt": fetched_at,
            "cached": cached,
            "stale": stale,
            "note": note,
        },
    }


def _save_persisted_config(db: Session, cfg: dict, fetched_at_iso: str) -> None:
    try:
        row = db.get(ServiceRuntimeConfig, "cms_config")
        value = json.dumps({"config": cfg, "fetchedAt": fetched_at_iso}, ensure_ascii=False)
        if row is None:
            db.add(
                ServiceRuntimeConfig(
                    key="cms_config",
                    value_json=value,
                    updated_at=datetime.utcnow(),
                )
            )
        else:
            row.value_json = value
            row.updated_at = datetime.utcnow()
        db.commit()
    except Exception:
        db.rollback()


def _read_persisted_config(db: Session) -> tuple[dict, str | None] | None:
    try:
        row = db.get(ServiceRuntimeConfig, "cms_config")
        if row is None:
            return None
        payload = json.loads(row.value_json)
    except Exception:
        return None
    if not isinstance(payload, dict) or not isinstance(payload.get("config"), dict):
        return None
    fetched_at = payload.get("fetchedAt")
    return payload["config"], fetched_at if isinstance(fetched_at, str) else None


def _fallback_config(db: Session, memory_cfg: dict | None, reason: str) -> dict:
    if memory_cfg is not None:
        with _satellite_lock:
            fetched_at = _config_cache.get("fetched_at_iso")
        return _config_response(
            memory_cfg,
            state="fallback_cached",
            cms_configured=True,
            cms_reachable=False,
            source="cache",
            fetched_at=fetched_at,
            cached=True,
            stale=True,
            note=reason,
        )
    persisted = _read_persisted_config(db)
    if persisted is not None:
        cfg, fetched_at = persisted
        return _config_response(
            cfg,
            state="fallback_cached",
            cms_configured=True,
            cms_reachable=False,
            source="db_cache",
            fetched_at=fetched_at,
            cached=True,
            stale=True,
            note=reason,
        )
    return _config_response(
        _local_default_config(),
        state="not_connected",
        cms_configured=True,
        cms_reachable=False,
        source="local_defaults",
        fetched_at=None,
        cached=False,
        stale=False,
        note=reason,
    )


def get_public_config(db: Session, *, force_refresh: bool = False) -> dict:
    if not cms_client.is_configured():
        return _config_response(
            _local_default_config(),
            state="not_connected",
            cms_configured=False,
            cms_reachable=False,
            source="local_defaults",
            fetched_at=None,
            cached=False,
            stale=False,
            note="cms_not_configured",
        )

    now = time.time()
    with _satellite_lock:
        cached_cfg = _config_cache.get("result")
        fetched_at = _config_cache.get("fetched_at", 0.0)
        fetched_at_iso = _config_cache.get("fetched_at_iso")
        last_failure_at = _config_cache.get("last_failure_at", 0.0)

    if (
        cached_cfg is not None
        and not force_refresh
        and now - fetched_at < config.CMS_CACHE_TTL_SECONDS
    ):
        return _config_response(
            cached_cfg,
            state="connected",
            cms_configured=True,
            cms_reachable=True,
            source="cms_cache",
            fetched_at=fetched_at_iso,
            cached=True,
            stale=False,
            note=None,
        )

    if not force_refresh and last_failure_at and now - last_failure_at < 5.0:
        return _fallback_config(db, cached_cfg, "cms_recent_failure")

    try:
        _, payload = cms_client.cms_request_json(
            "GET", f"/api/public/satellites/{config.SERVICE_KEY}/config"
        )
        raw = cms_client.unwrap(payload)
        if not isinstance(raw, dict):
            raise CMSError("invalid_response", "CMS config payload is not an object")
        cfg = _normalize_cms_config(raw)
        fetched_iso = _now_iso()
        with _satellite_lock:
            _config_cache.update(
                {
                    "result": cfg,
                    "fetched_at": time.time(),
                    "fetched_at_iso": fetched_iso,
                    "last_failure_at": 0.0,
                    "failure_kind": None,
                }
            )
        _save_persisted_config(db, cfg, fetched_iso)
        return _config_response(
            cfg,
            state="connected",
            cms_configured=True,
            cms_reachable=True,
            source="cms",
            fetched_at=fetched_iso,
            cached=False,
            stale=False,
            note=None,
        )
    except CMSError as exc:
        reason = f"cms_{exc.kind}" if exc.kind != "http" else f"cms_http_{exc.status}"
        with _satellite_lock:
            _config_cache["last_failure_at"] = time.time()
            _config_cache["failure_kind"] = reason
        return _fallback_config(db, cached_cfg, reason)


def apply_cms_config(db: Session, raw: object) -> dict:
    if not isinstance(raw, dict):
        raise HTTPException(status_code=400, detail="Dữ liệu cấu hình CMS không hợp lệ")
    if raw.get("status") == "success" and isinstance(raw.get("data"), dict):
        raw = raw["data"]
    if isinstance(raw.get("config"), dict):
        raw = raw["config"]
    service_key = raw.get("serviceKey") or raw.get("service_key")
    if service_key is not None and str(service_key).strip() != config.SERVICE_KEY:
        raise HTTPException(
            status_code=400,
            detail=f"serviceKey không khớp với dịch vụ {config.SERVICE_KEY}",
        )
    with _satellite_lock:
        current = copy.deepcopy(_config_cache.get("result")) or _local_default_config()
        if not _config_cache.get("result"):
            persisted = _read_persisted_config(db)
            if persisted is not None:
                current = persisted[0]
    merged = _merge_config(current, raw)
    cfg = _normalize_cms_config(merged)
    fetched_iso = _now_iso()
    with _satellite_lock:
        _config_cache.update(
            {
                "result": cfg,
                "fetched_at": time.time(),
                "fetched_at_iso": fetched_iso,
                "last_failure_at": 0.0,
                "failure_kind": None,
            }
        )
    _save_persisted_config(db, cfg, fetched_iso)
    return _config_response(
        cfg,
        state="connected",
        cms_configured=cms_client.is_configured(),
        cms_reachable=True,
        source="cms_callback",
        fetched_at=fetched_iso,
        cached=False,
        stale=False,
        note=None,
    )


# ---------------------------------------------------------------------------
# Affiliate placements
# ---------------------------------------------------------------------------


def _empty_public(code: str, state: str, data_state: str, *, cached: bool) -> dict:
    return {
        "serviceKey": config.SERVICE_KEY,
        "placementCode": code,
        "state": state,
        "dataState": data_state,
        "items": [],
        "source": None,
        "filtered": {"expired": 0, "outOfStock": 0, "inactive": 0, "invalid": 0, "demo": 0},
        "fetchedAt": _now_iso(),
        "cached": cached,
    }


def _resolve_click_base(raw: dict, product: dict) -> str:
    for key in ("clickUrl", "click_url", "clickEndpoint", "click_endpoint"):
        value = raw.get(key)
        if isinstance(value, str) and value.strip():
            resolved = cms_client.resolve_cms_url(value.strip())
            if resolved:
                return resolved
        value = product.get(key)
        if isinstance(value, str) and value.strip():
            resolved = cms_client.resolve_cms_url(value.strip())
            if resolved:
                return resolved
    slug = raw.get("slug")
    if slug:
        return cms_client.cms_url(f"/a/{quote(str(slug).strip().lower(), safe='')}")
    return ""


def _build_placement_result(
    code: str,
    page: str,
    raw_items: list,
    *,
    cart_id: str,
    demo_placement: bool,
    source_name: str | None,
    updated_at: str | None,
    disclosure: str | None,
) -> tuple[dict, dict]:
    now = datetime.now(timezone.utc)
    filtered = {"expired": 0, "outOfStock": 0, "inactive": 0, "invalid": 0, "demo": 0}
    items: list[dict] = []
    click_targets: dict[str, dict] = {}
    hide_demo = config.APP_ENV in ("production", "prod")

    for raw in raw_items:
        if not isinstance(raw, dict):
            filtered["invalid"] += 1
            continue
        product = raw.get("product") if isinstance(raw.get("product"), dict) else {}
        name = _clean(raw.get("name") or product.get("name"), 200)
        product_id = _clean(
            raw.get("productId")
            or raw.get("product_id")
            or product.get("id")
            or raw.get("id"),
            128,
        )
        if not name or not product_id:
            filtered["invalid"] += 1
            continue
        status = str(raw.get("status") or "active").strip().lower()
        if status not in ("active", "available", "in_stock", "instock"):
            filtered["inactive"] += 1
            continue
        in_stock = raw.get("inStock", raw.get("in_stock"))
        stock_status = str(raw.get("stockStatus") or raw.get("stock_status") or "").strip().lower()
        if in_stock is False or stock_status in (
            "out_of_stock",
            "outofstock",
            "sold_out",
            "unavailable",
        ):
            filtered["outOfStock"] += 1
            continue
        expires_raw = (
            raw.get("expiresAt")
            or raw.get("expires_at")
            or raw.get("validUntil")
            or raw.get("valid_until")
        )
        expires_dt = _parse_iso(expires_raw) if expires_raw else None
        if expires_raw and expires_dt is None:
            filtered["invalid"] += 1
            continue
        if expires_dt is not None and expires_dt <= now:
            filtered["expired"] += 1
            continue

        item_demo = demo_placement or bool(
            raw.get("demo") or raw.get("isDemo") or raw.get("is_demo")
        )
        if item_demo and hide_demo:
            filtered["demo"] += 1
            continue

        click_base = _resolve_click_base(raw, product)
        if not item_demo and not click_base:
            filtered["invalid"] += 1
            continue

        item_cart = _clean(raw.get("cartId") or raw.get("cart_id") or cart_id or code, 128) or code
        provider = _clean(
            raw.get("provider") or product.get("provider") or raw.get("sourceName"),
            120,
        )
        price_label = _clean(raw.get("priceLabel") or raw.get("price_label"), 80)
        price_raw = raw.get("price")
        if isinstance(price_raw, (int, float)) and not isinstance(price_raw, bool):
            price_val: int | float | str | None = price_raw
        elif isinstance(price_raw, str) and price_raw.strip():
            price_val = price_raw.strip()[:40]
        else:
            price_val = None
        original_raw = raw.get("originalPrice", raw.get("original_price"))
        original_val: int | float | str | None = None
        if isinstance(original_raw, (int, float)) and not isinstance(original_raw, bool):
            original_val = original_raw
        elif isinstance(original_raw, str) and original_raw.strip():
            original_val = original_raw.strip()[:40]
        discount_raw = raw.get("discountPercent", raw.get("discount_percent"))
        discount_val = (
            int(discount_raw)
            if isinstance(discount_raw, (int, float)) and not isinstance(discount_raw, bool)
            else None
        )
        currency = _clean(raw.get("currency"), 8)
        item_updated = _clean(raw.get("updatedAt") or raw.get("updated_at"), 40) or updated_at
        item_disclosure = _clean(raw.get("disclosure"), 300) or disclosure
        image_url = _safe_image_url(
            raw.get("imageUrl")
            or raw.get("image_url")
            or raw.get("image")
            or product.get("image")
            or product.get("image_url")
        )

        href = None
        if not item_demo and click_base:
            params = {"placement": code, "cart": item_cart, "product": product_id}
            if page:
                params["page"] = page[:512]
            href = f"/api/affiliate/click?{urlencode(params)}"
            click_targets[f"{item_cart}::{product_id}"] = {
                "url": click_base,
                "expires_at": _iso(expires_dt) if expires_dt else None,
                "demo": False,
            }
        items.append(
            {
                "id": product_id,
                "cartId": item_cart,
                "productId": product_id,
                "name": name,
                "provider": provider,
                "href": href,
                "imageUrl": image_url,
                "price": price_val,
                "priceLabel": price_label,
                "originalPrice": original_val,
                "discountPercent": discount_val,
                "currency": currency,
                "expiresAt": _iso(expires_dt) if expires_dt else None,
                "updatedAt": item_updated,
                "disclosure": item_disclosure,
                "demo": item_demo,
            }
        )

    real_items = [item for item in items if not item["demo"]]
    demo_items = [item for item in items if item["demo"]]
    if real_items:
        shown_items = real_items
        state = "connected"
        data_state = "real"
        demo_keys = {f"{item['cartId']}::{item['productId']}" for item in demo_items}
        click_targets = {
            key: value for key, value in click_targets.items() if key not in demo_keys
        }
    elif demo_items:
        shown_items = demo_items
        state = "demo"
        data_state = "demo"
        click_targets = {}
    else:
        shown_items = []
        state = "empty"
        data_state = "empty"
        click_targets = {}

    fetched_iso = _iso(now) or _now_iso()
    source = {
        "name": source_name or "CMS",
        "updatedAt": updated_at,
        "fetchedAt": fetched_iso,
    }
    result = {
        "serviceKey": config.SERVICE_KEY,
        "placementCode": code,
        "state": state,
        "dataState": data_state,
        "items": shown_items,
        "source": source if (shown_items or source_name) else None,
        "filtered": filtered,
        "fetchedAt": fetched_iso,
        "cached": False,
    }
    if disclosure:
        result["disclosure"] = disclosure
    return result, click_targets


def _normalize_cms_placement(data: dict, code: str, page: str) -> tuple[dict, dict]:
    cart_obj = data.get("cart") if isinstance(data.get("cart"), dict) else {}
    raw_items = data.get("items")
    if raw_items is None and cart_obj:
        raw_items = cart_obj.get("items")
    if not isinstance(raw_items, list):
        raw_items = []
    data_state = str(data.get("dataState") or data.get("data_state") or "real").strip().lower()
    demo_placement = data_state in ("demo", "demo_data", "sample")
    cart_id = str(
        data.get("cartId") or data.get("cart_id") or cart_obj.get("id") or code
    ).strip()
    source_raw = data.get("source")
    source_name = (
        _clean(source_raw, 120)
        if isinstance(source_raw, str)
        else _clean(data.get("sourceName") or data.get("provider") or "CMS", 120)
    )
    updated_at = _clean(
        data.get("updatedAt") or data.get("updated_at") or cart_obj.get("updatedAt"),
        40,
    )
    disclosure = _clean(data.get("disclosure"), 300)
    return _build_placement_result(
        code,
        page,
        raw_items,
        cart_id=cart_id,
        demo_placement=demo_placement,
        source_name=source_name,
        updated_at=updated_at,
        disclosure=disclosure,
    )


def _normalize_legacy_links(links: list, code: str, page: str) -> tuple[dict, dict]:
    raw_items: list[dict] = []
    for link in links:
        if not isinstance(link, dict):
            continue
        product = link.get("product") if isinstance(link.get("product"), dict) else {}
        raw_items.append(
            {
                "productId": link.get("product_id") or product.get("id") or link.get("id"),
                "name": product.get("name") or link.get("name"),
                "provider": product.get("provider"),
                "status": link.get("status"),
                "slug": link.get("slug"),
                "clickUrl": link.get("click_url"),
                "expiresAt": link.get("expires_at"),
                "inStock": link.get("in_stock"),
                "updatedAt": link.get("updated_at") or link.get("created_at"),
            }
        )
    return _build_placement_result(
        code,
        page,
        raw_items,
        cart_id=code,
        demo_placement=False,
        source_name="CMS",
        updated_at=None,
        disclosure=None,
    )


def _fetch_cms_placement(code: str, page: str) -> tuple[dict, dict]:
    params = urlencode({"service_key": config.SERVICE_KEY, "page": page or ""})
    path = f"/api/public/affiliate/placements/{quote(code, safe=':')}?{params}"
    try:
        _, payload = cms_client.cms_request_json("GET", path)
        data = cms_client.unwrap(payload)
        if isinstance(data, dict):
            return _normalize_cms_placement(data, code, page)
        if isinstance(data, list):
            return _normalize_legacy_links(data, code, page)
        raise CMSError("invalid_response", "Unexpected placement payload")
    except CMSError as exc:
        if exc.kind == "http" and exc.status in (404, 405):
            _, legacy_payload = cms_client.cms_request_json(
                "GET",
                f"/api/public/affiliate?context_key={quote(code, safe='')}",
            )
            legacy_data = cms_client.unwrap(legacy_payload)
            if isinstance(legacy_data, list):
                return _normalize_legacy_links(legacy_data, code, page)
        raise


def _serve_cached(entry: dict, *, cached: bool) -> dict:
    result = copy.deepcopy(entry["result"])
    now = datetime.now(timezone.utc)
    kept: list[dict] = []
    removed_expired = 0
    for item in result.get("items", []):
        exp = _parse_iso(item.get("expiresAt"))
        if exp is not None and exp <= now:
            removed_expired += 1
            continue
        kept.append(item)
    result["items"] = kept
    if removed_expired:
        filtered = result.setdefault(
            "filtered",
            {"expired": 0, "outOfStock": 0, "inactive": 0, "invalid": 0, "demo": 0},
        )
        filtered["expired"] = int(filtered.get("expired", 0)) + removed_expired
        if result.get("state") == "connected" and not kept:
            result["state"] = "empty"
            result["dataState"] = "empty"
    result["cached"] = cached
    return result


def _placement_cache_key(code: str, page: str) -> str:
    return f"{code}|{page or ''}"


def get_placement(
    db: Session,
    code: str,
    page: str = "",
    *,
    force_refresh: bool = False,
) -> dict:
    if code not in PLACEMENTS:
        raise HTTPException(status_code=404, detail="Không tìm thấy vị trí hiển thị")
    cfg_response = get_public_config(db)
    connection_state = cfg_response["connection"]["state"]
    if connection_state == "not_connected":
        return _empty_public(code, "not_connected", "not_connected", cached=False)
    placement_cfg = cfg_response.get("affiliatePlacements", {}).get(code, {})
    if (
        cfg_response.get("serviceStatus") != "active"
        or not placement_cfg.get("enabled")
        or not cfg_response.get("featureFlags", {}).get("affiliatePlacements", True)
    ):
        return _empty_public(code, "disabled", "disabled", cached=False)

    cache_key = _placement_cache_key(code, page)
    now_epoch = time.time()
    with _satellite_lock:
        entry = _placement_cache.get(cache_key)
    if (
        entry is not None
        and not force_refresh
        and now_epoch - entry["fetched_at"] < config.CMS_CACHE_TTL_SECONDS
    ):
        return _serve_cached(entry, cached=True)

    try:
        public_result, click_targets = _fetch_cms_placement(code, page)
    except CMSError:
        return _empty_public(code, "not_connected", "not_connected", cached=False)

    entry = {
        "result": public_result,
        "click_targets": click_targets,
        "placement": code,
        "fetched_at": time.time(),
    }
    with _satellite_lock:
        _placement_cache[cache_key] = entry
    return _serve_cached(entry, cached=False)


def _lookup_cached_target(placement: str, page: str, key: str) -> tuple[dict | None, dict | None]:
    with _satellite_lock:
        entry = _placement_cache.get(_placement_cache_key(placement, page))
        if entry is not None:
            target = entry.get("click_targets", {}).get(key)
            if target is not None:
                return target, entry
        for candidate in _placement_cache.values():
            if candidate.get("placement") != placement:
                continue
            target = candidate.get("click_targets", {}).get(key)
            if target is not None:
                return target, candidate
    return None, None


def lookup_click_target(
    db: Session,
    *,
    placement: str,
    cart: str,
    product: str,
    page: str,
) -> tuple[dict | None, str | None]:
    if placement not in PLACEMENTS:
        return None, "unknown_placement"
    key = f"{cart}::{product}"

    target, entry = _lookup_cached_target(placement, page, key)
    if target is None:
        get_placement(db, placement, page=page, force_refresh=True)
        target, entry = _lookup_cached_target(placement, page, key)
    if target is None:
        if entry is not None and entry.get("result", {}).get("state") == "demo":
            return None, "demo"
        return None, "not_found"
    if target.get("demo"):
        return None, "demo"
    expires_at = _parse_iso(target.get("expires_at"))
    if expires_at is not None and expires_at <= datetime.now(timezone.utc):
        return None, "expired"
    if not cms_client.is_cms_host_url(target.get("url") or ""):
        return None, "invalid_target"
    return target, None


def build_cms_click_redirect(
    target_url: str,
    *,
    placement: str,
    cart: str,
    product: str,
    page: str,
) -> str:
    parts = urlsplit(target_url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query.update(
        {
            "service_key": config.SERVICE_KEY,
            "placement": placement,
            "cart": cart,
            "product": product,
        }
    )
    if page:
        query["page"] = page
    encoded = urlencode({key: value for key, value in query.items() if value not in (None, "")})
    return urlunsplit((parts.scheme, parts.netloc, parts.path, encoded, ""))


# ---------------------------------------------------------------------------
# Read-only CMS summary
# ---------------------------------------------------------------------------


def _parse_date_param(value: str | None, *, default: date) -> date:
    if not value:
        return default
    try:
        return datetime.strptime(value.strip(), "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail="Định dạng ngày không hợp lệ, cần YYYY-MM-DD",
        ) from exc


def _saigon_range_to_utc_naive(from_date: date, to_date: date) -> tuple[datetime, datetime]:
    start_local = datetime.combine(from_date, dt_time.min, tzinfo=SAIGON_TZ)
    end_local = datetime.combine(to_date + timedelta(days=1), dt_time.min, tzinfo=SAIGON_TZ)
    start_naive = start_local.astimezone(timezone.utc).replace(tzinfo=None)
    end_naive = end_local.astimezone(timezone.utc).replace(tzinfo=None)
    return start_naive, end_naive


def _real_attempt_filter():
    return ~Attempt.id.like("att_seed%")


def build_summary(
    db: Session,
    *,
    from_param: str | None,
    to_param: str | None,
) -> dict:
    today = datetime.now(SAIGON_TZ).date()
    to_date = _parse_date_param(to_param, default=today)
    from_date = _parse_date_param(from_param, default=to_date - timedelta(days=29))
    if from_date > to_date:
        raise HTTPException(status_code=400, detail="Ngày bắt đầu phải trước hoặc bằng ngày kết thúc")

    start_dt, end_dt = _saigon_range_to_utc_naive(from_date, to_date)
    from_str = from_date.isoformat()
    to_str = to_date.isoformat()

    real_filter = _real_attempt_filter()
    plays_in_range = int(
        db.scalar(
            select(func.count(Attempt.id)).where(
                real_filter, Attempt.created_at >= start_dt, Attempt.created_at < end_dt
            )
        )
        or 0
    )
    completions_in_range = int(
        db.scalar(
            select(func.count(Attempt.id)).where(
                real_filter,
                Attempt.created_at >= start_dt,
                Attempt.created_at < end_dt,
                Attempt.completed.is_(True),
            )
        )
        or 0
    )
    active_users = int(
        db.scalar(
            select(func.count(func.distinct(Attempt.user_id))).where(
                real_filter, Attempt.created_at >= start_dt, Attempt.created_at < end_dt
            )
        )
        or 0
    )
    prior_users = (
        select(Attempt.user_id)
        .where(real_filter, Attempt.created_at < start_dt)
        .distinct()
    )
    returning_users = int(
        db.scalar(
            select(func.count(func.distinct(Attempt.user_id))).where(
                real_filter,
                Attempt.created_at >= start_dt,
                Attempt.created_at < end_dt,
                Attempt.user_id.in_(prior_users),
            )
        )
        or 0
    )
    total_real_plays = int(db.scalar(select(func.count(Attempt.id)).where(real_filter)) or 0)
    total_real_completions = int(
        db.scalar(
            select(func.count(Attempt.id)).where(real_filter, Attempt.completed.is_(True))
        )
        or 0
    )
    demo_attempts_in_range = int(
        db.scalar(
            select(func.count(Attempt.id)).where(
                Attempt.id.like("att_seed%"),
                Attempt.created_at >= start_dt,
                Attempt.created_at < end_dt,
            )
        )
        or 0
    )
    total_demo_attempts = int(
        db.scalar(select(func.count(Attempt.id)).where(Attempt.id.like("att_seed%"))) or 0
    )

    non_seed_accounts = select(User.id).where(
        User.username.notin_(SEED_USERNAMES),
        or_(User.is_guest.is_(False), User.is_guest.is_(None)),
    )
    total_real_accounts = int(db.scalar(select(func.count()).select_from(non_seed_accounts.subquery())) or 0)
    signups_in_range = int(
        db.scalar(
            select(func.count(User.id)).where(
                User.username.notin_(SEED_USERNAMES),
                or_(User.is_guest.is_(False), User.is_guest.is_(None)),
                User.created_at >= start_dt,
                User.created_at < end_dt,
            )
        )
        or 0
    )

    analytics = analytics_totals(db, start_dt, end_dt)
    real_by_event = analytics["real"]["byEvent"]

    sessions = int(
        db.scalar(
            select(func.count(func.distinct(SatelliteEvent.session_id))).where(
                SatelliteEvent.is_test.is_(False),
                SatelliteEvent.received_at >= start_dt,
                SatelliteEvent.received_at < end_dt,
                SatelliteEvent.session_id.is_not(None),
            )
        )
        or 0
    )
    page_rows = db.execute(
        select(SatelliteEvent.page, func.count(SatelliteEvent.id))
        .where(
            SatelliteEvent.is_test.is_(False),
            SatelliteEvent.received_at >= start_dt,
            SatelliteEvent.received_at < end_dt,
            SatelliteEvent.event_name == "page_view",
            SatelliteEvent.page.is_not(None),
        )
        .group_by(SatelliteEvent.page)
        .order_by(func.count(SatelliteEvent.id).desc())
        .limit(10)
    ).all()
    channel_expr = func.coalesce(SatelliteEvent.channel, SatelliteEvent.source, "direct")
    channel_rows = db.execute(
        select(channel_expr, func.count(SatelliteEvent.id))
        .where(
            SatelliteEvent.is_test.is_(False),
            SatelliteEvent.received_at >= start_dt,
            SatelliteEvent.received_at < end_dt,
        )
        .group_by(channel_expr)
        .order_by(func.count(SatelliteEvent.id).desc())
        .limit(10)
    ).all()

    if total_real_plays > 0 or total_real_accounts > 0:
        data_state = "real"
    elif total_demo_attempts > 0 or analytics["test"]["total"] > 0:
        data_state = "demo"
    else:
        data_state = "empty"

    metrics = {
        "page_views": int(real_by_event.get("page_view", 0)),
        "sessions": sessions,
        "signups": signups_in_range,
        "parent_signups": signups_in_range,
        "active_users": active_users,
        "affiliate_clicks": int(real_by_event.get("affiliate_click", 0)),
        "learning_plays": plays_in_range,
        "game_completions": completions_in_range,
        "returning_users": returning_users,
        "signup_events": int(real_by_event.get("signup", 0)),
        "game_starts": int(real_by_event.get("game_start", 0)),
        "game_completes": int(real_by_event.get("game_complete", 0)),
        "game_replays": int(real_by_event.get("game_replay", 0)),
        "game_shares": int(real_by_event.get("game_share", 0)),
        "cta_clicks": int(real_by_event.get("cta_click", 0)),
    }

    return {
        "service_key": config.SERVICE_KEY,
        "serviceKey": config.SERVICE_KEY,
        "generated_at": _now_iso(),
        "data_state": data_state,
        "dataState": data_state,
        "period": {
            "from": from_str,
            "to": to_str,
            "timezone": config.TIMEZONE_NAME,
        },
        "metrics": metrics,
        "top_pages": [
            {"page": str(page or ""), "views": int(count)}
            for page, count in page_rows
        ],
        "top_channels": [
            {"channel": str(channel or "direct"), "events": int(count)}
            for channel, count in channel_rows
        ],
        "content": {
            "learning_plays": {"total": total_real_plays, "inRange": plays_in_range},
            "game_completions": {"total": total_real_completions, "inRange": completions_in_range},
            "registered_accounts": {"total": total_real_accounts, "inRange": signups_in_range},
            "demo_attempts": {
                "total": total_demo_attempts,
                "inRange": demo_attempts_in_range,
            },
        },
        "analytics": analytics,
        "notes": [
            "Real totals exclude seeded demo attempts (att_seed_*) and test/smoke/staging events.",
            "No child identifiers, names, phone numbers or emails are exposed in this summary.",
            "Timestamps are bucketed in Asia/Saigon; analytics totals use received_at.",
        ],
    }
