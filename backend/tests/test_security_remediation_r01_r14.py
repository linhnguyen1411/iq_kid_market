"""
DEEP AUDIT & REMEDIATION VERIFICATION SUITE (R01 -> R14)
=========================================================
Tests and verifies all 14 critical security and transaction integrity findings:
- R01: Public registration cannot escalate to admin; reset password rate-limiting & anti-enumeration.
- R02: TopupIntent lifecycle, anti-tamper, replay rejection, atomic pessimistic locking.
- R03: Marketplace catalog hides unpublished games, strips levels to prevent answer leakage, /mine endpoint.
- R04: Private Scratch project export and access strictly isolated.
- R05 & R13: PostgreSQL unique constraint `uq_user_game_purchase` & multi-threaded race condition test.
- R06: SB3 upload size limit (15MB) and project.json decompression limit (10MB).
- R07: Schema integrity for CoursePurchase and TopupIntent.
- R08: Admin stats endpoint RBAC (student 403, teacher scoped, admin system).
- R09: Scratch course ?userId spoofing ignored; target_block_sequence stripped for learners.
- R10: Canonical tier bonus star calculation.
- R11: Leaderboard real timeframe aggregation (daily, weekly, monthly, all-time).
- R12: Memory Engine server-side matchedPairs validation & Flashcard zero-score completion.
- R14: Production fail-fast check for JWT secrets.
"""

import os
import io
import time
import zipfile
import pytest
from datetime import datetime, timedelta
from concurrent.futures import ThreadPoolExecutor
from sqlalchemy import text
from app import models
from app.auth_utils import verify_security_configuration
from app.routers.wallet import calculate_topup_stars
from app.sb3_serializer import import_sb3_bytes
from app.database import engine as pg_engine, SessionLocal


# =====================================================================
# R01 & R14: Authentication & Secret Security
# =====================================================================

def test_r01_registration_cannot_escalate_to_admin(client):
    """R01: Client trying to register with role='admin' must be forced to 'student'."""
    res = client.post("/api/auth/register", json={
        "username": "hacker_admin_attempt",
        "password": "password123",
        "name": "Hacker",
        "role": "admin",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })
    assert res.status_code == 200
    user_data = res.json()["user"]
    assert user_data["role"] == "student"


def test_r01_password_reset_rate_limiting_and_anti_enumeration(client):
    """R01: Endpoint PIN cũ bị gỡ (410); Quên mật khẩu trả phản hồi trung tính, không lộ tài khoản và có rate limit."""
    # 1. Endpoint PIN tĩnh cũ đã ngừng hỗ trợ
    res_legacy = client.post("/api/auth/reset-password", json={
        "username": "non_existent_user_9999",
        "parent_pin": "wrong_pin",
        "new_password": "NewPassword123!",
    })
    assert res_legacy.status_code == 410

    # 2. Identifier không tồn tại vẫn trả thông báo trung tính, không có reset token
    res_unknown = client.post("/api/auth/password/forgot", json={"identifier": "non_existent_user_9999"})
    assert res_unknown.status_code == 200
    assert res_unknown.json()["success"] is True
    assert "dev_reset_token" not in res_unknown.json()

    # 3. Gọi liên tục quá giới hạn sẽ bị chặn 429
    blocked = False
    for i in range(7):
        res_fail = client.post("/api/auth/password/forgot", json={"identifier": f"some_user_{i}"})
        assert res_fail.status_code in (200, 429)
        if res_fail.status_code == 429:
            blocked = True
            break
    assert blocked, "Password reset should trigger 429 after exceeding max failed attempts"


def test_r01_r14_production_secret_fail_fast():
    """R01 & R14: verify_security_configuration raises RuntimeError on default/weak secrets in production."""
    # 1. Default secret in production
    with pytest.raises(RuntimeError) as exc_info:
        verify_security_configuration(env="production", secret_key="iqkids_super_secret_jwt_key_for_edtech_platform_2026")
    assert "JWT_SECRET_KEY đang sử dụng giá trị mặc định" in str(exc_info.value)

    # 2. Short secret in production
    with pytest.raises(RuntimeError) as exc_short:
        verify_security_configuration(env="production", secret_key="short_key_123")
    assert "quá ngắn" in str(exc_short.value)

    # 3. Valid secret in production passes without error
    verify_security_configuration(
        env="production",
        secret_key="a" * 32,
        refresh_secret_key="b" * 32,
    )


