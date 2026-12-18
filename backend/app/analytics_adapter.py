from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import cms_client, config
from .cms_client import CMSError
from .models import SatelliteEvent

SHARED_EVENTS: dict[str, str] = {
    "page_view": "A page or screen was viewed.",
    "cta_click": "A call-to-action button or link was clicked.",
    "tool_use": "A product tool or feature was used.",
    "signup": "A new account was created.",
    "lead_submit": "A lead or contact form was submitted.",
    "affiliate_click": "An affiliate placement link was clicked.",
}

SERVICE_EVENTS: dict[str, str] = {
    "content_view": "A learning content or article page was viewed.",
    "game_start": "A learning game or level session started.",
    "game_complete": "A learning game or level was completed.",
    "level_complete": "A single level within a learning game was completed.",
    "game_replay": "A learning game was replayed.",
    "game_share": "A game result or learning content was shared.",
}

ALLOWED_EVENT_NAMES = frozenset(SHARED_EVENTS) | frozenset(SERVICE_EVENTS)
ALLOWED_DEVICE_CLASSES = ("desktop", "mobile", "tablet", "unknown")
TEST_SOURCE_VALUES = frozenset(
    {
        "smoke",
        "seed",
        "staging",
        "staging_smoke",
        "smoke_staging",
        "dev-seed",
        "dev_seed",
        "internal",
        "internal_test",
        "test",
        "qa",
    }
)
_TEST_TOKEN_RE = re.compile(r"(^|[^a-z0-9])(smoke|seed|staging|internal_test|internal|test|qa)([^a-z0-9]|$)")
_TEST_HOSTS = frozenset({"localhost", "127.0.0.1", "::1", "0.0.0.0"})
_PII_KEY_RE = re.compile(
    r"(email|phone|full[_-]?name|address|cccd|password|token|secret|child|student_name|parent_name|username|^name$)",
    re.IGNORECASE,
)


class AnalyticsEventIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    event_id: str | None = Field(default=None, alias="eventId", max_length=128)
    event_name: str = Field(alias="eventName", min_length=1, max_length=64)
    service_key: str | None = Field(default=None, alias="serviceKey", max_length=32)
    page: str | None = Field(default=None, max_length=512)
    screen: str | None = Field(default=None, max_length=128)
    source: str | None = Field(default=None, max_length=64)
    channel: str | None = Field(default=None, max_length=64)
    utm_source: str | None = Field(default=None, alias="utmSource", max_length=128)
    utm_medium: str | None = Field(default=None, alias="utmMedium", max_length=128)
    utm_campaign: str | None = Field(default=None, alias="utmCampaign", max_length=128)
    utm_content: str | None = Field(default=None, alias="utmContent", max_length=128)
    utm_term: str | None = Field(default=None, alias="utmTerm", max_length=128)
    device_class: str | None = Field(default=None, alias="deviceClass", max_length=32)
    timestamp: str | None = Field(default=None, max_length=64)
    session_id: str | None = Field(default=None, alias="sessionId", max_length=128)
    visitor_id: str | None = Field(default=None, alias="visitorId", max_length=128)
    metadata: dict | None = None
    test: bool | None = None


def _clean(value: object, limit: int) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    return text[:limit]


def _iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _sanitize_value(value: object, depth: int = 0) -> object:
    if depth > 3:
        return None
    if isinstance(value, dict):
        cleaned: dict[str, object] = {}
        for idx, (key, item) in enumerate(value.items()):
            if idx >= 30:
                break
            key_text = str(key)[:64]
            if _PII_KEY_RE.search(key_text):
                continue
            sanitized = _sanitize_value(item, depth + 1)
            if sanitized is not None:
                cleaned[key_text] = sanitized
        return cleaned
    if isinstance(value, (list, tuple)):
        return [_sanitize_value(item, depth + 1) for item in list(value)[:20]]
    if isinstance(value, bool) or isinstance(value, (int, float)):
        return value
    if value is None:
        return None
    return str(value)[:200]


def sanitize_metadata(raw: object) -> dict:
    if not isinstance(raw, dict):
        return {}
    cleaned = _sanitize_value(raw)
    return cleaned if isinstance(cleaned, dict) else {}


def is_test_host(host: str | None) -> bool:
    value = (host or "").strip().lower()
    if not value:
        return False
    if value in _TEST_HOSTS:
        return True
    return (
        value.endswith(".localhost")
        or value.endswith(".local")
        or value.endswith(".test")
        or value.startswith("staging.")
        or ".staging." in value
    )


def _has_test_token(value: str | None) -> bool:
    if not value:
        return False
    return bool(_TEST_TOKEN_RE.search(value.strip().lower()))


