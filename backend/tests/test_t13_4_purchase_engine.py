"""
Test suite for Phase T13.4: Game Purchase Engine Hardening
Covers:
- Authentication & trust boundary
- Catalog publication & approval enforcement
- Self-purchase prevention
- Deterministic locking & cross-purchase deadlock elimination
- Insufficient balance & zero-price free purchases
- Duplicate purchase races
- Revenue split conservation & snapshot immutability
"""
from concurrent.futures import ThreadPoolExecutor
import pytest
from app import models, financial_service
from app.auth_utils import create_access_token


def test_1_unauthenticated_purchase_rejected(client):
    """Mua game khi chưa đăng nhập (không có Bearer token) bị từ chối 401 Unauthorized."""
    res = client.post("/api/games/purchase", json={"gameId": "g2"})
    assert res.status_code == 401


def test_2_user_id_spoofing_rejected(client, student_auth, teacher_auth):
    """User không thể dùng ví của người khác trong body (chống IDOR)."""
    res = client.post(
        "/api/games/purchase",
        json={"gameId": "g2", "userId": teacher_auth["user_id"]},
        headers=student_auth["headers"],
    )
    assert res.status_code == 403
    assert "ví của người khác" in res.json()["detail"]


def test_3_unpublished_game_purchase_rejected(client, student_auth, teacher_auth, db_session):
    """Không thể mua trò chơi có is_published = False."""
    game = models.Game(
        id="unpublished_game_t13",
        title="Game Chưa Công Khai",
        price=10,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=False,
        review_status="approved",
    )
    db_session.add(game)
    db_session.commit()

    # Cấp tiền cho học sinh
    wallet = db_session.get(models.Wallet, student_auth["user_id"])
    wallet.balance = 100
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "unpublished_game_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 400
    assert "chưa được mở bán" in res.json()["detail"].lower()


def test_4_pending_review_game_purchase_rejected(client, student_auth, teacher_auth, db_session):
    """Không thể mua trò chơi có review_status = 'pending_review'."""
    game = models.Game(
        id="pending_review_game_t13",
        title="Game Đang Chờ Duyệt",
        price=15,
        template_code="quiz",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="pending_review",
    )
    db_session.add(game)
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "pending_review_game_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 400
    assert "chưa được mở bán" in res.json()["detail"].lower()


def test_5_rejected_game_purchase_rejected(client, student_auth, teacher_auth, db_session):
    """Không thể mua trò chơi có review_status = 'rejected'."""
    game = models.Game(
        id="rejected_game_t13",
        title="Game Đã Bị Từ Chối",
        price=20,
        template_code="matching",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="rejected",
    )
    db_session.add(game)
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "rejected_game_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 400
    assert "chưa được mở bán" in res.json()["detail"].lower()


def test_6_creator_self_purchase_rejected(client, teacher_auth, db_session):
    """Tác giả không được phép mua trò chơi của chính mình."""
    game = models.Game(
        id="self_game_t13",
        title="Game Tự Làm",
        price=25,
        template_code="memory",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_teacher = db_session.get(models.Wallet, teacher_auth["user_id"])
    w_teacher.balance = 500
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "self_game_t13"},
        headers=teacher_auth["headers"],
    )
    assert res.status_code == 400
    assert "tác giả" in res.json()["detail"].lower()
    assert "miễn phí" in res.json()["detail"].lower()


