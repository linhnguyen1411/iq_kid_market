import pytest

from app.stage_evaluator import evaluate_checklist, evaluate_stage_submission
from app.stage_schema import validate_stage_config


def blk(bid, op, **params):
    return {"id": bid, "op": op, "params": params}


def cond_compare(variable, op, value, left_var=True):
    var = {"kind": "variable", "name": variable}
    num = {"kind": "number", "value": value}
    return {"kind": "compare", "left": var if left_var else num, "op": op, "right": num if left_var else var}


def _sprite(sid, character, name, x=0, y=0, scripts=None, size=100):
    costumes = {
        "monkey": ["cheer", "run", "celebrate", "think", "surprise"],
        "star": ["normal"],
        "rock": ["normal"],
        "bug": ["normal"],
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
        "size": size,
        "visible": True,
        "scripts": scripts or [],
    }


def _program(monkey_blocks=None, star_blocks=None, rock_blocks=None, meta=None):
    sprites = []
    if monkey_blocks is not None:
        sprites.append(
            {
                "id": "monkey",
                "character": "monkey",
                "size": 100,
                "scripts": [{"id": "sc_m", "blocks": monkey_blocks}],
            }
        )
    if star_blocks is not None:
        sprites.append(
            {
                "id": "star",
                "character": "star",
                "size": 100,
                "scripts": [{"id": "sc_s", "blocks": star_blocks}],
            }
        )
    if rock_blocks is not None:
        sprites.append(
            {
                "id": "rock",
                "character": "rock",
                "size": 100,
                "scripts": [{"id": "sc_r", "blocks": rock_blocks}],
            }
        )
    program = {"sprites": sprites}
    if meta is not None:
        program["meta"] = meta
    return program


def _unit4_config():
    return {
        "palette": [
            "event_when_flag_clicked",
            "event_when_key_pressed",
            "control_forever",
            "control_if",
            "control_if_else",
            "control_repeat_until",
            "control_end_game",
            "control_wait",
            "motion_move_xy",
            "motion_goto_random",
            "motion_fall_random",
            "motion_goto_xy",
            "motion_glide_to_xy",
            "data_set_var",
            "data_change_var",
            "data_show_var",
            "looks_hide",
            "looks_show",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {
            "backdrop": "forest",
            "colorZones": [
                {"id": "lava", "label": "Dung nham", "color": "#ff5500", "x": 0, "y": -150, "width": 200, "height": 40}
            ],
        },
        "variables": [
            {"name": "score", "label": "Điểm", "initial": 0, "kind": "number", "showOnStage": True},
            {"name": "lives", "label": "Mạng", "initial": 3, "kind": "number", "showOnStage": True},
            {"name": "time", "label": "Thời gian", "initial": 30, "kind": "countdown", "showOnStage": True, "unit": "giây"},
        ],
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -100, 0),
            _sprite("star", "star", "Ngôi sao", 50, 40),
            _sprite("rock", "rock", "Hòn đá", 120, -40),
        ],
        "checklist": [
            {
                "id": "if_star",
                "label": "Có khối Nếu chạm sao",
                "type": "has_condition",
                "params": {"kind": "touching_sprite", "target": "star"},
            }
        ],
        "project": {
            "enabled": True,
            "title": "Game của bé",
            "spritesMin": 2,
            "spritesMax": 4,
            "backdropsMin": 1,
            "palette": [
                "event_when_flag_clicked",
                "control_forever",
                "control_if",
                "control_end_game",
                "data_set_var",
                "data_change_var",
                "motion_fall_random",
                "motion_goto_random",
            ],
            "rules": {
                "speed": {"label": "Tốc độ rơi", "default": 1.5, "min": 0.5, "max": 3, "step": 0.25, "unit": "giây"},
                "winScore": {"label": "Điểm thắng", "default": 5, "min": 3, "max": 15, "step": 1},
                "lives": {"label": "Mạng", "default": 3, "min": 1, "max": 5, "step": 1},
                "time": {"label": "Thời gian", "default": 30, "min": 15, "max": 60, "step": 5, "unit": "giây"},
            },
            "templates": [
                {
                    "id": "catch",
                    "label": "Bắt sao",
                    "description": "Bắt sao rơi",
                    "initialProgram": {
                        "sprites": [
                            _sprite(
                                "monkey",
                                "monkey",
                                "Khỉ Con",
                                -100,
                                0,
                                scripts=[
                                    {
                                        "id": "tpl_m",
                                        "blocks": [
                                            blk("e1", "event_when_flag_clicked"),
                                            blk("s1", "data_set_var", variable="score", value=0),
                                        ],
                                    }
                                ],
                            ),
                            _sprite(
                                "star",
                                "star",
                                "Ngôi sao",
                                50,
                                120,
                                scripts=[
                                    {
                                        "id": "tpl_s",
                                        "blocks": [
                                            blk("e2", "event_when_flag_clicked"),
                                            blk("f1", "motion_fall_random", seconds=1.5, avoid=""),
                                        ],
                                    }
                                ],
                            ),
                        ],
                        "backdrop": "sky",
                        "backdrops": ["sky", "night"],
                        "meta": {
                            "templateId": "catch",
                            "rules": {"speed": 1.5, "winScore": 5, "lives": 3, "time": 30},
                        },
                    },
                }
            ],
            "requireName": True,
            "minCustomRules": 2,
            "checklist": [
                {
                    "id": "rules",
                    "label": "Có ít nhất 2 quy tắc riêng",
                    "type": "project_game_rules",
                    "params": {},
                }
            ],
        },
    }


