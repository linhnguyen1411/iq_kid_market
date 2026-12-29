import json

import pytest

from app import models
from app.stage_schema import validate_stage_config
from app.stage_evaluator import evaluate_stage_submission
from app.routers.scratch import _serialize_lesson


def _sprite(sid, character="monkey", name="Khỉ Con", x=0, y=0, scripts=None):
    costumes = {
        "monkey": ["cheer", "run", "celebrate", "think", "surprise"],
        "cat": ["normal", "happy", "dizzy", "active"],
    }[character]
    return {
        "id": sid,
        "character": character,
        "name": name,
        "costume": costumes[0],
        "costumes": costumes,
        "x": x,
        "y": y,
        "direction": 90,
        "size": 100,
        "visible": True,
        "scripts": scripts or [],
    }


def _click_lesson_config():
    return {
        "palette": [
            "event_when_sprite_clicked",
            "looks_say_for",
            "sound_play",
            "looks_switch_costume",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"]},
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -100, 0),
            _sprite("cat", "cat", "Mèo", 100, 0),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "click_scripts",
                "type": "sprites_with_event",
                "params": {"event": "event_when_sprite_clicked", "min_sprites": 2},
                "label": "Cả Khỉ Con và Mèo đều có kịch bản khi được bấm vào",
            },
            {
                "id": "both_say",
                "type": "sprites_with_block",
                "params": {"op": "looks_say_for", "min_sprites": 2},
                "label": "Mỗi bạn nói một câu",
            },
            {
                "id": "sound_used",
                "type": "has_block",
                "params": {"op": "sound_play", "min": 1},
                "label": "Có dùng khối phát tiếng",
            },
        ],
    }


def _bubble_program():
    def script(sid, ev_id, say_id, sound_id, text, sound):
        return {
            "id": f"scr_{sid}",
            "blocks": [
                {"id": ev_id, "op": "event_when_sprite_clicked", "params": {}},
                {"id": say_id, "op": "looks_say_for", "params": {"text": text, "seconds": 0.5}},
                {"id": sound_id, "op": "sound_play", "params": {"sound": sound}},
            ],
        }

    return {
        "sprites": [
            {"id": "monkey", "scripts": [script("monkey", "m_ev", "m_say", "m_snd", "Chào bạn!", "chime")]},
            {"id": "cat", "scripts": [script("cat", "c_ev", "c_say", "c_snd", "Meo meo!", "meow")]},
        ]
    }


def _create_stage_course(client, admin_headers, course_id="sc_stage_test"):
    res = client.post(
        "/api/admin/scratch/courses",
        json={
            "id": course_id,
            "title": "Unit 3 · Kể chuyện và sự kiện",
            "description": "Sân khấu mini",
            "course_type": "stage_story",
            "thumbnail": "🎭",
        },
        headers=admin_headers,
    )
    assert res.status_code == 200, res.text
    return course_id


def _create_stage_lesson(client, admin_headers, course_id, **overrides):
    payload = {
        "course_id": course_id,
        "lesson_num": 1,
        "title": "Bấm vào Khỉ Con",
        "lesson_code": "U3L1",
        "grade_level": 2,
        "xp_reward": 120,
        "goal": "Bấm vào mỗi bạn sẽ có điều bất ngờ.",
        "hints": ["Gợi ý 1", "Gợi ý 2", "Gợi ý 3"],
        "engine_type": "stage_story",
        "stage_config": _click_lesson_config(),
    }
    payload.update(overrides)
    return client.post("/api/admin/scratch/lessons", json=payload, headers=admin_headers)


# ---------- Schema validation ----------

