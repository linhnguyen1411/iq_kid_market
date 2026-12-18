"""Hồi quy: học sinh luôn nhận phương án đã xáo trộn cho cả bài học cũ,
không lộ thứ tự gốc/đáp án, và chấm điểm vẫn đúng kể cả dữ liệu cũ lưu đáp án 'A'/'B'."""

from app import models, schemas
from app.game_evaluator import evaluate_game_answer
from app.schemas import sanitize_question_data_for_learner


def _quiz_level(options, answer, level_num=1):
    return {
        "level_num": level_num,
        "title": "Màn cũ",
        "questions": [
            {
                "question_type": "quiz",
                "prompt": "Thủ đô Việt Nam?",
                "points": 25,
                "data": {"options": options, "answer": answer},
            }
        ],
    }


def _make_published_game(db_session, game_id, levels):
    game = models.Game(
        id=game_id,
        title="Bài học cũ",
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


def test_learner_game_detail_shuffles_legacy_options_and_hides_answer(
    client, student_auth, admin_auth, db_session, monkeypatch
):
    options = ["Hà Nội", "Huế", "Đà Nẵng"]
    _make_published_game(db_session, "g_legacy_shuffle", [_quiz_level(options, "A")])

    # Buộc random.shuffle đảo ngược danh sách để kiểm tra tính xáo trộn một cách xác định
    monkeypatch.setattr(schemas.random, "shuffle", lambda items: items.reverse())

    res_student = client.get("/api/games/g_legacy_shuffle", headers=student_auth["headers"])
    assert res_student.status_code == 200
    q_student = res_student.json()["levels"][0]["questions"][0]
    assert "answer" not in q_student["data"]
    assert q_student["data"]["options"] == ["Đà Nẵng", "Huế", "Hà Nội"]

    # Khách vãng lai cũng nhận thứ tự đã xáo trộn
    res_guest = client.get("/api/games/g_legacy_shuffle")
    assert res_guest.status_code == 200
    q_guest = res_guest.json()["levels"][0]["questions"][0]
    assert "answer" not in q_guest["data"]
    assert q_guest["data"]["options"] == ["Đà Nẵng", "Huế", "Hà Nội"]

    # Admin/biên tập vẫn nhận dữ liệu gốc kèm đáp án để chỉnh sửa
    res_admin = client.get("/api/games/g_legacy_shuffle", headers=admin_auth["headers"])
    assert res_admin.status_code == 200
    q_admin = res_admin.json()["levels"][0]["questions"][0]
    assert q_admin["data"]["options"] == options
    assert q_admin["data"]["answer"] == "A"


def test_shuffled_options_still_grade_correct_for_legacy_letter_answer(
    client, student_auth, db_session, monkeypatch
):
    options = ["Hà Nội", "Huế", "Đà Nẵng"]
    _make_published_game(db_session, "g_legacy_grade", [_quiz_level(options, "A")])
    monkeypatch.setattr(schemas.random, "shuffle", lambda items: items.reverse())

    res_detail = client.get("/api/games/g_legacy_grade", headers=student_auth["headers"])
    shuffled_options = res_detail.json()["levels"][0]["questions"][0]["data"]["options"]
    assert shuffled_options[0] == "Đà Nẵng"

    res = client.post(
        "/api/attempts/submit",
        json={
            "userId": student_auth["user_id"],
            "gameId": "g_legacy_grade",
            "levelNum": 1,
            "questionIndex": 0,
            "submittedAnswer": "Hà Nội",
        },
        headers=student_auth["headers"],
    )
    assert res.status_code == 200
    assert res.json()["isCorrect"] is True

    wrong = client.post(
        "/api/attempts/submit",
        json={
            "userId": student_auth["user_id"],
            "gameId": "g_legacy_grade",
            "levelNum": 1,
            "questionIndex": 0,
            "submittedAnswer": "Huế",
        },
        headers=student_auth["headers"],
    )
    assert wrong.status_code == 200
    assert wrong.json()["isCorrect"] is False


def test_anti_identity_shuffle_even_when_random_returns_same_order(monkeypatch):
    monkeypatch.setattr(schemas.random, "shuffle", lambda items: None)
    data = {"options": ["Đáp án", "Nhiễu 1", "Nhiễu 2"], "answer": "Đáp án"}
    clean = sanitize_question_data_for_learner("quiz", data)
    assert clean["options"] == ["Nhiễu 1", "Nhiễu 2", "Đáp án"]
    assert "answer" not in clean


def test_option_engines_shuffle_learner_options(monkeypatch):
    monkeypatch.setattr(schemas.random, "shuffle", lambda items: items.reverse())

    quiz = sanitize_question_data_for_learner(
        "quiz", {"options": ["A1", "B1", "C1"], "answer": "A1"}
    )
    assert quiz["options"] == ["C1", "B1", "A1"]

    coding = sanitize_question_data_for_learner(
        "coding",
        {"code_block": "print(1", "options": ["fix1", "fix2", "fix3"], "answer": "fix1"},
    )
    assert coding["options"] == ["fix3", "fix2", "fix1"]
    assert "answer" not in coding

    fill_blank = sanitize_question_data_for_learner(
        "language",
        {"type": "fill_blank", "sentence": "I ___ a cat", "options": ["am", "is", "are"], "answer": "am"},
    )
    assert fill_blank["options"] == ["are", "is", "am"]
    assert "answer" not in fill_blank

    logic = sanitize_question_data_for_learner(
        "logic_grid",
        {"grid": [["?", "x"]], "options": ["🐱", "🐶", "🐰"], "answer": "🐱"},
    )
    assert logic["options"] == ["🐰", "🐶", "🐱"]
    assert "answer" not in logic


def test_unscramble_existing_scrambled_words_are_shuffled(monkeypatch):
    monkeypatch.setattr(schemas.random, "shuffle", lambda items: items.reverse())
    data = {
        "type": "unscramble",
        "scrambled_words": ["B", "C", "A"],
        "correct_order": ["A", "B", "C"],
    }
    clean = sanitize_question_data_for_learner("language", data)
    assert "correct_order" not in clean
    assert sorted(clean["scrambled_words"]) == ["A", "B", "C"]
    assert clean["scrambled_words"] != ["A", "B", "C"]


def test_evaluator_normalizes_legacy_letter_answers():
    quiz_data = {"options": ["Hà Nội", "Huế", "Đà Nẵng"], "answer": "A"}
    assert evaluate_game_answer("quiz", quiz_data, {"selectedOption": "Hà Nội"}).is_correct is True
    assert evaluate_game_answer("quiz", quiz_data, {"selectedOption": "Huế"}).is_correct is False

    logic_data = {"options": ["🐱", "🐶"], "answer": "B"}
    assert evaluate_game_answer("logic_grid", logic_data, {"selectedOption": "🐶"}).is_correct is True

    coding_data = {"options": ["fix1", "fix2"], "answer": "B"}
    assert evaluate_game_answer("coding", coding_data, {"selectedOption": "fix2"}).is_correct is True

    lang_data = {"type": "fill_blank", "options": ["am", "is"], "answer": "A"}
    assert evaluate_game_answer("language", lang_data, {"answer": "am"}).is_correct is True