# ---------- Schema validation ----------


def test_unit4_config_valid_and_invalid_fields():
    cfg = _unit4_config()
    assert validate_stage_config(cfg, for_publish=True)["errors"] == []

    # Condition references an unknown sprite
    bad = _unit4_config()
    bad["sprites"][0]["scripts"] = [
        {
            "id": "s1",
            "blocks": [
                blk("e1", "event_when_flag_clicked"),
                {
                    "id": "if1",
                    "op": "control_if",
                    "params": {"condition": {"kind": "touching_sprite", "target": "ghost"}},
                    "children": [],
                },
            ],
        }
    ]
    errs = validate_stage_config(bad)
    fields = [e["field"] for e in errs["errors"]]
    assert any(f.endswith(".params.condition") for f in fields)
    assert any("nhân vật cần chạm không tồn tại" in e["message"] for e in errs["errors"])

    # Compare with unknown variable + bad color zone
    bad2 = _unit4_config()
    bad2["sprites"][0]["scripts"] = [
        {
            "id": "s1",
            "blocks": [
                blk("e1", "event_when_flag_clicked"),
                {
                    "id": "if1",
                    "op": "control_if",
                    "params": {"condition": cond_compare("unknownVar", "gt", 3)},
                    "children": [],
                },
                {
                    "id": "if2",
                    "op": "control_if",
                    "params": {"condition": {"kind": "touching_color", "color": "nope"}},
                    "children": [],
                },
            ],
        }
    ]
    errs2 = validate_stage_config(bad2)["errors"]
    assert any('biến "unknownVar" chưa có trong bài' in e["message"] for e in errs2)
    assert any("vùng màu cần chạm không tồn tại" in e["message"] for e in errs2)

    # Variable select must exist in config.variables
    bad3 = _unit4_config()
    bad3["sprites"][0]["scripts"] = [
        {
            "id": "s1",
            "blocks": [
                blk("e1", "event_when_flag_clicked"),
                blk("s1", "data_change_var", variable="stamina", delta=1),
            ],
        }
    ]
    errs3 = validate_stage_config(bad3)["errors"]
    assert any(e["field"].endswith(".params.variable") for e in errs3)

    # Random range min > max
    bad4 = _unit4_config()
    bad4["sprites"][0]["scripts"] = [
        {
            "id": "s1",
            "blocks": [
                blk("e1", "event_when_flag_clicked"),
                blk(
                    "s1",
                    "data_set_var",
                    variable="score",
                    value={"kind": "random", "min": 10, "max": 2},
                ),
            ],
        }
    ]
    errs4 = validate_stage_config(bad4)["errors"]
    assert any("số ngẫu nhiên" in e["message"] for e in errs4)

    # Color zone bounds + duplicate variable names
    bad5 = _unit4_config()
    bad5["stage"]["colorZones"][0]["color"] = "red"
    bad5["variables"].append({"name": "score", "label": "Trùng", "initial": 1})
    errs5 = validate_stage_config(bad5)["errors"]
    assert any(e["field"] == "stage_config.stage.colorZones[0].color" for e in errs5)
    assert any("bị trùng" in e["message"] for e in errs5)

    # Project rule def invalid
    bad6 = _unit4_config()
    bad6["project"]["rules"]["speed"]["default"] = 99
    errs6 = validate_stage_config(bad6)["errors"]
    assert any(e["field"] == "stage_config.project.rules.speed.default" for e in errs6)

    # Template initial program uses a block outside the project palette
    bad7 = _unit4_config()
    bad7["project"]["templates"][0]["initialProgram"]["sprites"][0]["scripts"][0]["blocks"].append(
        blk("w1", "control_wait", seconds=1)
    )
    errs7 = validate_stage_config(bad7)["errors"]
    assert any(".initialProgram.sprites[0].scripts[0].blocks[2].op" in e["field"] for e in errs7)

    # Checklist params validated per type
    bad8 = _unit4_config()
    bad8["checklist"].append(
        {"id": "clock", "label": "Đồng hồ", "type": "clock_time_up", "params": {"variable": "score"}}
    )
    errs8 = validate_stage_config(bad8)["errors"]
    assert any(e["field"] == "stage_config.checklist[1].params.variable" for e in errs8)