def test_stage_config_validation_valid_and_invalid():
    cfg = _click_lesson_config()
    result = validate_stage_config(cfg, for_publish=True)
    assert result["errors"] == []

    # Block not in palette
    bad = _click_lesson_config()
    bad["sprites"][0]["scripts"] = [{
        "id": "s1",
        "blocks": [
            {"id": "e1", "op": "event_when_sprite_clicked", "params": {}},
            {"id": "b1", "op": "control_wait", "params": {"seconds": 1}},
        ],
    }]
    errs = validate_stage_config(bad, for_publish=True)["errors"]
    assert any(e["field"].endswith(".op") for e in errs)

    # Event must be first + only one event in a script
    bad2 = _click_lesson_config()
    bad2["sprites"][0]["scripts"] = [{
        "id": "s1",
        "blocks": [
            {"id": "e1", "op": "event_when_sprite_clicked", "params": {}},
            {"id": "e2", "op": "event_when_flag_clicked", "params": {}},
        ],
    }]
    errs2 = validate_stage_config(bad2, for_publish=True)["errors"]
    assert any("Mỗi kịch bản chỉ có một khối sự kiện" in e["message"] for e in errs2)

    # No sprites
    bad3 = _click_lesson_config()
    bad3["sprites"] = []
    assert any(e["field"] == "stage_config.sprites" for e in validate_stage_config(bad3)["errors"])

    # Empty checklist blocks publishing only
    bad4 = _click_lesson_config()
    bad4["checklist"] = []
    assert validate_stage_config(bad4, for_publish=False)["errors"] == []
    assert any(
        e["field"] == "stage_config.checklist"
        for e in validate_stage_config(bad4, for_publish=True)["errors"]
    )

    # Speech text filter: links and banned words, >60 chars
    bad5 = _click_lesson_config()
    bad5["sprites"][0]["scripts"] = [{
        "id": "s1",
        "blocks": [
            {"id": "e1", "op": "event_when_sprite_clicked", "params": {}},
            {"id": "b1", "op": "looks_say_for", "params": {"text": "xem https://abc.com nhé", "seconds": 1}},
            {"id": "b2", "op": "looks_say_for", "params": {"text": "địt", "seconds": 1}},
            {"id": "b3", "op": "looks_say_for", "params": {"text": "a" * 61, "seconds": 1}},
        ],
    }]
    errs5 = validate_stage_config(bad5)
    assert len([e for e in errs5["errors"] if e["field"].endswith(".text")]) == 3


def test_stage_config_unmatched_broadcast_is_warning():
    cfg = _click_lesson_config()
    cfg["palette"].extend(["event_when_flag_clicked", "event_broadcast", "event_when_receive"])
    cfg["sprites"][0]["scripts"] = [{
        "id": "s1",
        "blocks": [
            {"id": "e1", "op": "event_when_flag_clicked", "params": {}},
            {"id": "b1", "op": "event_broadcast", "params": {"message": "Xin chào"}},
        ],
    }]
    cfg["sprites"][1]["scripts"] = [{
        "id": "s2",
        "blocks": [
            {"id": "e2", "op": "event_when_receive", "params": {"message": "Tin khác"}},
            {"id": "b2", "op": "looks_say_for", "params": {"text": "Chào!", "seconds": 1}},
        ],
    }]
    result = validate_stage_config(cfg, for_publish=True)
    assert result["errors"] == []
    assert len(result["warnings"]) == 1
    assert "Xin chào" in result["warnings"][0]["message"]


# ---------- Admin CRUD + draft visibility ----------

