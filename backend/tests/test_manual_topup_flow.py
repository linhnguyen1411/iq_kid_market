"""
Luồng nạp ví thủ công do quản trị viên duyệt và cộng ví.
Bao gồm: phụ huynh tạo đơn cho ví mình/con, trẻ không được tạo/hủy/xác nhận,
admin duyệt/từ chối có nhật ký và cộng ví đúng một lần, cấu hình ngân hàng rỗng
trả 503 không lộ thông tin, cờ thanh toán tắt chặn toàn bộ endpoint.
"""
import uuid
import pytest
from app import models


def _register_parent(client, suffix="a", child_nickname="Bé Con"):
    res = client.post("/api/auth/register", json={
        "role": "parent",
        "password": "ParentPass123",
        "name": f"Phụ Huynh {suffix.upper()}",
        "email": f"ph.{suffix}@example.test",
        "consent_accepted": True,
        "child_nickname": child_nickname,
        "child_grade": 2,
    })
    assert res.status_code == 200, res.text
    data = res.json()
    token = data["access_token"]
    child = data["children"][0]
    return {
        "user": data["user"],
        "user_id": data["user"]["id"],
        "headers": {"Authorization": f"Bearer {token}"},
        "child": child,
        "child_id": child["id"],
    }


def test_parent_creates_pending_order_for_child_with_unique_code_and_qr(
    client, parent_auth, payments_enabled, db_session
):
    child_id = parent_auth["child_id"]
    res1 = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert res1.status_code == 200, res1.text
    order1 = res1.json()
    assert order1["status"] == "PENDING"
    assert order1["user_id"] == child_id
    assert order1["amount"] == 50000
    assert order1["iq_star_amount"] == 50
    assert order1["bonus_amount"] == 5
    assert order1["total_stars"] == 55
    assert order1["tx_id"].startswith("TOPUP_QR_")
    assert order1["order_code"] == order1["tx_id"]
    assert order1["payment_reference"].startswith("IQKID ")
    assert order1["qr_url"].startswith("https://img.vietqr.io/image/")
    assert "amount=50000" in order1["qr_url"]
    assert order1["bank_configured"] is True
    assert order1["bank_name"] == "Test Bank"
    assert order1["bank_account"] == "0000000000"
    assert order1["account_holder"] == "TEST ACCOUNT"
    assert order1["created_by"] == parent_auth["user_id"]
    assert [ev["action"] for ev in order1["events"]] == ["CREATED"]

    res2 = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert res2.status_code == 200
    order2 = res2.json()
    assert order2["tx_id"] != order1["tx_id"]
    assert order2["payment_reference"] != order1["payment_reference"]

    # Đơn mới chỉ ghi nhận PENDING, chưa cộng ví con
    wallet = db_session.get(models.Wallet, child_id)
    assert wallet.balance == 0
    intents = db_session.query(models.TopupIntent).filter_by(user_id=child_id).all()
    assert len(intents) == 2
    assert all(t.status == "PENDING" and t.created_by == parent_auth["user_id"] for t in intents)


def test_parent_can_create_for_self_and_admin_can_create_for_any_user(
    client, parent_auth, student_auth, admin_auth, payments_enabled
):
    res_self = client.post(
        "/api/wallet/topup-orders",
        json={"amount": 100000},
        headers=parent_auth["headers"],
    )
    assert res_self.status_code == 200
    assert res_self.json()["user_id"] == parent_auth["user_id"]

    res_admin = client.post(
        "/api/wallet/topup-orders",
        json={"userId": student_auth["user_id"], "amount": 20000},
        headers=admin_auth["headers"],
    )
    assert res_admin.status_code == 200
    assert res_admin.json()["user_id"] == student_auth["user_id"]
    assert res_admin.json()["created_by"] == admin_auth["user_id"]


