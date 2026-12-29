import copy
import json

from app import models
from app.seed_unit4 import UNIT4_LESSONS, seed_unit4, validate_unit4_data
from app.stage_evaluator import evaluate_checklist, evaluate_stage_submission
from app.stage_schema import validate_stage_config, validate_stage_lesson_meta

EXPECTED_TITLES = [
    "Điều khiển Khỉ Con",
    "Chạm là thắng",
    "Săn sao tính điểm",
    "Ba mạng và thắng thua",
    "Đua với đồng hồ",
    "Bắt bọ game lỗi và dự án Game của bé",
]
EXPECTED_XP = [150, 180, 200, 220, 250, 300]
EXPECTED_GRADES = [3, 3, 3, 3, 4, 4]


def _block(bid, op, params=None, children=None, else_children=None):
    block = {"id": bid, "op": op, "params": params or {}}
    if children is not None:
        block["children"] = children
    if else_children is not None:
        block["elseChildren"] = else_children
    return block


def _flag(bid):
    return _block(bid, "event_when_flag_clicked")


def _var(name):
    return {"kind": "variable", "name": name}


def _num(value):
    return {"kind": "number", "value": value}


def _compare(left, op, right):
    return {"kind": "compare", "left": left, "op": op, "right": right}


def _key(key):
    return {"kind": "key_pressed", "key": key}


def _touch(target):
    return {"kind": "touching_sprite", "target": target}


def _move_key_ifs(prefix, step):
    blocks = []
    for idx, (key, dx, dy) in enumerate(
        (
            ("ArrowLeft", -1, 0),
            ("ArrowRight", 1, 0),
            ("ArrowUp", 0, 1),
            ("ArrowDown", 0, -1),
        )
    ):
        blocks.append(
            _block(
                f"{prefix}_k{idx}",
                "control_if",
                {"condition": _key(key)},
                children=[_block(f"{prefix}_m{idx}", "motion_move_xy", {"dx": dx * step, "dy": dy * step})],
            )
        )
    return blocks


def _walk(blocks):
    for block in blocks or []:
        if not isinstance(block, dict):
            continue
        yield block
        yield from _walk(block.get("children"))
        yield from _walk(block.get("elseChildren"))


def _find_block(blocks, block_id):
    return next(b for b in _walk(blocks) if b.get("id") == block_id)


def _program_from_config(config):
    return copy.deepcopy(
        {"sprites": [{"id": s["id"], "scripts": s.get("scripts", [])} for s in config["sprites"]]}
    )


def _lesson_by_num(db_session, num):
    return (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc6", lesson_num=num)
        .first()
    )


def _results(results):
    return {r["id"]: r["passed"] for r in results}


# ---------- Seed data ----------


def test_unit4_data_validates_for_publish():
    validate_unit4_data()
    for item in UNIT4_LESSONS:
        meta_errors = validate_stage_lesson_meta(
            title=item["title"],
            goal=item["goal"],
            hints=item["hints"],
            status="published",
            for_publish=True,
        )
        assert meta_errors == [], (item["lesson_code"], meta_errors)
        result = validate_stage_config(item["config"], for_publish=True)
        assert result["errors"] == [], (item["lesson_code"], result["errors"])
        assert result["warnings"] == [], (item["lesson_code"], result["warnings"])


def test_unit4_seed_content_shape_and_no_answer_leaks():
    configs = [item["config"] for item in UNIT4_LESSONS]
    assert all(cfg.get("checklist") for cfg in configs)
    assert all("project" not in cfg for cfg in configs[:5])

    l1 = configs[0]
    l1_types = {item["type"] for item in l1["checklist"]}
    assert {"has_condition", "key_continuous_move", "sprite_inside_stage"} <= l1_types
    assert "control_if_else" not in l1["palette"]

    l6 = configs[5]
    project = l6["project"]
    assert project["enabled"] is True
    assert [t["id"] for t in project["templates"]] == ["catch", "chase", "pong"]
    assert [v["name"] for v in l6["variables"]] == ["score", "lives", "winScore", "speed", "time"]
    assert project["minCustomRules"] == 2
    assert {item["type"] for item in project["checklist"]} == {
        "sprites_count",
        "project_backdrops",
        "project_game_rules",
        "project_has_game_logic",
    }

    # Mục tiêu mô tả hiện tượng/kết quả, không lộ tên khối hay cách sửa
    for item in UNIT4_LESSONS:
        goal = item["goal"].lower()
        assert "khối" not in goal
        assert "lặp mãi" not in goal
        assert "lặp đến khi" not in goal
        assert "nếu-không-thì" not in goal
        assert "so sánh" not in goal
    l6_goal = UNIT4_LESSONS[5]["goal"].lower()
    assert "mạng > 0" not in l6_goal
    assert "đặt điểm" not in l6_goal
    assert "ngẫu nhiên" not in l6_goal
    assert "mạng > 3" not in l6_goal
    for item in UNIT4_LESSONS:
        assert len(item["hints"]) == 3
        assert all(h.strip() for h in item["hints"])

    # Ba lỗi cố ý trong chương trình gỡ lỗi của bài 6
    monkey_blocks = l6["sprites"][0]["scripts"][0]["blocks"]
    assert not any(
        b["op"] == "data_set_var" and b["params"].get("variable") == "score" for b in monkey_blocks
    )
    lives_if = _find_block(monkey_blocks, "u4l6_dbg_m_lives_if")
    assert lives_if["params"]["condition"] == _compare(_var("lives"), "gt", _num(3))
    star_blocks = l6["sprites"][1]["scripts"][0]["blocks"]
    touch_if = _find_block(star_blocks, "u4l6_dbg_s_touch_if")
    assert [child["op"] for child in touch_if["children"]] == ["data_change_var"]


def test_unit4_seed_creates_six_drafts_and_is_idempotent(db_session):
    courses_before = db_session.query(models.ScratchCourse).count()
    lessons_before = db_session.query(models.ScratchLesson).count()

    report = seed_unit4(db_session)
    assert report["course_created"] is True
    assert report["created"] == [item["lesson_code"] for item in UNIT4_LESSONS]
    assert report["updated"] == []
    assert report["skipped"] == []
    assert report["total_lessons"] == 6

    course = db_session.get(models.ScratchCourse, "sc6")
    assert course is not None
    assert course.title == "Unit 4 · Trò chơi và logic"
    assert course.course_type == "stage_story"
    assert course.total_lessons == 6
    assert (course.price or 0) == 0

    lessons = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc6")
        .order_by(models.ScratchLesson.lesson_num)
        .all()
    )
    assert [l.lesson_num for l in lessons] == [1, 2, 3, 4, 5, 6]
    assert [l.title for l in lessons] == EXPECTED_TITLES
    assert [l.xp_reward for l in lessons] == EXPECTED_XP
    assert [l.lesson_code for l in lessons] == [item["lesson_code"] for item in UNIT4_LESSONS]
    assert all(l.status == "draft" for l in lessons)
    assert all(l.engine_type == "stage_story" for l in lessons)
    assert [l.grade_level for l in lessons] == EXPECTED_GRADES
    assert all(l.goal and l.content for l in lessons)
    for lesson in lessons:
        hints = json.loads(lesson.hints_json)
        assert isinstance(hints, list) and len(hints) == 3
        assert all(isinstance(h, str) and h.strip() for h in hints)
        cfg = json.loads(lesson.stage_config_json)
        assert cfg["checklist"]

    assert db_session.query(models.ScratchCourse).count() == courses_before + 1
    assert db_session.query(models.ScratchLesson).count() == lessons_before + 6

    again = seed_unit4(db_session)
    assert again["course_created"] is False
    assert again["created"] == []
    assert again["updated"] == []
    assert len(again["skipped"]) == 6
    assert again["total_lessons"] == 6
    assert db_session.query(models.ScratchCourse).count() == courses_before + 1
    assert db_session.query(models.ScratchLesson).count() == lessons_before + 6


