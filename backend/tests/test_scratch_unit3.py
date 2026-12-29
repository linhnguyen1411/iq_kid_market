import copy
import json

from app import models
from app.seed_unit3 import UNIT3_LESSONS, seed_unit3, validate_unit3_data
from app.stage_evaluator import evaluate_stage_submission
from app.stage_schema import validate_stage_config


EXPECTED_TITLES = [
    "Bấm vào Khỉ Con",
    "Hai bạn hội thoại",
    "Khỉ gọi, Mèo trả lời",
    "Chuyển cảnh",
    "Kể chuyện bằng phím cách",
    "Bắt bọ truyện rối & Truyện 3 cảnh của bé",
]
EXPECTED_XP = [120, 150, 180, 180, 200, 250]


def _seed(db_session):
    return seed_unit3(db_session)


def test_unit3_data_validates_for_publish():
    validate_unit3_data()
    for item in UNIT3_LESSONS:
        result = validate_stage_config(item["config"], for_publish=True)
        assert result["errors"] == [], (item["lesson_code"], result["errors"])
        if item["lesson_code"] == "sc5_u3_l6":
            # Chủ ý: mẫu gỡ lỗi phát tin "Sang cảnh 3" nhưng Mèo nghe "Chuyển cảnh"
            assert len(result["warnings"]) == 1
            assert "Sang cảnh 3" in result["warnings"][0]["message"]
        else:
            assert result["warnings"] == [], (item["lesson_code"], result["warnings"])


def test_unit3_seed_creates_six_drafts_and_is_idempotent(db_session):
    courses_before = db_session.query(models.ScratchCourse).count()
    lessons_before = db_session.query(models.ScratchLesson).count()

    report = _seed(db_session)
    assert report["course_created"] is True
    assert report["created"] == [item["lesson_code"] for item in UNIT3_LESSONS]
    assert report["updated"] == []
    assert report["skipped"] == []
    assert report["total_lessons"] == 6

    course = db_session.get(models.ScratchCourse, "sc5")
    assert course is not None
    assert course.title == "Unit 3 · Kể chuyện và sự kiện"
    assert course.course_type == "stage_story"
    assert course.total_lessons == 6
    assert (course.price or 0) == 0

    lessons = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc5")
        .order_by(models.ScratchLesson.lesson_num)
        .all()
    )
    assert [l.lesson_num for l in lessons] == [1, 2, 3, 4, 5, 6]
    assert [l.title for l in lessons] == EXPECTED_TITLES
    assert [l.xp_reward for l in lessons] == EXPECTED_XP
    assert [l.lesson_code for l in lessons] == [item["lesson_code"] for item in UNIT3_LESSONS]
    assert all(l.status == "draft" for l in lessons)
    assert all(l.engine_type == "stage_story" for l in lessons)
    assert all(l.grade_level == 2 for l in lessons)
    assert all(l.goal for l in lessons)
    for lesson in lessons:
        hints = json.loads(lesson.hints_json)
        assert isinstance(hints, list) and len(hints) == 3
        assert all(isinstance(h, str) and h.strip() for h in hints)
        cfg = json.loads(lesson.stage_config_json)
        assert cfg["checklist"]

    # Gỡ lỗi của bài 6: mục tiêu không được lộ đáp án
    l6_goal = lessons[5].goal.lower()
    assert "chờ" not in l6_goal
    assert "sang cảnh 3" not in l6_goal
    assert "chuyển cảnh" not in l6_goal
    assert "không gian" not in l6_goal

    assert db_session.query(models.ScratchCourse).count() == courses_before + 1
    assert db_session.query(models.ScratchLesson).count() == lessons_before + 6

    # Chạy lại không tạo bản trùng
    again = _seed(db_session)
    assert again["course_created"] is False
    assert again["created"] == []
    assert again["updated"] == []
    assert len(again["skipped"]) == 6
    assert again["total_lessons"] == 6
    assert db_session.query(models.ScratchCourse).count() == courses_before + 1
    assert db_session.query(models.ScratchLesson).count() == lessons_before + 6