def classify_test(
    record: dict,
    headers,
    *,
    payload_test: bool | None = None,
) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    metadata = record.get("metadata") or {}

    if payload_test is True or metadata.get("test") is True:
        reasons.append("payload.test")
    for flag in ("smoke", "seed", "internal", "internal_test"):
        if metadata.get(flag) is True:
            reasons.append(f"metadata.{flag}")
    for header_name in ("x-iqkids-test", "x-varena-test"):
        if (headers.get(header_name) or "").strip().lower() in ("1", "true", "yes"):
            reasons.append(f"header.{header_name}")

    for header_name in ("origin", "referer"):
        raw = headers.get(header_name) or ""
        host = urlparse(raw).hostname if raw else None
        if host and is_test_host(host):
            reasons.append(f"{header_name}.test_host")

    page = record.get("page") or ""
    if "://" in page:
        host = urlparse(page).hostname
        if host and is_test_host(host):
            reasons.append("page.test_host")

    for field in ("source", "channel"):
        value = (record.get(field) or "").strip().lower()
        if value in TEST_SOURCE_VALUES:
            reasons.append(f"{field}.{value}")
    for field in ("utm_source", "utm_medium", "utm_campaign"):
        value = record.get(field)
        if value and _has_test_token(value):
            reasons.append(f"{field}.test_token")

    event_id = (record.get("event_id") or "").strip().lower()
    if event_id.startswith(("smoke-", "smoke_", "test-", "test_", "seed-", "seed_", "staging-", "staging_")):
        reasons.append("event_id.test_prefix")

    if config.APP_ENV not in ("production", "prod"):
        reasons.append(f"app_env.{config.APP_ENV}")

    return bool(reasons), reasons


def _cms_event_payload(row: SatelliteEvent, metadata: dict) -> dict:
    payload = {
        "event_type": row.event_name,
        "site_key": row.service_key,
        "page_path": row.page,
        "utm_source": row.utm_source,
        "utm_medium": row.utm_medium,
        "utm_campaign": row.utm_campaign,
        "device": row.device_class,
        "session_id": row.session_id,
        "visitor_id": row.visitor_id,
        "metadata": {
            **metadata,
            "service_key": row.service_key,
            "source": row.source,
            "channel": row.channel,
            "screen": row.screen,
            "timestamp": row.client_timestamp,
            "utm_content": row.utm_content,
            "utm_term": row.utm_term,
        },
    }
    return {key: value for key, value in payload.items() if value is not None}


def _deliver_to_cms(row: SatelliteEvent, metadata: dict, *, forward: bool) -> tuple[str, str | None]:
    if not forward:
        return "handled_by_cms_click", "CMS click endpoint records affiliate_click"
    if row.is_test:
        return "skipped_test", "Test events are excluded from CMS real metrics by default"
    if not cms_client.is_configured():
        return "not_connected", "CMS_BASE_URL is not configured"
    try:
        cms_client.cms_request_json(
            "POST",
            "/api/public/events",
            body=_cms_event_payload(row, metadata),
            timeout=min(config.CMS_TIMEOUT_SECONDS, 2.0),
        )
    except CMSError as exc:
        return "failed", f"cms_{exc.kind}"
    return "forwarded", None


def _serialize(row: SatelliteEvent) -> dict:
    reasons: list[str] = []
    if row.test_reasons:
        try:
            parsed = json.loads(row.test_reasons)
            if isinstance(parsed, list):
                reasons = [str(item) for item in parsed]
        except ValueError:
            pass
    return {
        "status": "accepted",
        "event_id": row.event_id,
        "event_name": row.event_name,
        "service_key": row.service_key,
        "is_test": bool(row.is_test),
        "test_reasons": reasons,
        "delivery": {
            "state": row.delivery_state,
            "forwarded": row.delivery_state == "forwarded",
            "note": row.delivery_note,
        },
        "received_at": _iso(row.received_at),
    }


def _find_existing(db: Session, event_id: str) -> SatelliteEvent | None:
    return db.scalar(select(SatelliteEvent).where(SatelliteEvent.event_id == event_id))