# ---------- Evaluator: conditions, variables, touches ----------


def test_has_condition_and_variable_initialized():
    config = _unit4_config()
    items = [
        {"id": "cond", "type": "has_condition", "params": {"kind": "touching_sprite", "target": "star"}},
        {"id": "cond_key", "type": "has_condition", "params": {"kind": "key_pressed", "key": "ArrowUp"}},
        {"id": "init", "type": "variable_initialized", "params": {"variable": "score", "value": 0}},
    ]
    program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            blk("s0", "data_set_var", variable="score", value=0),
            {
                "id": "if1",
                "op": "control_if",
                "params": {"condition": {"kind": "touching_sprite", "target": "star"}},
                "children": [],
            },
        ]
    )
    report = {
        "variableEvents": [{"name": "score", "kind": "set", "value": 0, "time": 0.05}],
    }
    results = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report)}
    assert results == {"cond": True, "cond_key": False, "init": True}

    # Missing set block on replay -> first event is a change, checklist catches it
    program_no_reset = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            {
                "id": "if1",
                "op": "control_if",
                "params": {"condition": {"kind": "touching_sprite", "target": "star"}},
                "children": [],
            },
        ]
    )
    report_stale = {
        "variableEvents": [{"name": "score", "kind": "change", "delta": 1, "value": 4, "time": 0.2}]
    }
    results2 = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program_no_reset, report_stale)}
    assert results2["init"] is False


