"""Hồi quy: cơ chế thưởng điểm/XP theo cấu hình màn, levelScore cộng dồn màn nhiều câu,
guest hoàn thành màn, admin preview không ghi DB, và bulk import màn chơi chỉ admin."""

import pytest
from app import models


def _make_game(db_session, game_id, levels):
    game = models.Game(
        id=game_id,
        title="Game Hồi Quy Thưởng",
        description="test",
        thumbnail="🧠",
        price=0,
        grade_from=1,
        grade_to=5,
        template_code="quiz",
        category="iq",
        review_status="approved",
        is_published=True,
        levels=levels,
    )
    db_session.add(game)
    db_session.commit()
    return game


def _quiz_q(prompt, answer, points=25):
    options = ["1", "2", "3", "4", "5", "6"]
    if str(answer) not in options:
        options = sorted(options + [str(answer)], key=int)
    return {
        "question_type": "quiz",
        "prompt": prompt,
        "points": points,
        "data": {"options": options, "answer": answer},
    }


QUIZ_Q = _quiz_q


# ---------------------------------------------------------------------------
# 1. Thưởng XP theo cấu hình màn + phạt 50% khi sai + levelScore cộng dồn
# ---------------------------------------------------------------------------
def test_configured_level_xp_retry_penalty_and_cumulative_level_score(client, student_auth, db_session):
    _make_game(db_session, "g_reward_reg", [
        {
            "level_num": 1,
            "title": "Màn 2 câu",
            "xp_reward": 120,
            "coin_reward": 7,
            "questions": [
                QUIZ_Q("1+1?", "2", points=20),
                QUIZ_Q("1+2?", "3", points=30),
            ],
        },
        {
            "level_num": 2,
            "title": "Màn 1 câu",
            "xp_reward": 90,
            "coin_reward": 7,
            "questions": [QUIZ_Q("2+3?", "5", points=25)],
        },
    ])
    uid = student_auth["user_id"]
    headers = student_auth["headers"]
    user = db_session.get(models.User, uid)
    xp_before = user.xp or 0

    # Câu 1 trả lời sai: chưa có điểm màn, chưa XP
    wrong = client.post("/api/attempts/submit", json={
        "userId": uid, "gameId": "g_reward_reg", "levelNum": 1,
        "questionIndex": 0, "submittedAnswer": "1",
    }, headers=headers)
    assert wrong.status_code == 200
    assert wrong.json()["isCorrect"] is False
    assert wrong.json()["levelScore"] == 0
    assert wrong.json()["xpAwarded"] == 0

    # Câu 1 đúng sau khi sai: điểm câu chỉ còn 50% (20 -> 10)
    q0 = client.post("/api/attempts/submit", json={
        "userId": uid, "gameId": "g_reward_reg", "levelNum": 1,
        "questionIndex": 0, "submittedAnswer": "2",
    }, headers=headers)
    assert q0.status_code == 200
    d0 = q0.json()
    assert d0["isCorrect"] is True
    assert d0["score"] == 10
    assert d0["levelCompleted"] is False
    assert d0["levelScore"] == 10
    assert d0["xpAwarded"] == 0

    # Câu 2 đúng: hoàn thành màn, levelScore = 10 + 30 = 40, XP = 50% của 120 = 60
    q1 = client.post("/api/attempts/submit", json={
        "userId": uid, "gameId": "g_reward_reg", "levelNum": 1,
        "questionIndex": 1, "submittedAnswer": "3",
    }, headers=headers)
    assert q1.status_code == 200
    d1 = q1.json()
    assert d1["isCorrect"] is True
    assert d1["score"] == 30
    assert d1["levelCompleted"] is True
    assert d1["levelScore"] == 40
    assert d1["xpAwarded"] == 60
    assert d1["coinReward"] == 0

    db_session.refresh(user)
    assert (user.xp or 0) == xp_before + 60

    # Màn 2 đúng ngay: nhận đủ XP cấu hình 90 và levelScore 25
    l2 = client.post("/api/attempts/submit", json={
        "userId": uid, "gameId": "g_reward_reg", "levelNum": 2,
        "submittedAnswer": "5",
    }, headers=headers)
    assert l2.status_code == 200
    d2 = l2.json()
    assert d2["levelCompleted"] is True
    assert d2["levelScore"] == 25
    assert d2["xpAwarded"] == 90
    assert d2["gameCleared"] is True

    db_session.refresh(user)
    assert (user.xp or 0) == xp_before + 150


