from __future__ import annotations

import hmac

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query, Request
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.orm import Session

from .. import config, satellite
from ..analytics_adapter import AnalyticsEventIn, ingest_event, record_affiliate_click
from ..database import get_db
from ..rate_limiter import rate_limit

router = APIRouter(tags=["cms_integration"])


def _credential_matches(value: str | None) -> bool:
    expected = config.CMS_CALLBACK_SECRET
    if not expected or not value:
        return False
    return hmac.compare_digest(value.strip(), expected)


def _request_credential(request: Request) -> str | None:
    token = request.headers.get("x-cms-token")
    if token:
        return token
    auth = request.headers.get("authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:]
    return None


def require_cms_credential(request: Request) -> None:
    if not config.CMS_CALLBACK_SECRET:
        raise HTTPException(
            status_code=503,
            detail="CMS_CALLBACK_SECRET chưa được cấu hình trên máy chủ",
        )
    if not _credential_matches(_request_credential(request)):
        raise HTTPException(status_code=401, detail="Thông tin xác thực CMS không hợp lệ")


@router.get("/api/service-manifest")
def get_service_manifest():
    return satellite.build_manifest()


@router.get("/.well-known/house-life-service.json")
def get_well_known_manifest():
    return satellite.build_manifest()


@router.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    payload, status_code = satellite.build_health(db)
    return JSONResponse(status_code=status_code, content=payload)


@router.get("/api/cms/config")
def get_cms_config(
    request: Request,
    refresh: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    force = bool(refresh and _credential_matches(_request_credential(request)))
    return satellite.get_public_config(db, force_refresh=force)


@router.post("/api/cms/config", dependencies=[Depends(require_cms_credential)])
def post_cms_config(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
):
    result = satellite.apply_cms_config(db, payload)
    return {"status": "success", "data": result}


@router.get("/api/cms/summary", dependencies=[Depends(require_cms_credential)])
def get_cms_summary(
    from_date: str | None = Query(default=None, alias="from"),
    to_date: str | None = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
):
    return satellite.build_summary(db, from_param=from_date, to_param=to_date)


@router.post("/api/cms/analytics/events")
def post_analytics_event(
    payload: AnalyticsEventIn,
    request: Request,
    _rl=Depends(rate_limit(max_requests=120, window_seconds=60)),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
):
    result, status_code = ingest_event(
        db,
        payload,
        request.headers,
        idempotency_key=idempotency_key,
    )
    return JSONResponse(status_code=status_code, content=result)


@router.get("/api/affiliate/placements/{placement_code}")
def get_affiliate_placement(
    placement_code: str,
    page: str = Query(default="", max_length=512),
    db: Session = Depends(get_db),
):
    return satellite.get_placement(db, placement_code, page=page)


@router.get("/api/affiliate/click")
def affiliate_click(
    request: Request,
    placement: str = Query(..., max_length=120),
    cart: str = Query(..., max_length=128),
    product: str = Query(..., max_length=128),
    page: str = Query(default="", max_length=512),
    db: Session = Depends(get_db),
):
    target, error = satellite.lookup_click_target(
        db,
        placement=placement,
        cart=cart,
        product=product,
        page=page,
    )
    if error is not None or target is None:
        status = 409 if error == "demo" else 404
        messages = {
            "unknown_placement": "Không tìm thấy vị trí hiển thị",
            "not_found": "Không tìm thấy sản phẩm tiếp thị còn hiệu lực",
            "expired": "Sản phẩm tiếp thị đã hết hạn",
            "demo": "Dữ liệu demo không thể mở liên kết tiếp thị",
            "invalid_target": "Liên kết tiếp thị không hợp lệ",
        }
        detail = messages.get(error or "", "Không thể mở liên kết tiếp thị")
        raise HTTPException(status_code=status, detail=detail)

    record_affiliate_click(
        db,
        request.headers,
        placement=placement,
        cart=cart,
        product=product,
        page=page or None,
    )
    redirect_url = satellite.build_cms_click_redirect(
        target["url"],
        placement=placement,
        cart=cart,
        product=product,
        page=page,
    )
    return RedirectResponse(
        url=redirect_url,
        status_code=302,
        headers={
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
        },
    )