def test_score_matches_touches_and_once_per_touch():
    config = _unit4_config()
    items = [
        {
            "id": "once",
            "type": "var_once_per_touch",
            "params": {"variable": "score", "sprite": "monkey", "target": "star", "expected_delta": 1},
        },
        {
            "id": "match",
            "type": "score_matches_touches",
            "params": {"variable": "score", "sprite": "monkey", "target": "star", "expected_delta": 1},
        },
    ]
    program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            {
                "id": "if_star",
                "op": "control_if",
                "params": {"condition": {"kind": "touching_sprite", "target": "star"}},
                "children": [blk("inc", "data_change_var", variable="score", delta=1)],
            },
        ]
    )
    report = {
        "variableStarts": {"score": 0},
        "variableFinal": {"score": 2},
        "touches": [{"a": "monkey", "b": "star", "start": 0.2, "end": 0.5}, {"a": "monkey", "b": "star", "start": 0.8, "end": 1.0}],
        "variableEvents": [
            {"name": "score", "kind": "set", "value": 0, "time": 0.01},
            {"name": "score", "kind": "change", "delta": 1, "value": 1, "time": 0.3},
            {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 0.9},
        ],
    }
    results = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report)}
    assert results == {"once": True, "match": True}

    # Still overlapping -> multiple increments in one episode
    report_overlap = {
        **report,
        "variableFinal": {"score": 3},
        "variableEvents": [
            {"name": "score", "kind": "set", "value": 0, "time": 0.01},
            {"name": "score", "kind": "change", "delta": 1, "value": 1, "time": 0.3},
            {"name": "score", "kind": "change", "delta": 1, "value": 2, "time": 0.4},
            {"name": "score", "kind": "change", "delta": 1, "value": 3, "time": 0.9},
        ],
    }
    results2 = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_overlap)}
    assert results2 == {"once": False, "match": False}

    # Score not reset to 0 -> final does not match fresh base
    report_stale = {
        "variableStarts": {"score": 0},
        "variableFinal": {"score": 5},
        "touches": report["touches"],
        "variableEvents": [
            {"name": "score", "kind": "change", "delta": 1, "value": 4, "time": 0.3},
            {"name": "score", "kind": "change", "delta": 1, "value": 5, "time": 0.9},
        ],
    }
    results3 = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_stale)}
    assert results3["match"] is False


def test_returns_to_start_and_game_end_rules():
    config = _unit4_config()
    items = [
        {
            "id": "touch_if",
            "type": "has_condition",
            "params": {"kind": "touching_sprite", "target": "rock"},
        },
        {
            "id": "return",
            "type": "returns_to_start_after_touch",
            "params": {"sprite": "monkey", "target": "rock"},
        },
        {"id": "win", "type": "game_end", "params": {"result": "win"}},
        {"id": "lose", "type": "game_end", "params": {"result": "lose"}},
        {"id": "rules", "type": "game_end_rules", "params": {}},
    ]
    program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            blk("s0", "data_set_var", variable="score", value=0),
            blk("l0", "data_set_var", variable="lives", value=3),
            {
                "id": "if_touch",
                "op": "control_if",
                "params": {"condition": {"kind": "touching_sprite", "target": "rock"}},
                "children": [
                    blk("lv", "data_change_var", variable="lives", delta=-1),
                    blk("back", "motion_goto_xy", x=-100, y=0),
                ],
            },
            {
                "id": "if_win",
                "op": "control_if",
                "params": {"condition": cond_compare("score", "gt", 5)},
                "children": [blk("end_w", "control_end_game", result="win", text="Bé thắng rồi!")],
            },
            {
                "id": "if_else",
                "op": "control_if_else",
                "params": {"condition": cond_compare("lives", "eq", 0)},
                "children": [blk("end_l", "control_end_game", result="lose", text="Thử lại nhé!")],
                "elseChildren": [],
            },
        ]
    )
    report_win = {
        "touches": [{"a": "monkey", "b": "rock", "start": 0.4, "end": 0.7}],
        "gotoEvents": [{"spriteId": "monkey", "kind": "goto", "x": -100, "y": 0, "time": 0.8}],
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [{"result": "win", "text": "Bé thắng rồi!", "time": 1.2, "variables": {"score": 5, "lives": 3}}],
    }
    results = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_win)}
    assert results == {"touch_if": True, "return": True, "win": True, "lose": False, "rules": True}

    report_lose = {
        **report_win,
        "gameResult": "lose",
        "gameEnds": [{"result": "lose", "text": "Thử lại nhé!", "time": 2.0, "variables": {"score": 2, "lives": 0}}],
    }
    results2 = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_lose)}
    assert results2["lose"] is True
    assert results2["win"] is False
    assert results2["rules"] is True

    # Game ended but controls were not locked -> fail
    unlocked = {**report_win, "controlsLocked": False}
    results3 = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, unlocked)}
    assert results3["win"] is False
    assert results3["rules"] is False