def test_level_without_configured_xp_uses_default_80(client, student_auth, db_session):
    _make_game(db_session, "g_default_xp_reg", [
        {
            "level_num": 1,
            "title": "Màn không cấu hình XP",
            "questions": [QUIZ_Q("3+3?", "6", points=25)],
        },
    ])
    uid = student_auth["user_id"]
    res = client.post("/api/attempts/submit", json={
        "userId": uid, "gameId": "g_default_xp_reg", "levelNum": 1,
        "submittedAnswer": "6",
    }, headers=student_auth["headers"])
    assert res.status_code == 200
    data = res.json()
    assert data["levelCompleted"] is True
    assert data["xpAwarded"] == 80
    assert data["levelScore"] == 25

    detail = client.get("/api/games/g_default_xp_reg")
    assert detail.status_code == 200
    assert detail.json()["total_xp"] == 80


# ---------------------------------------------------------------------------
# 2. Khách (anonymous) hoàn thành màn nhiều câu không bị treo
# ---------------------------------------------------------------------------
def test_guest_level_completion_single_and_multi_question(client, db_session):
    _make_game(db_session, "g_guest_reg", [
        {
            "level_num": 1,
            "title": "Màn 1 câu",
            "xp_reward": 50,
            "questions": [QUIZ_Q("4+4?", "8", points=25)],
        },
        {
            "level_num": 2,
            "title": "Màn 2 câu",
            "xp_reward": 50,
            "questions": [
                QUIZ_Q("5+5?", "10", points=25),
                QUIZ_Q("6+6?", "12", points=25),
            ],
        },
    ])
    attempts_before = db_session.query(models.Attempt).count()

    single = client.post("/api/attempts/submit", json={
        "gameId": "g_guest_reg", "levelNum": 1, "submittedAnswer": "8",
    })
    assert single.status_code == 200
    sdata = single.json()
    assert sdata["guest"] is True
    assert sdata["levelCompleted"] is True
    assert sdata["levelScore"] == sdata["score"] > 0
    assert sdata["xpAwarded"] == 0

    wrong_last = client.post("/api/attempts/submit", json={
        "gameId": "g_guest_reg", "levelNum": 2,
        "questionIndex": 1, "submittedAnswer": "1",
    })
    assert wrong_last.status_code == 200
    assert wrong_last.json()["levelCompleted"] is False

    last_correct = client.post("/api/attempts/submit", json={
        "gameId": "g_guest_reg", "levelNum": 2,
        "questionIndex": 1, "submittedAnswer": "12",
    })
    assert last_correct.status_code == 200
    assert last_correct.json()["isCorrect"] is True
    assert last_correct.json()["levelCompleted"] is True

    assert db_session.query(models.Attempt).count() == attempts_before