def test_child_and_teacher_cannot_create_list_cancel_confirm_or_approve(
    client, parent_auth, student_auth, teacher_auth, admin_auth, payments_enabled
):
    child_id = parent_auth["child_id"]
    created = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert created.status_code == 200
    tx_id = created.json()["tx_id"]

    child_headers = parent_auth["headers"]
    entered = client.post(f"/api/parent/children/{child_id}/enter", headers=child_headers)
    assert entered.status_code == 200
    real_child_headers = {"Authorization": f"Bearer {entered.json()['access_token']}"}

    for headers in (student_auth["headers"], teacher_auth["headers"], real_child_headers):
        assert client.post(
            "/api/wallet/topup-orders", json={"amount": 50000}, headers=headers
        ).status_code == 403
        assert client.post(
            "/api/wallet/create-topup-intent", json={"amount": 50000}, headers=headers
        ).status_code == 403
        assert client.get("/api/wallet/topup-orders", headers=headers).status_code == 403
        assert client.get("/api/wallet/overview", headers=headers).status_code == 403
        assert client.post(f"/api/wallet/topup-orders/{tx_id}/cancel", headers=headers).status_code == 403
        assert client.post(
            "/api/wallet/confirm-topup",
            json={"tx_id": tx_id, "amount": 50000},
            headers=headers,
        ).status_code == 403
        assert client.get("/api/admin/topups", headers=headers).status_code == 403
        assert client.post(f"/api/admin/topups/{tx_id}/approve", headers=headers).status_code == 403
        assert client.post(
            f"/api/admin/topups/{tx_id}/reject", json={"reason": "Không đồng ý"}, headers=headers
        ).status_code == 403

    # Đơn vẫn PENDING và ví con vẫn 0 sau mọi nỗ lực trên
    intent = client.get("/api/wallet/topup-orders", headers=parent_auth["headers"]).json()["orders"][0]
    assert intent["status"] == "PENDING"
    assert intent["total_stars"] == 55

    # Admin cũng không được xác nhận thay bằng endpoint phụ huynh (overview/cancel)
    assert client.get("/api/wallet/overview", headers=admin_auth["headers"]).status_code == 403