def test_clock_speed_keys_bounds_and_spawns():
    config = _unit4_config()
    items = [
        {"id": "clock", "type": "clock_time_up", "params": {"variable": "time", "tolerance": 1.5}},
        {
            "id": "speed",
            "type": "speed_increases",
            "params": {"sprite": "star", "kind": "fall", "min_falls": 4, "ratio": 0.85},
        },
        {
            "id": "keys",
            "type": "key_continuous_move",
            "params": {"sprite": "monkey", "min_distance": 8},
        },
        {"id": "inside", "type": "sprite_inside_stage", "params": {"sprite": "monkey"}},
        {
            "id": "spawn",
            "type": "random_safe_spawn",
            "params": {"sprite": "star", "avoid": "monkey", "min": 2},
        },
    ]
    program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            blk("s0", "data_set_var", variable="speed", value=1.5),
            *[
                {
                    "id": f"key_{key}",
                    "op": "control_if",
                    "params": {"condition": {"kind": "key_pressed", "key": key}},
                    "children": [blk(f"move_{key}", "motion_move_xy", x=0, y=0)],
                }
                for key in ("ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown")
            ],
            {
                "id": "loop",
                "op": "control_repeat_until",
                "params": {"condition": cond_compare("time", "lt", 1)},
                "children": [
                    blk("chg", "data_change_var", variable="speed", delta=-0.2),
                    blk("end", "control_end_game", result="win", text="Hết giờ"),
                ],
            },
        ],
        star_blocks=[
            blk("e2", "event_when_flag_clicked"),
            blk("fall", "motion_fall_random", seconds={"kind": "variable", "name": "speed"}, avoid="monkey"),
            blk("spawn", "motion_goto_random", avoid="monkey"),
        ],
    )
    monkey_hold_positions = {
        "ArrowLeft": ((20, 0), (-20, 0)),
        "ArrowRight": ((-20, 0), (20, 0)),
        "ArrowUp": ((0, -20), (0, 20)),
        "ArrowDown": ((0, 20), (0, -20)),
    }
    key_holds = []
    for key, (start, end) in monkey_hold_positions.items():
        key_holds.append(
            {
                "key": key,
                "start": 0.1,
                "end": 0.6,
                "startPositions": {"monkey": {"x": start[0], "y": start[1]}},
                "endPositions": {"monkey": {"x": end[0], "y": end[1]}},
                "postPositions": {"monkey": {"x": end[0], "y": end[1]}},
                "insideStage": True,
                "samples": [
                    {"t": 0.2, "positions": {"monkey": {"x": start[0] + (end[0] - start[0]) * 0.3, "y": start[1] + (end[1] - start[1]) * 0.3}}},
                    {"t": 0.4, "positions": {"monkey": {"x": start[0] + (end[0] - start[0]) * 0.7, "y": start[1] + (end[1] - start[1]) * 0.7}}},
                ],
            }
        )
    report = {
        "controlsLocked": True,
        "gameEnds": [{"result": "win", "text": "Hết giờ", "time": 30.2, "variables": {"time": 0}}],
        "glides": [
            {"spriteId": "star", "kind": "fall", "start": 0.0, "duration": 1.4},
            {"spriteId": "star", "kind": "fall", "start": 1.6, "duration": 1.2},
            {"spriteId": "star", "kind": "fall", "start": 3.0, "duration": 0.9},
            {"spriteId": "star", "kind": "fall", "start": 4.2, "duration": 0.7},
        ],
        "keyHolds": key_holds,
        "boundsViolations": [],
        "finalPositions": {"monkey": {"x": 0, "y": 0}},
        "spawns": [
            {"spriteId": "star", "avoid": "monkey", "x": 100, "y": 120, "safe": True, "inBounds": True, "overlapsAvoid": False},
            {"spriteId": "star", "avoid": "monkey", "x": -80, "y": 90, "safe": True, "inBounds": True, "overlapsAvoid": False},
        ],
    }
    results = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report)}
    assert results == {"clock": True, "speed": True, "keys": True, "inside": True, "spawn": True}

    # Countdown ended too early -> clock fails
    report_early = {**report, "gameEnds": [{"result": "win", "time": 10.0, "variables": {"time": 20}}]}
    results_early = {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_early)}
    assert results_early["clock"] is False

    # Equal fall durations -> speed fails
    report_same_speed = {
        **report,
        "glides": [{"spriteId": "star", "kind": "fall", "start": i * 1.5, "duration": 1.2} for i in range(4)],
    }
    assert {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_same_speed)}["speed"] is False

    # Teleport key hold (no samples) -> keys fails
    report_teleport = {
        **report,
        "keyHolds": [
            {**h, "samples": []} for h in key_holds
        ],
    }
    assert {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_teleport)}["keys"] is False

    # Out of bounds / violation -> inside fails
    report_out = {**report, "boundsViolations": [{"spriteId": "monkey", "x": 260, "y": 0, "time": 0.4}]}
    assert {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_out)}["inside"] is False
    report_edge = {**report, "finalPositions": {"monkey": {"x": 230, "y": 0}}}
    assert {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_edge)}["inside"] is False

    # Overlapping avoid -> spawn fails
    report_overlap = {
        **report,
        "spawns": [
            {"spriteId": "star", "avoid": "monkey", "x": 100, "y": 120, "safe": True, "inBounds": True, "overlapsAvoid": False},
            {"spriteId": "star", "avoid": "monkey", "x": 0, "y": 0, "safe": False, "inBounds": True, "overlapsAvoid": True},
        ],
    }
    assert {r["id"]: r["passed"] for r in evaluate_checklist(items, config, program, report_overlap)}["spawn"] is False