# =====================================================================
# R02 & R10: Topup Intent, Server-Authoritative Credit, Tier Bonus
# =====================================================================

def test_r10_tier_bonus_star_calculation():
    """R10: Verify canonical tier bonus calculations."""
    assert calculate_topup_stars(10000) == (10, 0)
    assert calculate_topup_stars(20000) == (20, 0)
    assert calculate_topup_stars(50000) == (50, 5)     # +10%
    assert calculate_topup_stars(100000) == (100, 20)  # +20%
    assert calculate_topup_stars(200000) == (200, 50)  # +25%


def test_r02_topup_intent_lifecycle_and_anti_tamper(client, parent_auth, admin_auth, db_session, payments_enabled):
    """R02: Intent is created PENDING, server determines credited stars, replayed confirms rejected."""
    student_id = parent_auth["child_id"]
    headers = parent_auth["headers"]
    admin_headers = admin_auth["headers"]

    # 1. Phụ huynh tạo đơn nạp tiền cho ví con (100,000 VND)
    res_intent = client.post("/api/wallet/create-topup-intent", json={
        "userId": student_id,
        "amount": 100000,
    }, headers=headers)
    assert res_intent.status_code == 200
    intent_data = res_intent.json()
    tx_id = intent_data["tx_id"]
    assert intent_data["iq_star_amount"] == 100
    assert intent_data["bonus_amount"] == 20
    assert intent_data["total_stars"] == 120

    # Verify intent in DB
    intent_db = db_session.query(models.TopupIntent).filter_by(id=tx_id).first()
    assert intent_db is not None
    assert intent_db.status == "PENDING"
    assert intent_db.cash_amount == 100000
    assert intent_db.iq_star_amount == 100
    assert intent_db.bonus_amount == 20

    # 2. Client attempts to confirm topup with tampered amount (tamper to 999999 stars)
    # Even if client passes tampered amount in request body, server strictly reads from TopupIntent
    res_confirm = client.post("/api/wallet/confirm-topup", json={
        "userId": student_id,
        "tx_id": tx_id,
        "amount": 99999999,
    }, headers=admin_headers)
    assert res_confirm.status_code == 200
    confirm_data = res_confirm.json()
    # Credit is 120, NOT 99999999!
    assert confirm_data["balance"] == 120

    # Verify status in DB is COMPLETED
    db_session.refresh(intent_db)
    assert intent_db.status == "COMPLETED"
    assert intent_db.completed_at is not None
    assert intent_db.confirmed_by == admin_auth["user_id"]

    # 3. Replay attack: Confirming the same intent again must fail with 400
    res_replay = client.post("/api/wallet/confirm-topup", json={
        "userId": student_id,
        "tx_id": tx_id,
        "amount": 100000,
    }, headers=admin_headers)
    assert res_replay.status_code == 400
    assert "Chống lặp giao dịch" in res_replay.json()["detail"]


# =====================================================================
# R03: Marketplace Catalog Visibility & Answer Stripping
# =====================================================================