def test_stage_lesson_draft_hidden_until_published(client, admin_auth, student_auth):
    admin_headers = admin_auth["headers"]
    student_headers = student_auth["headers"]
    course_id = _create_stage_course(client, admin_headers)

    created = _create_stage_lesson(client, admin_headers, course_id)
    assert created.status_code == 200, created.text
    lesson = created.json()["lesson"]
    assert lesson["status"] == "draft"
    assert lesson["goal"].startswith("Bấm vào")
    assert lesson["hints"] == ["Gợi ý 1", "Gợi ý 2", "Gợi ý 3"]
    assert lesson["xp_reward"] == 120
    lesson_id = lesson["id"]

    # Player: course list hides draft-only course
    res_player = client.get("/api/scratch/courses")
    assert all(c["id"] != course_id for c in res_player.json())

    # Player: course detail + lesson detail + submit all hide draft
    assert client.get(f"/api/scratch/courses/{course_id}").status_code == 404
    assert client.get(f"/api/scratch/courses/{course_id}/lessons/1").status_code == 404
    submit = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": course_id, "lessonNum": 1, "submittedSequence": {"program": _bubble_program(), "runReport": {}}},
        headers=student_headers,
    )
    assert submit.status_code == 404

    # Staff: list/detail/lesson include draft
    res_admin = client.get("/api/scratch/courses", headers=admin_headers)
    stage_course = next(c for c in res_admin.json() if c["id"] == course_id)
    assert stage_course["lessons"][0]["status"] == "draft"
    detail = client.get(f"/api/scratch/courses/{course_id}/lessons/1", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["stage_config"]["palette"][0] == "event_when_sprite_clicked"
    assert detail.json()["hints"][0] == "Gợi ý 1"

    # Publish without goal -> blocked with specific field error
    bad_publish = client.put(
        f"/api/admin/scratch/lessons/{lesson_id}",
        json={"status": "published", "goal": ""},
        headers=admin_headers,
    )
    assert bad_publish.status_code == 422
    err_detail = bad_publish.json()["detail"]
    assert any(e["field"] == "goal" for e in err_detail["errors"])

    # Publish successfully
    pub = client.put(
        f"/api/admin/scratch/lessons/{lesson_id}",
        json={"status": "published"},
        headers=admin_headers,
    )
    assert pub.status_code == 200, pub.text
    assert pub.json()["lesson"]["status"] == "published"

    # Player now sees course + lesson
    res_player2 = client.get("/api/scratch/courses")
    listed = next(c for c in res_player2.json() if c["id"] == course_id)
    assert listed["lessons"][0]["lesson_num"] == 1
    assert listed["lessons"][0]["status"] == "published"
    player_detail = client.get(f"/api/scratch/courses/{course_id}/lessons/1")
    assert player_detail.status_code == 200
    assert player_detail.json()["target_block_sequence"] is None


def test_stage_admin_validation_errors_and_edits(client, admin_auth):
    admin_headers = admin_auth["headers"]
    course_id = _create_stage_course(client, admin_headers)

    # Missing goal on publish
    res = _create_stage_lesson(
        client, admin_headers, course_id, status="published", goal=None
    )
    assert res.status_code == 422
    assert any(e["field"] == "goal" for e in res.json()["detail"]["errors"])

    # Invalid block in template -> field-specific error, nothing saved
    bad_cfg = _click_lesson_config()
    bad_cfg["sprites"][0]["scripts"] = [{
        "id": "s1",
        "blocks": [
            {"id": "e1", "op": "event_when_sprite_clicked", "params": {}},
            {"id": "x1", "op": "control_wait", "params": {"seconds": 1}},
        ],
    }]
    res2 = _create_stage_lesson(client, admin_headers, course_id, stage_config=bad_cfg)
    assert res2.status_code == 422
    fields = [e["field"] for e in res2.json()["detail"]["errors"]]
    assert any(f.startswith("stage_config.sprites[0].scripts[0].blocks[1]") for f in fields)

    # Duplicate lesson_num rejected
    ok = _create_stage_lesson(client, admin_headers, course_id, lesson_num=1)
    assert ok.status_code == 200
    dup = _create_stage_lesson(client, admin_headers, course_id, lesson_num=1)
    assert dup.status_code == 422
    assert any(e["field"] == "lesson_num" for e in dup.json()["detail"]["errors"])

    lesson_id = ok.json()["lesson"]["id"]

    # Edit title/hints/goal/xp on draft; invalid hints length rejected
    bad_hints = client.put(
        f"/api/admin/scratch/lessons/{lesson_id}",
        json={"hints": ["1", "2", "3", "4"]},
        headers=admin_headers,
    )
    assert bad_hints.status_code == 422
    assert any(e["field"] == "hints" for e in bad_hints.json()["detail"]["errors"])

    edit = client.put(
        f"/api/admin/scratch/lessons/{lesson_id}",
        json={
            "title": "Bấm vào Khỉ Con (bản mới)",
            "goal": "Mục tiêu mới",
            "grade_level": 3,
            "xp_reward": 150,
            "hints": ["Một", "Hai", "Ba"],
        },
        headers=admin_headers,
    )
    assert edit.status_code == 200, edit.text
    edited = edit.json()["lesson"]
    assert edited["title"] == "Bấm vào Khỉ Con (bản mới)"
    assert edited["grade_level"] == 3
    assert edited["xp_reward"] == 150
    assert edited["hints"] == ["Một", "Hai", "Ba"]

    # Delete lesson updates course count
    dele = client.delete(f"/api/admin/scratch/lessons/{lesson_id}", headers=admin_headers)
    assert dele.status_code == 200
    remaining = client.get(f"/api/scratch/courses/{course_id}", headers=admin_headers).json()
    assert remaining["lessons"] == []


# ---------- Submit / evaluator ----------

def _publish_bubble_lesson(client, admin_headers, course_id="sc_stage_submit"):
    _create_stage_course(client, admin_headers, course_id)
    res = _create_stage_lesson(
        client, admin_headers, course_id, lesson_num=1, status="published"
    )
    assert res.status_code == 200, res.text
    return res.json()["lesson"]


def test_stage_submit_checklist_and_xp_once(client, admin_auth, student_auth, db_session):
    admin_headers = admin_auth["headers"]
    student_headers = student_auth["headers"]
    user_id = student_auth["user_id"]
    _publish_bubble_lesson(client, admin_headers)

    # Incomplete program (only monkey talks) -> fails checklist
    incomplete = {
        "sprites": [
            {"id": "monkey", "scripts": [{
                "id": "s1",
                "blocks": [
                    {"id": "e1", "op": "event_when_sprite_clicked", "params": {}},
                    {"id": "b1", "op": "looks_say_for", "params": {"text": "Chào", "seconds": 1}},
                ],
            }]},
            {"id": "cat", "scripts": []},
        ]
    }
    res_fail = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_submit", "lessonNum": 1, "submittedSequence": {"program": incomplete, "runReport": {}}},
        headers=student_headers,
    )
    assert res_fail.status_code == 200
    data_fail = res_fail.json()
    assert data_fail["success"] is False
    assert data_fail["xpAwarded"] == 0
    assert len(data_fail["checklistResults"]) == 3
    assert [r["passed"] for r in data_fail["checklistResults"]] == [False, False, False]

    # Full program -> passes, XP awarded (120) once
    db_session.expire_all()
    xp_before = db_session.get(models.User, user_id).xp or 0
    res_ok = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_submit", "lessonNum": 1, "submittedSequence": {"program": _bubble_program(), "runReport": {}}},
        headers=student_headers,
    )
    assert res_ok.status_code == 200, res_ok.text
    data_ok = res_ok.json()
    assert data_ok["success"] is True
    assert data_ok["xpAwarded"] == 120
    assert data_ok["alreadyRewarded"] is False
    assert all(r["passed"] for r in data_ok["checklistResults"])

    # Resubmit same -> no extra XP
    res_again = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_submit", "lessonNum": 1, "submittedSequence": {"program": _bubble_program(), "runReport": {}}},
        headers=student_headers,
    )
    assert res_again.status_code == 200
    assert res_again.json()["success"] is True
    assert res_again.json()["xpAwarded"] == 0
    assert res_again.json()["alreadyRewarded"] is True
    db_session.expire_all()
    assert (db_session.get(models.User, user_id).xp or 0) == xp_before + 120

    # Palette violation rejected
    bad_prog = _bubble_program()
    bad_prog["sprites"][0]["scripts"][0]["blocks"].append(
        {"id": "w1", "op": "control_wait", "params": {"seconds": 1}}
    )
    res_bad = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_submit", "lessonNum": 1, "submittedSequence": {"program": bad_prog, "runReport": {}}},
        headers=student_headers,
    )
    assert res_bad.json()["success"] is False
    assert "không nằm trong bảng khối" in res_bad.json()["message"]


