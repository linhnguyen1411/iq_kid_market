"""Nạp Unit 4 · Trò chơi và logic (6 bài sân khấu, trạng thái nháp).

Chạy tay:  python -m app.seed_unit4
Cập nhật lại nội dung đã có:  python -m app.seed_unit4 --update

Idempotent: khóa học sc6 và 6 bài được nhận diện theo lesson_code; chạy lại không
tạo bản trùng và không tự ý đổi trạng thái xuất bản của bài đã có.
"""
from __future__ import annotations

import argparse
import json
import sys
from typing import Any

from sqlalchemy.orm import Session

from . import models
from .stage_schema import ENGINE_STAGE, validate_stage_config, validate_stage_lesson_meta

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

UNIT4_COURSE_ID = "sc6"
UNIT4_COURSE = {
    "id": UNIT4_COURSE_ID,
    "title": "Unit 4 · Trò chơi và logic",
    "description": (
        "Tự làm game tương tác: cảm biến chạm, điều kiện nếu / nếu-không-thì, phép so sánh, "
        "số ngẫu nhiên, biến điểm – mạng – thời gian và vòng lặp có điều kiện (lớp 3–4)."
    ),
    "thumbnail": "🎮",
    "difficulty": "Cơ bản",
    "course_type": "stage_story",
    "price": 0,
}

COSTUMES: dict[str, list[str]] = {
    "monkey": ["cheer", "run", "celebrate", "think", "surprise"],
    "cat": ["normal", "happy", "dizzy", "active"],
    "robot": ["normal", "happy", "dizzy", "active"],
    "astronaut": ["normal", "happy", "dizzy", "active"],
    "star": ["normal"],
    "rock": ["normal"],
    "bug": ["normal"],
}

DIRECTION_KEYS: tuple[tuple[str, int, int], ...] = (
    ("ArrowLeft", -1, 0),
    ("ArrowRight", 1, 0),
    ("ArrowUp", 0, 1),
    ("ArrowDown", 0, -1),
)

PROJECT_PALETTE = [
    "event_when_flag_clicked",
    "event_when_sprite_clicked",
    "event_when_key_pressed",
    "control_forever",
    "control_if",
    "control_if_else",
    "control_repeat_until",
    "control_wait",
    "control_end_game",
    "motion_move_xy",
    "motion_goto_xy",
    "motion_glide_to_xy",
    "motion_goto_random",
    "motion_fall_random",
    "data_set_var",
    "data_change_var",
    "data_show_var",
    "data_hide_var",
    "looks_hide",
    "looks_show",
    "looks_say_for",
    "sound_play",
]


def _sprite(
    sid: str,
    character: str,
    name: str,
    x: float,
    y: float,
    direction: int = 90,
    size: int = 100,
    scripts: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    costumes = COSTUMES[character]
    return {
        "id": sid,
        "character": character,
        "name": name,
        "costume": costumes[0],
        "costumes": list(costumes),
        "x": x,
        "y": y,
        "direction": direction,
        "size": size,
        "visible": True,
        "scripts": scripts or [],
    }


def _block(
    bid: str,
    op: str,
    params: dict[str, Any] | None = None,
    children: list[dict[str, Any]] | None = None,
    else_children: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    block: dict[str, Any] = {"id": bid, "op": op, "params": params or {}}
    if children is not None:
        block["children"] = children
    if else_children is not None:
        block["elseChildren"] = else_children
    return block


def _script(script_id: str, blocks: list[dict[str, Any]]) -> dict[str, Any]:
    return {"id": script_id, "blocks": blocks}


def _key(key: str) -> dict[str, Any]:
    return {"kind": "key_pressed", "key": key}


def _touch(target: str) -> dict[str, Any]:
    return {"kind": "touching_sprite", "target": target}


def _var(name: str) -> dict[str, Any]:
    return {"kind": "variable", "name": name}


def _num(value: float) -> dict[str, Any]:
    return {"kind": "number", "value": value}


def _compare(left: dict[str, Any], op: str, right: dict[str, Any]) -> dict[str, Any]:
    return {"kind": "compare", "left": left, "op": op, "right": right}


def _key_moves(prefix: str, step: int) -> list[dict[str, Any]]:
    blocks: list[dict[str, Any]] = []
    for idx, (key, dx, dy) in enumerate(DIRECTION_KEYS):
        blocks.append(
            _block(
                f"{prefix}_k{idx}",
                "control_if",
                {"condition": _key(key)},
                children=[
                    _block(f"{prefix}_m{idx}", "motion_move_xy", {"dx": dx * step, "dy": dy * step})
                ],
            )
        )
    return blocks


# ---------------------------------------------------------------------------
# Lesson 1 — Điều khiển Khỉ Con
# ---------------------------------------------------------------------------


def _lesson1_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_forever",
            "control_if",
            "motion_move_xy",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"]},
        "sprites": [_sprite("monkey", "monkey", "Khỉ Con", -80, 0)],
        "messages": [],
        "checklist": [
            {
                "id": "flag_event",
                "label": "Có kịch bản bắt đầu bằng 'Khi bấm cờ xanh'",
                "type": "sprites_with_event",
                "params": {"event": "event_when_flag_clicked", "min_sprites": 1},
            },
            {
                "id": "flag_loop",
                "label": "Dùng vòng lặp 'Lặp mãi' để kiểm tra phím liên tục",
                "type": "has_block",
                "params": {"op": "control_forever", "min": 1},
            },
            {
                "id": "key_conditions",
                "label": "Có đủ điều kiện cho 4 phím mũi tên",
                "type": "has_condition",
                "params": {
                    "kind": "key_pressed",
                    "min": 4,
                    "keys": ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"],
                },
            },
            {
                "id": "move_xy",
                "label": "Có khối di chuyển theo x, y",
                "type": "has_block",
                "params": {"op": "motion_move_xy", "min": 1},
            },
            {
                "id": "keys_move",
                "label": "Giữ mỗi phím mũi tên thì Khỉ Con đi liên tục, nhả phím thì dừng",
                "type": "key_continuous_move",
                "params": {
                    "sprite": "monkey",
                    "keys": ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"],
                    "min_distance": 8,
                    "stop_tolerance": 25,
                },
            },
            {
                "id": "inside",
                "label": "Khỉ Con luôn nằm trong sân khấu, không đi ra ngoài",
                "type": "sprite_inside_stage",
                "params": {"sprite": "monkey"},
            },
        ],
    }


# ---------------------------------------------------------------------------
# Lesson 2 — Chạm là thắng
# ---------------------------------------------------------------------------


def _lesson2_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_forever",
            "control_if",
            "control_if_else",
            "motion_move_xy",
            "motion_goto_xy",
            "motion_goto_random",
            "looks_hide",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"], "showStartMarker": True},
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -150, -100),
            _sprite("star", "star", "Ngôi sao", 140, 90),
            _sprite("rock", "rock", "Hòn đá", 120, -100),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "touch_conditions",
                "label": "Dùng cảm biến chạm cho cả Ngôi sao và Hòn đá",
                "type": "has_condition",
                "params": {"kind": "touching_sprite", "min": 2},
            },
            {
                "id": "star_hide",
                "label": "Chạm Ngôi sao thì Ngôi sao biến mất",
                "type": "has_block",
                "params": {"op": "looks_hide", "min": 1},
            },
            {
                "id": "star_sound",
                "label": "Chạm Ngôi sao có phát tiếng reo",
                "type": "has_block",
                "params": {"op": "sound_play", "min": 1},
            },
            {
                "id": "star_say",
                "label": "Chạm Ngôi sao có lời chúc mừng",
                "type": "has_block",
                "params": {"op": "looks_say_for", "min": 1},
            },
            {
                "id": "rock_return",
                "label": "Chạm Hòn đá thì Khỉ Con quay về vị trí xuất phát",
                "type": "returns_to_start_after_touch",
                "params": {
                    "sprite": "monkey",
                    "target": "rock",
                    "start_x": -150,
                    "start_y": -100,
                    "min": 1,
                },
            },
        ],
    }