def test_parent_cannot_target_unrelated_user_or_treasury(
    client, parent_auth, student_auth, payments_enabled, db_session
):
    res_other = client.post(
        "/api/wallet/topup-orders",
        json={"userId": student_auth["user_id"], "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert res_other.status_code == 403
    assert "hồ sơ con" in res_other.json()["detail"]

    res_treasury = client.post(
        "/api/wallet/topup-orders",
        json={"userId": "system_treasury", "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert res_treasury.status_code == 400
    assert "Kho Bạc" in res_treasury.json()["detail"]

    res_missing = client.post(
        "/api/wallet/topup-orders",
        json={"userId": "u_khong_ton_tai", "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert res_missing.status_code == 404

    res_low = client.post(
        "/api/wallet/topup-orders",
        json={"amount": 5000},
        headers=parent_auth["headers"],
    )
    assert res_low.status_code == 400
    assert "10.000" in res_low.json()["detail"]

    assert db_session.query(models.TopupIntent).count() == 0


def test_missing_bank_config_returns_503_without_order_or_bank_info(
    client, parent_auth, payments_enabled, db_session, monkeypatch
):
    from app.routers import wallet
    monkeypatch.setattr(wallet, "DEFAULT_BANK_ID", "")
    monkeypatch.setattr(wallet, "DEFAULT_BANK_NAME", "")
    monkeypatch.setattr(wallet, "DEFAULT_ACCOUNT_NO", "")
    monkeypatch.setattr(wallet, "DEFAULT_ACCOUNT_NAME", "")

    res = client.post(
        "/api/wallet/topup-orders",
        json={"userId": parent_auth["child_id"], "amount": 50000},
        headers=parent_auth["headers"],
    )
    assert res.status_code == 503
    assert "Chưa cấu hình tài khoản nhận tiền chính thức" in res.json()["detail"]
    assert db_session.query(models.TopupIntent).count() == 0

    overview = client.get("/api/wallet/overview", headers=parent_auth["headers"]).json()
    assert overview["bank_configured"] is False
    assert overview["bank_missing_message"] == "Chưa cấu hình tài khoản nhận tiền chính thức."
    assert "bank_name" not in overview and "bank_account" not in overview
    assert overview["wallets"][0]["user_id"] == parent_auth["user_id"]
    assert overview["wallets"][1]["user_id"] == parent_auth["child_id"]

    orders = client.get("/api/wallet/topup-orders", headers=parent_auth["headers"]).json()
    assert orders["bank_configured"] is False
    assert orders["orders"] == []


def test_admin_list_topups_counts_filter_search_pagination(
    client, parent_auth, admin_auth, payments_enabled
):
    child_id = parent_auth["child_id"]
    o1 = client.post("/api/wallet/topup-orders", json={"userId": child_id, "amount": 50000},
                     headers=parent_auth["headers"]).json()
    o2 = client.post("/api/wallet/topup-orders", json={"userId": child_id, "amount": 100000},
                     headers=parent_auth["headers"]).json()
    o3 = client.post("/api/wallet/topup-orders", json={"amount": 10000},
                     headers=parent_auth["headers"]).json()

    assert client.post(f"/api/admin/topups/{o1['tx_id']}/approve", headers=admin_auth["headers"]).status_code == 200
    assert client.post(
        f"/api/admin/topups/{o3['tx_id']}/reject",
        json={"reason": "Chưa nhận được chuyển khoản"},
        headers=admin_auth["headers"],
    ).status_code == 200

    listing = client.get("/api/admin/topups", headers=admin_auth["headers"])
    assert listing.status_code == 200
    data = listing.json()
    assert data["total"] == 3
    assert len(data["items"]) == 3
    assert data["counts"]["PENDING"] == 1
    assert data["counts"]["COMPLETED"] == 1
    assert data["counts"]["REJECTED"] == 1
    assert data["counts"]["all"] == 3
    assert data["statuses"] == ["PENDING", "COMPLETED", "REJECTED", "CANCELLED", "EXPIRED"]
    # Admin list không trả thông tin thanh toán/QR ra UI duyệt
    for item in data["items"]:
        assert "qr_url" not in item and "bank_account" not in item

    only_pending = client.get("/api/admin/topups?status=PENDING", headers=admin_auth["headers"]).json()
    assert only_pending["total"] == 1
    assert only_pending["items"][0]["tx_id"] == o2["tx_id"]

    done = client.get("/api/admin/topups?status=completed", headers=admin_auth["headers"]).json()
    assert done["total"] == 1
    assert done["items"][0]["tx_id"] == o1["tx_id"]
    assert [ev["action"] for ev in done["items"][0]["events"]] == ["CREATED", "APPROVED"]

    by_tx = client.get(f"/api/admin/topups?search={o3['tx_id']}", headers=admin_auth["headers"]).json()
    assert by_tx["total"] == 1 and by_tx["items"][0]["tx_id"] == o3["tx_id"]

    by_child_name = client.get("/api/admin/topups?search=Bé Con", headers=admin_auth["headers"]).json()
    assert by_child_name["total"] == 2

    page1 = client.get("/api/admin/topups?limit=1&offset=0", headers=admin_auth["headers"]).json()
    page2 = client.get("/api/admin/topups?limit=1&offset=1", headers=admin_auth["headers"]).json()
    assert page1["total"] == 3 and page1["limit"] == 1 and page1["offset"] == 0
    assert len(page1["items"]) == 1 and len(page2["items"]) == 1
    assert page1["items"][0]["tx_id"] != page2["items"][0]["tx_id"]

    bad = client.get("/api/admin/topups?status=UNKNOWN", headers=admin_auth["headers"])
    assert bad.status_code == 400


def test_admin_approve_credits_once_with_audit_and_idempotency(
    client, parent_auth, admin_auth, payments_enabled, db_session
):
    child_id = parent_auth["child_id"]
    order = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 100000},
        headers=parent_auth["headers"],
    ).json()
    tx_id = order["tx_id"]
    assert order["total_stars"] == 120

    idem_key = f"approve_{uuid.uuid4().hex[:8]}"
    headers = {**admin_auth["headers"], "Idempotency-Key": idem_key}
    res1 = client.post(
        f"/api/admin/topups/{tx_id}/approve",
        json={"note": "Đã đối soát sao kê"},
        headers=headers,
    )
    assert res1.status_code == 200, res1.text
    data1 = res1.json()
    assert data1["success"] is True
    assert data1["balance"] == 120
    assert data1["starsCredited"] == 120
    assert data1["bonusCredited"] == 20
    assert data1["order"]["status"] == "COMPLETED"
    assert data1["order"]["reviewed_by"] == admin_auth["user_id"]
    assert data1["order"]["review_note"] == "Đã đối soát sao kê"
    assert [ev["action"] for ev in data1["order"]["events"]] == ["CREATED", "APPROVED"]

    # Retry cùng Idempotency-Key trả lại kết quả cũ, không cộng ví lần hai
    res_retry = client.post(
        f"/api/admin/topups/{tx_id}/approve",
        json={"note": "Đã đối soát sao kê"},
        headers=headers,
    )
    assert res_retry.status_code == 200
    assert res_retry.json()["balance"] == 120

    # Duyệt lại không kèm key cũng bị chặn
    res_again = client.post(f"/api/admin/topups/{tx_id}/approve", headers=admin_auth["headers"])
    assert res_again.status_code == 400
    assert "Chống lặp giao dịch" in res_again.json()["detail"]

    # Không thể từ chối đơn đã cộng ví
    res_reject = client.post(
        f"/api/admin/topups/{tx_id}/reject",
        json={"reason": "Thử từ chối sau khi duyệt"},
        headers=admin_auth["headers"],
    )
    assert res_reject.status_code == 400
    assert "Không thể từ chối" in res_reject.json()["detail"]

    wallet = db_session.get(models.Wallet, child_id)
    assert wallet.balance == 120
    txs = db_session.query(models.WalletTransaction).filter_by(wallet_user_id=child_id).all()
    assert len(txs) == 1
    assert txs[0].amount == 120
    assert txs[0].reference_type == "topup_intent"
    assert txs[0].reference_id == tx_id
    assert txs[0].balance_before == 0
    assert txs[0].balance_after == 120
    intent_db = db_session.get(models.TopupIntent, tx_id)
    assert intent_db.status == "COMPLETED"
    assert intent_db.confirmed_by == admin_auth["user_id"]
    assert intent_db.completed_at is not None


def test_admin_reject_requires_reason_and_does_not_credit(
    client, parent_auth, admin_auth, payments_enabled, db_session
):
    child_id = parent_auth["child_id"]
    order = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    ).json()
    tx_id = order["tx_id"]

    for bad_reason in ("", " ", "x"):
        res_bad = client.post(
            f"/api/admin/topups/{tx_id}/reject",
            json={"reason": bad_reason},
            headers=admin_auth["headers"],
        )
        assert res_bad.status_code == 400
        assert "lý do từ chối" in res_bad.json()["detail"]

    res_ok = client.post(
        f"/api/admin/topups/{tx_id}/reject",
        json={"reason": "Chưa thấy giao dịch trên sao kê"},
        headers=admin_auth["headers"],
    )
    assert res_ok.status_code == 200
    data = res_ok.json()
    assert data["success"] is True
    assert data["order"]["status"] == "REJECTED"
    assert data["order"]["review_note"] == "Chưa thấy giao dịch trên sao kê"
    assert [ev["action"] for ev in data["order"]["events"]] == ["CREATED", "REJECTED"]

    assert db_session.get(models.Wallet, child_id).balance == 0
    assert db_session.query(models.WalletTransaction).filter_by(wallet_user_id=child_id).count() == 0

    res_reject_again = client.post(
        f"/api/admin/topups/{tx_id}/reject",
        json={"reason": "Từ chối lần hai"},
        headers=admin_auth["headers"],
    )
    assert res_reject_again.status_code == 400

    res_approve = client.post(f"/api/admin/topups/{tx_id}/approve", headers=admin_auth["headers"])
    assert res_approve.status_code == 400


def test_parent_cancel_pending_order_and_ownership_rules(
    client, parent_auth, admin_auth, payments_enabled, db_session
):
    child_id = parent_auth["child_id"]
    order = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    ).json()
    tx_id = order["tx_id"]

    other_parent = _register_parent(client, suffix="b", child_nickname="Bé Khác")
    res_other = client.post(f"/api/wallet/topup-orders/{tx_id}/cancel", headers=other_parent["headers"])
    assert res_other.status_code == 404
    assert client.get("/api/wallet/topup-orders", headers=other_parent["headers"]).json()["orders"] == []
    assert [w["user_id"] for w in client.get("/api/wallet/overview", headers=other_parent["headers"]).json()["wallets"]] == [
        other_parent["user_id"], other_parent["child_id"]
    ]

    res_cancel = client.post(f"/api/wallet/topup-orders/{tx_id}/cancel", headers=parent_auth["headers"])
    assert res_cancel.status_code == 200
    canceled = res_cancel.json()
    assert canceled["success"] is True
    assert canceled["order"]["status"] == "CANCELLED"
    assert [ev["action"] for ev in canceled["order"]["events"]] == ["CREATED", "CANCELLED"]
    assert db_session.get(models.Wallet, child_id).balance == 0

    # Không thể hủy lại hoặc duyệt đơn đã hủy
    assert client.post(f"/api/wallet/topup-orders/{tx_id}/cancel", headers=parent_auth["headers"]).status_code == 400
    assert client.post(f"/api/admin/topups/{tx_id}/approve", headers=admin_auth["headers"]).status_code == 400

    # Không thể hủy đơn đã duyệt/cộng ví
    order2 = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 20000},
        headers=parent_auth["headers"],
    ).json()
    assert client.post(f"/api/admin/topups/{order2['tx_id']}/approve", headers=admin_auth["headers"]).status_code == 200
    res_cancel_done = client.post(
        f"/api/wallet/topup-orders/{order2['tx_id']}/cancel", headers=parent_auth["headers"]
    )
    assert res_cancel_done.status_code == 400
    assert "đang chờ duyệt" in res_cancel_done.json()["detail"]