def test_unit4_update_keeps_publish_status(db_session):
    seed_unit4(db_session)
    first = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc6", lesson_num=1)
        .first()
    )
    first.status = "published"
    first.title = "Tạm đổi"
    db_session.commit()

    report = seed_unit4(db_session, update_existing=True)
    assert report["created"] == []
    assert len(report["updated"]) == 6
    db_session.expire_all()
    first = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc6", lesson_num=1)
        .first()
    )
    assert first.status == "published"
    assert first.title == EXPECTED_TITLES[0]
    assert db_session.query(models.ScratchLesson).filter_by(course_id="sc6").count() == 6


def test_unit4_drafts_hidden_from_players_but_visible_to_staff(
    client, db_session, admin_auth, student_auth
):
    seed_unit4(db_session)
    guest_courses = client.get("/api/scratch/courses").json()
    guest_ids = {c["id"] for c in guest_courses}
    assert "sc6" not in guest_ids
    assert {"sc1", "sc2", "sc3", "sc4"} <= guest_ids
    legacy_lessons = sum(len(c["lessons"]) for c in guest_courses if c["id"] != "sc6")
    assert legacy_lessons > 0

    student_courses = client.get(
        "/api/scratch/courses", headers=student_auth["headers"]
    ).json()
    assert all(c["id"] != "sc6" for c in student_courses)
    assert client.get("/api/scratch/courses/sc6").status_code == 404
    assert client.get("/api/scratch/courses/sc6/lessons/1").status_code == 404
    submit = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc6", "lessonNum": 1, "submittedSequence": {"program": {}, "runReport": {}}},
        headers=student_auth["headers"],
    )
    assert submit.status_code == 404

    admin_headers = admin_auth["headers"]
    admin_courses = client.get("/api/scratch/courses", headers=admin_headers).json()
    stage = next(c for c in admin_courses if c["id"] == "sc6")
    assert stage["title"] == "Unit 4 · Trò chơi và logic"
    assert stage["course_type"] == "stage_story"
    assert len(stage["lessons"]) == 6
    assert [l["lesson_num"] for l in stage["lessons"]] == [1, 2, 3, 4, 5, 6]
    assert [l["status"] for l in stage["lessons"]] == ["draft"] * 6
    assert [l["xp_reward"] for l in stage["lessons"]] == EXPECTED_XP
    assert all(len(l["hints"]) == 3 for l in stage["lessons"])
    assert all(l["stage_config"] for l in stage["lessons"])
    assert [l["lesson_code"] for l in stage["lessons"]] == [
        item["lesson_code"] for item in UNIT4_LESSONS
    ]

    detail6 = client.get("/api/scratch/courses/sc6/lessons/6", headers=admin_headers)
    assert detail6.status_code == 200
    body6 = detail6.json()
    assert body6["goal"].startswith("Game bắt sao đang bị lỗi")
    assert body6["stage_config"]["project"]["enabled"] is True
    assert [t["id"] for t in body6["stage_config"]["project"]["templates"]] == [
        "catch",
        "chase",
        "pong",
    ]

    detail1 = client.get("/api/scratch/courses/sc6/lessons/1", headers=admin_headers)
    assert detail1.status_code == 200
    body1 = detail1.json()
    assert body1["goal"].startswith("Khỉ Con muốn dạo chơi")
    assert body1["stage_config"]["palette"][0] == "event_when_flag_clicked"
    assert "project" not in body1["stage_config"]


# ---------- Lesson 1–5 reference programs & reports ----------


def _l1_program():
    return {
        "sprites": [
            {
                "id": "monkey",
                "scripts": [
                    {
                        "id": "l1_script",
                        "blocks": [
                            _flag("l1_flag"),
                            _block("l1_loop", "control_forever", children=_move_key_ifs("l1_key", 8)),
                        ],
                    }
                ],
            }
        ]
    }


def _l1_report():
    moves = {
        "ArrowLeft": ((60, 0), (20, 0)),
        "ArrowRight": ((-60, 0), (-20, 0)),
        "ArrowUp": ((0, -40), (0, 0)),
        "ArrowDown": ((0, 40), (0, 0)),
    }
    holds = []
    for key, (start, end) in moves.items():
        sx, sy = start
        ex, ey = end
        holds.append(
            {
                "key": key,
                "start": 0.1,
                "end": 0.6,
                "startPositions": {"monkey": {"x": sx, "y": sy}},
                "endPositions": {"monkey": {"x": ex, "y": ey}},
                "postPositions": {"monkey": {"x": ex, "y": ey}},
                "insideStage": True,
                "samples": [
                    {
                        "t": 0.2,
                        "positions": {
                            "monkey": {"x": sx + (ex - sx) * 0.3, "y": sy + (ey - sy) * 0.3}
                        },
                    },
                    {
                        "t": 0.4,
                        "positions": {
                            "monkey": {"x": sx + (ex - sx) * 0.7, "y": sy + (ey - sy) * 0.7}
                        },
                    },
                ],
            }
        )
    return {
        "keyHolds": holds,
        "boundsViolations": [],
        "finalPositions": {"monkey": {"x": 0, "y": 0}},
    }


def _l2_program():
    return {
        "sprites": [
            {
                "id": "monkey",
                "scripts": [
                    {
                        "id": "l2_monkey",
                        "blocks": [
                            _flag("l2_m_flag"),
                            _block(
                                "l2_m_loop",
                                "control_forever",
                                children=[
                                    *_move_key_ifs("l2_m_key", 8),
                                    _block(
                                        "l2_m_rock_if",
                                        "control_if",
                                        {"condition": _touch("rock")},
                                        children=[
                                            _block("l2_m_back", "motion_goto_xy", {"x": -150, "y": -100})
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    }
                ],
            },
            {
                "id": "star",
                "scripts": [
                    {
                        "id": "l2_star",
                        "blocks": [
                            _flag("l2_s_flag"),
                            _block(
                                "l2_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "l2_s_touch_if",
                                        "control_if",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block("l2_s_sound", "sound_play", {"sound": "chime"}),
                                            _block(
                                                "l2_s_say",
                                                "looks_say_for",
                                                {"text": "Chúc mừng bé!", "seconds": 1.5},
                                            ),
                                            _block("l2_s_hide", "looks_hide"),
                                        ],
                                    )
                                ],
                            ),
                        ],
                    }
                ],
            },
            {"id": "rock", "scripts": []},
        ]
    }


def _l2_report():
    return {
        "touches": [{"a": "monkey", "b": "rock", "start": 1.0, "end": 1.4}],
        "gotoEvents": [{"spriteId": "monkey", "kind": "goto", "x": -150, "y": -100, "time": 1.5}],
    }


def _l3_program():
    return {
        "sprites": [
            {
                "id": "monkey",
                "scripts": [
                    {
                        "id": "l3_monkey",
                        "blocks": [
                            _flag("l3_m_flag"),
                            _block("l3_m_score0", "data_set_var", {"variable": "score", "value": 0}),
                            _block("l3_m_show", "data_show_var", {"variable": "score"}),
                            _block(
                                "l3_m_loop",
                                "control_forever",
                                children=_move_key_ifs("l3_m_key", 8),
                            ),
                        ],
                    }
                ],
            },
            {
                "id": "star",
                "scripts": [
                    {
                        "id": "l3_star",
                        "blocks": [
                            _flag("l3_s_flag"),
                            _block(
                                "l3_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "l3_s_touch_if",
                                        "control_if",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block(
                                                "l3_s_score_delta",
                                                "data_change_var",
                                                {"variable": "score", "delta": 1},
                                            ),
                                            _block("l3_s_sound", "sound_play", {"sound": "chime"}),
                                            _block(
                                                "l3_s_jump",
                                                "motion_goto_random",
                                                {"avoid": "monkey"},
                                            ),
                                        ],
                                    )
                                ],
                            ),
                        ],
                    }
                ],
            },
        ]
    }