# ---------------------------------------------------------------------------
# Lesson 3 — Săn sao tính điểm
# ---------------------------------------------------------------------------


def _lesson3_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_forever",
            "control_if",
            "motion_move_xy",
            "motion_goto_random",
            "data_set_var",
            "data_change_var",
            "data_show_var",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {"backdrop": "night", "backdrops": ["night"]},
        "variables": [
            {"name": "score", "label": "Điểm", "initial": 0, "kind": "number", "showOnStage": True}
        ],
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -150, -100),
            _sprite("star", "star", "Ngôi sao", 140, 100),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "reset_score",
                "label": "Điểm được đặt về 0 khi bắt đầu ván",
                "type": "variable_initialized",
                "params": {"variable": "score", "value": 0},
            },
            {
                "id": "score_once",
                "label": "Mỗi lần chạm Ngôi sao chỉ cộng 1 điểm, kể cả khi đang chồng lên nhau",
                "type": "var_once_per_touch",
                "params": {
                    "variable": "score",
                    "sprite": "monkey",
                    "target": "star",
                    "max_per_touch": 1,
                    "min_touches": 1,
                    "expected_delta": 1,
                },
            },
            {
                "id": "score_sync",
                "label": "Điểm cuối cùng khớp đúng với số lần chạm sao",
                "type": "score_matches_touches",
                "params": {
                    "variable": "score",
                    "sprite": "monkey",
                    "target": "star",
                    "expected_delta": 1,
                    "min_touches": 1,
                    "max_per_touch": 1,
                },
            },
            {
                "id": "spawn_safe",
                "label": "Ngôi sao xuất hiện lại ở chỗ ngẫu nhiên, an toàn, không đè lên Khỉ Con",
                "type": "random_safe_spawn",
                "params": {"sprite": "star", "avoid": "monkey", "min": 2, "distinct_min": 2},
            },
            {
                "id": "show_score",
                "label": "Biến Điểm được hiện trên sân khấu",
                "type": "has_block",
                "params": {"op": "data_show_var", "min": 1},
            },
        ],
    }


# ---------------------------------------------------------------------------
# Lesson 4 — Ba mạng và thắng thua
# ---------------------------------------------------------------------------


def _lesson4_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_forever",
            "control_if",
            "control_if_else",
            "control_end_game",
            "motion_move_xy",
            "motion_goto_xy",
            "motion_goto_random",
            "data_set_var",
            "data_change_var",
            "data_show_var",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"], "showStartMarker": True},
        "variables": [
            {"name": "score", "label": "Điểm", "initial": 0, "kind": "number", "showOnStage": True},
            {"name": "lives", "label": "Mạng", "initial": 3, "kind": "number", "showOnStage": True},
        ],
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -150, -100),
            _sprite("star", "star", "Ngôi sao", 140, 100),
            _sprite("rock", "rock", "Hòn đá", 120, -100),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "reset_score",
                "label": "Điểm được đặt về 0 khi bắt đầu ván",
                "type": "variable_initialized",
                "params": {"variable": "score", "value": 0},
            },
            {
                "id": "reset_lives",
                "label": "Mạng được đặt về 3 khi bắt đầu ván",
                "type": "variable_initialized",
                "params": {"variable": "lives", "value": 3},
            },
            {
                "id": "score_once",
                "label": "Mỗi lần chạm Ngôi sao chỉ cộng 1 điểm",
                "type": "var_once_per_touch",
                "params": {
                    "variable": "score",
                    "sprite": "monkey",
                    "target": "star",
                    "max_per_touch": 1,
                    "min_touches": 1,
                    "expected_delta": 1,
                },
            },
            {
                "id": "lives_once",
                "label": "Mỗi lần chạm Hòn đá chỉ trừ 1 mạng",
                "type": "var_once_per_touch",
                "params": {
                    "variable": "lives",
                    "sprite": "monkey",
                    "target": "rock",
                    "max_per_touch": 1,
                    "min_touches": 1,
                    "expected_delta": -1,
                },
            },
            {
                "id": "rock_return",
                "label": "Chạm Hòn đá thì Khỉ Con quay về vị trí xuất phát",
                "type": "returns_to_start_after_touch",
                "params": {
                    "sprite": "monkey",
                    "target": "rock",
                    "start_x": -150,
                    "start_y": -100,
                    "min": 1,
                },
            },
            {
                "id": "win_compare",
                "label": "So sánh Điểm với 5 để biết lúc thắng",
                "type": "has_condition",
                "params": {"kind": "compare", "variable": "score", "op": "eq", "value": 5, "min": 1},
            },
            {
                "id": "lose_compare",
                "label": "So sánh Mạng với 0 để biết lúc thua",
                "type": "has_condition",
                "params": {"kind": "compare", "variable": "lives", "op": "eq", "value": 0, "min": 1},
            },
            {
                "id": "if_else_compare",
                "label": "Dùng khối Nếu-không-thì với phép so sánh cho thắng/thua",
                "type": "has_condition",
                "params": {"block_ops": ["control_if_else"], "kind": "compare", "min": 1},
            },
            {
                "id": "end_rules",
                "label": "Thắng khi đủ 5 điểm, thua khi hết 0 mạng, có màn hình kết thúc và khóa điều khiển",
                "type": "game_end_rules",
                "params": {
                    "win_variable": "score",
                    "win_value": 5,
                    "lose_variable": "lives",
                    "lose_value": 0,
                },
            },
            {
                "id": "end_screen",
                "label": "Game thực sự kết thúc bằng màn hình thắng hoặc thua",
                "type": "game_end",
                "params": {"min": 1},
            },
        ],
    }


