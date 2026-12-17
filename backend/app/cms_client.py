from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

from . import config


class CMSError(Exception):
    def __init__(self, kind: str, message: str = "", status: int | None = None):
        super().__init__(message or kind)
        self.kind = kind
        self.status = status


def is_configured() -> bool:
    return bool(config.CMS_BASE_URL)


def cms_url(path: str) -> str:
    if not path.startswith("/"):
        path = "/" + path
    return f"{config.CMS_BASE_URL}{path}"


def cms_headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    headers = {
        "Accept": "application/json",
        "User-Agent": f"{config.SERVICE_KEY}-satellite/{config.SERVICE_VERSION}",
    }
    if config.CMS_SATELLITE_TOKEN:
        headers["Authorization"] = f"Bearer {config.CMS_SATELLITE_TOKEN}"
    if extra:
        headers.update(extra)
    return headers


def cms_request_json(
    method: str,
    path_or_url: str,
    *,
    body: dict | None = None,
    timeout: float | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, object]:
    if not is_configured():
        raise CMSError("not_configured", "CMS_BASE_URL is not configured")
    url = (
        path_or_url
        if path_or_url.startswith(("http://", "https://"))
        else cms_url(path_or_url)
    )
    request_headers = cms_headers(headers)
    data = None
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        request_headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=data, method=method.upper(), headers=request_headers)
    try:
        with urllib.request.urlopen(request, timeout=timeout or config.CMS_TIMEOUT_SECONDS) as response:
            raw = response.read()
            status = getattr(response, "status", 200)
    except urllib.error.HTTPError as exc:
        raise CMSError("http", f"CMS HTTP {exc.code}", status=exc.code) from exc
    except (TimeoutError, OSError) as exc:
        kind = "timeout" if "timed out" in str(exc).lower() else "network"
        raise CMSError(kind, "CMS unreachable") from exc
    try:
        parsed = json.loads(raw.decode("utf-8")) if raw else None
    except (ValueError, UnicodeDecodeError) as exc:
        raise CMSError("invalid_response", "CMS returned invalid JSON") from exc
    return status, parsed


def unwrap(payload: object) -> object:
    if isinstance(payload, dict) and payload.get("status") == "success" and "data" in payload:
        return payload.get("data")
    return payload


def is_cms_host_url(url: str) -> bool:
    if not url or not config.CMS_BASE_URL:
        return False
    candidate = urllib.parse.urlparse(url)
    base = urllib.parse.urlparse(config.CMS_BASE_URL)
    return (
        candidate.scheme in ("http", "https")
        and candidate.netloc.lower() == base.netloc.lower()
    )


def resolve_cms_url(url_or_path: str) -> str:
    if not url_or_path:
        return ""
    value = url_or_path.strip()
    if value.startswith("/"):
        value = config.CMS_BASE_URL + value
    if not is_cms_host_url(value):
        return ""
    return value