def _l3_report():
    return {
        "variableStarts": {"score": 0},
        "variableFinal": {"score": 2},
        "touches": [
            {"a": "monkey", "b": "star", "start": 0.5, "end": 0.7},
            {"a": "monkey", "b": "star", "start": 1.5, "end": 1.7},
        ],
        "variableEvents": [
            {"name": "score", "kind": "set", "value": 0, "time": 0.02},
            {"name": "score", "kind": "change", "delta": 1, "value": 1, "time": 0.6},
            {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 1.6},
        ],
        "spawns": [
            {
                "spriteId": "star",
                "avoid": "monkey",
                "x": 120,
                "y": 60,
                "safe": True,
                "inBounds": True,
                "overlapsAvoid": False,
            },
            {
                "spriteId": "star",
                "avoid": "monkey",
                "x": -60,
                "y": -80,
                "safe": True,
                "inBounds": True,
                "overlapsAvoid": False,
            },
        ],
    }


def _l4_program():
    return {
        "sprites": [
            {
                "id": "monkey",
                "scripts": [
                    {
                        "id": "l4_monkey",
                        "blocks": [
                            _flag("l4_m_flag"),
                            _block("l4_m_score0", "data_set_var", {"variable": "score", "value": 0}),
                            _block("l4_m_lives3", "data_set_var", {"variable": "lives", "value": 3}),
                            _block("l4_m_show_score", "data_show_var", {"variable": "score"}),
                            _block("l4_m_show_lives", "data_show_var", {"variable": "lives"}),
                            _block(
                                "l4_m_loop",
                                "control_forever",
                                children=[
                                    *_move_key_ifs("l4_m_key", 8),
                                    _block(
                                        "l4_m_rock_if",
                                        "control_if",
                                        {"condition": _touch("rock")},
                                        children=[
                                            _block(
                                                "l4_m_life_delta",
                                                "data_change_var",
                                                {"variable": "lives", "delta": -1},
                                            ),
                                            _block(
                                                "l4_m_back",
                                                "motion_goto_xy",
                                                {"x": -150, "y": -100},
                                            ),
                                        ],
                                    ),
                                    _block(
                                        "l4_m_end_if_else",
                                        "control_if_else",
                                        {"condition": _compare(_var("score"), "eq", _num(5))},
                                        children=[
                                            _block(
                                                "l4_m_win_end",
                                                "control_end_game",
                                                {"result": "win", "text": "Thắng rồi! Bé giỏi quá!"},
                                            )
                                        ],
                                        else_children=[
                                            _block(
                                                "l4_m_lose_if",
                                                "control_if",
                                                {"condition": _compare(_var("lives"), "eq", _num(0))},
                                                children=[
                                                    _block(
                                                        "l4_m_lose_end",
                                                        "control_end_game",
                                                        {
                                                            "result": "lose",
                                                            "text": "Hết mạng rồi! Thử lại nhé!",
                                                        },
                                                    )
                                                ],
                                            )
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    }
                ],
            },
            {
                "id": "star",
                "scripts": [
                    {
                        "id": "l4_star",
                        "blocks": [
                            _flag("l4_s_flag"),
                            _block(
                                "l4_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "l4_s_touch_if",
                                        "control_if",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block(
                                                "l4_s_score_delta",
                                                "data_change_var",
                                                {"variable": "score", "delta": 1},
                                            ),
                                            _block(
                                                "l4_s_jump",
                                                "motion_goto_random",
                                                {"avoid": "monkey"},
                                            ),
                                        ],
                                    )
                                ],
                            ),
                        ],
                    }
                ],
            },
            {"id": "rock", "scripts": []},
        ]
    }


def _l4_win_report():
    score_times = [0.6, 1.2, 1.8, 2.4, 3.0]
    touches = [
        {"a": "monkey", "b": "star", "start": t - 0.1, "end": t + 0.1} for t in score_times
    ]
    touches.append({"a": "monkey", "b": "rock", "start": 3.4, "end": 3.6})
    events = [
        {"name": "score", "kind": "set", "value": 0, "time": 0.02},
        {"name": "lives", "kind": "set", "value": 3, "time": 0.03},
        *[
            {"name": "score", "kind": "change", "delta": 1, "value": i + 1, "time": t}
            for i, t in enumerate(score_times)
        ],
        {"name": "lives", "kind": "change", "delta": -1, "value": 2, "time": 3.5},
    ]
    return {
        "variableStarts": {"score": 0, "lives": 3},
        "variableFinal": {"score": 5, "lives": 2},
        "touches": touches,
        "variableEvents": events,
        "gotoEvents": [{"spriteId": "monkey", "kind": "goto", "x": -150, "y": -100, "time": 3.7}],
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "win",
                "text": "Thắng rồi! Bé giỏi quá!",
                "time": 3.9,
                "variables": {"score": 5, "lives": 2},
            }
        ],
    }


def _l4_lose_report():
    touches = [
        {"a": "monkey", "b": "star", "start": 0.5, "end": 0.7},
        {"a": "monkey", "b": "rock", "start": 1.1, "end": 1.3},
        {"a": "monkey", "b": "rock", "start": 1.7, "end": 1.9},
        {"a": "monkey", "b": "rock", "start": 2.3, "end": 2.5},
    ]
    events = [
        {"name": "score", "kind": "set", "value": 0, "time": 0.02},
        {"name": "lives", "kind": "set", "value": 3, "time": 0.03},
        {"name": "score", "kind": "change", "delta": 1, "value": 1, "time": 0.6},
        {"name": "lives", "kind": "change", "delta": -1, "value": 2, "time": 1.2},
        {"name": "lives", "kind": "change", "delta": -1, "value": 1, "time": 1.8},
        {"name": "lives", "kind": "change", "delta": -1, "value": 0, "time": 2.4},
    ]
    gotos = [
        {"spriteId": "monkey", "kind": "goto", "x": -150, "y": -100, "time": 1.4},
        {"spriteId": "monkey", "kind": "goto", "x": -150, "y": -100, "time": 2.0},
        {"spriteId": "monkey", "kind": "goto", "x": -150, "y": -100, "time": 2.6},
    ]
    return {
        "variableStarts": {"score": 0, "lives": 3},
        "variableFinal": {"score": 1, "lives": 0},
        "touches": touches,
        "variableEvents": events,
        "gotoEvents": gotos,
        "gameResult": "lose",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "lose",
                "text": "Hết mạng rồi! Thử lại nhé!",
                "time": 2.6,
                "variables": {"score": 1, "lives": 0},
            }
        ],
    }