def ingest_event(
    db: Session,
    payload: AnalyticsEventIn,
    headers,
    *,
    idempotency_key: str | None = None,
    forward: bool = True,
) -> tuple[dict, int]:
    event_name = (payload.event_name or "").strip().lower()
    if event_name not in ALLOWED_EVENT_NAMES:
        raise HTTPException(
            status_code=400,
            detail=f"Sự kiện không được hỗ trợ: {event_name or '(trống)'}",
        )
    service_key = (payload.service_key or config.SERVICE_KEY).strip()
    if service_key != config.SERVICE_KEY:
        raise HTTPException(
            status_code=400,
            detail=f"service_key không khớp với dịch vụ {config.SERVICE_KEY}",
        )

    event_id = _clean(payload.event_id, 128) or _clean(idempotency_key, 128) or uuid.uuid4().hex
    existing = _find_existing(db, event_id)
    if existing is not None:
        result = _serialize(existing)
        result["status"] = "duplicate"
        return result, 200

    metadata = sanitize_metadata(payload.metadata)
    device_class = _clean(payload.device_class, 32)
    device_class = device_class.lower() if device_class else "unknown"
    if device_class not in ALLOWED_DEVICE_CLASSES:
        device_class = "unknown"

    record = {
        "event_id": event_id,
        "event_name": event_name,
        "service_key": service_key,
        "page": _clean(payload.page, 512),
        "screen": _clean(payload.screen, 128),
        "source": _clean(payload.source, 64),
        "channel": _clean(payload.channel, 64),
        "utm_source": _clean(payload.utm_source, 128),
        "utm_medium": _clean(payload.utm_medium, 128),
        "utm_campaign": _clean(payload.utm_campaign, 128),
        "utm_content": _clean(payload.utm_content, 128),
        "utm_term": _clean(payload.utm_term, 128),
        "device_class": device_class,
        "client_timestamp": _clean(payload.timestamp, 64),
        "session_id": _clean(payload.session_id, 128),
        "visitor_id": _clean(payload.visitor_id, 128),
        "metadata": metadata,
    }
    is_test, reasons = classify_test(record, headers, payload_test=payload.test)

    row = SatelliteEvent(
        event_id=event_id,
        event_name=event_name,
        service_key=service_key,
        page=record["page"],
        screen=record["screen"],
        source=record["source"],
        channel=record["channel"],
        utm_source=record["utm_source"],
        utm_medium=record["utm_medium"],
        utm_campaign=record["utm_campaign"],
        utm_content=record["utm_content"],
        utm_term=record["utm_term"],
        device_class=device_class,
        client_timestamp=record["client_timestamp"],
        session_id=record["session_id"],
        visitor_id=record["visitor_id"],
        metadata_json=json.dumps(metadata, ensure_ascii=False),
        is_test=is_test,
        test_reasons=json.dumps(reasons, ensure_ascii=False),
        delivery_state="queued",
        received_at=datetime.utcnow(),
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing = _find_existing(db, event_id)
        if existing is None:
            raise
        result = _serialize(existing)
        result["status"] = "duplicate"
        return result, 200

    delivery_state, delivery_note = _deliver_to_cms(row, metadata, forward=forward)
    row.delivery_state = delivery_state
    row.delivery_note = delivery_note
    db.commit()
    db.refresh(row)
    result = _serialize(row)
    result["status"] = "accepted"
    return result, 202


def record_affiliate_click(
    db: Session,
    headers,
    *,
    placement: str,
    cart: str,
    product: str,
    page: str | None,
) -> None:
    payload = AnalyticsEventIn(
        event_name="affiliate_click",
        service_key=config.SERVICE_KEY,
        page=page or "/",
        source="web",
        metadata={
            "placement": placement,
            "cart": cart,
            "product": product,
            "recorded_by": "satellite_click_redirect",
        },
    )
    try:
        # The CMS click endpoint records its own affiliate_click; keep a local
        # copy for satellite summary without forwarding a duplicate event.
        ingest_event(
            db,
            payload,
            headers,
            idempotency_key=f"affclk-{uuid.uuid4().hex}",
            forward=False,
        )
    except Exception:
        db.rollback()


def analytics_totals(db: Session, start: datetime, end: datetime) -> dict:
    rows = db.execute(
        select(
            SatelliteEvent.is_test,
            SatelliteEvent.event_name,
            func.count(SatelliteEvent.id),
        )
        .where(SatelliteEvent.received_at >= start, SatelliteEvent.received_at < end)
        .group_by(SatelliteEvent.is_test, SatelliteEvent.event_name)
    ).all()
    real_by_event: dict[str, int] = {}
    test_by_event: dict[str, int] = {}
    for is_test, event_name, count in rows:
        target = test_by_event if is_test else real_by_event
        target[str(event_name)] = int(count)
    return {
        "real": {"total": sum(real_by_event.values()), "byEvent": real_by_event},
        "test": {
            "total": sum(test_by_event.values()),
            "byEvent": test_by_event,
            "excludedFromReal": True,
        },
        "rangeAppliesTo": "received_at",
    }