def test_7_client_price_override_ignored(client, student_auth, teacher_auth, db_session):
    """Client gửi kèm giá thấp hơn hoặc giá bất kỳ trong body đều bị lờ đi, lấy giá canonical từ server."""
    game = models.Game(
        id="price_game_t13",
        title="Game Chuẩn Giá",
        price=30,
        template_code="sequence",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 100
    db_session.commit()

    # Client cố tình gửi price = 1
    res = client.post(
        "/api/games/purchase",
        json={"gameId": "price_game_t13", "price": 1, "userId": student_auth["user_id"]},
        headers=student_auth["headers"],
    )
    assert res.status_code == 200

    # Phải bị trừ đúng 30 Sao IQ (100 - 30 = 70)
    db_session.refresh(w_student)
    assert w_student.balance == 70

    pur = db_session.query(models.Purchase).filter_by(game_id="price_game_t13", user_id=student_auth["user_id"]).first()
    assert pur.purchased_price == 30


def test_8_insufficient_balance_rejected(client, student_auth, teacher_auth, db_session):
    """Số dư ví nhỏ hơn giá game bị từ chối 400 và không làm biến động số dư ví."""
    game = models.Game(
        id="expensive_t13",
        title="Game Đắt Đỏ",
        price=1000,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "expensive_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 400
    assert "không đủ" in res.json()["detail"].lower()

    db_session.refresh(w_student)
    assert w_student.balance == 50


def test_9_zero_price_game_purchase_succeeds(client, student_auth, teacher_auth, db_session):
    """Game miễn phí (price = 0) mua thành công mà không trừ ví và tạo snapshot bản quyền hợp lệ."""
    game = models.Game(
        id="free_game_t13",
        title="Game Miễn Phí",
        price=0,
        template_code="quiz",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "free_game_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 200
    assert res.json()["success"] is True

    db_session.refresh(w_student)
    assert w_student.balance == 50

    pur = db_session.query(models.Purchase).filter_by(game_id="free_game_t13", user_id=student_auth["user_id"]).first()
    assert pur is not None
    assert pur.purchased_price == 0
    assert pur.creator_amount == 0
    assert pur.platform_amount == 0


def test_10_duplicate_purchase_rejected(client, student_auth, teacher_auth, db_session):
    """Mua lại game đã sở hữu bị từ chối 400."""
    game = models.Game(
        id="dup_game_t13",
        title="Game Kiểm Tra Trùng",
        price=10,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    res1 = client.post(
        "/api/games/purchase",
        json={"gameId": "dup_game_t13"},
        headers=student_auth["headers"],
    )
    assert res1.status_code == 200

    # Lần 2 -> Chặn 400
    res2 = client.post(
        "/api/games/purchase",
        json={"gameId": "dup_game_t13"},
        headers=student_auth["headers"],
    )
    assert res2.status_code == 400
    assert "đã mua và sở hữu" in res2.json()["detail"].lower()


def test_11_cross_purchase_deadlock_elimination():
    """
    Kiểm tra triệt tiêu Deadlock giữa hai Creator đồng thời mua game chéo nhau:
    - User A sở hữu Game A (giá 20).
    - User B sở hữu Game B (giá 20).
    - Transaction 1: User A mua Game B (cần khóa ví A và ví B).
    - Transaction 2: User B mua Game A (cần khóa ví B và ví A).
    Nhờ thuật toán Deterministic Wallet Locking (khóa theo thứ tự từ điển A -> B),
    không thể xảy ra circular wait, cả hai giao dịch hoàn tất không dính PostgreSQL 40P01.
    """
    from fastapi.testclient import TestClient
    from app.main import app
    from app.database import SessionLocal

    pg_session = SessionLocal()
    try:
        user_a_id = "creator_deadlock_a"
        user_b_id = "creator_deadlock_b"

        for uid in (user_a_id, user_b_id):
            u = pg_session.get(models.User, uid)
            if not u:
                pg_session.add(models.User(
                    id=uid, username=uid, name=f"User {uid}", role="teacher", password_hash="x", is_guest=False
                ))
                pg_session.flush()
            w = pg_session.get(models.Wallet, uid)
            if not w:
                pg_session.add(models.Wallet(user_id=uid, balance=100, currency="VND"))
            else:
                w.balance = 100
        pg_session.commit()

        game_a = models.Game(
            id="game_cross_a",
            title="Game A của User A",
            price=20,
            template_code="math",
            creator_id=user_a_id,
            is_published=True,
            review_status="approved",
        )
        game_b = models.Game(
            id="game_cross_b",
            title="Game B của User B",
            price=20,
            template_code="math",
            creator_id=user_b_id,
            is_published=True,
            review_status="approved",
        )
        pg_session.merge(game_a)
        pg_session.merge(game_b)
        # Xoá purchase cũ nếu có
        pg_session.query(models.Purchase).filter(models.Purchase.game_id.in_(["game_cross_a", "game_cross_b"])).delete(synchronize_session=False)
        pg_session.commit()

        token_a = create_access_token({"sub": user_a_id, "username": user_a_id, "role": "teacher"})
        token_b = create_access_token({"sub": user_b_id, "username": user_b_id, "role": "teacher"})

        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        def buy_b_as_a():
            with TestClient(app) as c:
                return c.post("/api/games/purchase", json={"gameId": "game_cross_b"}, headers=headers_a)

        def buy_a_as_b():
            with TestClient(app) as c:
                return c.post("/api/games/purchase", json={"gameId": "game_cross_a"}, headers=headers_b)

        with ThreadPoolExecutor(max_workers=2) as executor:
            f1 = executor.submit(buy_b_as_a)
            f2 = executor.submit(buy_a_as_b)
            res_a = f1.result()
            res_b = f2.result()

        # Cả hai đều phải thành công 200, không bị lỗi DeadlockDetected (500)
        assert res_a.status_code == 200, f"User A mua thất bại: {res_a.text}"
        assert res_b.status_code == 200, f"User B mua thất bại: {res_b.text}"

        pg_session.expire_all()
        # Kiểm tra số dư ví:
        # A bị trừ 20, nhận 80% từ B mua (16) -> 100 - 20 + 16 = 96
        # B bị trừ 20, nhận 80% từ A mua (16) -> 100 - 20 + 16 = 96
        w_a = pg_session.get(models.Wallet, user_a_id)
        w_b = pg_session.get(models.Wallet, user_b_id)
        assert w_a.balance == 96
        assert w_b.balance == 96
    finally:
        pg_session.close()


def test_12_revenue_split_mathematical_conservation(client, student_auth, teacher_auth, db_session):
    """Toàn vẹn tiền tệ: tổng số tiền cộng ví tác giả + kho bạc nền tảng = đúng bằng số tiền trừ ví người mua."""
    game = models.Game(
        id="conserve_game_t13",
        title="Game Bảo Toàn Tiền Tệ",
        price=33,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)

    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 100
    w_teacher = db_session.get(models.Wallet, teacher_auth["user_id"])
    bal_teacher_before = w_teacher.balance
    w_treasury = financial_service.ensure_platform_treasury(db_session)
    bal_treasury_before = w_treasury.balance
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "conserve_game_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 200

    db_session.refresh(w_student)
    db_session.refresh(w_teacher)
    db_session.refresh(w_treasury)

    debited = 100 - w_student.balance
    credited_teacher = w_teacher.balance - bal_teacher_before
    credited_treasury = w_treasury.balance - bal_treasury_before

    assert debited == 33
    assert credited_teacher + credited_treasury == debited
    # 33 * 80% // 100 = 26; treasury = 7
    assert credited_teacher == 26
    assert credited_treasury == 7


def test_13_purchase_snapshot_immutability(client, student_auth, teacher_auth, admin_auth, db_session):
    """Bản ghi Purchase lưu snapshot bất biến: thay đổi giá game hoặc tỷ lệ chia sẻ không làm đổi lịch sử."""
    game = models.Game(
        id="snapshot_immutable_t13",
        title="Game Snapshot Bất Biến",
        price=50,
        template_code="quiz",
        creator_id=teacher_auth["user_id"],
        is_published=True,
        review_status="approved",
    )
    db_session.add(game)
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 200
    db_session.commit()

    res = client.post(
        "/api/games/purchase",
        json={"gameId": "snapshot_immutable_t13"},
        headers=student_auth["headers"],
    )
    assert res.status_code == 200

    pur = db_session.query(models.Purchase).filter_by(game_id="snapshot_immutable_t13", user_id=student_auth["user_id"]).first()
    assert pur.purchased_price == 50
    assert pur.creator_revenue_share_percent == 80
    assert pur.creator_amount == 40
    assert pur.platform_amount == 10

    # Đổi giá game lên 100
    game.price = 100
    # Đổi tỷ lệ chia sẻ toàn sàn thành 50%
    client.put("/api/admin/settings/revenue-share", json={"percent": 50}, headers=admin_auth["headers"])
    db_session.commit()

    # Snapshot bản ghi cũ phải giữ nguyên vẹn
    db_session.refresh(pur)
    assert pur.purchased_price == 50
    assert pur.creator_revenue_share_percent == 80
    assert pur.creator_amount == 40
    assert pur.platform_amount == 10


@pytest.fixture(autouse=True)
def _enable_payments_for_legacy_tests(payments_enabled):
    """Các test cũ kiểm tra hành vi khi monetization được bật (mặc định đang tắt)."""
    yield