def _l5_program():
    return {
        "sprites": [
            {
                "id": "monkey",
                "scripts": [
                    {
                        "id": "l5_monkey",
                        "blocks": [
                            _flag("l5_m_flag"),
                            _block("l5_m_score0", "data_set_var", {"variable": "score", "value": 0}),
                            _block("l5_m_show_score", "data_show_var", {"variable": "score"}),
                            _block("l5_m_show_time", "data_show_var", {"variable": "time"}),
                            _block(
                                "l5_m_until",
                                "control_repeat_until",
                                {"condition": _compare(_var("time"), "lt", _num(0.25))},
                                children=[
                                    *_move_key_ifs("l5_m_key", 8),
                                    _block("l5_m_wait", "control_wait", {"seconds": 0.1}),
                                ],
                            ),
                            _block(
                                "l5_m_end",
                                "control_end_game",
                                {"result": "win", "text": "Hết giờ rồi! Bé giỏi quá!"},
                            ),
                        ],
                    }
                ],
            },
            {
                "id": "star",
                "scripts": [
                    {
                        "id": "l5_star",
                        "blocks": [
                            _flag("l5_s_flag"),
                            _block(
                                "l5_s_speed_init",
                                "data_set_var",
                                {"variable": "speed", "value": 1.5},
                            ),
                            _block(
                                "l5_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "l5_s_fall",
                                        "motion_fall_random",
                                        {"seconds": _var("speed"), "avoid": ""},
                                    ),
                                    _block(
                                        "l5_s_touch_if",
                                        "control_if",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block(
                                                "l5_s_score_delta",
                                                "data_change_var",
                                                {"variable": "score", "delta": 1},
                                            ),
                                            _block("l5_s_sound", "sound_play", {"sound": "chime"}),
                                        ],
                                    ),
                                    _block(
                                        "l5_s_speed_if",
                                        "control_if",
                                        {"condition": _compare(_var("speed"), "gt", _num(0.3))},
                                        children=[
                                            _block(
                                                "l5_s_speed_delta",
                                                "data_change_var",
                                                {"variable": "speed", "delta": -0.1},
                                            )
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    }
                ],
            },
        ]
    }


def _l5_report():
    return {
        "variableStarts": {"score": 0, "speed": 1.5},
        "variableFinal": {"score": 3, "speed": 0.9},
        "touches": [
            {"a": "monkey", "b": "star", "start": 1.0, "end": 1.2},
            {"a": "monkey", "b": "star", "start": 2.0, "end": 2.2},
            {"a": "monkey", "b": "star", "start": 3.0, "end": 3.2},
        ],
        "variableEvents": [
            {"name": "score", "kind": "set", "value": 0, "time": 0.02},
            {"name": "speed", "kind": "set", "value": 1.5, "time": 0.03},
            {"name": "score", "kind": "change", "delta": 1, "value": 1, "time": 1.1},
            {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 2.1},
            {"name": "score", "kind": "change", "delta": 1, "value": 3, "time": 3.1},
            {"name": "speed", "kind": "change", "delta": -0.1, "value": 1.4, "time": 1.2},
        ],
        "glides": [
            {"spriteId": "star", "kind": "fall", "start": 0.2, "duration": 1.5},
            {"spriteId": "star", "kind": "fall", "start": 2.0, "duration": 1.4},
            {"spriteId": "star", "kind": "fall", "start": 4.0, "duration": 1.3},
            {"spriteId": "star", "kind": "fall", "start": 6.0, "duration": 1.2},
            {"spriteId": "star", "kind": "fall", "start": 8.0, "duration": 1.1},
            {"spriteId": "star", "kind": "fall", "start": 10.0, "duration": 1.0},
        ],
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "win",
                "text": "Hết giờ rồi! Bé giỏi quá!",
                "time": 30.1,
                "variables": {"score": 3, "time": 0},
            }
        ],
    }


# ---------- Lesson 1–5 checklist behaviour ----------


def test_unit4_lesson1_control_checklist(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 1)
    program = _l1_program()
    report = _l1_report()

    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": program, "runReport": report}
    )
    assert ok is True
    assert _results(results) == {
        "flag_event": True,
        "flag_loop": True,
        "key_conditions": True,
        "move_xy": True,
        "keys_move": True,
        "inside": True,
    }

    # Không có Lặp mãi -> không kiểm tra phím liên tục
    no_loop = copy.deepcopy(program)
    no_loop["sprites"][0]["scripts"][0]["blocks"] = [
        _flag("l1_flag"),
        *_move_key_ifs("l1_key", 8),
    ]
    ok2, _m, _h, res2 = evaluate_stage_submission(
        lesson, {"program": no_loop, "runReport": report}
    )
    assert ok2 is False
    assert _results(res2)["flag_loop"] is False
    assert _results(res2)["flag_event"] is True

    # Thiếu điều kiện phím
    no_keys = copy.deepcopy(program)
    no_keys["sprites"][0]["scripts"][0]["blocks"] = [
        _flag("l1_flag"),
        _block(
            "l1_loop",
            "control_forever",
            children=[_block("l1_move", "motion_move_xy", {"dx": 8, "dy": 0})],
        ),
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": no_keys, "runReport": report})[3]
    )["key_conditions"] is False

    # Đi ra ngoài sân khấu -> bị bắt
    out_report = {**report, "boundsViolations": [{"spriteId": "monkey", "x": 250, "y": 0, "time": 0.4}]}
    res_out = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": out_report})[3]
    )
    assert res_out["inside"] is False

    # Thiếu giữ phím xuống
    missing_down = copy.deepcopy(report)
    missing_down["keyHolds"] = [h for h in report["keyHolds"] if h["key"] != "ArrowDown"]
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": missing_down})[3]
    )["keys_move"] is False

    # Nhảy cóc một phím (không có mẫu vị trí khi giữ lâu) -> bị bắt
    teleport = copy.deepcopy(report)
    for hold in teleport["keyHolds"]:
        if hold["key"] == "ArrowUp":
            hold["samples"] = []
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": teleport})[3]
    )["keys_move"] is False

    # Giữ phím ở ngoài sân khấu -> bị bắt
    outside_hold = copy.deepcopy(report)
    outside_hold["keyHolds"][0]["insideStage"] = False
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": outside_hold})[3]
    )["keys_move"] is False


def test_unit4_lesson2_touch_checklist(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 2)
    program = _l2_program()
    report = _l2_report()

    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": program, "runReport": report}
    )
    assert ok is True
    assert _results(results) == {
        "touch_conditions": True,
        "star_hide": True,
        "star_sound": True,
        "star_say": True,
        "rock_return": True,
    }

    # Ngôi sao không ẩn -> thiếu hành động
    no_hide = copy.deepcopy(program)
    star_blocks = no_hide["sprites"][1]["scripts"][0]["blocks"]
    _find_block(star_blocks, "l2_s_touch_if")["children"] = [
        b for b in _find_block(star_blocks, "l2_s_touch_if")["children"] if b["op"] != "looks_hide"
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": no_hide, "runReport": report})[3]
    )["star_hide"] is False

    # Chỉ kiểm tra chạm ở một phía (bỏ điều kiện chạm ở Ngôi sao)
    one_sensor = copy.deepcopy(program)
    star_blocks = one_sensor["sprites"][1]["scripts"][0]["blocks"]
    touch_if = _find_block(star_blocks, "l2_s_touch_if")
    star_blocks[1:] = touch_if["children"]
    res_one = _results(
        evaluate_stage_submission(lesson, {"program": one_sensor, "runReport": report})[3]
    )
    assert res_one["touch_conditions"] is False
    assert res_one["star_hide"] is True

    # Không có điều kiện chạm Hòn đá -> không thể quay về chỗ cũ
    no_rock = copy.deepcopy(program)
    monkey_loop = _find_block(no_rock["sprites"][0]["scripts"][0]["blocks"], "l2_m_loop")
    monkey_loop["children"] = [
        child for child in monkey_loop["children"] if child["id"] != "l2_m_rock_if"
    ]
    res_no_rock = _results(
        evaluate_stage_submission(lesson, {"program": no_rock, "runReport": report})[3]
    )
    assert res_no_rock["touch_conditions"] is False
    assert res_no_rock["rock_return"] is False

    # Chạm đá nhưng không quay về vị trí cũ
    no_goto = {**report, "gotoEvents": []}
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": no_goto})[3]
    )["rock_return"] is False

    # Về chỗ cũ quá muộn (ngoài khung thời gian sau khi chạm)
    late_goto = {
        **report,
        "gotoEvents": [{"spriteId": "monkey", "kind": "goto", "x": -150, "y": -100, "time": 6.0}],
    }
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": late_goto})[3]
    )["rock_return"] is False