def test_unit3_update_keeps_publish_status(db_session):
    _seed(db_session)
    first = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc5", lesson_num=1)
        .first()
    )
    first.status = "published"
    first.title = "Tạm đổi"
    db_session.commit()

    report = seed_unit3(db_session, update_existing=True)
    assert report["created"] == []
    assert len(report["updated"]) == 6
    db_session.expire_all()
    first = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc5", lesson_num=1)
        .first()
    )
    assert first.status == "published"
    assert first.title == EXPECTED_TITLES[0]
    assert db_session.query(models.ScratchLesson).filter_by(course_id="sc5").count() == 6


def test_unit3_drafts_hidden_from_players_but_visible_to_staff(
    client, db_session, admin_auth, student_auth
):
    _seed(db_session)
    guest_courses = client.get("/api/scratch/courses").json()
    guest_ids = {c["id"] for c in guest_courses}
    assert "sc5" not in guest_ids
    assert {"sc1", "sc2", "sc3", "sc4"} <= guest_ids
    # Các khóa cũ vẫn nguyên số bài như trước khi nạp Unit 3
    legacy_lessons = sum(len(c["lessons"]) for c in guest_courses if c["id"] != "sc5")
    assert legacy_lessons > 0

    student_courses = client.get(
        "/api/scratch/courses", headers=student_auth["headers"]
    ).json()
    assert all(c["id"] != "sc5" for c in student_courses)
    assert client.get("/api/scratch/courses/sc5").status_code == 404
    assert client.get("/api/scratch/courses/sc5/lessons/1").status_code == 404
    submit = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc5", "lessonNum": 1, "submittedSequence": {"program": {}, "runReport": {}}},
        headers=student_auth["headers"],
    )
    assert submit.status_code == 404

    admin_headers = admin_auth["headers"]
    admin_courses = client.get("/api/scratch/courses", headers=admin_headers).json()
    stage = next(c for c in admin_courses if c["id"] == "sc5")
    assert stage["title"] == "Unit 3 · Kể chuyện và sự kiện"
    assert stage["course_type"] == "stage_story"
    assert len(stage["lessons"]) == 6
    assert [l["lesson_num"] for l in stage["lessons"]] == [1, 2, 3, 4, 5, 6]
    assert [l["status"] for l in stage["lessons"]] == ["draft"] * 6
    assert [l["xp_reward"] for l in stage["lessons"]] == EXPECTED_XP
    assert all(len(l["hints"]) == 3 for l in stage["lessons"])
    assert all(l["stage_config"] for l in stage["lessons"])
    assert [l["lesson_code"] for l in stage["lessons"]] == [item["lesson_code"] for item in UNIT3_LESSONS]

    detail = client.get("/api/scratch/courses/sc5/lessons/1", headers=admin_headers)
    assert detail.status_code == 200
    body = detail.json()
    assert body["goal"].startswith("Bấm vào mỗi bạn")
    assert body["stage_config"]["palette"][0] == "event_when_sprite_clicked"
    assert "project" not in body["stage_config"]


def _program_from_config(config):
    return copy.deepcopy(
        {
            "sprites": [
                {"id": s["id"], "scripts": s.get("scripts", [])}
                for s in config["sprites"]
            ]
        }
    )


def _project_program():
    return {
        "backdrops": ["forest", "space", "beach"],
        "sprites": [
            {
                "id": "monkey",
                "scripts": [{
                    "id": "p1",
                    "blocks": [
                        {"id": "pe1", "op": "event_when_sprite_clicked", "params": {}},
                        {"id": "pb1", "op": "looks_say_for", "params": {"text": "Mình là Khỉ Con!", "seconds": 1}},
                        {"id": "pb2", "op": "looks_say_for", "params": {"text": "Cùng đi khám phá nhé!", "seconds": 1}},
                    ],
                }],
            },
            {
                "id": "cat",
                "scripts": [{
                    "id": "p2",
                    "blocks": [
                        {"id": "pe2", "op": "event_when_flag_clicked", "params": {}},
                        {"id": "pb3", "op": "looks_say_for", "params": {"text": "Mình là Mèo!", "seconds": 1}},
                    ],
                }],
            },
        ],
    }