def test_r03_marketplace_visibility_and_answer_stripping(client, teacher_auth, student_auth, admin_auth, db_session):
    """R03: Only published games appear on marketplace; levels stripped; /mine returns drafts."""
    teacher_id = teacher_auth["user_id"]

    # Create 1 published and 1 unpublished game
    pub_game = models.Game(
        id="g_r03_pub",
        title="Published Game R03",
        template_code="math",
        creator_id=teacher_id,
        is_published=True,
        is_seed=False,
        levels=[{"level": 1, "questions": [{"data": {"answer": 42}}]}],
    )
    unpub_game = models.Game(
        id="g_r03_unpub",
        title="Draft Game R03",
        template_code="math",
        creator_id=teacher_id,
        is_published=False,
        is_seed=False,
        levels=[{"level": 1, "questions": [{"data": {"answer": 99}}]}],
    )
    db_session.add(pub_game)
    db_session.add(unpub_game)
    db_session.commit()

    # 1. Anonymous or Student lists games on marketplace
    res = client.get("/api/games")
    assert res.status_code == 200
    games = res.json()
    game_ids = [g["id"] for g in games]
    assert "g_r03_pub" in game_ids
    assert "g_r03_unpub" not in game_ids

    # Check levels are stripped
    matched_pub = [g for g in games if g["id"] == "g_r03_pub"][0]
    assert matched_pub["levels"] is None

    # Student tries includePending=true -> still ignored
    res_student_pending = client.get("/api/games?includePending=true", headers=student_auth["headers"])
    assert res_student_pending.status_code == 200
    pending_ids = [g["id"] for g in res_student_pending.json()]
    assert "g_r03_unpub" not in pending_ids

    # 2. Teacher checks /api/games/mine
    res_mine = client.get("/api/games/mine", headers=teacher_auth["headers"])
    assert res_mine.status_code == 200
    mine_ids = [g["id"] for g in res_mine.json()]
    assert "g_r03_pub" in mine_ids
    assert "g_r03_unpub" in mine_ids

    # 3. Admin with includePending=true sees draft games
    res_admin = client.get("/api/games?includePending=true", headers=admin_auth["headers"])
    assert res_admin.status_code == 200
    admin_ids = [g["id"] for g in res_admin.json()]
    assert "g_r03_unpub" in admin_ids


# =====================================================================
# R04: Private Scratch Project Isolation
# =====================================================================

def test_r04_scratch_project_export_and_detail_isolation(client, student_auth, teacher_auth, admin_auth, db_session):
    """R04: Private Scratch project cannot be viewed or exported by other students or teachers."""
    import json
    student_a_id = student_auth["user_id"]

    # Create private project owned by Student A
    proj = models.ScratchProject(
        id="proj_r04_private",
        user_id=student_a_id,
        title="Private Project R04",
        is_public=False,
        project_data=json.dumps({"targets": []}),
    )
    db_session.add(proj)
    db_session.commit()

    # Teacher tries to view detail or export -> 403 Forbidden
    res_t_detail = client.get("/api/scratch/projects/proj_r04_private", headers=teacher_auth["headers"])
    assert res_t_detail.status_code == 403

    res_t_export = client.post("/api/scratch/projects/export-sb3?project_id=proj_r04_private", json={}, headers=teacher_auth["headers"])
    assert res_t_export.status_code == 403

    # Owner (Student A) can export -> 200 OK
    res_owner = client.post("/api/scratch/projects/export-sb3?project_id=proj_r04_private", json={}, headers=student_auth["headers"])
    assert res_owner.status_code == 200
    assert res_owner.headers["content-type"] == "application/x.scratch.sb3"

    # Admin can export -> 200 OK
    res_admin = client.post("/api/scratch/projects/export-sb3?project_id=proj_r04_private", json={}, headers=admin_auth["headers"])
    assert res_admin.status_code == 200


# =====================================================================
# R05 & R13: PostgreSQL Real Concurrency & Double Purchase Race Condition
# =====================================================================

