from app import models


def _quiz_level(num: int, is_free=None):
    lvl = {
        "level_num": num,
        "title": f"Màn {num}",
        "questions": [
            {
                "question_type": "quiz",
                "prompt": f"Câu hỏi màn {num}",
                "data": {"options": ["A. Đúng", "B. Sai"], "answer": "A"},
            }
        ],
    }
    if is_free is not None:
        lvl["is_free"] = is_free
    return lvl


def _flashcard_level(num: int, word: str):
    return {
        "level_num": num,
        "title": f"Màn {num}: {word}",
        "is_free": True,
        "questions": [
            {
                "question_type": "flashcard",
                "prompt": f"Lật thẻ học từ vựng: {word}",
                "data": {
                    "cards": [
                        {
                            "front": f"🍎 {word}",
                            "back": "Nghĩa tiếng Việt",
                            "word": word,
                            "pronunciation": f"/{word}/",
                        }
                    ]
                },
            }
        ],
    }


def test_import_english_category_preserved_after_approve_and_edit(
    client, admin_auth, student_auth, db_session, payments_enabled
):
    pack = {
        "id": "pack_english_pytest_01",
        "title": "Tiếng Anh 1: Sân trường, phòng ăn, chợ, phòng ngủ",
        "template_code": "flashcard",
        "category": "english",
        "grade_from": 1,
        "grade_to": 1,
        "price": 0,
        "levels": [
            _flashcard_level(1, "school"),
            _flashcard_level(2, "canteen"),
            _flashcard_level(3, "market"),
            _flashcard_level(4, "bedroom"),
            _flashcard_level(5, "playground"),
            _flashcard_level(6, "friend"),
        ],
    }

    preview = client.post(
        "/api/admin/games/import-preview",
        json={"gameObject": pack},
        headers=admin_auth["headers"],
    )
    assert preview.status_code == 200
    preview_data = preview.json()
    assert preview_data["valid"] is True
    assert preview_data["game"]["category"] == "english"
    assert all(lv["is_free"] is True for lv in preview_data["game"]["levels"])

    uploaded = client.post(
        "/api/admin/games/upload",
        json={"gameObject": pack},
        headers=admin_auth["headers"],
    )
    assert uploaded.status_code == 200, uploaded.text
    game_id = uploaded.json()["gameIds"][0]

    game = db_session.get(models.Game, game_id)
    assert game.category == "english"
    assert len(game.levels) == 6
    assert all(lv["is_free"] is True for lv in game.levels)
    gv = db_session.query(models.GameVersion).filter_by(game_id=game_id).first()
    assert gv.category == "english"
    assert all(lv["is_free"] is True for lv in gv.levels)

    approve = client.post(
        "/api/admin/review/decide",
        json={"gameId": game_id, "action": "approve", "feedback": "Pilot đạt"},
        headers=admin_auth["headers"],
    )
    assert approve.status_code == 200, approve.text

    detail = client.get(f"/api/games/{game_id}", headers=student_auth["headers"])
    assert detail.status_code == 200
    detail_data = detail.json()
    assert detail_data["category"] == "english"
    assert detail_data["free_level_count"] == 6
    assert detail_data["locked_level_count"] == 0
    assert len(detail_data["levels"]) == 6

    english_list = client.get("/api/games", params={"category": "english"})
    assert english_list.status_code == 200
    assert any(g["id"] == game_id for g in english_list.json())

    cats = client.get("/api/categories").json()
    english_cat = next(c for c in cats if c["code"] == "english")
    assert english_cat["game_count"] >= 1

    # Sửa category trong Admin -> phải lưu đúng và không bị suy luận lại thành vietnamese
    edited = client.put(
        f"/api/admin/games/{game_id}",
        json={"category": "english"},
        headers=admin_auth["headers"],
    )
    assert edited.status_code == 200
    assert edited.json()["game"]["category"] == "english"

    # Đổi sang vietnamese rồi đổi lại english -> round-trip chuẩn
    to_vi = client.put(
        f"/api/admin/games/{game_id}",
        json={"category": "vietnamese"},
        headers=admin_auth["headers"],
    )
    assert to_vi.status_code == 200
    assert to_vi.json()["game"]["category"] == "vietnamese"
    back_en = client.put(
        f"/api/admin/games/{game_id}",
        json={"category": "english"},
        headers=admin_auth["headers"],
    )
    assert back_en.status_code == 200
    assert back_en.json()["game"]["category"] == "english"

    db_session.expire_all()
    reloaded = db_session.get(models.Game, game_id)
    assert reloaded.category == "english"
    inventory = client.get("/api/admin/games/inventory", headers=admin_auth["headers"])
    assert inventory.status_code == 200
    inv_game = next(g for g in inventory.json() if g["id"] == game_id)
    assert inv_game["category"] == "english"
    assert inv_game["free_level_count"] == 6
    assert inv_game["locked_level_count"] == 0

    # Game giá 0: học sinh chơi màn 6 bình thường
    attempt6 = client.post(
        "/api/attempts/submit",
        headers=student_auth["headers"],
        json={
            "gameId": game_id,
            "levelNum": 6,
            "submittedAnswer": {"selectedOption": "A"},
            "timeSpent": 5,
        },
    )
    assert attempt6.status_code == 200, attempt6.text


