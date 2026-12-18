import pytest
from app import config, models, star_rewards


def test_public_features_and_hotline(client):
    res = client.get("/api/features")
    assert res.status_code == 200
    data = res.json()
    assert data["unlockAll"] is True
    assert data["paymentsEnabled"] == bool(config.PAYMENTS_ENABLED)
    assert data["hotline"] == "0905 777 594 (Mr. Linh)"
    assert config.HOTLINE == "0905 777 594 (Mr. Linh)"


def test_auth_features_include_unlock_all(client, student_auth):
    data = student_auth
    res = client.get("/api/auth/me", headers=data["headers"])
    assert res.status_code == 200
    body = res.json()
    assert body["features"]["unlockAll"] is True


def test_admin_beta_unlock_all_toggle_controls_access_and_purchase(
    client, student_auth, admin_auth, db_session, monkeypatch
):
    monkeypatch.setattr(config, "PAYMENTS_ENABLED", True)
    headers = {"Authorization": f"Bearer {admin_auth['token']}"}

    # Mặc định beta bật: mở khóa toàn bộ
    assert client.get("/api/features").json()["unlockAll"] is True
    detail = client.get("/api/games/g1", headers=student_auth["headers"]).json()
    assert detail["all_levels_free"] is True
    courses = client.get("/api/scratch/courses", headers=student_auth["headers"]).json()
    sc4 = [c for c in courses if c["id"] == "sc4"][0]
    assert all(l["isLocked"] is False for l in sc4["lessons"])

    # Màn 6 mở khóa trong beta: không bị 403, chỉ chấm điểm bình thường
    res_lvl6 = client.post(
        "/api/attempts/submit",
        headers=student_auth["headers"],
        json={"gameId": "g1", "levelNum": 6, "submittedAnswer": "khong_dung"},
    )
    assert res_lvl6.status_code == 200

    # Mua khóa học / game bị từ chối vì đang beta mở toàn bộ
    res_buy_course = client.post("/api/scratch/courses/sc4/purchase", headers=student_auth["headers"])
    assert res_buy_course.status_code == 403
    assert "beta" in res_buy_course.json()["detail"].lower()
    res_buy_game = client.post(
        "/api/games/purchase",
        headers=student_auth["headers"],
        json={"gameId": "g2"},
    )
    assert res_buy_game.status_code == 403
    assert "beta" in res_buy_game.json()["detail"].lower()

    # Admin tắt beta unlock-all
    res_off = client.put(
        "/api/admin/settings/beta-unlock-all",
        headers=headers,
        json={"enabled": False},
    )
    assert res_off.status_code == 200
    assert res_off.json()["unlockAll"] is False
    assert client.get("/api/features").json()["unlockAll"] is False
    settings = client.get("/api/admin/settings", headers=headers).json()
    assert settings["beta_unlock_all"] == "false"

    # Khi tắt và payments ON: quay lại quy tắc màn 1-5 miễn phí, màn 6+ cần mua
    detail_locked = client.get("/api/games/g1", headers=student_auth["headers"]).json()
    assert detail_locked["all_levels_free"] is False
    res_lvl6_locked = client.post(
        "/api/attempts/submit",
        headers=student_auth["headers"],
        json={"gameId": "g1", "levelNum": 6, "submittedAnswer": "khong_dung"},
    )
    assert res_lvl6_locked.status_code == 403
    courses_locked = client.get("/api/scratch/courses", headers=student_auth["headers"]).json()
    sc4_locked = [c for c in courses_locked if c["id"] == "sc4"][0]
    assert sc4_locked["lessons"][1]["isLocked"] is True
    assert sc4_locked["lessons"][1]["lockReason"] == "need_purchase"

    # Bật lại beta → mở khóa toàn bộ trở lại
    res_on = client.put(
        "/api/admin/settings/beta-unlock-all",
        headers=headers,
        json={"enabled": True},
    )
    assert res_on.status_code == 200
    assert res_on.json()["unlockAll"] is True
    assert client.get("/api/features").json()["unlockAll"] is True
    res_lvl6_again = client.post(
        "/api/attempts/submit",
        headers=student_auth["headers"],
        json={"gameId": "g1", "levelNum": 6, "submittedAnswer": "khong_dung"},
    )
    assert res_lvl6_again.status_code == 200


def test_beta_unlock_all_endpoint_requires_admin(client, student_auth):
    res = client.put(
        "/api/admin/settings/beta-unlock-all",
        headers=student_auth["headers"],
        json={"enabled": False},
    )
    assert res.status_code == 403