def test_project_game_rules_and_logic():
    config = _unit4_config()
    rule_items = [{"id": "rules", "type": "project_game_rules", "params": {}}]
    logic_items = [{"id": "logic", "type": "project_has_game_logic", "params": {"variables": ["score", "lives"]}}]

    project_program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            blk("s0", "data_set_var", variable="score", value=0),
            blk("l0", "data_set_var", variable="lives", value=2),
            {
                "id": "if1",
                "op": "control_if",
                "params": {"condition": cond_compare("score", "gt", 8)},
                "children": [blk("end", "control_end_game", result="win", text="Thắng")],
            },
        ],
        meta={
            "name": "Bắt sao nhanh",
            "templateId": "catch",
            "rules": {"speed": 0.75, "winScore": 8, "lives": 2, "time": 30},
        },
    )
    report = {
        "gameResult": "win",
        "controlsLocked": True,
        "gameEnds": [{"result": "win", "text": "Thắng", "time": 3.0, "variables": {"score": 8}}],
    }
    results = {r["id"]: r["passed"] for r in evaluate_checklist(rule_items + logic_items, config, project_program, report)}
    # 3 rules differ from template defaults (speed, winScore, lives) >= 2
    assert results == {"rules": True, "logic": True}

    # All-default choices must fail
    default_program = {
        **project_program,
        "meta": {
            "name": "Bắt sao nhanh",
            "templateId": "catch",
            "rules": {"speed": 1.5, "winScore": 5, "lives": 3, "time": 30},
        },
    }
    results_default = {
        r["id"]: r["passed"] for r in evaluate_checklist(rule_items + logic_items, config, default_program, report)
    }
    assert results_default["rules"] is False

    # Missing name fails
    no_name = {**project_program, "meta": {**project_program["meta"], "name": "   "}}
    results_no_name = {r["id"]: r["passed"] for r in evaluate_checklist(rule_items, config, no_name, report)}
    assert results_no_name["rules"] is False

    # Only one custom rule fails minCustomRules = 2
    one_custom = {
        **project_program,
        "meta": {**project_program["meta"], "rules": {"speed": 0.75, "winScore": 5, "lives": 3, "time": 30}},
    }
    assert {r["id"]: r["passed"] for r in evaluate_checklist(rule_items, config, one_custom, report)}["rules"] is False

    # No gameResult/lock -> logic fails
    assert {
        r["id"]: r["passed"] for r in evaluate_checklist(logic_items, config, project_program, {"gameResult": None})
    }["logic"] is False


