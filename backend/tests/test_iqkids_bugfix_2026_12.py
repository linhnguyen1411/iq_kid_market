"""Hồi quy bộ sửa lỗi IQ Kids (kiểm thử 18/12):
- Nhiều câu trong một màn; sai rồi đúng giới hạn 50% điểm và 50% XP
- Tạo game bản nháp, gửi kiểm duyệt sau khi có nội dung, giá 0 giữ nguyên miễn phí
- Bắt buộc xác nhận phụ huynh khi đăng ký học sinh
- Thông báo trong app khi game được duyệt / bị từ chối
- Giáo viên không truy cập được import/export/AI
"""

from app import models


def test_student_registration_requires_guardian_consent(client, db_session):
    base = {
        "username": "stu_guardian_check",
        "password": "password123",
        "name": "Bé Kiểm Tra",
        "role": "student",
        "consent_accepted": True,
    }
    missing = client.post("/api/auth/register", json=base)
    assert missing.status_code == 400

    ok = client.post(
        "/api/auth/register",
        json={**base, "guardian_consent_accepted": True},
    )
    assert ok.status_code == 200, ok.text
    user = db_session.query(models.User).filter_by(username="stu_guardian_check").first()
    assert user is not None
    assert user.consent_accepted_at is not None
    assert user.guardian_consent_accepted_at is not None


def test_draft_game_price_zero_and_submit_review_flow(client, teacher_auth, admin_auth, db_session):
    create = client.post(
        "/api/admin/games",
        json={
            "title": "Game Nháp Miễn Phí",
            "description": "Bản nháp chưa có nội dung",
            "template_code": "quiz",
            "category": "iq",
            "price": 0,
        },
        headers=teacher_auth["headers"],
    )
    assert create.status_code == 200, create.text
    game = create.json()["game"]
    game_id = game["id"]
    assert game["review_status"] == "draft"
    assert game["price"] == 0

    # Chưa có màn/câu hỏi thì không gửi duyệt được
    early = client.post(f"/api/admin/games/{game_id}/submit-review", headers=teacher_auth["headers"])
    assert early.status_code == 400

    add = client.post(
        "/api/admin/levels/add",
        json={
            "gameId": game_id,
            "level_num": 1,
            "title": "Màn 1",
            "questions": [
                {
                    "question_type": "quiz",
                    "prompt": "1 + 1 = ?",
                    "points": 25,
                    "data": {"options": ["1", "2"], "answer": "2", "explanation": "Một cộng một bằng hai."},
                },
                {
                    "question_type": "quiz",
                    "prompt": "2 + 2 = ?",
                    "points": 25,
                    "data": {"options": ["3", "4"], "answer": "4", "explanation": "Hai cộng hai bằng bốn."},
                },
            ],
        },
        headers=teacher_auth["headers"],
    )
    assert add.status_code == 200, add.text

    db_game = db_session.get(models.Game, game_id)
    db_session.refresh(db_game)
    assert len(db_game.levels[0]["questions"]) == 2
    assert db_game.levels[0]["questions"][0]["data"]["explanation"] == "Một cộng một bằng hai."
    assert db_game.review_status == "draft"

    submit = client.post(f"/api/admin/games/{game_id}/submit-review", headers=teacher_auth["headers"])
    assert submit.status_code == 200, submit.text
    assert submit.json()["game"]["review_status"] == "pending_review"

    # Giá nhập âm bị chặn bởi schema
    negative = client.post(
        "/api/admin/games",
        json={
            "title": "Game Giá Âm",
            "description": "Không hợp lệ",
            "template_code": "quiz",
            "category": "iq",
            "price": -5,
        },
        headers=teacher_auth["headers"],
    )
    assert negative.status_code == 422