def test_family_wallet_overview_returns_tiers_and_transactions(
    client, parent_auth, admin_auth, payments_enabled
):
    child_id = parent_auth["child_id"]
    order = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    ).json()
    assert client.post(f"/api/admin/topups/{order['tx_id']}/approve", headers=admin_auth["headers"]).status_code == 200

    overview = client.get("/api/wallet/overview", headers=parent_auth["headers"])
    assert overview.status_code == 200
    data = overview.json()
    assert data["payments_enabled"] is True
    assert data["bank_configured"] is True
    assert data["bank_missing_message"] is None
    assert [t["amount"] for t in data["tiers"]] == [10000, 20000, 50000, 100000, 200000]
    tier_50k = next(t for t in data["tiers"] if t["amount"] == 50000)
    assert tier_50k == {"amount": 50000, "stars": 50, "bonus": 5, "total": 55}
    assert len(data["wallets"]) == 2
    parent_wallet, child_wallet = data["wallets"]
    assert parent_wallet["is_child"] is False and parent_wallet["balance"] == 0
    assert child_wallet["is_child"] is True and child_wallet["balance"] == 55
    assert len(child_wallet["transactions"]) == 1
    assert child_wallet["transactions"][0]["amount"] == 55
    assert child_wallet["transactions"][0]["type"] == "nạp tiền"

    orders = client.get("/api/wallet/topup-orders", headers=parent_auth["headers"]).json()
    assert len(orders["orders"]) == 1
    assert orders["orders"][0]["status"] == "COMPLETED"
    assert "qr_url" not in orders["orders"][0]