def test_stage_evaluator_runtime_checklists(client, admin_auth, student_auth):
    admin_headers = admin_auth["headers"]
    student_headers = student_auth["headers"]
    _create_stage_course(client, admin_headers, "sc_stage_runtime")
    cfg = {
        "palette": [
            "event_when_flag_clicked",
            "event_when_sprite_clicked",
            "event_when_key_pressed",
            "event_when_receive",
            "event_broadcast",
            "looks_say_for",
            "looks_switch_backdrop",
            "motion_glide_to_xy",
            "control_wait",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest", "beach", "space"]},
        "sprites": [_sprite("monkey"), _sprite("cat", "cat", "Mèo", 0, 100, scripts=[])],
        "messages": ["Mời"],
        "checklist": [
            {"id": "dlg", "type": "alternating_dialogue", "params": {"turns": 4, "min_sprites": 2}, "label": "4 lượt thoại luân phiên"},
            {"id": "bcast", "type": "broadcast_paired", "params": {"min": 1}, "label": "Phát tin có người nhận"},
            {"id": "recv", "type": "receiver_responds", "params": {"action_ops": ["motion_glide_to_xy"], "say_op": "looks_say_for"}, "label": "Người nhận di chuyển và nói"},
            {"id": "three_scenes", "type": "distinct_backdrops", "params": {"min": 3}, "label": "Đủ 3 phông nền"},
            {"id": "scene_order", "type": "backdrop_sequence", "params": {"sequence": ["forest", "beach", "space"]}, "label": "Đúng thứ tự cảnh"},
            {"id": "key_scene", "type": "key_backdrop_changes", "params": {"key": "space", "min": 1}, "label": "Phím cách đổi cảnh"},
            {"id": "click_say", "type": "sprite_click_dialogue", "params": {"min": 1}, "label": "Bấm nhân vật để nói"},
            {"id": "in_scenes", "type": "say_in_distinct_backdrops", "params": {"min": 3}, "label": "Mỗi cảnh có câu thoại"},
        ],
    }
    res = _create_stage_lesson(
        client, admin_headers, "sc_stage_runtime",
        lesson_num=1,
        title="Chuyển cảnh",
        status="published",
        stage_config=cfg,
    )
    assert res.status_code == 200, res.text

    program = {
        "sprites": [
            {"id": "monkey", "scripts": [{
                "id": "s1",
                "blocks": [
                    {"id": "e1", "op": "event_when_flag_clicked", "params": {}},
                    {"id": "b1", "op": "event_broadcast", "params": {"message": "Mời"}},
                    {"id": "w1", "op": "control_wait", "params": {"seconds": 0}},
                ],
            }]},
            {"id": "cat", "scripts": [{
                "id": "s2",
                "blocks": [
                    {"id": "e2", "op": "event_when_receive", "params": {"message": "Mời"}},
                    {"id": "g1", "op": "motion_glide_to_xy", "params": {"x": 0, "y": 0, "seconds": 1}},
                    {"id": "say1", "op": "looks_say_for", "params": {"text": "Tới rồi!", "seconds": 1}},
                ],
            }]},
        ]
    }
    good_report = {
        "backdropTimeline": ["forest", "beach", "space"],
        "backdropChanges": [
            {"from": "forest", "to": "beach", "time": 1.0, "trigger": {"type": "key", "key": "space"}},
            {"from": "beach", "to": "space", "time": 2.0, "trigger": {"type": "key", "key": "space"}},
        ],
        "dialogue": [
            {"spriteId": "monkey", "start": 0.0, "end": 1.0, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "cat", "start": 1.1, "end": 2.0, "backdrop": "forest", "trigger": {"type": "receive", "message": "Mời"}},
            {"spriteId": "monkey", "start": 2.1, "end": 3.0, "backdrop": "beach", "trigger": {"type": "key", "key": "space"}},
            {"spriteId": "cat", "start": 3.1, "end": 4.0, "backdrop": "space", "trigger": {"type": "sprite_click", "spriteId": "cat"}},
        ],
        "says": [
            {"spriteId": "monkey", "backdrop": "forest"},
            {"spriteId": "cat", "backdrop": "forest"},
            {"spriteId": "monkey", "backdrop": "beach"},
            {"spriteId": "cat", "backdrop": "space"},
        ],
        "broadcasts": [{"message": "Mời", "senderSpriteId": "monkey", "delivered": True, "time": 0.1}],
    }
    ok = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_runtime", "lessonNum": 1, "submittedSequence": {"program": program, "runReport": good_report}},
        headers=student_headers,
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["success"] is True, ok.json()

    # Overlapping dialogue must fail alternating_dialogue
    overlap_report = json.loads(json.dumps(good_report))
    overlap_report["dialogue"][1]["start"] = 0.5
    overlap_report["dialogue"][1]["end"] = 1.4
    bad = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_runtime", "lessonNum": 1, "submittedSequence": {"program": program, "runReport": overlap_report}},
        headers=student_headers,
    )
    assert bad.json()["success"] is False
    dlg_res = next(r for r in bad.json()["checklistResults"] if r["id"] == "dlg")
    assert dlg_res["passed"] is False

    # Missing broadcast delivery fails broadcast_paired
    no_delivery = json.loads(json.dumps(good_report))
    no_delivery["broadcasts"][0]["delivered"] = False
    bad2 = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_runtime", "lessonNum": 1, "submittedSequence": {"program": program, "runReport": no_delivery}},
        headers=student_headers,
    )
    assert bad2.json()["success"] is False
    assert next(r for r in bad2.json()["checklistResults"] if r["id"] == "bcast")["passed"] is False


