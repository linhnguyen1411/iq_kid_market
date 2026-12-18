"""
Focused test suite for IQ Kid Market Phases T13.1 - T13.3:
- T13.1: Financial DB / Wallet Invariants (CheckConstraint balance >= 0, amount != 0, integer arithmetic)
- T13.2: Financial Ledger + Platform Treasury (explicit platform revenue, atomic mutations, direction semantics)
- T13.3: Configurable Revenue Share + Immutable Purchase Financial Snapshot
"""

import pytest
from sqlalchemy.exc import IntegrityError
from app import models, financial_service


# TEST 1: wallet balance cannot become negative.
def test_1_wallet_balance_cannot_become_negative(db_session):
    wallet = db_session.get(models.Wallet, "u1")
    assert wallet is not None
    wallet.balance = -10
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


# TEST 2: financial transaction amount follows defined invariant (amount != 0).
def test_2_financial_transaction_amount_non_zero(db_session):
    tx = models.WalletTransaction(
        id="tx_test_zero",
        wallet_user_id="u1",
        amount=0,
        type="test_zero",
        detail="Zero transaction test",
    )
    db_session.add(tx)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


# TEST 3: 5 IQ Star at 80%: creator = 4, platform = 1.
def test_3_split_5_stars_80_percent():
    creator, platform = financial_service.calculate_revenue_split(5, 80)
    assert creator == 4
    assert platform == 1
    assert creator + platform == 5


# TEST 4: 3 IQ Star at 80%: creator = 2, platform = 1.
def test_4_split_3_stars_80_percent():
    creator, platform = financial_service.calculate_revenue_split(3, 80)
    assert creator == 2
    assert platform == 1
    assert creator + platform == 3


# TEST 5: 1 IQ Star at 80%: creator = 0, platform = 1.
def test_5_split_1_star_80_percent():
    creator, platform = financial_service.calculate_revenue_split(1, 80)
    assert creator == 0
    assert platform == 1
    assert creator + platform == 1


# TEST 6: 100% creator: creator = price, platform = 0.
def test_6_split_100_percent():
    for price in [1, 5, 10, 33, 100]:
        creator, platform = financial_service.calculate_revenue_split(price, 100)
        assert creator == price
        assert platform == 0
        assert creator + platform == price


# TEST 7: 0% creator: creator = 0, platform = price.
def test_7_split_0_percent():
    for price in [1, 5, 10, 33, 100]:
        creator, platform = financial_service.calculate_revenue_split(price, 0)
        assert creator == 0
        assert platform == price
        assert creator + platform == price


# TEST 8: creator + platform == price for multiple integer prices/shares.
def test_8_split_conservation_exhaustive():
    for price in range(0, 101):
        for share in [0, 10, 25, 50, 70, 80, 85, 99, 100]:
            creator, platform = financial_service.calculate_revenue_split(price, share)
            assert creator + platform == price
            assert isinstance(creator, int)
            assert isinstance(platform, int)


# TEST 9: changing revenue share configuration does NOT modify old purchase snapshot.
def test_9_revenue_share_change_does_not_modify_old_snapshot(client, student_auth, teacher_auth, admin_auth, db_session):
    # Student has 100 Stars
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 100
    db_session.commit()

    # Game with price 5
    game = models.Game(
        id="game_t9_snapshot",
        title="Game Snapshot T9",
        price=5,
        template_code="math",
        creator_id=teacher_auth["user_id"],
        is_published=True,
    )
    db_session.add(game)
    db_session.commit()

    # Purchase under 80% share (creator=4, platform=1)
    res = client.post("/api/games/purchase", json={
        "userId": student_auth["user_id"],
        "gameId": "game_t9_snapshot",
    }, headers=student_auth["headers"])
    assert res.status_code == 200

    purchase = db_session.query(models.Purchase).filter_by(game_id="game_t9_snapshot", user_id=student_auth["user_id"]).first()
    assert purchase.purchased_price == 5
    assert purchase.creator_revenue_share_percent == 80
    assert purchase.creator_amount == 4
    assert purchase.platform_amount == 1

    # Admin changes share to 70%
    res_admin = client.put("/api/admin/settings/revenue-share", json={"percent": 70}, headers=admin_auth["headers"])
    assert res_admin.status_code == 200

    # Old snapshot MUST remain unchanged: price 5, share 80, creator 4, platform 1
    db_session.refresh(purchase)
    assert purchase.purchased_price == 5
    assert purchase.creator_revenue_share_percent == 80
    assert purchase.creator_amount == 4
    assert purchase.platform_amount == 1