def test_unit3_lesson6_debug_broken_fails_fixed_passes_with_project(db_session):
    _seed(db_session)
    lesson = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc5", lesson_num=6)
        .first()
    )
    cfg = json.loads(lesson.stage_config_json)
    project_part = {"program": _project_program(), "runReport": {}}

    broken_program = _program_from_config(cfg)
    broken_report = {
        "backdropTimeline": ["forest", "beach"],
        "backdropChanges": [
            {"from": "forest", "to": "beach", "time": 8.0, "trigger": {"type": "flag"}},
        ],
        "dialogue": [
            {"spriteId": "monkey", "start": 0.0, "end": 2.0, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "cat", "start": 0.0, "end": 2.0, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "monkey", "start": 4.0, "end": 6.0, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "cat", "start": 4.0, "end": 6.0, "backdrop": "forest", "trigger": {"type": "flag"}},
        ],
        "broadcasts": [
            {"message": "Sang cảnh 3", "senderSpriteId": "monkey", "delivered": False, "time": 10.0},
        ],
    }
    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": broken_program, "runReport": broken_report},
            "project": project_part,
        },
    )
    assert ok is False
    debug_results = {r["id"]: r["passed"] for r in results if r["id"].startswith("debug_")}
    assert debug_results == {
        "debug_dialogue": False,
        "debug_broadcast": False,
        "debug_scenes": False,
    }
    project_results = {r["id"]: r["passed"] for r in results if r["id"].startswith("project_")}
    assert project_results and all(project_results.values())

    fixed_program = _program_from_config(cfg)
    for sprite in fixed_program["sprites"]:
        if sprite["id"] == "monkey":
            for block in sprite["scripts"][1]["blocks"]:
                if block["id"] == "u3l6_m_backdrop_1":
                    block["params"]["backdrop"] = "space"
        if sprite["id"] == "cat":
            dialogue_blocks = sprite["scripts"][0]["blocks"]
            dialogue_blocks.insert(1, {"id": "u3l6_c_wait_fix", "op": "control_wait", "params": {"seconds": 2}})
            for block in sprite["scripts"][1]["blocks"]:
                if block["id"] == "u3l6_c_receive":
                    block["params"]["message"] = "Sang cảnh 3"
    fixed_report = {
        "backdropTimeline": ["forest", "space", "beach"],
        "backdropChanges": [
            {"from": "forest", "to": "space", "time": 8.0, "trigger": {"type": "flag"}},
            {"from": "space", "to": "beach", "time": 10.0, "trigger": {"type": "receive", "message": "Sang cảnh 3"}},
        ],
        "dialogue": [
            {"spriteId": "monkey", "start": 0.0, "end": 2.0, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "cat", "start": 2.1, "end": 4.1, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "monkey", "start": 4.2, "end": 6.2, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "cat", "start": 6.3, "end": 8.3, "backdrop": "forest", "trigger": {"type": "flag"}},
        ],
        "broadcasts": [
            {"message": "Sang cảnh 3", "senderSpriteId": "monkey", "delivered": True, "time": 10.0},
        ],
    }
    ok, msg, _hint, results = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": fixed_program, "runReport": fixed_report},
            "project": project_part,
        },
    )
    assert ok is True, (msg, results)
    assert len(results) == 7 and all(r["passed"] for r in results)

    # Thiếu phần dự án -> không thể hoàn thành bài
    ok, msg, _hint, results = evaluate_stage_submission(
        lesson,
        {"debug": {"program": fixed_program, "runReport": fixed_report}},
    )
    assert ok is False
    assert results == []

    # Dự án trống -> các mục dự án đều chưa đạt
    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson,
        {
            "debug": {"program": fixed_program, "runReport": fixed_report},
            "project": {"program": {"sprites": [{"id": "monkey", "scripts": []}]}, "runReport": {}},
        },
    )
    assert ok is False
    project_results = {r["id"]: r["passed"] for r in results if r["id"].startswith("project_")}
    assert project_results == {
        "project_sprites": False,
        "project_backdrops": False,
        "project_dialogue": False,
        "project_event": False,
    }