def test_r05_r13_real_postgres_unique_constraint_and_double_purchase_race(payments_enabled):
    """
    R05 & R13:
    1. Verifies unique constraint `uq_user_game_purchase` exists in PostgreSQL.
    2. Runs 5 concurrent purchase requests on real PostgreSQL with ThreadPoolExecutor.
    3. Asserts exactly 1 purchase succeeds, 4 are rejected, wallet deducted exactly once.
    """
    with pg_engine.connect() as conn:
        # Check constraint in PostgreSQL catalog
        result = conn.execute(text("""
            SELECT conname FROM pg_constraint
            WHERE conname = 'uq_user_game_purchase';
        """)).fetchall()
        assert len(result) >= 1, "uq_user_game_purchase must exist in PostgreSQL schema"

    # Setup test user and game in real PostgreSQL
    pg_session = SessionLocal()
    user_id = f"u_race_{int(time.time())}"
    game_id = f"g_race_{int(time.time())}"
    try:
        from app.auth_utils import hash_password, create_access_token
        test_user = models.User(
            id=user_id,
            username=f"race_user_{int(time.time())}",
            password_hash=hash_password("password123"),
            name="Race Tester",
            role="student",
        )
        pg_session.add(test_user)

        wallet = models.Wallet(user_id=user_id, balance=200)
        pg_session.add(wallet)

        test_game = models.Game(
            id=game_id,
            title="Race Game",
            template_code="math",
            price=50,
            is_published=True,
            is_seed=False,
        )
        pg_session.add(test_game)
        pg_session.commit()

        token = create_access_token({"sub": user_id, "username": test_user.username, "role": "student"})
        headers = {"Authorization": f"Bearer {token}"}

        # Concurrently purchase game_id 5 times using TestClient against PostgreSQL
        from fastapi.testclient import TestClient
        from app.main import app

        old_overrides = dict(app.dependency_overrides)
        app.dependency_overrides.clear()

        def try_purchase():
            with TestClient(app) as c:
                return c.post("/api/games/purchase", json={"gameId": game_id, "userId": user_id}, headers=headers)

        try:
            with ThreadPoolExecutor(max_workers=5) as executor:
                futures = [executor.submit(try_purchase) for _ in range(5)]
                responses = [f.result() for f in futures]
        finally:
            app.dependency_overrides = old_overrides

        status_codes = [r.status_code for r in responses]
        success_count = status_codes.count(200)
        rejected_count = status_codes.count(400)

        assert success_count == 1, f"Expected exactly 1 successful purchase, got {success_count}. Codes: {status_codes}"
        assert rejected_count == 4, f"Expected 4 rejected purchases, got {rejected_count}. Codes: {status_codes}"

        # Verify wallet balance in real PostgreSQL: 200 - 50 = 150
        pg_session.expire_all()
        updated_wallet = pg_session.query(models.Wallet).filter_by(user_id=user_id).first()
        assert updated_wallet.balance == 150, f"Expected wallet balance 150, got {updated_wallet.balance}"

        # Verify only 1 purchase record in DB
        purchases = pg_session.query(models.Purchase).filter_by(user_id=user_id, game_id=game_id).all()
        assert len(purchases) == 1, f"Expected 1 purchase record, got {len(purchases)}"

    finally:
        # Cleanup test entities
        pg_session.query(models.WalletTransaction).filter(models.WalletTransaction.wallet_user_id == user_id).delete()
        pg_session.query(models.Purchase).filter(models.Purchase.user_id == user_id).delete()
        pg_session.query(models.Wallet).filter(models.Wallet.user_id == user_id).delete()
        pg_session.query(models.Game).filter(models.Game.id == game_id).delete()
        pg_session.query(models.User).filter(models.User.id == user_id).delete()
        pg_session.commit()
        pg_session.close()


# =====================================================================
# R06: SB3 Upload Limits & Decompression Safety
# =====================================================================

