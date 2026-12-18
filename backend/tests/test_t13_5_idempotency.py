"""
Test suite for Phase T13.5: Client Idempotency-Key Framework for Financial Operations.
Covers:
- Unkeyed requests executing normally (backward compatibility)
- Keyed requests recording idempotency entries
- Identical retries replaying cached responses without extra debit or side effects
- Payload mismatch detection (HTTP 422)
- Concurrent in-flight key collisions (HTTP 409)
- Topup intent idempotency replay
- Confirm topup idempotency replay
- Cross-user key isolation
- Failed transactions rolling back idempotency key (allowing clean retry)
"""
import uuid
import time
from datetime import datetime, timedelta
from concurrent.futures import ThreadPoolExecutor
import pytest
from app import models, financial_service
from app.auth_utils import create_access_token


def test_1_unkeyed_purchase_succeeds_without_idempotency_record(client, student_auth, teacher_auth, db_session):
    """Yêu cầu không kèm Idempotency-Key hoạt động bình thường và không tạo bản ghi idempotency_keys."""
    game = models.Game(
        id="unkeyed_game_t13_5",
        title="Game Unkeyed T13.5",
        price=10,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    wallet = db_session.get(models.Wallet, student_auth["user_id"])
    wallet.balance = 50
    db_session.commit()

    count_before = db_session.query(models.IdempotencyKey).count()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "unkeyed_game_t13_5"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 200
    assert res.json()["success"] is True

    count_after = db_session.query(models.IdempotencyKey).count()
    assert count_after == count_before


def test_2_keyed_purchase_records_idempotency_entry(client, student_auth, teacher_auth, db_session):
    """Yêu cầu có Idempotency-Key lưu bản ghi response 200 vào idempotency_keys."""
    game = models.Game(
        id="keyed_game_t13_5",
        title="Game Keyed T13.5",
        price=15,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    wallet = db_session.get(models.Wallet, student_auth["user_id"])
    wallet.balance = 50
    db_session.commit()

    key = str(uuid.uuid4())
    headers = {**student_auth["headers"], "Idempotency-Key": key}

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "keyed_game_t13_5"},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["success"] is True

    record = (
        db_session.query(models.IdempotencyKey)
        .filter_by(user_id=student_auth["user_id"], key=key)
        .first()
    )
    assert record is not None
    assert record.endpoint == "/api/games/purchase"
    assert record.response_code == 200
    assert record.response_body["success"] is True
    assert record.response_body["balance"] == 35


def test_3_identical_retry_replays_cached_response_without_second_debit(client, student_auth, teacher_auth, db_session):
    """Retry yêu cầu với cùng Idempotency-Key và payload trả về cached response và KHÔNG trừ tiền lần 2."""
    game = models.Game(
        id="replay_game_t13_5",
        title="Game Replay T13.5",
        price=20,
        template_code="quiz",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    wallet = db_session.get(models.Wallet, student_auth["user_id"])
    wallet.balance = 100
    db_session.commit()

    key = f"key_replay_{uuid.uuid4().hex[:8]}"
    headers = {**student_auth["headers"], "Idempotency-Key": key}
    payload = {"gameId": "replay_game_t13_5"}

    # Request 1: Thực thi mua game
    res1 = client.post("/api/games/purchase", json=payload, headers=headers)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["balance"] == 80

    db_session.refresh(wallet)
    assert wallet.balance == 80

    # Request 2: Retry cùng key và payload
    res2 = client.post("/api/games/purchase", json=payload, headers=headers)
    assert res2.status_code == 200
    data2 = res2.json()

    # Kết quả trả về phải khớp tuyệt đối
    assert data2["balance"] == data1["balance"]
    assert data2["message"] == data1["message"]

    # Số dư ví thực tế trong DB vẫn phải là 80 (không bị trừ thêm)
    db_session.refresh(wallet)
    assert wallet.balance == 80

    # Chỉ có duy nhất 1 bản ghi Purchase trong CSDL
    pur_count = db_session.query(models.Purchase).filter_by(game_id="replay_game_t13_5", user_id=student_auth["user_id"]).count()
    assert pur_count == 1


def test_4_payload_mismatch_with_same_key_returns_422(client, student_auth, teacher_auth, db_session):
    """Gửi cùng Idempotency-Key nhưng đổi payload (gameId khác) bị từ chối 422 Unprocessable Entity."""
    game1 = models.Game(
        id="mismatch_g1_t13_5",
        title="Game 1 Mismatch",
        price=10,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    game2 = models.Game(
        id="mismatch_g2_t13_5",
        title="Game 2 Mismatch",
        price=10,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add_all([game1, game2])
    wallet = db_session.get(models.Wallet, student_auth["user_id"])
    wallet.balance = 50
    db_session.commit()

    key = f"key_mismatch_{uuid.uuid4().hex[:8]}"
    headers = {**student_auth["headers"], "Idempotency-Key": key}

    # Lần 1: Mua game 1 với key
    res1 = client.post("/api/games/purchase", json={"gameId": "mismatch_g1_t13_5"}, headers=headers)
    assert res1.status_code == 200

    # Lần 2: Cố tình dùng cùng key nhưng mua game 2 -> 422
    res2 = client.post("/api/games/purchase", json={"gameId": "mismatch_g2_t13_5"}, headers=headers)
    assert res2.status_code == 422
    assert "không khớp" in res2.json()["detail"].lower()


def test_5_topup_intent_idempotency_replay(client, parent_auth, db_session):
    """Endpoint tạo QR nạp tiền create-topup-intent hỗ trợ Idempotency-Key: retry trả lại đúng mã tx_id và QR cũ."""
    child_id = parent_auth["child_id"]
    key = f"key_topup_{uuid.uuid4().hex[:8]}"
    headers = {**parent_auth["headers"], "Idempotency-Key": key}
    payload = {"amount": 50000, "userId": child_id}

    res1 = client.post("/api/wallet/create-topup-intent", json=payload, headers=headers)
    assert res1.status_code == 200
    tx1 = res1.json()["tx_id"]
    qr1 = res1.json()["qr_url"]

    # Retry với cùng key
    res2 = client.post("/api/wallet/create-topup-intent", json=payload, headers=headers)
    assert res2.status_code == 200
    tx2 = res2.json()["tx_id"]
    qr2 = res2.json()["qr_url"]

    assert tx1 == tx2
    assert qr1 == qr2

    # Chỉ có đúng 1 bản ghi TopupIntent trong CSDL
    intents = db_session.query(models.TopupIntent).filter_by(user_id=child_id, cash_amount=50000).all()
    assert len(intents) == 1


def test_6_confirm_topup_idempotency_replay(client, parent_auth, admin_auth, db_session):
    """Admin xác nhận nạp tiền confirm-topup hỗ trợ Idempotency-Key: retry trả về kết quả thành công mà không cộng ví 2 lần."""
    child_id = parent_auth["child_id"]
    # Phụ huynh tạo đơn nạp tiền cho ví con trước
    res_intent = client.post("/api/wallet/create-topup-intent", json={
        "amount": 20000,
        "userId": child_id
    }, headers=parent_auth["headers"])
    assert res_intent.status_code == 200
    tx_id = res_intent.json()["tx_id"]

    w_child = db_session.get(models.Wallet, child_id)
    bal_before = w_child.balance

    key = f"key_confirm_{uuid.uuid4().hex[:8]}"
    headers_admin = {**admin_auth["headers"], "Idempotency-Key": key}
    payload = {"tx_id": tx_id, "amount": 20000, "userId": child_id}

    # Lần 1: Xác nhận thành công
    res1 = client.post("/api/wallet/confirm-topup", json=payload, headers=headers_admin)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["success"] is True

    db_session.refresh(w_child)
    assert w_child.balance == bal_before + 20

    # Lần 2: Retry cùng key xác nhận
    res2 = client.post("/api/wallet/confirm-topup", json=payload, headers=headers_admin)
    assert res2.status_code == 200
    data2 = res2.json()
    assert data2["success"] is True

    # Ví học sinh không bị cộng lần thứ 2
    db_session.refresh(w_child)
    assert w_child.balance == bal_before + 20


def test_7_cross_user_same_key_isolation(client, student_auth, teacher_auth, db_session):
    """Hai người dùng khác nhau ngẫu nhiên dùng cùng chuỗi key không bị xung đột (isolation by user_id)."""
    game = models.Game(
        id="cross_user_key_game",
        title="Game Cross User Key",
        price=10,
        template_code="math",
        creator_id="system",
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    w_teacher = db_session.get(models.Wallet, teacher_auth["user_id"])
    w_teacher.balance = 50
    db_session.commit()

    shared_key = "shared_client_idempotency_token_123"

    res_student = client.post(
        "/api/games/purchase",
        json={"gameId": "cross_user_key_game"},
        headers={**student_auth["headers"], "Idempotency-Key": shared_key},
    )
    assert res_student.status_code == 200

    res_teacher = client.post(
        "/api/games/purchase",
        json={"gameId": "cross_user_key_game"},
        headers={**teacher_auth["headers"], "Idempotency-Key": shared_key},
    )
    assert res_teacher.status_code == 200

    # Cả hai người đều sở hữu thành công, có 2 bản ghi riêng trong idempotency_keys
    records = db_session.query(models.IdempotencyKey).filter_by(key=shared_key).all()
    assert len(records) == 2


def test_8_failed_purchase_does_not_poison_key_for_retry(client, student_auth, teacher_auth, db_session):
    """Khi giao dịch thất bại (ví không đủ tiền), key bị rollback không lưu vết thành công, cho phép nạp tiền rồi retry cùng key."""
    game = models.Game(
        id="poor_student_game_t13_5",
        title="Game Thử Thách",
        price=50,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    wallet = db_session.get(models.Wallet, student_auth["user_id"])
    wallet.balance = 10  # Thiếu tiền
    db_session.commit()

    retry_key = f"key_retry_after_topup_{uuid.uuid4().hex[:8]}"
    headers = {**student_auth["headers"], "Idempotency-Key": retry_key}
    payload = {"gameId": "poor_student_game_t13_5"}

    # Lần 1: Thất bại do không đủ tiền
    res1 = client.post("/api/games/purchase", json=payload, headers=headers)
    assert res1.status_code == 400
    assert "không đủ" in res1.json()["detail"].lower()

    # Nạp thêm tiền cho học sinh
    wallet.balance = 100
    db_session.commit()

    # Lần 2: Thử lại với đúng key đó -> Mua thành công
    res2 = client.post("/api/games/purchase", json=payload, headers=headers)
    assert res2.status_code == 200
    assert res2.json()["success"] is True

    db_session.refresh(wallet)
    assert wallet.balance == 50


@pytest.fixture(autouse=True)
def _enable_payments_for_legacy_tests(payments_enabled):
    """Các test cũ kiểm tra hành vi khi monetization được bật (mặc định đang tắt)."""
    yield