def test_debug_lesson_broken_fails_and_fixed_passes(client, admin_auth, student_auth):
    """Debug It!: sample is broken (no wait overlap, wrong broadcast name, wrong backdrop order)."""
    admin_headers = admin_auth["headers"]
    student_headers = student_auth["headers"]
    _create_stage_course(client, admin_headers, "sc_stage_debug")
    cfg = {
        "palette": [
            "event_when_flag_clicked",
            "event_when_receive",
            "event_broadcast",
            "looks_say_for",
            "looks_switch_backdrop",
            "control_wait",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest", "beach", "space"]},
        "sprites": [
            _sprite("monkey", scripts=[{
                "id": "broken",
                "blocks": [
                    {"id": "e1", "op": "event_when_flag_clicked", "params": {}},
                    {"id": "s1", "op": "looks_say_for", "params": {"text": "Chào bạn!", "seconds": 1}},
                    {"id": "b1", "op": "event_broadcast", "params": {"message": "Bắt đầu"}},
                    {"id": "bg1", "op": "looks_switch_backdrop", "params": {"backdrop": "space"}},
                    {"id": "bg2", "op": "looks_switch_backdrop", "params": {"backdrop": "beach"}},
                ],
            }]),
            _sprite("cat", "cat", "Mèo", 100, 0, scripts=[{
                "id": "broken2",
                "blocks": [
                    {"id": "e2", "op": "event_when_receive", "params": {"message": "Bắt đầu nhé"}},
                    {"id": "s2", "op": "looks_say_for", "params": {"text": "Mình là Mèo!", "seconds": 1}},
                ],
            }]),
        ],
        "checklist": [
            {"id": "alt", "type": "alternating_dialogue", "params": {"turns": 2, "min_sprites": 2}, "label": "Hai bạn nói luân phiên không chồng tiếng"},
            {"id": "pair", "type": "broadcast_paired", "params": {"min": 1}, "label": "Tin phát và tin nhận khớp tên"},
            {"id": "seq", "type": "backdrop_sequence", "params": {"sequence": ["beach", "space"]}, "label": "Cảnh cuối hiện đúng thứ tự"},
        ],
    }
    res = _create_stage_lesson(
        client, admin_headers, "sc_stage_debug",
        lesson_num=1, title="Bắt bọ truyện rối", status="published", stage_config=cfg,
    )
    assert res.status_code == 200, res.text
    lesson_obj = res.json()["lesson"]

    broken_program = {
        "sprites": [
            {"id": "monkey", "scripts": [{"id": "broken", "blocks": cfg["sprites"][0]["scripts"][0]["blocks"]}]},
            {"id": "cat", "scripts": [{"id": "broken2", "blocks": cfg["sprites"][1]["scripts"][0]["blocks"]}]},
        ]
    }
    broken_report = {
        "backdropTimeline": ["forest", "space", "beach"],
        "backdropChanges": [
            {"from": "forest", "to": "space", "trigger": {"type": "flag"}},
            {"from": "space", "to": "beach", "trigger": {"type": "flag"}},
        ],
        "dialogue": [
            {"spriteId": "monkey", "start": 0.0, "end": 1.0, "backdrop": "forest", "trigger": {"type": "flag"}},
        ],
        "broadcasts": [{"message": "Bắt đầu", "senderSpriteId": "monkey", "delivered": False}],
    }
    fail = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_debug", "lessonNum": 1, "submittedSequence": {"program": broken_program, "runReport": broken_report}},
        headers=student_headers,
    )
    assert fail.json()["success"] is False
    results = {r["id"]: r["passed"] for r in fail.json()["checklistResults"]}
    assert results == {"alt": False, "pair": False, "seq": False}

    fixed_program = {
        "sprites": [
            {"id": "monkey", "scripts": [{"id": "fixed", "blocks": [
                {"id": "e1", "op": "event_when_flag_clicked", "params": {}},
                {"id": "s1", "op": "looks_say_for", "params": {"text": "Chào bạn!", "seconds": 1}},
                {"id": "w1", "op": "control_wait", "params": {"seconds": 1}},
                {"id": "b1", "op": "event_broadcast", "params": {"message": "Bắt đầu"}},
                {"id": "bg1", "op": "looks_switch_backdrop", "params": {"backdrop": "beach"}},
                {"id": "bg2", "op": "looks_switch_backdrop", "params": {"backdrop": "space"}},
            ]}]},
            {"id": "cat", "scripts": [{"id": "fixed2", "blocks": [
                {"id": "e2", "op": "event_when_receive", "params": {"message": "Bắt đầu"}},
                {"id": "s2", "op": "looks_say_for", "params": {"text": "Mình là Mèo!", "seconds": 1}},
            ]}]},
        ]
    }
    fixed_report = {
        "backdropTimeline": ["forest", "beach", "space"],
        "backdropChanges": [
            {"from": "forest", "to": "beach", "trigger": {"type": "flag"}},
            {"from": "beach", "to": "space", "trigger": {"type": "flag"}},
        ],
        "dialogue": [
            {"spriteId": "monkey", "start": 0.0, "end": 1.0, "backdrop": "forest", "trigger": {"type": "flag"}},
            {"spriteId": "cat", "start": 2.1, "end": 3.1, "backdrop": "beach", "trigger": {"type": "receive", "message": "Bắt đầu"}},
        ],
        "broadcasts": [{"message": "Bắt đầu", "senderSpriteId": "monkey", "delivered": True}],
    }
    ok = client.post(
        "/api/scratch/lessons/submit",
        json={"courseId": "sc_stage_debug", "lessonNum": 1, "submittedSequence": {"program": fixed_program, "runReport": fixed_report}},
        headers=student_headers,
    )
    assert ok.json()["success"] is True, ok.json()


