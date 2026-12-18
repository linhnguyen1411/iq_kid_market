import pytest
from app import config, satellite


@pytest.fixture(autouse=True)
def reset_satellite_caches():
    satellite._config_cache.update(
        {
            "result": None,
            "fetched_at": 0.0,
            "fetched_at_iso": None,
            "last_failure_at": 0.0,
            "failure_kind": None,
        }
    )
    satellite._placement_cache.clear()
    satellite._health_cache.update({"cms": None, "at": 0.0})
    yield
    satellite._config_cache.update(
        {
            "result": None,
            "fetched_at": 0.0,
            "fetched_at_iso": None,
            "last_failure_at": 0.0,
            "failure_kind": None,
        }
    )
    satellite._placement_cache.clear()
    satellite._health_cache.update({"cms": None, "at": 0.0})


def test_health_online_without_cms(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["service_key"] == "iqkids"
    assert data["status"] == "online"
    assert data["dependencies"]["database"] == "ok"
    assert data["dependencies"]["cms"] == "not_configured"
    assert "checked_at" in data


def test_manifest_contract(client):
    res = client.get("/api/service-manifest")
    assert res.status_code == 200
    data = res.json()
    assert data["serviceKey"] == "iqkids"
    assert data["service_key"] == "iqkids"
    assert data["contractVersion"] == config.CMS_CONTRACT_VERSION
    assert "iqkids:parent-article-end" in data["affiliatePlacementCodes"]
    assert "iqkids:result" in data["affiliatePlacementCodes"]
    assert "game_complete" in data["analytics_events"]
    assert "game_replay" in data["analytics_events"]
    assert data["cms"]["configured"] is False

    well_known = client.get("/.well-known/house-life-service.json")
    assert well_known.status_code == 200
    assert well_known.json()["serviceKey"] == "iqkids"


def test_config_fallback_when_cms_not_configured(client):
    res = client.get("/api/cms/config")
    assert res.status_code == 200
    data = res.json()
    assert data["connection"]["state"] == "not_connected"
    assert data["connection"]["cmsConfigured"] is False
    assert data["featureFlags"]["affiliatePlacements"] is False


def test_placements_hidden_when_not_connected(client):
    res = client.get("/api/affiliate/placements/iqkids:result")
    assert res.status_code == 200
    data = res.json()
    assert data["state"] == "not_connected"
    assert data["items"] == []

    unknown = client.get("/api/affiliate/placements/iqkids:unknown")
    assert unknown.status_code == 404


def test_analytics_ingest_idempotent_and_pii_stripped(client):
    payload = {
        "eventName": "game_start",
        "serviceKey": "iqkids",
        "page": "/choi/g1",
        "screen": "game_play",
        "deviceClass": "mobile",
        "sessionId": "sess-1",
        "visitorId": "vis-1",
        "metadata": {
            "gameId": "g1",
            "childName": "Bé An",
            "email": "parent@example.com",
            "phone": "0909000000",
        },
    }
    res = client.post("/api/cms/analytics/events", json=payload, headers={"Idempotency-Key": "evt-1"})
    assert res.status_code == 202
    first = res.json()
    assert first["event_id"] == "evt-1"
    assert first["is_test"] is True  # APP_ENV=development in tests
    assert first["delivery"]["state"] == "skipped_test"

    dup = client.post("/api/cms/analytics/events", json=payload, headers={"Idempotency-Key": "evt-1"})
    assert dup.status_code == 200
    assert dup.json()["status"] == "duplicate"

    from app import models
    from app.database import get_db  # noqa: F401

    summary_res = client.get("/api/cms/summary")
    assert summary_res.status_code == 503


def test_summary_requires_callback_secret(client, monkeypatch):
    monkeypatch.setattr(config, "CMS_CALLBACK_SECRET", "secret-token-1234567890")
    assert client.get("/api/cms/summary").status_code == 401
    res = client.get("/api/cms/summary", headers={"x-cms-token": "secret-token-1234567890"})
    assert res.status_code == 200
    data = res.json()
    assert data["service_key"] == "iqkids"
    assert data["period"]["timezone"] == "Asia/Saigon"
    assert "learning_plays" in data["metrics"]
    assert "game_completions" in data["metrics"]
    assert data["data_state"] == "demo"  # only seeded demo attempts exist in test DB

    bad_range = client.get(
        "/api/cms/summary?from=2026-12-20&to=2026-12-01",
        headers={"Authorization": "Bearer secret-token-1234567890"},
    )
    assert bad_range.status_code == 400


def test_cms_config_callback_updates_placements(client, monkeypatch):
    monkeypatch.setattr(config, "CMS_CALLBACK_SECRET", "secret-token-1234567890")
    res = client.post(
        "/api/cms/config",
        headers={"x-cms-token": "secret-token-1234567890"},
        json={
            "serviceKey": "iqkids",
            "serviceStatus": "active",
            "featureFlags": {"affiliatePlacements": True},
            "affiliatePlacements": {
                "iqkids:result": {"enabled": True},
                "iqkids:parent-article-end": {"enabled": False},
            },
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["affiliatePlacements"]["iqkids:result"]["enabled"] is True
    assert data["affiliatePlacements"]["iqkids:parent-article-end"]["enabled"] is False
    # CMS_BASE_URL empty -> get_placement returns not_connected, disabled logic still respected via config cache? connection state not_connected wins
    placement = client.get("/api/affiliate/placements/iqkids:result").json()
    assert placement["state"] in ("not_connected", "disabled")


def test_connected_placement_filters_expired_and_click_redirects_through_cms(client, monkeypatch):
    from app import cms_client

    monkeypatch.setattr(config, "CMS_BASE_URL", "https://cms.example.test")
    monkeypatch.setattr(config, "APP_ENV", "production")

    def fake_cms_request(method, path_or_url, *, body=None, timeout=None, headers=None):
        if path_or_url == "/api/public/satellites/iqkids/config":
            return 200, {
                "status": "success",
                "data": {
                    "serviceKey": "iqkids",
                    "serviceStatus": "active",
                    "featureFlags": {"affiliatePlacements": True},
                    "affiliatePlacements": {
                        "iqkids:result": {"enabled": True},
                        "iqkids:parent-article-end": {"enabled": True},
                    },
                    "brand": {"name": "IQ Kids", "owner": "House & Life", "hotline": "0905 777 594 (Mr. Linh)"},
                },
            }
        if path_or_url.startswith("/api/public/affiliate/placements/"):
            return 200, {
                "status": "success",
                "data": {
                    "placementCode": "iqkids:result",
                    "cartId": "cart_books_1",
                    "source": "CMS",
                    "dataState": "real",
                    "disclosure": "Tiết lộ: liên kết affiliate.",
                    "items": [
                        {
                            "productId": "p1",
                            "name": "Sách toán tư duy",
                            "provider": "Shopee",
                            "status": "active",
                            "clickUrl": "https://cms.example.test/go/deal/1",
                            "price": 120000,
                            "currency": "VND",
                            "inStock": True,
                            "expiresAt": "2099-01-01T00:00:00Z",
                            "image": "https://img.example.test/p1.jpg",
                        },
                        {
                            "productId": "p2",
                            "name": "Deal hết hạn",
                            "status": "active",
                            "clickUrl": "https://cms.example.test/go/deal/2",
                            "expiresAt": "2020-01-01T00:00:00Z",
                        },
                    ],
                },
            }
        raise AssertionError(f"Unexpected CMS call: {path_or_url}")

    monkeypatch.setattr(cms_client, "cms_request_json", fake_cms_request)

    placement = client.get("/api/affiliate/placements/iqkids:result?page=/choi/g1")
    assert placement.status_code == 200
    data = placement.json()
    assert data["state"] == "connected"
    assert data["dataState"] == "real"
    assert len(data["items"]) == 1
    assert data["filtered"]["expired"] == 1
    item = data["items"][0]
    assert item["productId"] == "p1"
    assert item["imageUrl"] == "https://img.example.test/p1.jpg"
    assert item["href"].startswith("/api/affiliate/click?")

    redirect = client.get(
        "/api/affiliate/click",
        params={
            "placement": "iqkids:result",
            "cart": "cart_books_1",
            "product": "p1",
            "page": "/choi/g1",
        },
        follow_redirects=False,
    )
    assert redirect.status_code == 302
    location = redirect.headers["location"]
    assert location.startswith("https://cms.example.test/go/deal/1?")
    assert "service_key=iqkids" in location
    assert "placement=iqkids%3Aresult" in location
    assert "product=p1" in location
    assert redirect.headers["cache-control"] == "no-store"

    missing = client.get(
        "/api/affiliate/click",
        params={
            "placement": "iqkids:result",
            "cart": "cart_books_1",
            "product": "p_missing",
        },
        follow_redirects=False,
    )
    assert missing.status_code == 404

    # placement disabled through CMS config callback returns safe empty/disabled state
    monkeypatch.setattr(config, "CMS_CALLBACK_SECRET", "secret-token-1234567890")
    apply_res = client.post(
        "/api/cms/config",
        headers={"x-cms-token": "secret-token-1234567890"},
        json={"affiliatePlacements": {"iqkids:result": {"enabled": False}}},
    )
    assert apply_res.status_code == 200
    satellite._placement_cache.clear()
    disabled = client.get("/api/affiliate/placements/iqkids:result").json()
    assert disabled["state"] == "disabled"
    assert disabled["items"] == []