def test_unit4_lesson3_score_and_spawn_checklist(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 3)
    program = _l3_program()
    report = _l3_report()

    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": program, "runReport": report}
    )
    assert ok is True
    assert _results(results) == {
        "reset_score": True,
        "score_once": True,
        "score_sync": True,
        "spawn_safe": True,
        "show_score": True,
    }

    # Thiếu đặt điểm về 0 đầu ván -> bị bắt (kể cả khi báo cáo có sự kiện set)
    no_reset = copy.deepcopy(program)
    monkey_blocks = no_reset["sprites"][0]["scripts"][0]["blocks"]
    no_reset["sprites"][0]["scripts"][0]["blocks"] = [
        b for b in monkey_blocks if b["id"] != "l3_m_score0"
    ]
    ok2, _m, _h, res2 = evaluate_stage_submission(
        lesson, {"program": no_reset, "runReport": report}
    )
    assert ok2 is False
    assert _results(res2)["reset_score"] is False

    # Chồng nhau -> cộng 2 lần trong cùng một lần chạm -> bị bắt
    overlap = copy.deepcopy(report)
    overlap["variableEvents"].insert(
        2, {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 0.66}
    )
    overlap["variableFinal"] = {"score": 3}
    res_overlap = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": overlap})[3]
    )
    assert res_overlap["score_once"] is False
    assert res_overlap["score_sync"] is False

    # Sao xuất hiện đè lên Khỉ Con -> không an toàn
    bad_spawn = copy.deepcopy(report)
    bad_spawn["spawns"][0] = {
        "spriteId": "star",
        "avoid": "monkey",
        "x": -150,
        "y": -100,
        "safe": False,
        "inBounds": True,
        "overlapsAvoid": True,
    }
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": bad_spawn})[3]
    )["spawn_safe"] is False

    # Sao chỉ xuất hiện ở đúng một chỗ -> không ngẫu nhiên
    same_spawn = copy.deepcopy(report)
    same_spawn["spawns"][1]["x"] = same_spawn["spawns"][0]["x"]
    same_spawn["spawns"][1]["y"] = same_spawn["spawns"][0]["y"]
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": same_spawn})[3]
    )["spawn_safe"] is False

    # Khối ngẫu nhiên không tránh Khỉ Con
    no_avoid = copy.deepcopy(program)
    _find_block(no_avoid["sprites"][1]["scripts"][0]["blocks"], "l3_s_jump")["params"]["avoid"] = ""
    assert _results(
        evaluate_stage_submission(lesson, {"program": no_avoid, "runReport": report})[3]
    )["spawn_safe"] is False

    # Không bật hiện biến Điểm
    no_show = copy.deepcopy(program)
    no_show["sprites"][0]["scripts"][0]["blocks"] = [
        b for b in no_show["sprites"][0]["scripts"][0]["blocks"] if b["id"] != "l3_m_show"
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": no_show, "runReport": report})[3]
    )["show_score"] is False

    # Điểm cuối không khớp số lần chạm
    mismatch = {**report, "variableFinal": {"score": 5}}
    res_mismatch = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": mismatch})[3]
    )
    assert res_mismatch["score_sync"] is False
    assert res_mismatch["score_once"] is True


def test_unit4_lesson4_lives_and_endings_checklist(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 4)
    program = _l4_program()
    expected_ids = {
        "reset_score",
        "reset_lives",
        "score_once",
        "lives_once",
        "rock_return",
        "win_compare",
        "lose_compare",
        "if_else_compare",
        "end_rules",
        "end_screen",
    }

    # Kết thúc thắng
    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": program, "runReport": _l4_win_report()}
    )
    assert ok is True
    assert _results(results) == {i: True for i in expected_ids}

    # Kết thúc thua (hết mạng) cũng đạt đủ
    ok_lose, _msg, _hint, results_lose = evaluate_stage_submission(
        lesson, {"program": program, "runReport": _l4_lose_report()}
    )
    assert ok_lose is True
    assert _results(results_lose) == {i: True for i in expected_ids}

    # Thiếu đặt lại Điểm = 0 -> bị bắt
    no_reset = copy.deepcopy(program)
    no_reset["sprites"][0]["scripts"][0]["blocks"] = [
        b for b in no_reset["sprites"][0]["scripts"][0]["blocks"] if b["id"] != "l4_m_score0"
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": no_reset, "runReport": _l4_win_report()})[3]
    )["reset_score"] is False

    # Không có khối Nếu-không-thì -> bị bắt
    no_if_else = copy.deepcopy(program)
    monkey_blocks = no_if_else["sprites"][0]["scripts"][0]["blocks"]
    if_else = _find_block(monkey_blocks, "l4_m_end_if_else")
    if_else["op"] = "control_if"
    if_else["params"] = {"condition": if_else["params"]["condition"]}
    if_else["children"] = [
        *if_else["children"],
        *if_else.pop("elseChildren"),
    ]
    res_no_if_else = _results(
        evaluate_stage_submission(lesson, {"program": no_if_else, "runReport": _l4_win_report()})[3]
    )
    assert res_no_if_else["if_else_compare"] is False
    assert res_no_if_else["end_rules"] is True

    # Chỉ có một kết thúc (chỉ thắng) -> thiếu kết thúc thua
    only_win = copy.deepcopy(program)
    monkey_blocks = only_win["sprites"][0]["scripts"][0]["blocks"]
    if_else = _find_block(monkey_blocks, "l4_m_end_if_else")
    if_else["elseChildren"] = []
    res_only_win = _results(
        evaluate_stage_submission(lesson, {"program": only_win, "runReport": _l4_win_report()})[3]
    )
    assert res_only_win["end_rules"] is False
    assert res_only_win["lose_compare"] is False

    # Sai ngưỡng thắng (Điểm > 5 thay vì Điểm = 5)
    wrong_op = copy.deepcopy(program)
    _find_block(wrong_op["sprites"][0]["scripts"][0]["blocks"], "l4_m_end_if_else")["params"][
        "condition"
    ] = _compare(_var("score"), "gt", _num(5))
    assert _results(
        evaluate_stage_submission(lesson, {"program": wrong_op, "runReport": _l4_win_report()})[3]
    )["win_compare"] is False

    # Báo cáo thắng nhưng điểm chưa đủ 5, hoặc thua nhưng còn mạng -> không tính
    wrong_win = _l4_win_report()
    wrong_win["gameEnds"][0]["variables"] = {"score": 3, "lives": 2}
    res_wrong_win = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": wrong_win})[3]
    )
    assert res_wrong_win["end_rules"] is False
    assert res_wrong_win["end_screen"] is True

    wrong_lose = _l4_lose_report()
    wrong_lose["gameEnds"][0]["variables"] = {"score": 1, "lives": 2}
    res_wrong_lose = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": wrong_lose})[3]
    )
    assert res_wrong_lose["end_rules"] is False

    # Chưa khóa điều khiển -> không tính kết thúc
    unlocked = {**_l4_win_report(), "controlsLocked": False}
    res_unlocked = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": unlocked})[3]
    )
    assert res_unlocked["end_rules"] is False
    assert res_unlocked["end_screen"] is False

    # Chạm đá trừ 2 mạng trong cùng lần chạm -> bị bắt
    double_life = _l4_win_report()
    double_life["variableEvents"] = [
        *double_life["variableEvents"],
        {"name": "lives", "kind": "change", "delta": -1, "value": 1, "time": 3.52},
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": double_life})[3]
    )["lives_once"] is False