def test_project_mode_submission_requires_debug_and_project(client, admin_auth, student_auth):
    admin_headers = admin_auth["headers"]
    student_headers = student_auth["headers"]
    _create_stage_course(client, admin_headers, "sc_stage_project")
    cfg = _click_lesson_config()
    cfg["project"] = {
        "enabled": True,
        "title": "Truyện 3 cảnh của bé",
        "spritesMin": 2,
        "spritesMax": 3,
        "backdropsMin": 3,
        "checklist": [
            {"id": "p_sprites", "type": "sprites_count", "params": {"min": 2, "max": 3}, "label": "2-3 nhân vật"},
            {"id": "p_backdrops", "type": "project_backdrops", "params": {"min": 3}, "label": "3 phông nền"},
            {"id": "p_event", "type": "has_any_block", "params": {"ops": ["event_broadcast", "event_when_sprite_clicked"], "min": 1}, "label": "Có sự kiện bấm nhân vật hoặc phát tin"},
            {"id": "p_lines", "type": "dialogue_lines", "params": {"min": 3}, "label": "Có ít nhất 3 câu thoại"},
        ],
    }
    res = _create_stage_lesson(
        client, admin_headers, "sc_stage_project",
        lesson_num=1, title="Truyện 3 cảnh của bé", status="published", stage_config=cfg,
    )
    assert res.status_code == 200, res.text

    # Missing project part -> fails
    only_debug = client.post(
        "/api/scratch/lessons/submit",
        json={
            "courseId": "sc_stage_project",
            "lessonNum": 1,
            "submittedSequence": {"debug": {"program": _bubble_program(), "runReport": {}}},
        },
        headers=student_headers,
    )
    assert only_debug.json()["success"] is False

    project_program = {
        "backdrops": ["forest", "beach", "space"],
        "sprites": [
            {"id": "monkey", "scripts": [{
                "id": "s1",
                "blocks": [
                    {"id": "e1", "op": "event_when_sprite_clicked", "params": {}},
                    {"id": "b1", "op": "looks_say_for", "params": {"text": "Mình đi biển nhé!", "seconds": 1}},
                    {"id": "b2", "op": "looks_say_for", "params": {"text": "Biển đẹp quá!", "seconds": 1}},
                ],
            }]},
            {"id": "cat", "scripts": [{
                "id": "s2",
                "blocks": [
                    {"id": "e2", "op": "event_when_flag_clicked", "params": {}},
                    {"id": "b3", "op": "looks_say_for", "params": {"text": "Mình là Mèo!", "seconds": 1}},
                ],
            }]},
        ],
    }
    full = client.post(
        "/api/scratch/lessons/submit",
        json={
            "courseId": "sc_stage_project",
            "lessonNum": 1,
            "submittedSequence": {
                "debug": {"program": _bubble_program(), "runReport": {}},
                "project": {"program": project_program, "runReport": {}},
            },
        },
        headers=student_headers,
    )
    assert full.status_code == 200, full.text
    assert full.json()["success"] is True, full.json()
    assert len(full.json()["checklistResults"]) == 7