def test_unit3_lesson1_click_checklist_passes_and_incomplete_fails(db_session):
    _seed(db_session)
    lesson = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc5", lesson_num=1)
        .first()
    )

    def sprite_script(sid, prefix, text, sound):
        return {
            "id": sid,
            "scripts": [{
                "id": prefix,
                "blocks": [
                    {"id": f"{prefix}_e", "op": "event_when_sprite_clicked", "params": {}},
                    {"id": f"{prefix}_s", "op": "looks_say_for", "params": {"text": text, "seconds": 1}},
                    {"id": f"{prefix}_a", "op": "sound_play", "params": {"sound": sound}},
                ],
            }],
        }

    full_program = {
        "sprites": [
            sprite_script("monkey", "sm", "Chào bạn!", "chime"),
            sprite_script("cat", "sc", "Meo meo!", "meow"),
        ]
    }
    ok, msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": full_program, "runReport": {}}
    )
    assert ok is True, (msg, results)
    assert all(r["passed"] for r in results)

    incomplete = {
        "sprites": [
            {"id": "monkey", "scripts": [{
                "id": "sm",
                "blocks": [
                    {"id": "sm_e", "op": "event_when_sprite_clicked", "params": {}},
                    {"id": "sm_s", "op": "looks_say_for", "params": {"text": "Chào bạn!", "seconds": 1}},
                ],
            }]},
            {"id": "cat", "scripts": []},
        ]
    }
    ok, _msg, _hint, results = evaluate_stage_submission(
        lesson, {"program": incomplete, "runReport": {}}
    )
    assert ok is False
    assert all(not r["passed"] for r in results)


def test_unit3_descriptions_and_updated_lesson5_lesson6_checklists(db_session):
    _seed(db_session)
    lessons = (
        db_session.query(models.ScratchLesson)
        .filter_by(course_id="sc5")
        .order_by(models.ScratchLesson.lesson_num)
        .all()
    )
    descriptions = [item["description"] for item in UNIT3_LESSONS]
    assert len(set(descriptions)) == 6
    for lesson, item in zip(lessons, UNIT3_LESSONS):
        assert lesson.content == item["description"]
        assert "mê cung" not in (lesson.content or "").lower()
        assert "giải thuật toán" not in (lesson.content or "").lower()

    l5_cfg = json.loads(lessons[4].stage_config_json)
    assert "looks_next_backdrop" in l5_cfg["palette"]
    l5_checklist = {c["id"]: c for c in l5_cfg["checklist"]}
    assert l5_checklist["space_changes_scene"]["params"] == {"key": "space", "min": 2}
    assert l5_checklist["next_backdrop_block"]["type"] == "has_block"
    assert l5_checklist["next_backdrop_block"]["params"] == {"op": "looks_next_backdrop", "min": 1}
    assert len(l5_cfg["checklist"]) == 4

    l6_cfg = json.loads(lessons[5].stage_config_json)
    assert "looks_next_backdrop" in l6_cfg["project"]["palette"]
    project_checklist = {c["id"]: c for c in l6_cfg["project"]["checklist"]}
    pd = project_checklist["project_dialogue"]
    assert pd["type"] == "dialogue_lines"
    assert pd["params"] == {"min": 2}
    assert "tự viết" in pd["label"]
    assert "khác" in pd["label"]