def test_unit4_lesson5_clock_and_speed_checklist(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 5)
    program = _l5_program()
    report = _l5_report()

    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": program, "runReport": report}
    )
    assert ok is True
    assert _results(results) == {
        "reset_score": True,
        "score_once": True,
        "score_sync": True,
        "speed_up": True,
        "clock": True,
        "end_screen": True,
    }

    # Không đặt lại Điểm = 0 -> bị bắt
    no_reset = copy.deepcopy(program)
    no_reset["sprites"][0]["scripts"][0]["blocks"] = [
        b for b in no_reset["sprites"][0]["scripts"][0]["blocks"] if b["id"] != "l5_m_score0"
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": no_reset, "runReport": report})[3]
    )["reset_score"] is False

    # Sao rơi đều nhau -> không nhanh dần
    same_speed = copy.deepcopy(report)
    same_speed["glides"] = [
        {"spriteId": "star", "kind": "fall", "start": i * 1.5, "duration": 1.2} for i in range(6)
    ]
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": same_speed})[3]
    )["speed_up"] is False

    # Khối rơi không dùng biến tốc độ -> bị bắt
    fixed_seconds = copy.deepcopy(program)
    _find_block(fixed_seconds["sprites"][1]["scripts"][0]["blocks"], "l5_s_fall")["params"][
        "seconds"
    ] = 1.5
    assert _results(
        evaluate_stage_submission(lesson, {"program": fixed_seconds, "runReport": report})[3]
    )["speed_up"] is False

    # Hết giờ quá sớm / quá muộn -> đồng hồ không đúng
    early = copy.deepcopy(report)
    early["gameEnds"][0]["time"] = 10.0
    early["gameEnds"][0]["variables"] = {"score": 3, "time": 20}
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": early})[3]
    )["clock"] is False

    late = copy.deepcopy(report)
    late["gameEnds"][0]["time"] = 40.0
    late["gameEnds"][0]["variables"] = {"score": 3, "time": 0}
    assert _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": late})[3]
    )["clock"] is False

    # Chưa khóa điều khiển khi hết giờ
    unlocked = {**report, "controlsLocked": False}
    res_unlocked = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": unlocked})[3]
    )
    assert res_unlocked["clock"] is False
    assert res_unlocked["end_screen"] is False

    # Vòng lặp kết thúc không dựa vào đồng hồ -> bị bắt
    wrong_loop = copy.deepcopy(program)
    _find_block(wrong_loop["sprites"][0]["scripts"][0]["blocks"], "l5_m_until")["params"][
        "condition"
    ] = _compare(_var("score"), "lt", _num(1))
    assert _results(
        evaluate_stage_submission(lesson, {"program": wrong_loop, "runReport": report})[3]
    )["clock"] is False

    # Điểm cuối lệch số sao bắt được
    mismatch = {**report, "variableFinal": {"score": 5, "speed": 0.9}}
    res_mismatch = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": mismatch})[3]
    )
    assert res_mismatch["score_sync"] is False
    assert res_mismatch["score_once"] is True

    # Chồng nhau -> cộng 2 điểm trong một lần chạm
    overlap = copy.deepcopy(report)
    overlap["variableEvents"].insert(
        4, {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 1.15}
    )
    res_overlap = _results(
        evaluate_stage_submission(lesson, {"program": program, "runReport": overlap})[3]
    )
    assert res_overlap["score_once"] is False
    assert res_overlap["score_sync"] is False


# ---------- Lesson 6: debug + project ----------


def _fixed_debug_program(config):
    program = _program_from_config(config)
    monkey = next(s for s in program["sprites"] if s["id"] == "monkey")
    blocks = monkey["scripts"][0]["blocks"]
    blocks.insert(1, {"id": "fix_score_reset", "op": "data_set_var", "params": {"variable": "score", "value": 0}})
    _find_block(blocks, "u4l6_dbg_m_lives_if")["params"]["condition"] = _compare(
        _var("lives"), "gt", _num(0)
    )
    star = next(s for s in program["sprites"] if s["id"] == "star")
    _find_block(star["scripts"][0]["blocks"], "u4l6_dbg_s_touch_if")["children"].append(
        {"id": "fix_jump_away", "op": "motion_goto_random", "params": {"avoid": "monkey"}}
    )
    return program


def _broken_debug_report():
    return {
        "variableStarts": {"score": 0, "lives": 3},
        "variableFinal": {"score": 5, "lives": 3},
        "touches": [
            {"a": "monkey", "b": "star", "start": 0.5, "end": 2.0},
            {"a": "monkey", "b": "rock", "start": 2.5, "end": 2.9},
        ],
        "variableEvents": [
            {"name": "lives", "kind": "set", "value": 3, "time": 0.02},
            {"name": "score", "kind": "change", "delta": 1, "value": 1, "time": 0.6},
            {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 0.7},
            {"name": "score", "kind": "change", "delta": 1, "value": 3, "time": 0.8},
            {"name": "score", "kind": "change", "delta": 1, "value": 4, "time": 0.9},
            {"name": "score", "kind": "change", "delta": 1, "value": 5, "time": 1.0},
        ],
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "win",
                "text": "Thắng rồi! Bé giỏi quá!",
                "time": 1.1,
                "variables": {"score": 5, "lives": 3},
            }
        ],
    }


def _fixed_win_report():
    star_times = [0.6, 1.1, 1.6, 2.1, 2.6]
    rock_times = [3.0, 3.5]
    touches = [
        {"a": "monkey", "b": "star", "start": t - 0.1, "end": t + 0.1} for t in star_times
    ] + [
        {"a": "monkey", "b": "rock", "start": t - 0.1, "end": t + 0.1} for t in rock_times
    ]
    events = [
        {"name": "score", "kind": "set", "value": 0, "time": 0.02},
        {"name": "lives", "kind": "set", "value": 3, "time": 0.03},
    ]
    events += [
        {"name": "score", "kind": "change", "delta": 1, "value": i + 1, "time": t}
        for i, t in enumerate(star_times)
    ]
    events += [
        {"name": "lives", "kind": "change", "delta": -1, "value": 2 - i, "time": t}
        for i, t in enumerate(rock_times)
    ]
    return {
        "variableStarts": {"score": 0, "lives": 3},
        "variableFinal": {"score": 5, "lives": 1},
        "touches": touches,
        "variableEvents": events,
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "win",
                "text": "Thắng rồi! Bé giỏi quá!",
                "time": 3.8,
                "variables": {"score": 5, "lives": 1},
            }
        ],
    }


def _fixed_lose_report():
    star_times = [0.6, 1.1]
    rock_times = [1.6, 2.1, 2.6]
    touches = [
        {"a": "monkey", "b": "star", "start": t - 0.1, "end": t + 0.1} for t in star_times
    ] + [
        {"a": "monkey", "b": "rock", "start": t - 0.1, "end": t + 0.1} for t in rock_times
    ]
    events = [
        {"name": "score", "kind": "set", "value": 0, "time": 0.02},
        {"name": "lives", "kind": "set", "value": 3, "time": 0.03},
    ]
    events += [
        {"name": "score", "kind": "change", "delta": 1, "value": i + 1, "time": t}
        for i, t in enumerate(star_times)
    ]
    events += [
        {"name": "lives", "kind": "change", "delta": -1, "value": 2 - i, "time": t}
        for i, t in enumerate(rock_times)
    ]
    return {
        "variableStarts": {"score": 0, "lives": 3},
        "variableFinal": {"score": 2, "lives": 0},
        "touches": touches,
        "variableEvents": events,
        "gameResult": "lose",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "lose",
                "text": "Hết mạng rồi! Thử lại nhé!",
                "time": 2.8,
                "variables": {"score": 2, "lives": 0},
            }
        ],
    }