# ---------- Fixes: next backdrop block + self-written dialogue ----------

def _lesson_stub(cfg):
    from types import SimpleNamespace
    return SimpleNamespace(
        stage_config_json=json.dumps(cfg, ensure_ascii=False),
        hints_json=json.dumps(["Gợi ý 1", "Gợi ý 2", "Gợi ý 3"], ensure_ascii=False),
    )


def test_next_backdrop_block_schema_palette_and_checklist():
    cfg = _click_lesson_config()
    cfg["palette"] = ["event_when_key_pressed", "looks_next_backdrop"]
    cfg["checklist"] = [
        {
            "id": "next_bg",
            "type": "has_block",
            "params": {"op": "looks_next_backdrop", "min": 1},
            "label": "Dùng khối Nền tiếp theo để mỗi lần bấm phím đi đúng một cảnh",
        }
    ]
    assert validate_stage_config(cfg, for_publish=True)["errors"] == []

    program = {
        "sprites": [{
            "id": "monkey",
            "scripts": [{
                "id": "s1",
                "blocks": [
                    {"id": "e1", "op": "event_when_key_pressed", "params": {"key": "space"}},
                    {"id": "n1", "op": "looks_next_backdrop", "params": {}},
                ],
            }],
        }]
    }
    ok, msg, _hint, results = evaluate_stage_submission(
        _lesson_stub(cfg), {"program": program, "runReport": {}}
    )
    assert ok is True, (msg, results)
    assert results == [{"id": "next_bg", "passed": True}]

    missing_block = {
        "sprites": [{
            "id": "monkey",
            "scripts": [{
                "id": "s1",
                "blocks": [
                    {"id": "e1", "op": "event_when_key_pressed", "params": {"key": "space"}},
                ],
            }],
        }]
    }
    ok2, _msg2, _hint2, results2 = evaluate_stage_submission(
        _lesson_stub(cfg), {"program": missing_block, "runReport": {}}
    )
    assert ok2 is False
    assert results2 == [{"id": "next_bg", "passed": False}]

    # Khối mới vẫn phải nằm trong bảng khối của bài
    cfg_no_palette = _click_lesson_config()
    cfg_no_palette["palette"] = ["event_when_key_pressed"]
    cfg_no_palette["checklist"] = cfg["checklist"]
    cfg_no_palette["sprites"][0]["scripts"] = program["sprites"][0]["scripts"]
    errs = validate_stage_config(cfg_no_palette, for_publish=True)["errors"]
    assert any(e["field"].startswith("stage_config.sprites[0].scripts[0].blocks[1].op") for e in errs)
    ok3, msg3, _hint3, results3 = evaluate_stage_submission(
        _lesson_stub(cfg_no_palette), {"program": program, "runReport": {}}
    )
    assert ok3 is False and results3 == [] and "bảng khối" in msg3