def test_quiz_30_levels_all_is_free_true_has_no_locked_levels(
    client, admin_auth, student_auth, db_session, payments_enabled
):
    pack = {
        "id": "pack_quiz30_free_pytest",
        "title": "Quiz 30 màn miễn phí",
        "template_code": "quiz",
        "category": "english",
        "grade_from": 1,
        "grade_to": 5,
        "price": 15,
        "levels": [_quiz_level(i, is_free=True) for i in range(1, 31)],
    }

    uploaded = client.post(
        "/api/admin/games/upload",
        json={"gameObject": pack},
        headers=admin_auth["headers"],
    )
    assert uploaded.status_code == 200, uploaded.text
    game_id = uploaded.json()["gameIds"][0]

    game = db_session.get(models.Game, game_id)
    assert len(game.levels) == 30
    assert all(lv["is_free"] is True for lv in game.levels)

    assert client.post(
        "/api/admin/review/decide",
        json={"gameId": game_id, "action": "approve"},
        headers=admin_auth["headers"],
    ).status_code == 200

    detail = client.get(f"/api/games/{game_id}", headers=student_auth["headers"])
    assert detail.status_code == 200
    detail_data = detail.json()
    assert detail_data["category"] == "english"
    assert detail_data["level_count"] == 30
    assert detail_data["free_level_count"] == 30
    assert detail_data["locked_level_count"] == 0

    listed = client.get("/api/games", params={"category": "english"}).json()
    item = next(g for g in listed if g["id"] == game_id)
    assert item["free_level_count"] == 30
    assert item["locked_level_count"] == 0

    # Màn 6, 25, 30 đều chơi được dù game giá 15 Sao và chưa mua
    for level_num in (6, 25, 30):
        res = client.post(
            "/api/attempts/submit",
            headers=student_auth["headers"],
            json={
                "gameId": game_id,
                "levelNum": level_num,
                "submittedAnswer": {"selectedOption": "A"},
                "timeSpent": 5,
            },
        )
        assert res.status_code == 200, f"Màn {level_num}: {res.text}"


def test_mixed_is_free_flags_and_legacy_fallback(
    client, admin_auth, student_auth, db_session, payments_enabled
):
    flags = [True, True, False, True, False, True]
    pack = {
        "id": "pack_mixed_flags_pytest",
        "title": "Game Trộn Cờ Miễn Phí",
        "template_code": "quiz",
        "category": "math",
        "price": 10,
        "levels": [_quiz_level(i + 1, is_free=flags[i]) for i in range(6)],
    }
    uploaded = client.post(
        "/api/admin/games/upload",
        json={"gameObject": pack},
        headers=admin_auth["headers"],
    )
    assert uploaded.status_code == 200, uploaded.text
    game_id = uploaded.json()["gameIds"][0]
    assert client.post(
        "/api/admin/review/decide",
        json={"gameId": game_id, "action": "approve"},
        headers=admin_auth["headers"],
    ).status_code == 200

    detail = client.get(f"/api/games/{game_id}", headers=student_auth["headers"]).json()
    assert detail["free_level_count"] == 4
    assert detail["locked_level_count"] == 2
    assert [lv["is_free"] for lv in detail["levels"]] == flags

    # Màn 3 & 5 khóa ví -> 403; màn 4 & 6 is_free=true -> 200 dù nằm ngoài 5 màn đầu
    for level_num in (3, 5):
        res = client.post(
            "/api/attempts/submit",
            headers=student_auth["headers"],
            json={
                "gameId": game_id,
                "levelNum": level_num,
                "submittedAnswer": {"selectedOption": "A"},
                "timeSpent": 5,
            },
        )
        assert res.status_code == 403
        assert "mở khóa" in res.json()["detail"].lower()
    for level_num in (4, 6):
        res = client.post(
            "/api/attempts/submit",
            headers=student_auth["headers"],
            json={
                "gameId": game_id,
                "levelNum": level_num,
                "submittedAnswer": {"selectedOption": "A"},
                "timeSpent": 5,
            },
        )
        assert res.status_code == 200, f"Màn {level_num}: {res.text}"

    # Game cũ không khai báo is_free: giữ mặc định 5 màn đầu miễn phí, màn 6 khóa
    create = client.post(
        "/api/admin/games",
        headers=admin_auth["headers"],
        json={
            "title": "Game Legacy Không Cờ",
            "description": "Kiểm tra fallback 5 màn đầu",
            "category": "iq",
            "template_code": "quiz",
            "price": 15,
        },
    )
    assert create.status_code == 200, create.text
    legacy_id = create.json()["game"]["id"]
    upd = client.put(
        f"/api/admin/games/{legacy_id}",
        headers=admin_auth["headers"],
        json={"levels": [_quiz_level(i) for i in range(1, 8)]},
    )
    assert upd.status_code == 200, upd.text
    assert client.post(
        "/api/admin/review/decide",
        json={"gameId": legacy_id, "action": "approve"},
        headers=admin_auth["headers"],
    ).status_code == 200

    legacy_detail = client.get(f"/api/games/{legacy_id}", headers=student_auth["headers"]).json()
    assert legacy_detail["free_level_count"] == 5
    assert legacy_detail["locked_level_count"] == 2

    locked_res = client.post(
        "/api/attempts/submit",
        headers=student_auth["headers"],
        json={
            "gameId": legacy_id,
            "levelNum": 6,
            "submittedAnswer": {"selectedOption": "A"},
            "timeSpent": 5,
        },
    )
    assert locked_res.status_code == 403
    free_res = client.post(
        "/api/attempts/submit",
        headers=student_auth["headers"],
        json={
            "gameId": legacy_id,
            "levelNum": 5,
            "submittedAnswer": {"selectedOption": "A"},
            "timeSpent": 5,
        },
    )
    assert free_res.status_code == 200