# TEST 10: changing game price does NOT modify old purchase snapshot.
def test_10_game_price_change_does_not_modify_old_snapshot(client, student_auth, teacher_auth, db_session):
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 100
    db_session.commit()

    game = models.Game(
        id="game_t10_snapshot",
        title="Game Snapshot T10",
        price=10,
        template_code="memory",
        creator_id=teacher_auth["user_id"],
        is_published=True,
    )
    db_session.add(game)
    db_session.commit()

    res = client.post("/api/games/purchase", json={
        "userId": student_auth["user_id"],
        "gameId": "game_t10_snapshot",
    }, headers=student_auth["headers"])
    assert res.status_code == 200

    purchase = db_session.query(models.Purchase).filter_by(game_id="game_t10_snapshot", user_id=student_auth["user_id"]).first()
    assert purchase.purchased_price == 10
    assert purchase.creator_amount == 8
    assert purchase.platform_amount == 2

    # Creator/Admin changes game price to 50
    game.price = 50
    db_session.commit()

    db_session.refresh(purchase)
    assert purchase.purchased_price == 10
    assert purchase.creator_amount == 8
    assert purchase.platform_amount == 2


# TEST 11: platform revenue is explicitly represented.
def test_11_platform_revenue_explicitly_represented(client, student_auth, teacher_auth, db_session):
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    treasury_wallet = db_session.get(models.Wallet, financial_service.SYSTEM_TREASURY_USER_ID)
    initial_treasury_balance = treasury_wallet.balance if treasury_wallet else 0

    game = models.Game(
        id="game_t11_treasury",
        title="Game Treasury T11",
        price=15,
        template_code="quiz",
        creator_id=teacher_auth["user_id"],
        is_published=True,
    )
    db_session.add(game)
    db_session.commit()

    res = client.post("/api/games/purchase", json={
        "userId": student_auth["user_id"],
        "gameId": "game_t11_treasury",
    }, headers=student_auth["headers"])
    assert res.status_code == 200

    treasury_wallet = db_session.get(models.Wallet, financial_service.SYSTEM_TREASURY_USER_ID)
    assert treasury_wallet is not None
    # price 15 at 80% -> creator 12, platform 3
    assert treasury_wallet.balance == initial_treasury_balance + 3

    # Check treasury transaction entry
    treasury_tx = (
        db_session.query(models.WalletTransaction)
        .filter(
            models.WalletTransaction.wallet_user_id == financial_service.SYSTEM_TREASURY_USER_ID,
            models.WalletTransaction.type == "doanh thu nền tảng",
        )
        .order_by(models.WalletTransaction.created_at.desc())
        .first()
    )
    assert treasury_tx is not None
    assert treasury_tx.amount == 3
    assert treasury_tx.reference_type == "purchase"


# TEST 12: buyer debit + creator credit + platform credit balances mathematically.
def test_12_mathematical_conservation_of_transaction(client, student_auth, teacher_auth, db_session):
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    game = models.Game(
        id="game_t12_conservation",
        title="Game Conservation T12",
        price=25,
        template_code="matching",
        creator_id=teacher_auth["user_id"],
        is_published=True,
    )
    db_session.add(game)
    db_session.commit()

    res = client.post("/api/games/purchase", json={
        "userId": student_auth["user_id"],
        "gameId": "game_t12_conservation",
    }, headers=student_auth["headers"])
    assert res.status_code == 200

    purchase = db_session.query(models.Purchase).filter_by(game_id="game_t12_conservation").first()
    txs = (
        db_session.query(models.WalletTransaction)
        .filter(
            models.WalletTransaction.reference_type == "purchase",
            models.WalletTransaction.reference_id.in_([str(purchase.id), "game_t12_conservation"]),
        )
        .all()
    )

    total_movement = sum(tx.amount for tx in txs)
    assert total_movement == 0, f"Expected 0 net movement, got {total_movement}"


# TEST 13: financial mutation rollback: if one operation fails, no partial wallet update remains.
def test_13_financial_mutation_rollback(db_session):
    w_student = db_session.get(models.Wallet, "u1")
    initial_balance = w_student.balance

    with pytest.raises(Exception):
        # Attempt debit that exceeds balance
        financial_service.atomic_wallet_debit(
            db=db_session,
            wallet=w_student,
            amount=initial_balance + 9999,
            tx_type="test_fail",
            detail="Should fail",
        )
        db_session.commit()

    db_session.rollback()
    db_session.refresh(w_student)
    assert w_student.balance == initial_balance