def _project_report():
    return {
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [
            {"result": "win", "text": "Thắng rồi! Bé giỏi quá!", "time": 6.0, "variables": {"score": 5, "lives": 2}}
        ],
    }


def _project_program(config, template_id="catch", rules=None, name="Săn sao nhà bé"):
    template = next(t for t in config["project"]["templates"] if t["id"] == template_id)
    program = copy.deepcopy(template["initialProgram"])
    meta = program.setdefault("meta", {})
    meta["name"] = name
    meta["templateId"] = template_id
    if rules is not None:
        meta["rules"] = dict(rules)
    return program


def test_unit4_lesson6_debug_broken_original_fails_fixed_passes(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 6)
    config = json.loads(lesson.stage_config_json)
    checklist = config["checklist"]

    # Chương trình gốc (còn lỗi) phải trượt đúng 3 lỗi: reset điểm, cộng điểm khi chồng nhau, trừ mạng
    broken_program = _program_from_config(config)
    broken_results = _results(
        evaluate_checklist(checklist, config, broken_program, _broken_debug_report())
    )
    assert broken_results == {
        "debug_reset_score": False,
        "debug_score_once": False,
        "debug_lives_once": False,
        "debug_end_rules": True,
        "debug_end_screen": True,
    }

    # Chương trình đã sửa (thêm Đặt Điểm = 0, đổi Mạng > 0, thêm dịch chuyển ngẫu nhiên tránh Khỉ)
    fixed_program = _fixed_debug_program(config)
    fixed_win = _results(evaluate_checklist(checklist, config, fixed_program, _fixed_win_report()))
    assert fixed_win == {item["id"]: True for item in checklist}

    fixed_lose = _results(evaluate_checklist(checklist, config, fixed_program, _fixed_lose_report()))
    assert fixed_lose == {item["id"]: True for item in checklist}

    # Sửa xong nhưng kết thúc thắng khi mới 4 điểm -> mục quy tắc kết thúc bắt được
    wrong_end = _fixed_win_report()
    wrong_end["gameEnds"][0]["variables"] = {"score": 4, "lives": 1}
    res_wrong_end = _results(evaluate_checklist(checklist, config, fixed_program, wrong_end))
    assert res_wrong_end["debug_end_rules"] is False
    assert res_wrong_end["debug_end_screen"] is True

    # Có khối đặt điểm nhưng khi chạy lại sự kiện đầu tiên là cộng điểm (không reset) -> bị bắt
    runtime_stale = _fixed_win_report()
    runtime_stale["variableEvents"] = [
        e
        for e in runtime_stale["variableEvents"]
        if not (e["name"] == "score" and e["kind"] == "set")
    ]
    runtime_stale["variableEvents"] = [
        {"name": "score", "kind": "change", "delta": 1, "value": 4, "time": 0.2},
        *runtime_stale["variableEvents"],
    ]
    res_runtime_stale = _results(
        evaluate_checklist(checklist, config, fixed_program, runtime_stale)
    )
    assert res_runtime_stale["debug_reset_score"] is False


def test_unit4_lesson6_project_rules_and_full_submission(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 6)
    config = json.loads(lesson.stage_config_json)
    project_cfg = config["project"]
    project_checklist = project_cfg["checklist"]
    debug_program = _fixed_debug_program(config)
    debug_report = _fixed_win_report()
    project_report = _project_report()

    def project_results(program, report=None):
        return _results(
            evaluate_checklist(
                project_checklist,
                config,
                program,
                project_report if report is None else report,
            )
        )

    # Mặc định toàn bộ (chưa chỉnh quy tắc) -> trượt
    default_program = _project_program(config)
    assert project_results(default_program) == {
        "project_sprites": True,
        "project_backdrops": True,
        "project_name_rules": False,
        "project_logic": True,
    }

    # Chỉnh 1 quy tắc -> vẫn chưa đủ 2
    one_custom = _project_program(
        config, rules={"speed": 1.0, "winScore": 5, "lives": 3, "time": 30}
    )
    assert project_results(one_custom)["project_name_rules"] is False

    # Chỉnh 2 quy tắc hợp lệ -> đạt
    two_custom = _project_program(
        config, rules={"speed": 1.0, "winScore": 7, "lives": 3, "time": 30}
    )
    assert project_results(two_custom) == {
        "project_sprites": True,
        "project_backdrops": True,
        "project_name_rules": True,
        "project_logic": True,
    }

    # Quy tắc vượt ngưỡng cho phép -> trượt
    out_of_range = _project_program(
        config, rules={"speed": 0.2, "winScore": 7, "lives": 3, "time": 30}
    )
    assert project_results(out_of_range)["project_name_rules"] is False

    # Thiếu tên game / mẫu không tồn tại -> trượt
    assert project_results(_project_program(config, rules={"speed": 1.0, "winScore": 7, "lives": 3, "time": 30}, name="   "))[
        "project_name_rules"
    ] is False
    unknown_template = _project_program(
        config, rules={"speed": 1.0, "winScore": 7, "lives": 3, "time": 30}
    )
    unknown_template["meta"]["templateId"] = "racing"
    assert project_results(unknown_template)["project_name_rules"] is False

    # Mẫu khác (chase) cũng chạy được
    chase_custom = _project_program(
        config, template_id="chase", rules={"speed": 1.0, "winScore": 7, "lives": 3, "time": 30}
    )
    assert project_results(chase_custom)["project_name_rules"] is True
    assert project_results(chase_custom)["project_logic"] is True

    # Chưa chạy tới thắng/thua -> mục logic game trượt
    assert project_results(two_custom, report={})["project_logic"] is False

    # Nộp đủ 2 phần, debug đã sửa + dự án chỉnh 2 quy tắc -> đạt toàn bộ
    ok, msg, hint, results = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": debug_program, "runReport": debug_report},
            "project": {"program": two_custom, "runReport": project_report},
        },
    )
    assert ok is True, (msg, results)
    assert hint is None
    assert len(results) == 9
    assert all(r["passed"] for r in results)
    assert "dự án" in msg

    # Dự án để mặc định -> thất bại dù debug đã sửa
    ok_default, _msg, _hint, results_default = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": debug_program, "runReport": debug_report},
            "project": {"program": default_program, "runReport": project_report},
        },
    )
    assert ok_default is False
    res_default_map = _results(results_default)
    assert res_default_map["debug_reset_score"] is True
    assert res_default_map["project_name_rules"] is False

    # Chưa sửa debug -> thất bại dù dự án đạt
    ok_broken_debug, _msg, _hint, results_broken = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": _program_from_config(config), "runReport": _broken_debug_report()},
            "project": {"program": two_custom, "runReport": project_report},
        },
    )
    assert ok_broken_debug is False
    assert _results(results_broken)["debug_score_once"] is False
    assert _results(results_broken)["project_name_rules"] is True

    # Thiếu phần dự án / dự án trống -> không thể hoàn thành bài
    ok_missing, msg_missing, _hint, results_missing = evaluate_stage_submission(
        lesson, {"debug": {"program": debug_program, "runReport": debug_report}}
    )
    assert ok_missing is False
    assert results_missing == []
    assert "dự án" in msg_missing and "gỡ lỗi" in msg_missing

    ok_empty, _msg, _hint, results_empty = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": debug_program, "runReport": debug_report},
            "project": {"program": {"sprites": []}, "runReport": {}},
        },
    )
    assert ok_empty is False
    assert _results(results_empty)["project_sprites"] is False
    assert _results(results_empty)["project_backdrops"] is False
    assert _results(results_empty)["project_name_rules"] is False
    assert _results(results_empty)["project_logic"] is False

    # Khối ngoài bảng khối của bài / dự án dùng khối ngoài bảng dự án
    outside_debug = copy.deepcopy(debug_program)
    outside_debug["sprites"][0]["scripts"][0]["blocks"].append(
        _block("bad_debug_op", "looks_change_size", {"delta": 10})
    )
    ok_outside, msg_outside, _hint, results_outside = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": outside_debug, "runReport": debug_report},
            "project": {"program": two_custom, "runReport": project_report},
        },
    )
    assert ok_outside is False
    assert results_outside == []
    assert "bảng khối" in msg_outside

    outside_project = copy.deepcopy(two_custom)
    outside_project["sprites"][0]["scripts"][0]["blocks"].append(
        _block("bad_project_op", "motion_turn_right", {"degrees": 15})
    )
    ok_outside_project, msg_outside_project, _hint, results_outside_project = (
        evaluate_stage_submission(
            lesson,
            {
                "debug": {"program": debug_program, "runReport": debug_report},
                "project": {"program": outside_project, "runReport": project_report},
            },
        )
    )
    assert ok_outside_project is False
    assert results_outside_project == []
    assert "Dự án" in msg_outside_project