def test_payments_disabled_blocks_all_manual_topup_endpoints(
    client, parent_auth, admin_auth, db_session
):
    from app import config
    assert config.PAYMENTS_ENABLED is False

    headers_parent = parent_auth["headers"]
    headers_admin = admin_auth["headers"]
    assert client.post(
        "/api/wallet/topup-orders", json={"amount": 50000}, headers=headers_parent
    ).status_code == 403
    assert client.post(
        "/api/wallet/create-topup-intent", json={"amount": 50000}, headers=headers_parent
    ).status_code == 403
    assert client.get("/api/wallet/overview", headers=headers_parent).status_code == 403
    assert client.get("/api/wallet/topup-orders", headers=headers_parent).status_code == 403
    assert client.post("/api/wallet/topup-orders/TOPUP_QR_X/cancel", headers=headers_parent).status_code == 403
    assert client.get("/api/admin/topups", headers=headers_admin).status_code == 403
    assert client.post("/api/admin/topups/TOPUP_QR_X/approve", headers=headers_admin).status_code == 403
    assert client.post(
        "/api/admin/topups/TOPUP_QR_X/reject", json={"reason": "Không hợp lệ"}, headers=headers_admin
    ).status_code == 403
    assert client.post(
        "/api/wallet/confirm-topup", json={"tx_id": "TOPUP_QR_X"}, headers=headers_admin
    ).status_code == 403
    assert client.post(
        "/api/wallet/topup", json={"userId": parent_auth["user_id"], "amount": 50000}, headers=headers_admin
    ).status_code == 403
    assert db_session.query(models.TopupIntent).count() == 0