def test_r06_sb3_size_limits_and_decompression(client, student_auth):
    """R06: Upload > 15MB returns 413; project.json > 10MB in zip raises ValueError."""
    headers = student_auth["headers"]

    # 1. Payload > 15MB
    large_payload = b"0" * (15 * 1024 * 1024 + 1024)
    res_large = client.post(
        "/api/scratch/projects/import-sb3",
        files={"file": ("huge.sb3", io.BytesIO(large_payload), "application/x.scratch.sb3")},
        headers=headers,
    )
    assert res_large.status_code == 413
    assert "15MB" in res_large.json()["detail"]

    # 2. project.json inside archive > 10MB
    buf_bomb = io.BytesIO()
    with zipfile.ZipFile(buf_bomb, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        # 11MB json
        zf.writestr("project.json", "0" * (11 * 1024 * 1024))
    buf_bomb.seek(0)

    with pytest.raises(ValueError) as exc:
        import_sb3_bytes(buf_bomb.read())
    assert "10MB" in str(exc.value)


# =====================================================================
# R07: Schema Integrity & Alembic Verification
# =====================================================================

def test_r07_schema_integrity():
    """R07: Tables `course_purchases` and `topup_intents` exist in PostgreSQL schema."""
    with pg_engine.connect() as conn:
        tables = conn.execute(text("""
            SELECT table_name FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name IN ('course_purchases', 'topup_intents', 'purchases');
        """)).fetchall()
        found_tables = {r[0] for r in tables}
        assert "course_purchases" in found_tables
        assert "topup_intents" in found_tables
        assert "purchases" in found_tables


# =====================================================================
# R08: Admin Stats RBAC & Creator Isolation
# =====================================================================

def test_r08_admin_stats_access_control(client, student_auth, teacher_auth, admin_auth):
    """R08: Student 403, Teacher scoped to own games, Admin has system-wide stats."""
    # 1. Student -> 403 Forbidden
    res_s = client.get("/api/admin/stats", headers=student_auth["headers"])
    assert res_s.status_code == 403

    # 2. Teacher -> 200 OK, scoped
    res_t = client.get("/api/admin/stats", headers=teacher_auth["headers"])
    assert res_t.status_code == 200
    data_t = res_t.json()
    assert "totalGames" in data_t
    assert "totalRevenue" in data_t

    # 3. Admin -> 200 OK, system
    res_a = client.get("/api/admin/stats", headers=admin_auth["headers"])
    assert res_a.status_code == 200
    data_a = res_a.json()
    assert "totalGames" in data_a
    assert "totalUsers" in data_a


# =====================================================================
# R09: Scratch UserId Spoofing & Block Sequence Stripping
# =====================================================================

def test_r09_scratch_user_id_spoofing_and_target_sequence(client, student_auth, teacher_auth):
    """R09: Non-admin cannot spoof userId; target_block_sequence hidden from student."""
    # 1. Spoofing userId query param is ignored for student
    res_spoof = client.get(
        "/api/scratch/courses?userId=spoofed_victim_id",
        headers=student_auth["headers"]
    )
    assert res_spoof.status_code == 200

    # 2. Student accessing lesson does not receive target_block_sequence
    res_lesson_s = client.get("/api/scratch/courses/sc4/lessons/1", headers=student_auth["headers"])
    assert res_lesson_s.status_code == 200
    assert res_lesson_s.json()["target_block_sequence"] is None

    # 3. Teacher accessing lesson receives target_block_sequence
    res_lesson_t = client.get("/api/scratch/courses/sc4/lessons/1", headers=teacher_auth["headers"])
    assert res_lesson_t.status_code == 200
    assert res_lesson_t.json()["target_block_sequence"] is not None


# =====================================================================
# R11: Leaderboard Real Timeframe Aggregation
# =====================================================================

def test_r11_leaderboard_timeframes(client, student_auth, db_session):
    """R11: Leaderboard correctly aggregates scores based on daily, weekly, monthly cutoff."""
    student_id = student_auth["user_id"]
    student_user = db_session.get(models.User, student_id)
    student_user.leaderboard_opt_in = True
    student_user.leaderboard_nickname = "Bạn Test K11"
    db_session.commit()
    now = datetime.utcnow()

    # Create attempts at various timestamps
    # Recent (6 hours ago): score 50
    att_today = models.Attempt(
        id="att_r11_today",
        user_id=student_id,
        game_id="g1",
        level_num=1,
        score=50,
        completed=True,
        created_at=now - timedelta(hours=6),
    )
    # 4 days ago: score 30
    att_week = models.Attempt(
        id="att_r11_week",
        user_id=student_id,
        game_id="g1",
        level_num=1,
        score=30,
        completed=True,
        created_at=now - timedelta(days=4),
    )
    # 20 days ago: score 20
    att_month = models.Attempt(
        id="att_r11_month",
        user_id=student_id,
        game_id="g1",
        level_num=1,
        score=20,
        completed=True,
        created_at=now - timedelta(days=20),
    )
    db_session.add_all([att_today, att_week, att_month])
    db_session.commit()

    # Daily leaderboard: should only sum 50
    res_daily = client.get("/api/scores/leaderboard?timeframe=daily")
    assert res_daily.status_code == 200
    daily_users = [u for u in res_daily.json() if u["name"] == "Bạn Test K11"]
    assert len(daily_users) == 1
    assert daily_users[0]["score"] == 50

    # Weekly leaderboard: 50 + 30 = 80
    res_weekly = client.get("/api/scores/leaderboard?timeframe=weekly")
    assert res_weekly.status_code == 200
    weekly_users = [u for u in res_weekly.json() if u["name"] == "Bạn Test K11"]
    assert len(weekly_users) == 1
    assert weekly_users[0]["score"] == 80

    # Monthly leaderboard: 50 + 30 + 20 = 100
    res_monthly = client.get("/api/scores/leaderboard?timeframe=monthly")
    assert res_monthly.status_code == 200
    monthly_users = [u for u in res_monthly.json() if u["name"] == "Bạn Test K11"]
    assert len(monthly_users) == 1
    assert monthly_users[0]["score"] == 100


# =====================================================================
# R12: Memory Engine Validation & Flashcard Zero-Score
# =====================================================================

def test_r12_memory_engine_matched_pairs_validation(client, student_auth, db_session):
    """R12: Memory Engine strictly validates matchedPairs on server; rejects unverified completed=True."""
    student_id = student_auth["user_id"]
    headers = student_auth["headers"]

    # Setup a memory game with items
    mem_game = models.Game(
        id="g_mem_test",
        title="Memory Game Test",
        template_code="memory",
        is_published=True,
        is_seed=False,
        levels=[{
            "level": 1,
            "items": ["🍎", "🍌"],
        }],
    )
    db_session.add(mem_game)
    db_session.commit()

    # 1. Cheating attempt: completed=True but invalid matchedPairs
    res_cheat = client.post("/api/attempts/submit", json={
        "userId": student_id,
        "gameId": "g_mem_test",
        "levelNum": 1,
        "score": 100,
        "completed": True,
        "submittedAnswer": {
            "matchedPairs": [{"left": "🍎", "right": "WRONG"}]
        },
    }, headers=headers)
    assert res_cheat.status_code == 200
    data_cheat = res_cheat.json()
    assert data_cheat["isCorrect"] is False
    assert data_cheat["score"] == 0

    # 2. Honest attempt: valid matchedPairs
    res_honest = client.post("/api/attempts/submit", json={
        "userId": student_id,
        "gameId": "g_mem_test",
        "levelNum": 1,
        "score": 100,
        "completed": True,
        "submittedAnswer": {
            "matchedPairs": [
                {"left": "🍎", "right": "🍎"},
                {"left": "🍌", "right": "🍌"},
            ],
            "flipsCount": 4,
        },
    }, headers=headers)
    assert res_honest.status_code == 200
    data_honest = res_honest.json()
    assert data_honest["isCorrect"] is True
    # Sai trước rồi mới đúng: chấm tối đa 50% điểm câu (25 // 2)
    assert data_honest["score"] == 12


def test_r12_flashcard_engine_zero_score(client, student_auth, db_session):
    """R12: Flashcard Engine always returns score=0 (completion tracking only)."""
    fc_game = models.Game(
        id="g_fc_test",
        title="Flashcard Game Test",
        template_code="flashcard",
        is_published=True,
        is_seed=False,
        levels=[{"level": 1, "cards": [{"front": "Dog", "back": "Chó"}]}],
    )
    db_session.add(fc_game)
    db_session.commit()

    res = client.post("/api/attempts/submit", json={
        "userId": student_auth["user_id"],
        "gameId": "g_fc_test",
        "levelNum": 1,
        "score": 100,
        "completed": True,
        "submittedAnswer": {"viewed": True, "cardsViewed": 1, "completed": True},
    }, headers=student_auth["headers"])
    assert res.status_code == 200
    data = res.json()
    assert data["score"] == 0
    assert data["isCorrect"] is True