# TEST 14: client cannot provide authoritative revenue share.
def test_14_client_cannot_override_revenue_share(client, student_auth, teacher_auth, db_session):
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    game = models.Game(
        id="game_t14_spoof_share",
        title="Game Spoof Share T14",
        price=10,
        template_code="sequence",
        creator_id=teacher_auth["user_id"],
        is_published=True,
    )
    db_session.add(game)
    db_session.commit()

    # Client tries to pass creator_share=100 in payload
    res = client.post("/api/games/purchase", json={
        "userId": student_auth["user_id"],
        "gameId": "game_t14_spoof_share",
        "creator_share": 100,
        "creator_amount": 10,
        "platform_amount": 0,
    }, headers=student_auth["headers"])
    assert res.status_code == 200

    purchase = db_session.query(models.Purchase).filter_by(game_id="game_t14_spoof_share").first()
    # Server must ignore client share and enforce configured 80%
    assert purchase.creator_revenue_share_percent == 80
    assert purchase.creator_amount == 8
    assert purchase.platform_amount == 2


# TEST 15: client cannot provide authoritative price.
def test_15_client_cannot_override_price(client, student_auth, teacher_auth, db_session):
    w_student = db_session.get(models.Wallet, student_auth["user_id"])
    w_student.balance = 50
    db_session.commit()

    game = models.Game(
        id="game_t15_spoof_price",
        title="Game Spoof Price T15",
        price=20,
        template_code="sequence",
        creator_id=teacher_auth["user_id"],
        is_published=True,
    )
    db_session.add(game)
    db_session.commit()

    # Client tries to pass price=1 in payload
    res = client.post("/api/games/purchase", json={
        "userId": student_auth["user_id"],
        "gameId": "game_t15_spoof_price",
        "price": 1,
        "purchased_price": 1,
    }, headers=student_auth["headers"])
    assert res.status_code == 200

    purchase = db_session.query(models.Purchase).filter_by(game_id="game_t15_spoof_price").first()
    # Server must charge true DB price (20)
    assert purchase.purchased_price == 20
    db_session.refresh(w_student)
    assert w_student.balance == 30  # 50 - 20


# TEST 16: normal user cannot mutate platform treasury.
def test_16_normal_user_cannot_mutate_platform_treasury(client, student_auth):
    # Attempting to topup into system treasury
    res = client.post("/api/wallet/topup", json={
        "userId": financial_service.SYSTEM_TREASURY_USER_ID,
        "amount": 100,
    }, headers=student_auth["headers"])
    # Either 403 (requires admin) or 400 (cannot target treasury)
    assert res.status_code in [400, 403]


# TEST 17: concurrent wallet debit cannot produce negative balance.
def test_17_wallet_debit_protection_prevents_negative(db_session):
    w = db_session.get(models.Wallet, "u1")
    w.balance = 10
    db_session.commit()

    # First debit of 10 succeeds
    financial_service.atomic_wallet_debit(db_session, w, 10, "test", "Debit 10")
    db_session.commit()
    assert w.balance == 0

    # Second debit of 1 fails and raises error without turning balance negative
    with pytest.raises(Exception):
        financial_service.atomic_wallet_debit(db_session, w, 1, "test", "Debit 1")
        db_session.commit()
    db_session.rollback()

    db_session.refresh(w)
    assert w.balance == 0


# TEST 18: treasury cannot be targeted through create-topup-intent (user 403, admin 400).
def test_18_cannot_create_topup_intent_for_treasury(client, student_auth, admin_auth):
    # Student attempting to create topup intent for treasury -> 403
    res_student = client.post("/api/wallet/create-topup-intent", json={
        "userId": financial_service.SYSTEM_TREASURY_USER_ID,
        "amount": 50000,
    }, headers=student_auth["headers"])
    assert res_student.status_code == 403

    # Admin attempting to create topup intent for treasury -> 400 (Explicit treasury guard)
    res_admin = client.post("/api/wallet/create-topup-intent", json={
        "userId": financial_service.SYSTEM_TREASURY_USER_ID,
        "amount": 50000,
    }, headers=admin_auth["headers"])
    assert res_admin.status_code == 400
    assert "Kho Bạc Nền Tảng" in res_admin.json()["detail"]



@pytest.fixture(autouse=True)
def _enable_payments_for_legacy_tests(payments_enabled):
    """Các test cũ kiểm tra hành vi khi monetization được bật (mặc định đang tắt)."""
    yield