# ---------- End-to-end submission (project mode) ----------


class _Lesson:
    def __init__(self, config):
        self.stage_config_json = config
        self.hints_json = ["Gợi ý 1", "Gợi ý 2"]


def test_evaluate_stage_submission_lesson_and_project_modes():
    # Lesson mode (non-project)
    cfg = _unit4_config()
    cfg["project"]["enabled"] = False
    lesson = _Lesson(cfg)
    program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            blk("s0", "data_set_var", variable="score", value=0),
            {
                "id": "if1",
                "op": "control_if",
                "params": {"condition": {"kind": "touching_sprite", "target": "star"}},
                "children": [],
            },
        ]
    )
    report = {"variableEvents": [{"name": "score", "kind": "set", "value": 0, "time": 0.05}]}
    ok, message, hint, results = evaluate_stage_submission(
        lesson, {"program": program, "runReport": report}
    )
    assert ok is True
    assert "hoàn thành" in message
    assert results and all(r["passed"] for r in results)
    assert hint is None

    # Missing program
    ok2, message2, _, results2 = evaluate_stage_submission(lesson, {})
    assert ok2 is False and results2 == [] and "Chưa có chương trình" in message2

    # Block outside palette
    outside = _program(monkey_blocks=[blk("e1", "event_when_flag_clicked"), blk("t", "motion_turn_right", degrees=15)])
    ok3, message3, _, _ = evaluate_stage_submission(lesson, {"program": outside, "runReport": report})
    assert ok3 is False and "bảng khối" in message3

    # Project mode requires both parts
    project_cfg = _unit4_config()
    project_lesson = _Lesson(project_cfg)
    ok4, message4, _, _ = evaluate_stage_submission(project_lesson, {"debug": {"program": program}})
    assert ok4 is False and "dự án" in message4 and "gỡ lỗi" in message4

    # Project mode passes when both parts satisfy their checklists
    project_program = _program(
        monkey_blocks=[
            blk("e1", "event_when_flag_clicked"),
            blk("s0", "data_set_var", variable="score", value=0),
            {
                "id": "if1",
                "op": "control_if",
                "params": {"condition": {"kind": "touching_sprite", "target": "star"}},
                "children": [],
            },
            {
                "id": "if2",
                "op": "control_if",
                "params": {"condition": cond_compare("score", "gt", 8)},
                "children": [blk("end", "control_end_game", result="win", text="Thắng")],
            },
        ],
        meta={
            "name": "Bắt sao nhanh",
            "templateId": "catch",
            "rules": {"speed": 0.75, "winScore": 8, "lives": 2, "time": 30},
        },
    )
    project_cfg_pass = _unit4_config()
    project_cfg_pass["project"]["checklist"].append(
        {"id": "logic", "label": "Game có logic thắng thua", "type": "project_has_game_logic", "params": {}}
    )
    ok5, message5, _, results5 = evaluate_stage_submission(
        _Lesson(project_cfg_pass),
        {
            "debug": {"program": program, "runReport": report},
            "project": {
                "program": project_program,
                "runReport": {"gameResult": "win", "controlsLocked": True, "gameEnds": [{"result": "win", "time": 1.0}]},
            },
        },
    )
    assert ok5 is True, message5
    assert all(r["passed"] for r in results5)
