from app import config, models


def _make_english_game(db_session):
    game = models.Game(
        id="hidden_english_pytest",
        title="Tiếng Anh ẩn thử nghiệm",
        description="Mô tả tiếng Anh thử nghiệm",
        template_code="quiz",
        category="english",
        grade_from=1,
        grade_to=1,
        price=0,
        creator_id="system",
        review_status="approved",
        is_published=True,
        levels=[
            {
                "id": "l1",
                "level_num": 1,
                "title": "Màn 1",
                "is_free": True,
                "questions": [],
            }
        ],
    )
    db_session.add(game)
    db_session.commit()
    return game


def test_hidden_category_hides_english_from_learners_but_not_admin(
    client, db_session, admin_auth, monkeypatch
):
    game = _make_english_game(db_session)
    monkeypatch.setattr(config, "HIDDEN_CATEGORY_CODES", frozenset({"english"}))

    cats = client.get("/api/categories").json()
    assert "english" not in {c["code"] for c in cats}

    listed = client.get("/api/games").json()
    assert listed and all(g["category"] != "english" for g in listed)
    assert client.get("/api/games", params={"category": "english"}).json() == []
    assert client.get("/api/games", params={"search": "Tiếng Anh ẩn"}).json() == []
    assert client.get(f"/api/games/{game.id}").status_code == 404

    admin_cats = client.get("/api/categories", headers=admin_auth["headers"]).json()
    assert "english" in {c["code"] for c in admin_cats}
    admin_list = client.get("/api/games", headers=admin_auth["headers"]).json()
    assert any(g["id"] == game.id for g in admin_list)
    assert client.get(f"/api/games/{game.id}", headers=admin_auth["headers"]).status_code == 200


def test_hidden_category_default_keeps_english_visible(client, db_session):
    game = _make_english_game(db_session)
    cats = client.get("/api/categories").json()
    assert "english" in {c["code"] for c in cats}
    assert client.get(f"/api/games/{game.id}").status_code == 200