# ---------------------------------------------------------------------------
# 3. Admin chơi thử (preview) không ghi attempt / XP kể cả khi gửi đáp án
# ---------------------------------------------------------------------------
def test_admin_preview_with_answer_writes_no_attempt_or_xp(client, admin_auth, db_session):
    _make_game(db_session, "g_preview_reg", [
        {
            "level_num": 1,
            "title": "Màn preview",
            "xp_reward": 100,
            "questions": [
                QUIZ_Q("7+1?", "8", points=25),
                QUIZ_Q("7+2?", "9", points=25),
            ],
        },
    ])
    admin_id = admin_auth["user_id"]
    admin_user = db_session.get(models.User, admin_id)
    xp_before = admin_user.xp or 0
    attempts_before = db_session.query(models.Attempt).count()

    first = client.post("/api/attempts/submit", json={
        "userId": admin_id, "gameId": "g_preview_reg", "levelNum": 1,
        "questionIndex": 0, "submittedAnswer": "8", "preview": True,
    }, headers=admin_auth["headers"])
    assert first.status_code == 200
    fdata = first.json()
    assert fdata["isCorrect"] is True
    assert fdata["levelCompleted"] is False
    assert fdata["xpAwarded"] == 0
    assert fdata["levelScore"] == 0

    second = client.post("/api/attempts/submit", json={
        "userId": admin_id, "gameId": "g_preview_reg", "levelNum": 1,
        "questionIndex": 1, "submittedAnswer": "9", "preview": True,
    }, headers=admin_auth["headers"])
    assert second.status_code == 200
    sdata = second.json()
    assert sdata["isCorrect"] is True
    assert sdata["levelCompleted"] is True
    assert sdata["xpAwarded"] == 0
    assert sdata["coinReward"] == 0
    assert sdata["starBonus"] == 0
    assert sdata["levelScore"] > 0

    assert db_session.query(models.Attempt).count() == attempts_before
    db_session.refresh(admin_user)
    assert (admin_user.xp or 0) == xp_before


# ---------------------------------------------------------------------------
# 4. Bulk import màn chơi: chỉ admin, dry-run, sanitize, kid-safety, append/replace
# ---------------------------------------------------------------------------
BULK_LEVELS = [
    {
        "title": "Màn nhập <b>1</b>",
        "xp_reward": 90,
        "coin_reward": 5,
        "is_free": True,
        "questions": [
            {
                "question_type": "quiz",
                "prompt": "2 + 2 = ?",
                "points": 30,
                "data": {"options": ["3", "4"], "answer": "4"},
            },
        ],
    },
    {
        "title": "Màn nhập 2",
        "xp_reward": 110,
        "coin_reward": 10,
        "questions": [
            {
                "question_type": "quiz",
                "prompt": "3 + 3 = ?",
                "points": 20,
                "data": {"options": ["5", "6"], "answer": "6"},
            },
            {
                "question_type": "quiz",
                "prompt": "4 + 4 = ?",
                "points": 20,
                "data": {"options": ["7", "8"], "answer": "8"},
            },
        ],
    },
]


def _base_game(db_session):
    return _make_game(db_session, "g_bulk_base", [
        {
            "level_num": 1,
            "title": "Màn gốc",
            "xp_reward": 80,
            "coin_reward": 20,
            "questions": [QUIZ_Q("1+1?", "2", points=25)],
        },
    ])


def test_bulk_import_is_admin_only(client, student_auth, teacher_auth, db_session):
    _base_game(db_session)
    payload = {"gameId": "g_bulk_base", "levels": BULK_LEVELS, "mode": "append", "dryRun": True}

    anon = client.post("/api/admin/levels/bulk-import", json=payload)
    assert anon.status_code == 401

    teacher = client.post("/api/admin/levels/bulk-import", json=payload, headers=teacher_auth["headers"])
    assert teacher.status_code == 403

    student = client.post("/api/admin/levels/bulk-import", json=payload, headers=student_auth["headers"])
    assert student.status_code == 403

    db_session.expire_all()
    game = db_session.get(models.Game, "g_bulk_base")
    assert len(game.levels) == 1