def test_star_bonus_scratch_first_completion_only(client, student_auth, db_session, monkeypatch):
    monkeypatch.setattr(star_rewards, "roll_star_bonus", lambda: 4)
    uid = student_auth["user_id"]
    headers = student_auth["headers"]
    wallet = db_session.get(models.Wallet, uid)
    balance_before = wallet.balance or 0

    res1 = client.post(
        "/api/scratch/lessons/submit",
        headers=headers,
        json={
            "courseId": "sc1",
            "lessonNum": 1,
            "submittedSequence": ["move_forward", "move_forward"],
        },
    )
    assert res1.status_code == 200, res1.text
    data1 = res1.json()
    assert data1["success"] is True
    assert data1["starBonus"] == 4
    assert data1["newBalance"] == balance_before + 4
    assert data1["coinAwarded"] == 4

    db_session.expire_all()
    wallet = db_session.get(models.Wallet, uid)
    assert wallet.balance == balance_before + 4
    tx = (
        db_session.query(models.WalletTransaction)
        .filter_by(wallet_user_id=uid, reference_type="scratch_lesson", reference_id="sc1:1")
        .first()
    )
    assert tx is not None
    assert tx.amount == 4
    assert "Sao" in tx.detail

    # Nộp lại: không cộng thêm Sao
    res2 = client.post(
        "/api/scratch/lessons/submit",
        headers=headers,
        json={
            "courseId": "sc1",
            "lessonNum": 1,
            "submittedSequence": ["move_forward", "move_forward"],
        },
    )
    assert res2.status_code == 200
    data2 = res2.json()
    assert data2["starBonus"] == 0
    assert data2["coinAwarded"] == 0
    assert data2["newBalance"] == balance_before + 4
    assert data2["alreadyRewarded"] is True


def test_star_bonus_game_level_random_range_and_wrong_answer(
    client, student_auth, db_session, monkeypatch
):
    monkeypatch.setattr(star_rewards, "roll_star_bonus", lambda: 2)
    uid = student_auth["user_id"]
    headers = student_auth["headers"]
    wallet = db_session.get(models.Wallet, uid)
    balance_before = wallet.balance or 0

    game = models.Game(
        id="g_star_test",
        title="Star Test",
        description="test",
        thumbnail="⭐",
        price=0,
        grade_from=1,
        grade_to=5,
        template_code="quiz",
        category="iq",
        review_status="approved",
        is_published=True,
        levels=[
            {
                "level_num": 1,
                "title": "Màn 1",
                "questions": [{"question_type": "quiz", "prompt": "1+1?", "data": {"answer": "2"}}],
            },
            {
                "level_num": 2,
                "title": "Màn 2",
                "questions": [{"question_type": "quiz", "prompt": "2+2?", "data": {"answer": "4"}}],
            },
        ],
    )
    db_session.add(game)
    db_session.commit()

    wrong = client.post(
        "/api/attempts/submit",
        headers=headers,
        json={"gameId": "g_star_test", "levelNum": 1, "submittedAnswer": "sai"},
    )
    assert wrong.status_code == 200
    assert wrong.json()["isCorrect"] is False
    assert wrong.json()["starBonus"] == 0

    ok = client.post(
        "/api/attempts/submit",
        headers=headers,
        json={"gameId": "g_star_test", "levelNum": 1, "submittedAnswer": "2"},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["isCorrect"] is True
    assert body["starBonus"] == 2
    assert body["newBalance"] == balance_before + 2

    replay = client.post(
        "/api/attempts/submit",
        headers=headers,
        json={"gameId": "g_star_test", "levelNum": 1, "submittedAnswer": "2"},
    )
    assert replay.status_code == 200
    assert replay.json()["starBonus"] == 0
    assert replay.json()["newBalance"] == balance_before + 2


def test_admin_stats_handles_null_profile_fields(client, admin_auth, db_session):
    treasury = db_session.get(models.User, "system_treasury")
    if treasury is None:
        treasury = models.User(
            id="system_treasury",
            username="system_treasury",
            name="Kho Bạc Nền Tảng (Treasury)",
            role="system",
            password_hash="",
            is_guest=False,
            avatar=None,
            xp=None,
            level=None,
            streak=None,
        )
        db_session.add(treasury)
        db_session.commit()
    else:
        treasury.avatar = None
        treasury.xp = None
        treasury.level = None
        treasury.streak = None
        db_session.commit()

    res = client.get("/api/admin/stats", headers=admin_auth["headers"])
    assert res.status_code == 200, res.text
    users = res.json()["usersList"]
    treasury_row = next(u for u in users if u["id"] == "system_treasury")
    assert treasury_row["avatar"] == "smile_tiger"
    assert treasury_row["xp"] == 0
    assert treasury_row["level"] == 1
    assert treasury_row["streak"] == 0
    assert treasury_row["is_guest"] is False