def test_unit4_lesson1_key_conditions_require_distinct_directions(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 1)
    config = json.loads(lesson.stage_config_json)
    checklist = config["checklist"]
    report = _l1_report()

    same_key = copy.deepcopy(_l1_program())
    loop = _find_block(same_key["sprites"][0]["scripts"][0]["blocks"], "l1_loop")
    loop["children"] = [
        _block(
            f"same_key_{i}",
            "control_if",
            {"condition": _key("ArrowUp")},
            children=[_block(f"same_move_{i}", "motion_move_xy", {"dx": 0, "dy": 8})],
        )
        for i in range(4)
    ]
    results = evaluate_checklist(config["checklist"], config, same_key, report)
    by_id = {r["id"]: r for r in results}
    assert by_id["key_conditions"]["passed"] is False
    assert "thiếu" in by_id["key_conditions"]["detail"]
    assert "Mũi tên trái" in by_id["key_conditions"]["detail"]
    assert "Mũi tên phải" in by_id["key_conditions"]["detail"]
    assert by_id["keys_move"]["passed"] is False

    # Đủ 4 hướng nhưng khác thứ tự vẫn đạt
    distinct = copy.deepcopy(_l1_program())
    loop = _find_block(distinct["sprites"][0]["scripts"][0]["blocks"], "l1_loop")
    loop["children"] = list(reversed(loop["children"]))
    ok_results = _results(evaluate_checklist(checklist, config, distinct, report))
    assert ok_results["key_conditions"] is True
    assert ok_results["keys_move"] is True


def test_unit4_seed_markers_and_speed_floor(db_session):
    configs = [item["config"] for item in UNIT4_LESSONS]
    l1, l2, l3, l4, l5, l6 = configs
    assert l1["stage"].get("showStartMarker") is not True
    assert l2["stage"].get("showStartMarker") is True
    assert l3["stage"].get("showStartMarker") is not True
    assert l4["stage"].get("showStartMarker") is True
    speed = next(v for v in l5["variables"] if v["name"] == "speed")
    assert speed.get("min") == 0.5
    assert l5["stage"].get("showStartMarker") is not True
    assert l6.get("stage", {}).get("showStartMarker") is not True

    bad_var = copy.deepcopy(l5)
    bad_var["variables"][0]["min"] = 5
    bad_var["variables"][0]["max"] = 1
    errs = validate_stage_config(bad_var)["errors"]
    assert any("min" in e["field"] for e in errs)
    bad_stage = copy.deepcopy(l2)
    bad_stage["stage"]["showStartMarker"] = "yes"
    assert any("showStartMarker" in e["field"] for e in validate_stage_config(bad_stage)["errors"])


def test_unit4_lesson3_static_condition_dependency(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 3)
    program = _l3_program()
    report = _l3_report()
    assert all(
        r["passed"]
        for r in evaluate_checklist(
            json.loads(lesson.stage_config_json)["checklist"],
            json.loads(lesson.stage_config_json),
            program,
            report,
        )
    )
    # Bỏ điều kiện chạm Ngôi sao nhưng giữ báo cáo cũ -> mục chạm sao phải mất
    no_touch = copy.deepcopy(program)
    star_blocks = no_touch["sprites"][1]["scripts"][0]["blocks"]
    touch_if = _find_block(star_blocks, "l3_s_touch_if")
    star_blocks[1:] = touch_if["children"]
    res = _results(
        evaluate_checklist(
            json.loads(lesson.stage_config_json)["checklist"],
            json.loads(lesson.stage_config_json),
            no_touch,
            report,
        )
    )
    assert res["score_once"] is False
    assert res["score_sync"] is False
    assert res["reset_score"] is True
    assert res["spawn_safe"] is True


def test_unit4_lesson6_multi_run_reports_submission(db_session):
    seed_unit4(db_session)
    lesson = _lesson_by_num(db_session, 6)
    config = json.loads(lesson.stage_config_json)
    project_cfg = config["project"]
    debug_program = _fixed_debug_program(config)
    debug_report = _fixed_win_report()
    project_program = _project_program(
        config, rules={"speed": 1.0, "winScore": 7, "lives": 3, "time": 30}
    )
    project_report = _project_report()

    # Báo cáo lưu trữ rút gọn (chỉ còn dữ kiện cần cho checklist) vẫn phải chấm đạt
    omitted = {
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [
            {
                "result": "win",
                "text": "Thắng rồi! Bé giỏi quá!",
                "time": 3.8,
                "variables": {"score": 5, "lives": 1},
            }
        ],
        "touches": debug_report["touches"],
        "variableEvents": debug_report["variableEvents"],
        "variableStarts": debug_report["variableStarts"],
        "variableFinal": debug_report["variableFinal"],
        "dialogue": [],
    }
    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": debug_program, "runReports": [omitted], "runReport": omitted},
            "project": {"program": project_program, "runReports": [project_report]},
        },
    )
    assert ok is True, results
    assert all(r["passed"] for r in results)

    # Chỉ có runReports (không có runReport) vẫn chấm được
    ok2, _msg2, _hint2, results2 = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": debug_program, "runReports": [debug_report]},
            "project": {"program": project_program, "runReports": [project_report]},
        },
    )
    assert ok2 is True
    assert all(r["passed"] for r in results2)

    # Một mục đạt nhờ báo cáo trước, mục khác nhờ báo cáo sau -> vẫn đạt
    only_win = {
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [debug_report["gameEnds"][0]],
        "touches": debug_report["touches"],
        "variableEvents": debug_report["variableEvents"],
        "variableStarts": debug_report["variableStarts"],
        "variableFinal": debug_report["variableFinal"],
    }
    only_reset = copy.deepcopy(only_win)
    only_reset["gameEnds"][0]["variables"] = {"score": 2, "lives": 1}
    only_reset["gameEnds"][0]["text"] = "Khác"
    ok3, _m3, _h3, results3 = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": debug_program, "runReports": [only_reset, only_win]},
            "project": {"program": project_program, "runReports": [project_report]},
        },
    )
    assert ok3 is True, results3