def test_bulk_import_dry_run_then_append_and_replace(client, admin_auth, db_session):
    _base_game(db_session)
    headers = admin_auth["headers"]

    dry = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": BULK_LEVELS, "mode": "append", "dryRun": True,
    }, headers=headers)
    assert dry.status_code == 200
    ddata = dry.json()
    assert ddata["valid"] is True
    assert ddata["dryRun"] is True
    assert ddata["levelsCount"] == 2
    assert ddata["questionsCount"] == 3
    assert ddata["totalXp"] == 200
    assert ddata["startLevelNum"] == 2
    assert ddata["endLevelNum"] == 3
    assert ddata["errors"] == []
    assert ddata["game"] is None

    # Dry-run không được thay đổi DB
    db_session.expire_all()
    assert len(db_session.get(models.Game, "g_bulk_base").levels) == 1

    # Append thật
    app_res = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": BULK_LEVELS, "mode": "append", "dryRun": False,
    }, headers=headers)
    assert app_res.status_code == 200
    adata = app_res.json()
    assert adata["valid"] is True
    assert adata["levelsCount"] == 2
    assert adata["game"]["levels"] and len(adata["game"]["levels"]) == 3

    db_session.expire_all()
    game = db_session.get(models.Game, "g_bulk_base")
    nums = [lv["level_num"] for lv in game.levels]
    assert nums == [1, 2, 3]
    imported = game.levels[1]
    assert imported["title"] == "Màn nhập 1"  # đã làm sạch thẻ HTML
    assert imported["xp_reward"] == 90
    assert imported["coin_reward"] == 5
    assert imported["is_free"] is True
    assert imported["questions"][0]["prompt"] == "2 + 2 = ?"
    assert imported["questions"][0]["points"] == 30
    assert len(game.levels[2]["questions"]) == 2

    detail = client.get("/api/games/g_bulk_base")
    assert detail.status_code == 200
    assert detail.json()["total_xp"] == 80 + 90 + 110

    # Replace: thay toàn bộ bằng 1 màn mới
    replace_levels = [{
        "title": "Màn thay thế",
        "xp_reward": 120,
        "coin_reward": 15,
        "questions": [QUIZ_Q("9 + 1 = ?", "10", points=25)],
    }]
    rep_res = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": replace_levels, "mode": "replace", "dryRun": False,
    }, headers=headers)
    assert rep_res.status_code == 200
    assert rep_res.json()["levelsCount"] == 1
    assert rep_res.json()["startLevelNum"] == 1
    assert rep_res.json()["endLevelNum"] == 1

    db_session.expire_all()
    game = db_session.get(models.Game, "g_bulk_base")
    assert len(game.levels) == 1
    assert game.levels[0]["level_num"] == 1
    assert game.levels[0]["title"] == "Màn thay thế"
    assert game.levels[0]["xp_reward"] == 120


def test_bulk_import_validation_errors_do_not_mutate(client, admin_auth, db_session):
    _base_game(db_session)
    headers = admin_auth["headers"]

    invalid_levels = [{
        "title": "Màn lỗi",
        "xp_reward": 80,
        "questions": [{
            "question_type": "quiz",
            "prompt": "Câu hỏi hợp lệ?",
            "data": {"options": ["A", "B"], "answer": "C"},
        }],
    }]
    dry_bad = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": invalid_levels, "mode": "append", "dryRun": True,
    }, headers=headers)
    assert dry_bad.status_code == 200
    bdata = dry_bad.json()
    assert bdata["valid"] is False
    assert bdata["levelsCount"] == 0
    assert len(bdata["errors"]) >= 1

    commit_bad = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": invalid_levels, "mode": "append", "dryRun": False,
    }, headers=headers)
    assert commit_bad.status_code == 400

    # Nội dung không an toàn cho trẻ em
    unsafe_levels = [{
        "title": "Màn không an toàn",
        "xp_reward": 80,
        "questions": [{
            "question_type": "quiz",
            "prompt": "Trò chơi bạo lực đánh nhau",
            "data": {"options": ["A", "B"], "answer": "A"},
        }],
    }]
    unsafe = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": unsafe_levels, "mode": "append", "dryRun": True,
    }, headers=headers)
    assert unsafe.status_code == 200
    assert unsafe.json()["valid"] is False
    assert unsafe.json()["levelsCount"] == 0

    # Vượt giới hạn số màn mỗi lần nhập
    too_many = [{"title": f"Màn {i}"} for i in range(101)]
    over = client.post("/api/admin/levels/bulk-import", json={
        "gameId": "g_bulk_base", "levels": too_many, "mode": "append", "dryRun": True,
    }, headers=headers)
    assert over.status_code == 400

    # Không có màn nào bị ghi vào DB
    db_session.expire_all()
    game = db_session.get(models.Game, "g_bulk_base")
    assert len(game.levels) == 1
    assert game.levels[0]["title"] == "Màn gốc"