# ---------------------------------------------------------------------------
# Lesson 5 — Đua với đồng hồ
# ---------------------------------------------------------------------------


def _lesson5_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_forever",
            "control_repeat_until",
            "control_if",
            "control_wait",
            "control_end_game",
            "motion_move_xy",
            "motion_goto_xy",
            "motion_fall_random",
            "data_set_var",
            "data_change_var",
            "data_show_var",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {"backdrop": "sky", "backdrops": ["sky"]},
        "variables": [
            {"name": "score", "label": "Điểm", "initial": 0, "kind": "number", "showOnStage": True},
            {
                "name": "time",
                "label": "Thời gian",
                "initial": 30,
                "kind": "countdown",
                "showOnStage": True,
                "unit": "giây",
            },
            {
                "name": "speed",
                "label": "Giây mỗi lần rơi",
                "initial": 1.5,
                "kind": "number",
                "showOnStage": True,
                "unit": "giây",
                "min": 0.5,
            },
        ],
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -150, -110),
            _sprite("star", "star", "Ngôi sao", 0, 140),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "reset_score",
                "label": "Điểm được đặt về 0 khi bắt đầu ván",
                "type": "variable_initialized",
                "params": {"variable": "score", "value": 0},
            },
            {
                "id": "score_once",
                "label": "Mỗi lần chạm Ngôi sao chỉ cộng 1 điểm",
                "type": "var_once_per_touch",
                "params": {
                    "variable": "score",
                    "sprite": "monkey",
                    "target": "star",
                    "max_per_touch": 1,
                    "min_touches": 1,
                    "expected_delta": 1,
                },
            },
            {
                "id": "score_sync",
                "label": "Điểm cuối cùng khớp đúng với số sao bé bắt được",
                "type": "score_matches_touches",
                "params": {
                    "variable": "score",
                    "sprite": "monkey",
                    "target": "star",
                    "expected_delta": 1,
                    "min_touches": 1,
                    "max_per_touch": 1,
                },
            },
            {
                "id": "speed_up",
                "label": "Sao rơi nhanh dần về nửa sau của ván",
                "type": "speed_increases",
                "params": {"sprite": "star", "kind": "fall", "min_falls": 4, "ratio": 0.85},
            },
            {
                "id": "clock",
                "label": "Đồng hồ đếm ngược 30 giây và hết giờ thì game kết thúc",
                "type": "clock_time_up",
                "params": {"variable": "time", "tolerance": 1.5},
            },
            {
                "id": "end_screen",
                "label": "Game kết thúc bằng màn hình kết quả và khóa điều khiển",
                "type": "game_end",
                "params": {"min": 1},
            },
        ],
    }


# ---------------------------------------------------------------------------
# Lesson 6 — Bắt bọ game lỗi và dự án Game của bé
# ---------------------------------------------------------------------------


def _lesson6_debug_scripts() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    monkey_script = _script(
        "u4l6_dbg_monkey_script",
        [
            _block("u4l6_dbg_m_flag", "event_when_flag_clicked"),
            # Cố ý thiếu "Đặt Điểm = 0" ở đây (lỗi 2: chơi lại vẫn còn điểm cũ).
            _block("u4l6_dbg_m_lives3", "data_set_var", {"variable": "lives", "value": 3}),
            _block(
                "u4l6_dbg_m_loop",
                "control_forever",
                children=[
                    *_key_moves("u4l6_dbg_m_key", 8),
                    _block(
                        "u4l6_dbg_m_rock_if",
                        "control_if",
                        {"condition": _touch("rock")},
                        children=[
                            # Lỗi 3: so sánh "lives > 3" không bao giờ đúng khi mạng bắt đầu từ 3.
                            _block(
                                "u4l6_dbg_m_lives_if",
                                "control_if",
                                {"condition": _compare(_var("lives"), "gt", _num(3))},
                                children=[
                                    _block(
                                        "u4l6_dbg_m_lives_delta",
                                        "data_change_var",
                                        {"variable": "lives", "delta": -1},
                                    )
                                ],
                            ),
                            _block("u4l6_dbg_m_back", "motion_goto_xy", {"x": -150, "y": -100}),
                        ],
                    ),
                    _block(
                        "u4l6_dbg_m_lose_if",
                        "control_if",
                        {"condition": _compare(_var("lives"), "eq", _num(0))},
                        children=[
                            _block(
                                "u4l6_dbg_m_lose_end",
                                "control_end_game",
                                {"result": "lose", "text": "Hết mạng rồi! Thử lại nhé!"},
                            )
                        ],
                    ),
                    _block(
                        "u4l6_dbg_m_win_if",
                        "control_if",
                        {"condition": _compare(_var("score"), "eq", _num(5))},
                        children=[
                            _block(
                                "u4l6_dbg_m_win_end",
                                "control_end_game",
                                {"result": "win", "text": "Thắng rồi! Bé giỏi quá!"},
                            )
                        ],
                    ),
                ],
            ),
        ],
    )
    star_script = _script(
        "u4l6_dbg_star_script",
        [
            _block("u4l6_dbg_s_flag", "event_when_flag_clicked"),
            _block(
                "u4l6_dbg_s_loop",
                "control_forever",
                children=[
                    _block(
                        "u4l6_dbg_s_touch_if",
                        "control_if",
                        {"condition": _touch("monkey")},
                        children=[
                            # Lỗi 1: không dịch chuyển/chờ nên điểm tăng liên tục khi còn chồng nhau.
                            _block(
                                "u4l6_dbg_s_score_delta",
                                "data_change_var",
                                {"variable": "score", "delta": 1},
                            )
                        ],
                    )
                ],
            ),
        ],
    )
    return monkey_script["blocks"], star_script["blocks"]