def test_multi_question_level_and_retry_penalty(client, student_auth, db_session):
    game = models.Game(
        id="g_multiq_regression",
        title="Game Nhiều Câu",
        description="test",
        template_code="quiz",
        category="iq",
        review_status="approved",
        is_published=True,
        levels=[
            {
                "level_num": 1,
                "title": "Màn 1",
                "questions": [
                    {"question_type": "quiz", "prompt": "1+1?", "points": 25, "data": {"options": ["1", "2"], "answer": "2"}},
                    {"question_type": "quiz", "prompt": "1+2?", "points": 25, "data": {"options": ["2", "3"], "answer": "3"}},
                    {"question_type": "quiz", "prompt": "2+4?", "points": 25, "data": {"options": ["5", "6"], "answer": "6"}},
                ],
            }
        ],
    )
    db_session.add(game)
    db_session.commit()
    headers = student_auth["headers"]
    uid = student_auth["user_id"]

    q0 = client.post(
        "/api/attempts/submit",
        json={"userId": uid, "gameId": game.id, "levelNum": 1, "questionIndex": 0, "submittedAnswer": "2"},
        headers=headers,
    )
    assert q0.status_code == 200
    d0 = q0.json()
    assert d0["isCorrect"] is True
    assert d0["levelCompleted"] is False
    assert d0["xpAwarded"] == 0
    assert d0["questionIndex"] == 0
    assert d0["totalQuestions"] == 3
    assert d0["levelScore"] == 25

    wrong_q1 = client.post(
        "/api/attempts/submit",
        json={"userId": uid, "gameId": game.id, "levelNum": 1, "questionIndex": 1, "submittedAnswer": "9"},
        headers=headers,
    )
    assert wrong_q1.status_code == 200
    assert wrong_q1.json()["isCorrect"] is False
    assert wrong_q1.json()["retryAllowed"] is True

    right_q1 = client.post(
        "/api/attempts/submit",
        json={"userId": uid, "gameId": game.id, "levelNum": 1, "questionIndex": 1, "submittedAnswer": "3"},
        headers=headers,
    )
    assert right_q1.status_code == 200
    d1 = right_q1.json()
    assert d1["isCorrect"] is True
    assert d1["score"] == 12  # 25 // 2 do sai trước đó
    assert d1["starsEarned"] <= 2
    assert d1["levelCompleted"] is False
    assert d1["levelScore"] == 37  # 25 câu 1 + 12 câu 2

    q2 = client.post(
        "/api/attempts/submit",
        json={"userId": uid, "gameId": game.id, "levelNum": 1, "questionIndex": 2, "submittedAnswer": "6"},
        headers=headers,
    )
    assert q2.status_code == 200
    d2 = q2.json()
    assert d2["isCorrect"] is True
    assert d2["levelCompleted"] is True
    assert d2["xpAwarded"] == 40  # 50% XP mặc định 80 của màn do có câu sai trước đó
    assert d2["levelScore"] == 62  # 25 + 12 + 25


def test_review_decisions_create_in_app_notifications(client, teacher_auth, admin_auth, db_session):
    create = client.post(
        "/api/admin/games",
        json={
            "title": "Game Thông Báo",
            "description": "Kiểm tra chuông thông báo",
            "template_code": "quiz",
            "category": "iq",
            "price": 0,
        },
        headers=teacher_auth["headers"],
    )
    game_id = create.json()["game"]["id"]
    client.post(
        "/api/admin/levels/add",
        json={
            "gameId": game_id,
            "level_num": 1,
            "title": "Màn 1",
            "question": {
                "question_type": "quiz",
                "prompt": "2 + 3 = ?",
                "points": 25,
                "data": {"options": ["4", "5"], "answer": "5"},
            },
        },
        headers=teacher_auth["headers"],
    )
    client.post(f"/api/admin/games/{game_id}/submit-review", headers=teacher_auth["headers"])
    approve = client.post(
        "/api/admin/review/decide",
        json={"gameId": game_id, "action": "approve", "feedback": "Đạt"},
        headers=admin_auth["headers"],
    )
    assert approve.status_code == 200

    listed = client.get("/api/notifications", headers=teacher_auth["headers"])
    assert listed.status_code == 200
    payload = listed.json()
    assert payload["unread_count"] >= 1
    assert any("được duyệt" in n["title"].lower() for n in payload["items"])
    notif = payload["items"][0]

    # Người khác không đánh dấu đọc được thông báo này
    other = client.post(
        "/api/auth/register",
        json={
            "username": "teacher_other_notif",
            "password": "password123",
            "name": "Cô Khác",
            "role": "teacher",
            "consent_accepted": True,
        },
    )
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}
    assert client.post(f"/api/notifications/{notif['id']}/read", headers=other_headers).status_code == 404

    marked = client.post(f"/api/notifications/{notif['id']}/read", headers=teacher_auth["headers"])
    assert marked.status_code == 200
    assert marked.json()["notification"]["is_read"] is True

    # Từ chối cũng tạo thông báo
    client.put(
        f"/api/admin/games/{game_id}",
        json={"title": "Game Thông Báo (sửa)"},
        headers=teacher_auth["headers"],
    )
    client.post(f"/api/admin/games/{game_id}/submit-review", headers=teacher_auth["headers"])
    reject = client.post(
        "/api/admin/review/decide",
        json={"gameId": game_id, "action": "reject", "feedback": "Cần bổ sung giải thích"},
        headers=admin_auth["headers"],
    )
    assert reject.status_code == 200
    listed2 = client.get("/api/notifications", headers=teacher_auth["headers"]).json()
    assert any(n["title"] == "Trò chơi cần chỉnh sửa" for n in listed2["items"])


def test_teacher_cannot_use_admin_import_export_ai_tools(client, teacher_auth):
    headers = teacher_auth["headers"]
    assert client.get("/api/admin/games/import-templates", headers=headers).status_code == 403
    assert client.get("/api/admin/games/sample-export", headers=headers).status_code == 403
    assert client.post("/api/admin/games/import-preview", json={"gameObject": {}}, headers=headers).status_code == 403
    assert client.post("/api/admin/games/upload", json={"gameObject": {}}, headers=headers).status_code == 403
    assert client.post(
        "/api/admin/games/ai-generate",
        json={"topic": "Toán", "template_code": "quiz"},
        headers=headers,
    ).status_code == 403