def test_dialogue_lines_requires_distinct_non_default_lines():
    def cfg(min_lines=2):
        c = _click_lesson_config()
        c["palette"].extend(["event_when_flag_clicked", "looks_think_for"])
        c["checklist"] = [{
            "id": "lines",
            "type": "dialogue_lines",
            "params": {"min": min_lines},
            "label": "Có ít nhất 2 câu thoại do bé tự viết, khác câu mặc định và khác nhau",
        }]
        return c

    def program(entries):
        blocks = [{"id": "e1", "op": "event_when_flag_clicked", "params": {}}]
        for idx, (op, text) in enumerate(entries):
            blocks.append({
                "id": f"b{idx}",
                "op": op,
                "params": {"text": text, "seconds": 1},
            })
        return {"sprites": [{"id": "monkey", "scripts": [{"id": "s1", "blocks": blocks}]}]}

    def passes(entries, min_lines=2):
        ok, _msg, _hint, results = evaluate_stage_submission(
            _lesson_stub(cfg(min_lines)), {"program": program(entries), "runReport": {}}
        )
        return results[0]["passed"]

    # Toàn câu mặc định -> không tính
    assert passes([("looks_say_for", "Xin chào!"), ("looks_say_for", "xin chào"), ("looks_think_for", "Hmm...")]) is False
    # Hai câu tự viết nhưng trùng nhau (khác hoa thường/khoảng trắng) -> chỉ tính 1
    assert passes([
        ("looks_say_for", "Trời hôm nay đẹp quá!"),
        ("looks_say_for", "  trời   HÔM nay đẹp quá! "),
    ]) is False
    # Một câu tự viết + một câu mặc định -> chưa đủ
    assert passes([
        ("looks_say_for", "Mình đi biển nhé!"),
        ("looks_say_for", "Xin chào!"),
    ]) is False
    # Hai câu tự viết khác nhau -> đạt
    assert passes([
        ("looks_say_for", "Mình đi biển nhé!"),
        ("looks_think_for", "Biển đẹp quá!"),
    ]) is True


def test_stage_lesson_description_used_for_cards_not_maze_text(client, admin_auth, student_auth):
    admin_headers = admin_auth["headers"]
    course_id = _create_stage_course(client, admin_headers, "sc_stage_desc")
    desc = "Sự kiện bấm nhân vật: Khỉ Con và Mèo phản hồi bằng câu nói và âm thanh."
    created = _create_stage_lesson(
        client,
        admin_headers,
        course_id,
        lesson_num=1,
        status="published",
        content=desc,
    )
    assert created.status_code == 200, created.text
    lesson = created.json()["lesson"]
    assert lesson["description"] == desc

    # Tạo bài mới không truyền content: phải fallback theo goal, không lấy mô tả mê cung
    created2 = _create_stage_lesson(
        client,
        admin_headers,
        course_id,
        lesson_num=2,
        lesson_code="U3L2",
        title="Hai bạn hội thoại",
        status="published",
        goal="Hai bạn nói luân phiên thật đúng nhịp.",
    )
    assert created2.status_code == 200, created2.text
    lesson2 = created2.json()["lesson"]
    assert lesson2["description"] == "Hai bạn nói luân phiên thật đúng nhịp."
    assert "Giải thuật toán" not in lesson2["description"]
    assert "mê cung" not in lesson2["description"].lower()

    guest_courses = client.get("/api/scratch/courses").json()
    listed = next(c for c in guest_courses if c["id"] == course_id)
    by_num = {l["lesson_num"]: l for l in listed["lessons"]}
    assert by_num[1]["description"] == desc
    assert by_num[2]["description"] == "Hai bạn nói luân phiên thật đúng nhịp."
    assert all(
        "Giải thuật toán điều khiển qua lưới" not in (l.get("description") or "")
        for l in listed["lessons"]
    )

    detail = client.get(f"/api/scratch/courses/{course_id}/lessons/1", headers=student_auth["headers"])
    assert detail.status_code == 200
    assert detail.json()["description"] == desc