def _template_meta(template_id: str) -> dict[str, Any]:
    return {
        "templateId": template_id,
        "rules": {"speed": 1.5, "winScore": 5, "lives": 3, "time": 30},
    }


def _project_templates() -> list[dict[str, Any]]:
    catch_program = {
        "backdrop": "sky",
        "backdrops": ["sky", "night"],
        "meta": _template_meta("catch"),
        "sprites": [
            _sprite(
                "monkey",
                "monkey",
                "Khỉ Con",
                0,
                -140,
                scripts=[
                    _script(
                        "tpl_catch_monkey",
                        [
                            _block("u4p_catch_m_flag", "event_when_flag_clicked"),
                            _block("u4p_catch_m_score0", "data_set_var", {"variable": "score", "value": 0}),
                            _block(
                                "u4p_catch_m_loop",
                                "control_forever",
                                children=[
                                    *_key_moves("u4p_catch_m_key", 8),
                                    _block(
                                        "u4p_catch_m_rock_if",
                                        "control_if",
                                        {"condition": _touch("rock")},
                                        children=[
                                            _block(
                                                "u4p_catch_m_lives_delta",
                                                "data_change_var",
                                                {"variable": "lives", "delta": -1},
                                            ),
                                            _block("u4p_catch_m_back", "motion_goto_xy", {"x": 0, "y": -140}),
                                        ],
                                    ),
                                    _block(
                                        "u4p_catch_m_lose_if",
                                        "control_if",
                                        {"condition": _compare(_var("lives"), "eq", _num(0))},
                                        children=[
                                            _block(
                                                "u4p_catch_m_lose_end",
                                                "control_end_game",
                                                {"result": "lose", "text": "Hết mạng rồi! Thử lại nhé!"},
                                            )
                                        ],
                                    ),
                                    _block(
                                        "u4p_catch_m_win_if",
                                        "control_if",
                                        {
                                            "condition": _compare(_var("score"), "eq", _var("winScore"))
                                        },
                                        children=[
                                            _block(
                                                "u4p_catch_m_win_end",
                                                "control_end_game",
                                                {"result": "win", "text": "Thắng rồi! Bé giỏi quá!"},
                                            )
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    )
                ],
            ),
            _sprite(
                "star",
                "star",
                "Ngôi sao",
                0,
                140,
                scripts=[
                    _script(
                        "tpl_catch_star",
                        [
                            _block("u4p_catch_s_flag", "event_when_flag_clicked"),
                            _block(
                                "u4p_catch_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "u4p_catch_s_fall",
                                        "motion_fall_random",
                                        {"seconds": _var("speed"), "avoid": ""},
                                    ),
                                    _block(
                                        "u4p_catch_s_touch_if",
                                        "control_if",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block(
                                                "u4p_catch_s_score_delta",
                                                "data_change_var",
                                                {"variable": "score", "delta": 1},
                                            ),
                                            _block("u4p_catch_s_sound", "sound_play", {"sound": "chime"}),
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    )
                ],
            ),
            _sprite("rock", "rock", "Hòn đá", 170, 120),
        ],
    }

    chase_program = {
        "backdrop": "forest",
        "backdrops": ["forest", "mountain"],
        "meta": _template_meta("chase"),
        "sprites": [
            _sprite(
                "monkey",
                "monkey",
                "Khỉ Con",
                -140,
                -100,
                scripts=[
                    _script(
                        "tpl_chase_monkey",
                        [
                            _block("u4p_chase_m_flag", "event_when_flag_clicked"),
                            _block("u4p_chase_m_score0", "data_set_var", {"variable": "score", "value": 0}),
                            _block(
                                "u4p_chase_m_loop",
                                "control_forever",
                                children=[
                                    *_key_moves("u4p_chase_m_key", 10),
                                    _block(
                                        "u4p_chase_m_rock_if",
                                        "control_if",
                                        {"condition": _touch("rock")},
                                        children=[
                                            _block(
                                                "u4p_chase_m_lives_delta",
                                                "data_change_var",
                                                {"variable": "lives", "delta": -1},
                                            ),
                                            _block(
                                                "u4p_chase_m_back", "motion_goto_xy", {"x": -140, "y": -100}
                                            ),
                                        ],
                                    ),
                                    _block(
                                        "u4p_chase_m_lose_if",
                                        "control_if",
                                        {"condition": _compare(_var("lives"), "eq", _num(0))},
                                        children=[
                                            _block(
                                                "u4p_chase_m_lose_end",
                                                "control_end_game",
                                                {"result": "lose", "text": "Hết mạng rồi! Thử lại nhé!"},
                                            )
                                        ],
                                    ),
                                    _block(
                                        "u4p_chase_m_win_if",
                                        "control_if",
                                        {
                                            "condition": _compare(_var("score"), "eq", _var("winScore"))
                                        },
                                        children=[
                                            _block(
                                                "u4p_chase_m_win_end",
                                                "control_end_game",
                                                {"result": "win", "text": "Thắng rồi! Bé giỏi quá!"},
                                            )
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    )
                ],
            ),
            _sprite(
                "star",
                "star",
                "Ngôi sao",
                130,
                80,
                scripts=[
                    _script(
                        "tpl_chase_star",
                        [
                            _block("u4p_chase_s_flag", "event_when_flag_clicked"),
                            _block(
                                "u4p_chase_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "u4p_chase_s_touch_if",
                                        "control_if",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block(
                                                "u4p_chase_s_score_delta",
                                                "data_change_var",
                                                {"variable": "score", "delta": 1},
                                            ),
                                            _block("u4p_chase_s_sound", "sound_play", {"sound": "pop"}),
                                            _block(
                                                "u4p_chase_s_jump_away",
                                                "motion_goto_random",
                                                {"avoid": "monkey"},
                                            ),
                                        ],
                                    ),
                                    _block(
                                        "u4p_chase_s_wait",
                                        "control_wait",
                                        {"seconds": _var("speed")},
                                    ),
                                    _block(
                                        "u4p_chase_s_jump",
                                        "motion_goto_random",
                                        {"avoid": "monkey"},
                                    ),
                                ],
                            ),
                        ],
                    )
                ],
            ),
            _sprite("rock", "rock", "Hòn đá", 170, -140),
        ],
    }

    pong_program = {
        "backdrop": "space",
        "backdrops": ["space", "city"],
        "meta": _template_meta("pong"),
        "sprites": [
            _sprite(
                "monkey",
                "monkey",
                "Khỉ Con",
                -200,
                0,
                scripts=[
                    _script(
                        "tpl_pong_monkey",
                        [
                            _block("u4p_pong_m_flag", "event_when_flag_clicked"),
                            _block("u4p_pong_m_score0", "data_set_var", {"variable": "score", "value": 0}),
                            _block(
                                "u4p_pong_m_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "u4p_pong_m_up_if",
                                        "control_if",
                                        {"condition": _key("ArrowUp")},
                                        children=[
                                            _block("u4p_pong_m_up_go", "motion_move_xy", {"dx": 0, "dy": 6})
                                        ],
                                    ),
                                    _block(
                                        "u4p_pong_m_down_if",
                                        "control_if",
                                        {"condition": _key("ArrowDown")},
                                        children=[
                                            _block(
                                                "u4p_pong_m_down_go", "motion_move_xy", {"dx": 0, "dy": -6}
                                            )
                                        ],
                                    ),
                                    _block(
                                        "u4p_pong_m_lose_if",
                                        "control_if",
                                        {"condition": _compare(_var("lives"), "eq", _num(0))},
                                        children=[
                                            _block(
                                                "u4p_pong_m_lose_end",
                                                "control_end_game",
                                                {"result": "lose", "text": "Hết mạng rồi! Thử lại nhé!"},
                                            )
                                        ],
                                    ),
                                    _block(
                                        "u4p_pong_m_win_if",
                                        "control_if",
                                        {
                                            "condition": _compare(_var("score"), "eq", _var("winScore"))
                                        },
                                        children=[
                                            _block(
                                                "u4p_pong_m_win_end",
                                                "control_end_game",
                                                {"result": "win", "text": "Thắng rồi! Bé giỏi quá!"},
                                            )
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    )
                ],
            ),
            _sprite(
                "star",
                "star",
                "Ngôi sao",
                190,
                0,
                scripts=[
                    _script(
                        "tpl_pong_star",
                        [
                            _block("u4p_pong_s_flag", "event_when_flag_clicked"),
                            _block(
                                "u4p_pong_s_loop",
                                "control_forever",
                                children=[
                                    _block(
                                        "u4p_pong_s_glide_left",
                                        "motion_glide_to_xy",
                                        {
                                            "x": -190,
                                            "y": {"kind": "random", "min": -120, "max": 120},
                                            "seconds": _var("speed"),
                                        },
                                    ),
                                    _block(
                                        "u4p_pong_s_hit_if",
                                        "control_if_else",
                                        {"condition": _touch("monkey")},
                                        children=[
                                            _block(
                                                "u4p_pong_s_score_delta",
                                                "data_change_var",
                                                {"variable": "score", "delta": 1},
                                            ),
                                            _block("u4p_pong_s_pop", "sound_play", {"sound": "pop"}),
                                        ],
                                        else_children=[
                                            _block(
                                                "u4p_pong_s_life_delta",
                                                "data_change_var",
                                                {"variable": "lives", "delta": -1},
                                            ),
                                            _block("u4p_pong_s_drum", "sound_play", {"sound": "drum"}),
                                        ],
                                    ),
                                    _block(
                                        "u4p_pong_s_glide_right",
                                        "motion_glide_to_xy",
                                        {
                                            "x": 190,
                                            "y": {"kind": "random", "min": -120, "max": 120},
                                            "seconds": _var("speed"),
                                        },
                                    ),
                                ],
                            ),
                        ],
                    )
                ],
            ),
        ],
    }

    return [
        {
            "id": "catch",
            "label": "Hứng sao rơi",
            "description": (
                "Khỉ Con đứng bên dưới hứng những Ngôi sao rơi từ trên trời xuống, "
                "tránh Hòn đá để không bị mất mạng."
            ),
            "initialProgram": catch_program,
        },
        {
            "id": "chase",
            "label": "Đuổi bắt ngôi sao",
            "description": (
                "Ngôi sao nhảy lung tung quanh sân khấu; Khỉ Con đuổi theo để chạm được sao, "
                "nhớ tránh Hòn đá."
            ),
            "initialProgram": chase_program,
        },
        {
            "id": "pong",
            "label": "Bóng bàn mini",
            "description": (
                "Khỉ Con làm vợt di chuyển lên xuống để đỡ bóng. Đỡ trúng thì ghi điểm, "
                "trượt thì mất một mạng."
            ),
            "initialProgram": pong_program,
        },
    ]


def _lesson6_config() -> dict[str, Any]:
    monkey_blocks, star_blocks = _lesson6_debug_scripts()
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_forever",
            "control_if",
            "control_if_else",
            "control_repeat_until",
            "control_wait",
            "control_end_game",
            "motion_move_xy",
            "motion_goto_xy",
            "motion_goto_random",
            "motion_fall_random",
            "motion_glide_to_xy",
            "data_set_var",
            "data_change_var",
            "data_show_var",
            "data_hide_var",
            "looks_hide",
            "looks_show",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"]},
        "variables": [
            {"name": "score", "label": "Điểm", "initial": 0, "kind": "number", "showOnStage": True},
            {"name": "lives", "label": "Mạng", "initial": 3, "kind": "number", "showOnStage": True},
            {
                "name": "winScore",
                "label": "Điểm thắng",
                "initial": 5,
                "kind": "number",
                "showOnStage": False,
            },
            {
                "name": "speed",
                "label": "Giây mỗi lượt",
                "initial": 1.5,
                "kind": "number",
                "showOnStage": False,
                "unit": "giây",
            },
            {
                "name": "time",
                "label": "Thời gian chơi",
                "initial": 30,
                "kind": "countdown",
                "showOnStage": False,
                "unit": "giây",
            },
        ],
        "sprites": [
            _sprite(
                "monkey",
                "monkey",
                "Khỉ Con",
                -150,
                -100,
                scripts=[_script("u4l6_dbg_monkey_script", monkey_blocks)],
            ),
            _sprite(
                "star",
                "star",
                "Ngôi sao",
                140,
                100,
                scripts=[_script("u4l6_dbg_star_script", star_blocks)],
            ),
            _sprite("rock", "rock", "Hòn đá", 120, -100),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "debug_reset_score",
                "label": "Điểm được đặt về 0 mỗi khi bắt đầu ván mới",
                "type": "variable_initialized",
                "params": {"variable": "score", "value": 0},
            },
            {
                "id": "debug_score_once",
                "label": "Chạm Ngôi sao chỉ cộng đúng 1 điểm, không tăng liên tục khi còn chồng nhau",
                "type": "var_once_per_touch",
                "params": {
                    "variable": "score",
                    "sprite": "monkey",
                    "target": "star",
                    "max_per_touch": 1,
                    "min_touches": 1,
                    "expected_delta": 1,
                },
            },
            {
                "id": "debug_lives_once",
                "label": "Chạm Hòn đá trừ đúng 1 mạng",
                "type": "var_once_per_touch",
                "params": {
                    "variable": "lives",
                    "sprite": "monkey",
                    "target": "rock",
                    "max_per_touch": 1,
                    "min_touches": 1,
                    "expected_delta": -1,
                },
            },
            {
                "id": "debug_end_rules",
                "label": "Thắng khi đủ 5 điểm, thua khi hết mạng; màn hình kết thúc khóa điều khiển",
                "type": "game_end_rules",
                "params": {
                    "win_variable": "score",
                    "win_value": 5,
                    "lose_variable": "lives",
                    "lose_value": 0,
                },
            },
            {
                "id": "debug_end_screen",
                "label": "Game kết thúc bằng màn hình thắng hoặc thua",
                "type": "game_end",
                "params": {"min": 1},
            },
        ],
        "project": {
            "enabled": True,
            "title": "Game của bé",
            "spritesMin": 2,
            "spritesMax": 4,
            "backdropsMin": 2,
            "palette": list(PROJECT_PALETTE),
            "requireName": True,
            "requireRuleChange": True,
            "minCustomRules": 2,
            "rules": {
                "speed": {
                    "label": "Thời gian mỗi lượt (nhỏ = nhanh)",
                    "default": 1.5,
                    "min": 0.5,
                    "max": 3,
                    "step": 0.25,
                    "unit": "giây",
                },
                "winScore": {
                    "label": "Số sao để thắng",
                    "default": 5,
                    "min": 3,
                    "max": 15,
                    "step": 1,
                },
                "lives": {
                    "label": "Số mạng",
                    "default": 3,
                    "min": 1,
                    "max": 5,
                    "step": 1,
                },
                "time": {
                    "label": "Thời gian chơi",
                    "default": 30,
                    "min": 15,
                    "max": 60,
                    "step": 5,
                    "unit": "giây",
                },
            },
            "templates": _project_templates(),
            "checklist": [
                {
                    "id": "project_sprites",
                    "label": "Game của bé có từ 2 đến 4 nhân vật",
                    "type": "sprites_count",
                    "params": {"min": 2, "max": 4},
                },
                {
                    "id": "project_backdrops",
                    "label": "Game của bé có đủ 2 phông nền",
                    "type": "project_backdrops",
                    "params": {"min": 2},
                },
                {
                    "id": "project_name_rules",
                    "label": "Game có tên riêng, dựa trên một mẫu và chỉnh ít nhất 2 quy tắc khác mặc định",
                    "type": "project_game_rules",
                    "params": {"require_name": True, "min_custom_rules": 2},
                },
                {
                    "id": "project_logic",
                    "label": "Game chạy từ đầu tới lúc thắng hoặc thua, có điểm/mạng và điều kiện kết thúc",
                    "type": "project_has_game_logic",
                    "params": {"variables": ["score", "winScore", "lives"], "min_conditions": 1},
                },
            ],
        },
    }


UNIT4_LESSONS: list[dict[str, Any]] = [
    {
        "lesson_num": 1,
        "lesson_code": "sc6_u4_l1",
        "title": "Điều khiển Khỉ Con",
        "description": (
            "Vòng lặp mãi và 4 phím mũi tên: giữ phím thì đi liên tục, nhả phím thì dừng, "
            "luôn ở trong sân khấu."
        ),
        "grade_level": 3,
        "xp_reward": 150,
        "goal": (
            "Khỉ Con muốn dạo chơi trong rừng. Bé hãy điều khiển bạn ấy bằng 4 phím mũi tên: "
            "giữ phím thì đi liên tục, nhả phím thì dừng, và dù đi hướng nào Khỉ Con cũng không "
            "được ra ngoài sân khấu nhé!"
        ),
        "hints": [
            "Muốn nhân vật đi theo phím, kịch bản phải kiểm tra phím liên tục trong lúc chạy. "
            "Bé cần một vòng lặp và các khối kiểm tra điều kiện.",
            "Bắt đầu kịch bản của Khỉ Con bằng 'Khi bấm cờ xanh', đặt khối 'Lặp mãi' ngay dưới; "
            "trong vòng lặp, mỗi phím mũi tên là một điều kiện riêng.",
            "Trong 'Lặp mãi', thêm 4 khối Nếu: giữ phím trái thì đi theo x một lượng âm, phím phải "
            "thì lượng dương, phím lên thì y dương, phím xuống thì y âm. Bấm Chạy, giữ thử từng phím "
            "(hoặc dùng nút mũi tên trên điện thoại) để kiểm tra.",
        ],
        "config": _lesson1_config(),
    },
    {
        "lesson_num": 2,
        "lesson_code": "sc6_u4_l2",
        "title": "Chạm là thắng",
        "description": (
            "Cảm biến chạm nhân vật: chạm Ngôi sao để thắng, chạm Hòn đá thì quay về vị trí xuất phát."
        ),
        "grade_level": 3,
        "xp_reward": 180,
        "goal": (
            "Khỉ Con gặp một Ngôi sao và một Hòn đá. Chạm vào Ngôi sao là thắng: sao biến mất, "
            "có tiếng reo và lời chúc mừng; chạm vào Hòn đá thì Khỉ Con quay về chỗ cũ. "
            "Trước khi chạm sao thì chưa được thắng nhé!"
        ),
        "hints": [
            "Ngôi sao chỉ nên biến mất và chúc mừng khi Khỉ Con chạm vào nó; Hòn đá chỉ tác dụng "
            "khi Khỉ Con chạm vào. Hai nhân vật cần cảm biến chạm.",
            "Khỉ Con vẫn di chuyển bằng 4 phím mũi tên; thêm một khối Nếu kiểm tra chạm Hòn đá. "
            "Ngôi sao cần kịch bản riêng bắt đầu bằng cờ xanh, kiểm tra chạm Khỉ Con.",
            "Khi Ngôi sao chạm Khỉ Con: phát tiếng, nói câu chúc mừng rồi ẩn đi. Khi Khỉ Con chạm "
            "Hòn đá: đưa Khỉ Con về đúng vị trí ban đầu. Chạy thử và chạm lần lượt vào từng thứ.",
        ],
        "config": _lesson2_config(),
    },
    {
        "lesson_num": 3,
        "lesson_code": "sc6_u4_l3",
        "title": "Săn sao tính điểm",
        "description": (
            "Biến điểm và số ngẫu nhiên: cộng đúng 1 điểm mỗi lần chạm sao, "
            "sao xuất hiện lại ở vị trí ngẫu nhiên an toàn."
        ),
        "grade_level": 3,
        "xp_reward": 200,
        "goal": (
            "Khỉ Con săn sao trong đêm. Mỗi lần chạm được Ngôi sao bé được cộng 1 điểm, rồi Ngôi sao "
            "lại xuất hiện ở một chỗ ngẫu nhiên mới và an toàn. Điểm phải bắt đầu từ 0 mỗi ván và "
            "luôn hiện trên sân khấu nhé!"
        ),
        "hints": [
            "Mỗi lần chạm Ngôi sao chỉ được cộng đúng 1 điểm. Vì vậy sau khi cộng điểm, Ngôi sao "
            "phải rời đi ngay tới một chỗ mới an toàn, không đè lên Khỉ Con.",
            "Hãy tạo biến 'Điểm', đặt biến về 0 ngay đầu kịch bản cờ xanh và bật hiện biến để bé "
            "nhìn thấy điểm trên sân khấu.",
            "Trong kịch bản của Ngôi sao, khi chạm Khỉ Con: đổi Điểm thêm 1 rồi cho Ngôi sao tới vị "
            "trí ngẫu nhiên tránh Khỉ Con. Bấm Chạy và chạm thử vài lần; điểm phải tăng đúng 1 mỗi "
            "lần chạm và không tăng khi đứng yên.",
        ],
        "config": _lesson3_config(),
    },
    {
        "lesson_num": 4,
        "lesson_code": "sc6_u4_l4",
        "title": "Ba mạng và thắng thua",
        "description": (
            "Hai biến điểm và mạng, phép so sánh, khối Nếu-không-thì và màn hình thắng/thua "
            "khóa điều khiển."
        ),
        "grade_level": 3,
        "xp_reward": 220,
        "goal": (
            "Khỉ Con có 3 mạng để săn sao: bắt sao cộng 1 điểm, chạm Hòn đá mất 1 mạng và quay về "
            "chỗ cũ. Đủ 5 điểm thì thắng, hết mạng thì thua; mỗi kết thúc có màn hình riêng, khóa "
            "điều khiển và chơi lại thì điểm, mạng phải như mới."
        ),
        "hints": [
            "Game cần 2 biến: Điểm bắt đầu từ 0, Mạng bắt đầu từ 3. Mỗi lần chạm Ngôi sao cộng 1 "
            "điểm; mỗi lần chạm Hòn đá trừ 1 mạng và đưa Khỉ Con về chỗ cũ.",
            "Cuối vòng lặp, bé kiểm tra điều kiện thua (Mạng = 0) và điều kiện thắng (Điểm = 5) "
            "bằng phép so sánh; dùng khối Nếu-không-thì cho hai kết quả này.",
            "Dùng khối 'Kết thúc game' với kết quả thua khi hết mạng và kết quả thắng khi đủ điểm. "
            "Nhớ đặt lại Điểm = 0 và Mạng = 3 ở đầu kịch bản cờ xanh để chơi lại từ đầu.",
        ],
        "config": _lesson4_config(),
    },
    {
        "lesson_num": 5,
        "lesson_code": "sc6_u4_l5",
        "title": "Đua với đồng hồ",
        "description": (
            "Đồng hồ đếm ngược 30 giây, vòng lặp 'Lặp đến khi' và tốc độ sao rơi tăng dần."
        ),
        "grade_level": 4,
        "xp_reward": 250,
        "goal": (
            "Bé có 30 giây để bắt càng nhiều Ngôi sao rơi càng tốt. Càng chơi sao rơi càng nhanh, "
            "đồng hồ đếm ngược hiện rõ; hết giờ là game kết thúc với điểm cuối đúng bằng số sao bé "
            "đã bắt. Chơi lại thì điểm về 0 nhé!"
        ),
        "hints": [
            "Sao rơi mất một khoảng thời gian. Muốn sao rơi nhanh dần, khoảng thời gian mỗi lần rơi "
            "phải giảm dần sau mỗi lượt.",
            "Dùng biến đếm ngược 'Thời gian' 30 giây và khối 'Lặp đến khi' để vòng chơi kết thúc "
            "khi hết giờ; sau vòng lặp mới là khối kết thúc game.",
            "Cho Ngôi sao rơi với số giây là biến tốc độ và giảm biến đó sau mỗi lần rơi (đừng để "
            "quá nhỏ); khi sao chạm Khỉ Con thì cộng điểm. Khỉ Con đi bằng 4 phím mũi tên trong "
            "vòng 'Lặp đến khi Thời gian nhỏ hơn 0.25', rồi kết thúc game bằng màn hình thắng.",
        ],
        "config": _lesson5_config(),
    },
    {
        "lesson_num": 6,
        "lesson_code": "sc6_u4_l6",
        "title": "Bắt bọ game lỗi và dự án Game của bé",
        "description": (
            "Gỡ 3 lỗi trong game bắt sao rồi chọn mẫu, đặt tên và tự chỉnh quy tắc cho Game của bé."
        ),
        "grade_level": 4,
        "xp_reward": 300,
        "goal": (
            "Game bắt sao đang bị lỗi: chạm sao một lần mà điểm tăng liên tục, chơi lại vẫn còn "
            "điểm cũ, và chạm Hòn đá không bị trừ mạng. Bé hãy chạy thử, tìm và sửa các lỗi ấy; sau "
            "đó chọn một mẫu game, đặt tên và chỉnh ít nhất 2 quy tắc để làm Game của bé và chơi "
            "thử tới lúc thắng hoặc thua nhé!"
        ),
        "hints": [
            "Bé bấm Chạy, chạm thử Ngôi sao, Hòn đá rồi chạy lại lần nữa và quan sát kỹ: điểm có "
            "tăng liên tục không, ván mới có bắt đầu từ 0 không, số mạng có giảm khi chạm Hòn đá không.",
            "Có 3 lỗi: Ngôi sao đứng yên nên chạm một lần mà điểm tăng liên tục; đầu kịch bản cờ "
            "xanh chưa đặt lại Điểm về 0; điều kiện so sánh số mạng ở Hòn đá không bao giờ đúng.",
            "Sửa: cho Ngôi sao tới vị trí ngẫu nhiên tránh Khỉ Con sau khi cộng điểm; thêm "
            "'Đặt Điểm = 0' ở đầu kịch bản cờ xanh của Khỉ Con; đổi điều kiện 'Mạng > 3' thành "
            "'Mạng > 0'. Sau đó sang phần dự án: chọn mẫu game, đặt tên, chỉnh ít nhất 2 quy tắc "
            "khác mặc định và chạy tới lúc thắng hoặc thua.",
        ],
        "config": _lesson6_config(),
    },
]


def validate_unit4_data() -> None:
    """Kiểm tra toàn bộ dữ liệu Unit 4 bằng đúng bộ schema dùng khi xuất bản."""
    problems: list[str] = []
    seen_codes: set[str] = set()
    for lesson in UNIT4_LESSONS:
        code = lesson["lesson_code"]
        if code in seen_codes:
            problems.append(f"{code}: lesson_code bị trùng")
        seen_codes.add(code)
        meta_errors = validate_stage_lesson_meta(
            title=lesson["title"],
            goal=lesson["goal"],
            hints=lesson["hints"],
            status="published",
            for_publish=True,
        )
        for err in meta_errors:
            problems.append(f"{code} [{err['field']}]: {err['message']}")
        result = validate_stage_config(lesson["config"], for_publish=True)
        for err in result["errors"]:
            problems.append(f"{code} [{err['field']}]: {err['message']}")
        for warn in result["warnings"]:
            problems.append(f"{code} [cảnh báo {warn['field']}]: {warn['message']}")
    if problems:
        raise ValueError("Dữ liệu Unit 4 không hợp lệ:\n" + "\n".join(problems))


def seed_unit4(db: Session, *, update_existing: bool = False) -> dict[str, Any]:
    """Nạp khóa học Unit 4 và 6 bài nháp. Trả về báo cáo thao tác."""
    validate_unit4_data()

    course = db.get(models.ScratchCourse, UNIT4_COURSE_ID)
    course_created = False
    if course is None:
        course = models.ScratchCourse(
            id=UNIT4_COURSE_ID,
            title=UNIT4_COURSE["title"],
            description=UNIT4_COURSE["description"],
            thumbnail=UNIT4_COURSE["thumbnail"],
            difficulty=UNIT4_COURSE["difficulty"],
            total_lessons=len(UNIT4_LESSONS),
            course_type=UNIT4_COURSE["course_type"],
            price=UNIT4_COURSE["price"],
        )
        db.add(course)
        db.flush()
        course_created = True
    elif update_existing:
        course.title = UNIT4_COURSE["title"]
        course.description = UNIT4_COURSE["description"]
        course.thumbnail = UNIT4_COURSE["thumbnail"]
        course.difficulty = UNIT4_COURSE["difficulty"]
        course.course_type = UNIT4_COURSE["course_type"]
        course.price = UNIT4_COURSE["price"]

    report: dict[str, Any] = {
        "course_id": UNIT4_COURSE_ID,
        "course_created": course_created,
        "created": [],
        "updated": [],
        "skipped": [],
    }

    for item in UNIT4_LESSONS:
        existing = (
            db.query(models.ScratchLesson)
            .filter_by(course_id=UNIT4_COURSE_ID, lesson_code=item["lesson_code"])
            .first()
        )
        if existing is None:
            existing = (
                db.query(models.ScratchLesson)
                .filter_by(course_id=UNIT4_COURSE_ID, lesson_num=item["lesson_num"])
                .first()
            )
        fields = {
            "title": item["title"],
            "content": item.get("description"),
            "xp_reward": item["xp_reward"],
            "engine_type": ENGINE_STAGE,
            "lesson_code": item["lesson_code"],
            "grade_level": item["grade_level"],
            "goal": item["goal"],
            "hints_json": json.dumps(item["hints"], ensure_ascii=False),
            "stage_config_json": json.dumps(item["config"], ensure_ascii=False),
        }
        if existing is None:
            db.add(
                models.ScratchLesson(
                    course_id=UNIT4_COURSE_ID,
                    lesson_num=item["lesson_num"],
                    status="draft",
                    **fields,
                )
            )
            report["created"].append(item["lesson_code"])
            continue
        if not update_existing:
            report["skipped"].append(item["lesson_code"])
            continue
        for key, value in fields.items():
            setattr(existing, key, value)
        if existing.status not in ("draft", "published"):
            existing.status = "draft"
        report["updated"].append(item["lesson_code"])

    db.flush()
    existing_count = (
        db.query(models.ScratchLesson)
        .filter_by(course_id=UNIT4_COURSE_ID)
        .count()
    )
    course.total_lessons = existing_count
    db.commit()
    report["total_lessons"] = existing_count
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Nạp Unit 4 (6 bài sân khấu, bản nháp)")
    parser.add_argument(
        "--update",
        action="store_true",
        help="Cập nhật lại nội dung các bài Unit 4 đã có (không đổi trạng thái xuất bản)",
    )
    args = parser.parse_args(argv)

    from .database import SessionLocal

    with SessionLocal() as db:
        try:
            report = seed_unit4(db, update_existing=args.update)
        except ValueError as exc:
            print(f"[seed_unit4] {exc}")
            return 1
    print(
        "[seed_unit4] course={course_id} created_course={course_created} "
        "created={created} updated={updated} skipped={skipped} total={total_lessons}".format(**report)
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