def test_direct_topup_endpoint_is_blocked_for_admin_when_payments_enabled(
    client, admin_auth, payments_enabled, db_session
):
    before = db_session.get(models.Wallet, admin_auth["user_id"]).balance
    res = client.post(
        "/api/wallet/topup",
        json={"userId": admin_auth["user_id"], "amount": 50000},
        headers=admin_auth["headers"],
    )
    assert res.status_code == 400
    assert "thủ công" in res.json()["detail"]
    db_session.expire_all()
    assert db_session.get(models.Wallet, admin_auth["user_id"]).balance == before


def test_deleting_child_or_user_cleans_topup_orders_and_events(
    client, parent_auth, admin_auth, payments_enabled, db_session
):
    child_id = parent_auth["child_id"]
    order = client.post(
        "/api/wallet/topup-orders",
        json={"userId": child_id, "amount": 50000},
        headers=parent_auth["headers"],
    ).json()
    tx_id = order["tx_id"]
    assert db_session.query(models.TopupOrderEvent).filter_by(intent_id=tx_id).count() == 1

    res_delete_child = client.delete(f"/api/parent/children/{child_id}", headers=parent_auth["headers"])
    assert res_delete_child.status_code == 200
    db_session.expire_all()
    assert db_session.get(models.TopupIntent, tx_id) is None
    assert db_session.query(models.TopupOrderEvent).filter_by(intent_id=tx_id).count() == 0

    # Xóa tài khoản qua admin cũng dọn đơn + sự kiện
    student = client.post("/api/auth/register", json={
        "username": "student_topup_delete", "password": "password123", "name": "HS Xóa", "role": "student", "consent_accepted": True, "guardian_consent_accepted": True,
    }).json()
    student_id = student["user"]["id"]
    admin_created = client.post(
        "/api/wallet/topup-orders",
        json={"userId": student_id, "amount": 20000},
        headers=admin_auth["headers"],
    ).json()
    assert client.post(
        f"/api/admin/topups/{admin_created['tx_id']}/approve", headers=admin_auth["headers"]
    ).status_code == 200
    assert db_session.query(models.TopupOrderEvent).filter_by(intent_id=admin_created["tx_id"]).count() == 2

    res_delete_user = client.delete(f"/api/admin/users/{student_id}", headers=admin_auth["headers"])
    assert res_delete_user.status_code == 200, res_delete_user.text
    db_session.expire_all()
    assert db_session.get(models.TopupIntent, admin_created["tx_id"]) is None
    assert db_session.query(models.TopupOrderEvent).filter_by(intent_id=admin_created["tx_id"]).count() == 0
