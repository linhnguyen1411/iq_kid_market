"""Schema + validation for stage-story Scratch lessons (engine_type = stage_story).

The stage program is config-driven JSON so Unit 4-6 blocks (conditions, variables,
sensors, clones, pen, custom blocks) can be added as new entries in BLOCK_DEFS and
checklist types without changing storage or the runner's block tree shape.
"""

from __future__ import annotations

import json
import math
import re
from typing import Any

ENGINE_STAGE = "stage_story"
LESSON_STATUSES = ("draft", "published")

CHARACTERS: dict[str, dict[str, Any]] = {
    "monkey": {"label": "Khỉ Con", "costumes": ["cheer", "run", "celebrate", "think", "surprise"]},
    "cat": {"label": "Mèo", "costumes": ["normal", "happy", "dizzy", "active"]},
    "robot": {"label": "Robot", "costumes": ["normal", "happy", "dizzy", "active"]},
    "astronaut": {"label": "Phi Hành Gia", "costumes": ["normal", "happy", "dizzy", "active"]},
    "star": {"label": "Ngôi sao", "costumes": ["normal"], "emoji": "⭐"},
    "rock": {"label": "Hòn đá", "costumes": ["normal"], "emoji": "🪨"},
    "bug": {"label": "Con bọ", "costumes": ["normal"], "emoji": "🐞"},
}

BACKDROPS: dict[str, str] = {
    "forest": "Khu rừng",
    "space": "Không gian",
    "beach": "Bãi biển",
    "city": "Thành phố",
    "sky": "Bầu trời",
    "night": "Đêm ngàn sao",
    "classroom": "Lớp học",
    "mountain": "Hồ núi tuyết",
}

SOUNDS: dict[str, str] = {
    "meow": "Mèo kêu",
    "chime": "Chuông vui",
    "pop": "Bíp bíp",
    "drum": "Trống",
    "fanfare": "Kèn chúc mừng",
}

KEYS: dict[str, str] = {
    "space": "Phím cách",
    "ArrowLeft": "Mũi tên trái",
    "ArrowRight": "Mũi tên phải",
    "ArrowUp": "Mũi tên lên",
    "ArrowDown": "Mũi tên xuống",
    "Enter": "Phím Enter",
}

VARIABLE_KINDS = ("number", "countdown", "countup")
RULE_KEYS = ("speed", "winScore", "lives", "time")
BUILTIN_RULE_DEFAULTS = {"speed": 1.5, "winScore": 5, "lives": 3, "time": 30}

EVENT_OPS = {
    "event_when_flag_clicked",
    "event_when_sprite_clicked",
    "event_when_key_pressed",
    "event_when_receive",
}

CONTROL_OPS = {
    "control_repeat",
    "control_forever",
    "control_if",
    "control_if_else",
    "control_repeat_until",
}
CONDITION_BLOCK_OPS = {"control_if", "control_if_else", "control_repeat_until"}

# op -> {group, children, implemented, label}
BLOCK_DEFS: dict[str, dict[str, Any]] = {
    # Events
    "event_when_flag_clicked": {"group": "events", "children": False, "implemented": True, "label": "Khi bấm cờ xanh"},
    "event_when_sprite_clicked": {"group": "events", "children": False, "implemented": True, "label": "Khi bấm vào nhân vật"},
    "event_when_key_pressed": {"group": "events", "children": False, "implemented": True, "label": "Khi bấm phím"},
    "event_when_receive": {"group": "events", "children": False, "implemented": True, "label": "Khi nhận tin"},
    "event_broadcast": {"group": "events", "children": False, "implemented": True, "label": "Phát tin"},
    # Motion
    "motion_move_steps": {"group": "motion", "children": False, "implemented": True, "label": "Di chuyển"},
    "motion_turn_right": {"group": "motion", "children": False, "implemented": True, "label": "Quay phải"},
    "motion_turn_left": {"group": "motion", "children": False, "implemented": True, "label": "Quay trái"},
    "motion_goto_xy": {"group": "motion", "children": False, "implemented": True, "label": "Đi tới vị trí"},
    "motion_glide_to_xy": {"group": "motion", "children": False, "implemented": True, "label": "Lướt tới vị trí"},
    "motion_change_x": {"group": "motion", "children": False, "implemented": True, "label": "Đổi x"},
    "motion_change_y": {"group": "motion", "children": False, "implemented": True, "label": "Đổi y"},
    "motion_move_xy": {"group": "motion", "children": False, "implemented": True, "label": "Di chuyển theo x, y"},
    "motion_goto_random": {"group": "motion", "children": False, "implemented": True, "label": "Tới vị trí ngẫu nhiên"},
    "motion_fall_random": {"group": "motion", "children": False, "implemented": True, "label": "Rơi ngẫu nhiên từ trên"},
    # Looks
    "looks_say_for": {"group": "looks", "children": False, "implemented": True, "label": "Nói trong giây"},
    "looks_think_for": {"group": "looks", "children": False, "implemented": True, "label": "Nghĩ trong giây"},
    "looks_switch_costume": {"group": "looks", "children": False, "implemented": True, "label": "Đổi trang phục"},
    "looks_switch_backdrop": {"group": "looks", "children": False, "implemented": True, "label": "Đổi phông nền"},
    "looks_next_backdrop": {"group": "looks", "children": False, "implemented": True, "label": "Nền tiếp theo"},
    "looks_show": {"group": "looks", "children": False, "implemented": True, "label": "Hiện"},
    "looks_hide": {"group": "looks", "children": False, "implemented": True, "label": "Ẩn"},
    "looks_change_size": {"group": "looks", "children": False, "implemented": True, "label": "Đổi kích thước"},
    "looks_change_effect": {"group": "looks", "children": False, "implemented": True, "label": "Đổi hiệu ứng màu"},
    # Sound
    "sound_play": {"group": "sound", "children": False, "implemented": True, "label": "Phát tiếng"},
    # Control
    "control_wait": {"group": "control", "children": False, "implemented": True, "label": "Chờ"},
    "control_repeat": {"group": "control", "children": True, "implemented": True, "label": "Lặp lại"},
    "control_forever": {"group": "control", "children": True, "implemented": True, "label": "Lặp mãi"},
    "control_if": {"group": "control", "children": True, "implemented": True, "label": "Nếu"},
    "control_if_else": {"group": "control", "children": True, "implemented": True, "label": "Nếu không thì"},
    "control_repeat_until": {"group": "control", "children": True, "implemented": True, "label": "Lặp đến khi"},
    "control_end_game": {"group": "control", "children": False, "implemented": True, "label": "Kết thúc game"},
    "control_stop_all": {"group": "control", "children": False, "implemented": True, "label": "Dừng tất cả"},
    # Variables
    "data_set_var": {"group": "variables", "children": False, "implemented": True, "label": "Đặt biến"},
    "data_change_var": {"group": "variables", "children": False, "implemented": True, "label": "Đổi biến"},
    "data_show_var": {"group": "variables", "children": False, "implemented": True, "label": "Hiện biến"},
    "data_hide_var": {"group": "variables", "children": False, "implemented": True, "label": "Ẩn biến"},
    # Reserved for Unit 5-6
    "sensing_touching": {"group": "sensing", "children": False, "implemented": False, "label": "Chạm"},
    "operator_equals": {"group": "operators", "children": False, "implemented": False, "label": "Bằng nhau"},
}

CHECKLIST_TYPES = {
    "sprites_with_event",
    "sprites_with_block",
    "has_block",
    "has_any_block",
    "matched_receiver",
    "receiver_responds",
    "alternating_dialogue",
    "broadcast_paired",
    "backdrop_changes",
    "say_in_distinct_backdrops",
    "key_backdrop_changes",
    "sprite_click_dialogue",
    "distinct_backdrops",
    "backdrop_sequence",
    "sprites_count",
    "project_backdrops",
    "dialogue_lines",
    "has_condition",
    "variable_initialized",
    "var_once_per_touch",
    "score_matches_touches",
    "returns_to_start_after_touch",
    "game_end",
    "game_end_rules",
    "clock_time_up",
    "speed_increases",
    "key_continuous_move",
    "sprite_inside_stage",
    "random_safe_spawn",
    "project_game_rules",
    "project_has_game_logic",
}

MESSAGE_ALLOWED_RE = re.compile(r"^[\w\sÀ-ỹà-ỹ.,!?_-]{1,30}$", re.UNICODE)
SPRITE_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,30}$")
VAR_NAME_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]{0,29}$")
ZONE_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
LINK_RE = re.compile(r"(https?:\/\/|www\.|\.(?:com|net|org|vn|io|info|xyz|me)\b|t\.me|zalo|facebook|youtube)", re.IGNORECASE)
BANNED_WORDS = [
    "địt", "đụ", "đéo", "cặc", "lồn", "buồi", "đĩ", "mẹ kiếp", "đm", "vcl",
    "fuck", "shit", "bitch", "porn", "sex", "vl",
]
BANNED_RE = re.compile(r"(?<!\w)(" + "|".join(re.escape(w) for w in BANNED_WORDS) + r")(?!\w)", re.IGNORECASE)


def parse_json_text(value: Any, default: Any = None) -> Any:
    if value is None:
        return default
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return default
        try:
            return json.loads(text)
        except Exception:
            return default
    return default


def check_speech_text(text: Any) -> str | None:
    if not isinstance(text, str) or not text.strip():
        return "Câu thoại không được để trống"
    if len(text) > 60:
        return "Câu thoại tối đa 60 ký tự"
    if LINK_RE.search(text):
        return "Câu thoại không được chứa liên kết"
    if BANNED_RE.search(text):
        return "Câu thoại có từ ngữ không phù hợp"
    return None


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _to_number(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        n = float(value)
        return n if math.isfinite(n) else None
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        try:
            n = float(text)
        except ValueError:
            return None
        return n if math.isfinite(n) else None
    return None


def _err(field: str, message: str) -> dict[str, str]:
    return {"field": field, "message": message}


def _validate_number(params: dict, name: str, field: str, lo: float, hi: float, errors: list, label: str) -> None:
    value = params.get(name)
    if not _is_number(value) or value < lo or value > hi:
        errors.append(_err(f"{field}.{name}", f"{label} phải là số từ {lo} đến {hi}"))


def _validate_operand(
    operand: Any,
    field: str,
    errors: list,
    variables: dict[str, dict],
    label: str,
    depth: int = 0,
) -> None:
    if depth > 5:
        errors.append(_err(field, f"{label} lồng quá nhiều lớp"))
        return
    if operand is None:
        errors.append(_err(field, f"{label} chưa có giá trị"))
        return
    if isinstance(operand, bool):
        errors.append(_err(field, f"{label} không hợp lệ"))
        return
    if isinstance(operand, (int, float)):
        if not math.isfinite(float(operand)):
            errors.append(_err(field, f"{label} phải là số"))
        return
    if isinstance(operand, str):
        if _to_number(operand) is None:
            errors.append(_err(field, f"{label} phải là số"))
        return
    if not isinstance(operand, dict):
        errors.append(_err(field, f"{label} không hợp lệ"))
        return
    kind = operand.get("kind")
    if kind == "number":
        n = _to_number(operand.get("value"))
        if n is None:
            errors.append(_err(field, f"{label} phải là số"))
        elif abs(n) > 100000:
            errors.append(_err(field, f"{label} quá lớn"))
    elif kind == "variable":
        name = operand.get("name")
        if not isinstance(name, str) or not name or name not in variables:
            errors.append(_err(field, f'{label}: biến "{name or ""}" chưa có trong bài'))
    elif kind == "random":
        lo = _to_number(operand.get("min"))
        hi = _to_number(operand.get("max"))
        if lo is None or hi is None:
            errors.append(_err(field, f'{label}: số ngẫu nhiên cần "từ" và "đến" là số'))
        else:
            if lo > hi:
                errors.append(_err(field, f'{label}: số ngẫu nhiên "từ" phải nhỏ hơn hoặc bằng "đến"'))
            if lo < -1000 or hi > 1000:
                errors.append(_err(field, f"{label}: số ngẫu nhiên phải từ -1000 đến 1000"))
    elif kind in ("add", "sub"):
        _validate_operand(operand.get("left"), field, errors, variables, label, depth + 1)
        _validate_operand(operand.get("right"), field, errors, variables, label, depth + 1)
    else:
        errors.append(_err(field, f"{label} không hợp lệ"))


def _validate_condition(condition: Any, field: str, errors: list, ctx: dict) -> None:
    if not isinstance(condition, dict):
        errors.append(_err(field, "Điều kiện chưa được chọn"))
        return
    kind = condition.get("kind")
    if kind == "key_pressed":
        if condition.get("key") not in KEYS:
            errors.append(_err(field, "Điều kiện: phím chưa hợp lệ"))
    elif kind == "touching_sprite":
        target = condition.get("target")
        if not isinstance(target, str) or not target or target not in ctx["sprite_ids"]:
            errors.append(_err(field, "Điều kiện: nhân vật cần chạm không tồn tại"))
    elif kind == "touching_color":
        color = condition.get("color")
        if not isinstance(color, str) or not color or color not in ctx["zone_ids"]:
            errors.append(_err(field, "Điều kiện: vùng màu cần chạm không tồn tại"))
    elif kind == "touching_edge":
        return
    elif kind == "compare":
        if condition.get("op") not in ("gt", "lt", "eq"):
            errors.append(_err(field, "Điều kiện: phép so sánh không hợp lệ"))
        _validate_operand(condition.get("left"), field, errors, ctx["variables"], "Điều kiện: vế trái")
        _validate_operand(condition.get("right"), field, errors, ctx["variables"], "Điều kiện: vế phải")
    else:
        errors.append(_err(field, "Điều kiện không hợp lệ"))


def _validate_variable_select(params: dict, field: str, errors: list, ctx: dict, label: str = "Biến") -> None:
    path = f"{field}.variable"
    if not ctx["variables"]:
        errors.append(_err(path, f"{label}: bài chưa có biến nào"))
        return
    name = params.get("variable")
    if not isinstance(name, str) or name not in ctx["variables"]:
        errors.append(_err(path, f"{label} không hợp lệ: {name!r}"))


def _validate_value_param(
    params: dict,
    name: str,
    field: str,
    errors: list,
    ctx: dict,
    label: str,
    *,
    allow_expression: bool = False,
    lo: float | None = None,
    hi: float | None = None,
) -> None:
    value = params.get(name)
    path = f"{field}.{name}"
    if isinstance(value, dict):
        _validate_operand(value, path, errors, ctx["variables"], label)
        return
    if allow_expression:
        n = _to_number(value)
        if n is None:
            errors.append(_err(path, f"{label} phải là số"))
            return
        if lo is not None and n < lo:
            errors.append(_err(path, f"{label} nhỏ nhất là {lo}"))
        if hi is not None and n > hi:
            errors.append(_err(path, f"{label} lớn nhất là {hi}"))
        return
    n = _to_number(value)
    if n is None:
        errors.append(_err(path, f"{label} phải là số"))
        return
    if lo is not None and n < lo:
        errors.append(_err(path, f"{label} nhỏ nhất là {lo}"))
    if hi is not None and n > hi:
        errors.append(_err(path, f"{label} lớn nhất là {hi}"))


def _validate_numeric(
    params: dict,
    name: str,
    field: str,
    errors: list,
    ctx: dict,
    label: str,
    lo: float,
    hi: float,
    *,
    allow_expression: bool = False,
) -> None:
    value = params.get(name)
    path = f"{field}.{name}"
    if allow_expression and isinstance(value, dict):
        _validate_operand(value, path, errors, ctx["variables"], label)
        return
    if not _is_number(value) or value < lo or value > hi:
        errors.append(_err(path, f"{label} phải là số từ {lo} đến {hi}"))


def _validate_block(
    block: Any,
    sprite: dict,
    field: str,
    errors: list,
    block_ids: set[str],
    palette: set[str],
    for_publish: bool,
    ctx: dict,
) -> None:
    if not isinstance(block, dict):
        errors.append(_err(field, "Khối phải là đối tượng JSON"))
        return
    op = block.get("op")
    if not isinstance(op, str) or op not in BLOCK_DEFS:
        errors.append(_err(f"{field}.op", f"Loại khối không hợp lệ: {op!r}"))
        return
    if not BLOCK_DEFS[op]["implemented"]:
        errors.append(_err(f"{field}.op", f"Khối {op} chưa được hỗ trợ trong phiên bản này"))
    if op not in palette:
        errors.append(_err(f"{field}.op", f"Khối {op} không nằm trong bảng khối mở khóa của bài"))

    block_id = block.get("id")
    if not isinstance(block_id, str) or not block_id.strip():
        errors.append(_err(f"{field}.id", "Khối thiếu mã id"))
    elif block_id in block_ids:
        errors.append(_err(f"{field}.id", f"Mã khối bị trùng: {block_id}"))
    else:
        block_ids.add(block_id)

    params = block.get("params")
    if params is None:
        params = {}
    if not isinstance(params, dict):
        errors.append(_err(f"{field}.params", "Tham số khối phải là đối tượng JSON"))
        params = {}

    if op == "event_when_key_pressed":
        key = params.get("key")
        if key not in KEYS:
            errors.append(_err(f"{field}.params.key", f"Phím không hợp lệ: {key!r}"))
    elif op in ("event_when_receive", "event_broadcast"):
        msg = params.get("message")
        if not isinstance(msg, str) or not msg.strip() or len(msg) > 30:
            errors.append(
                _err(
                    f"{field}.params.message",
                    "Tên tin nhận phải từ 1 đến 30 ký tự" if op == "event_when_receive" else "Tên tin phát phải từ 1 đến 30 ký tự",
                )
            )
    elif op == "motion_move_steps":
        _validate_numeric(params, "steps", field + ".params", errors, ctx, "Số bước", -1000, 1000, allow_expression=True)
    elif op in ("motion_turn_right", "motion_turn_left"):
        _validate_number(params, "degrees", field + ".params", -720, 720, errors, "Số độ")
    elif op == "motion_goto_xy":
        _validate_number(params, "x", field + ".params", -240, 240, errors, "Tọa độ x")
        _validate_number(params, "y", field + ".params", -180, 180, errors, "Tọa độ y")
    elif op == "motion_glide_to_xy":
        _validate_numeric(params, "x", field + ".params", errors, ctx, "Tọa độ x", -240, 240, allow_expression=True)
        _validate_numeric(params, "y", field + ".params", errors, ctx, "Tọa độ y", -180, 180, allow_expression=True)
        _validate_numeric(params, "seconds", field + ".params", errors, ctx, "Số giây", 0.1, 30, allow_expression=True)
    elif op in ("motion_change_x", "motion_change_y"):
        _validate_numeric(params, "delta", field + ".params", errors, ctx, "Độ thay đổi", -480, 480, allow_expression=True)
    elif op == "motion_move_xy":
        _validate_value_param(params, "dx", field + ".params", errors, ctx, "x thêm", allow_expression=True)
        _validate_value_param(params, "dy", field + ".params", errors, ctx, "y thêm", allow_expression=True)
    elif op == "motion_goto_random":
        avoid = params.get("avoid")
        if avoid not in (None, ""):
            if not isinstance(avoid, str) or avoid not in ctx["sprite_ids"]:
                errors.append(_err(f"{field}.params.avoid", f"Nhân vật cần tránh không hợp lệ: {avoid!r}"))
    elif op == "motion_fall_random":
        _validate_value_param(params, "seconds", field + ".params", errors, ctx, "trong giây", allow_expression=True)
        avoid = params.get("avoid")
        if avoid not in (None, ""):
            if not isinstance(avoid, str) or avoid not in ctx["sprite_ids"]:
                errors.append(_err(f"{field}.params.avoid", f"Nhân vật cần tránh không hợp lệ: {avoid!r}"))
    elif op in ("looks_say_for", "looks_think_for"):
        text_err = check_speech_text(params.get("text"))
        if text_err:
            errors.append(_err(f"{field}.params.text", text_err))
        _validate_number(params, "seconds", field + ".params", 0.1, 30, errors, "Số giây")
    elif op == "looks_switch_costume":
        costume = params.get("costume")
        allowed = sprite.get("costumes") or CHARACTERS.get(sprite.get("character", "monkey"), {}).get("costumes", [])
        if not isinstance(costume, str) or costume not in allowed:
            errors.append(_err(f"{field}.params.costume", f"Trang phục không hợp lệ: {costume!r}"))
    elif op == "looks_switch_backdrop":
        backdrop = params.get("backdrop")
        if backdrop not in BACKDROPS:
            errors.append(_err(f"{field}.params.backdrop", f"Phông nền không hợp lệ: {backdrop!r}"))
    elif op == "looks_change_size":
        _validate_number(params, "delta", field + ".params", -95, 500, errors, "Độ đổi kích thước")
    elif op == "looks_change_effect":
        if params.get("effect") not in ("color", "ghost", "brightness"):
            errors.append(_err(f"{field}.params.effect", "Hiệu ứng không hợp lệ"))
        _validate_number(params, "value", field + ".params", -100, 100, errors, "Giá trị hiệu ứng")
    elif op == "sound_play":
        if params.get("sound") not in SOUNDS:
            errors.append(_err(f"{field}.params.sound", f"Âm thanh không hợp lệ: {params.get('sound')!r}"))
    elif op == "control_wait":
        _validate_numeric(params, "seconds", field + ".params", errors, ctx, "Số giây chờ", 0, 60, allow_expression=True)
    elif op == "control_repeat":
        times = params.get("times")
        if isinstance(times, dict):
            _validate_operand(times, f"{field}.params.times", errors, ctx["variables"], "Số lần lặp")
        elif not _is_int(times) or times < 1 or times > 1000:
            errors.append(_err(f"{field}.params.times", "Số lần lặp phải từ 1 đến 1000"))
    elif op in CONDITION_BLOCK_OPS:
        _validate_condition(params.get("condition"), f"{field}.params.condition", errors, ctx)
    elif op == "control_end_game":
        if params.get("result") not in ("win", "lose"):
            errors.append(_err(f"{field}.params.result", "Kết quả game chỉ có thể là win hoặc lose"))
        text_err = check_speech_text(params.get("text"))
        if text_err:
            errors.append(_err(f"{field}.params.text", text_err))
    elif op == "data_set_var":
        _validate_variable_select(params, field + ".params", errors, ctx)
        _validate_value_param(params, "value", field + ".params", errors, ctx, "Giá trị biến", allow_expression=True)
    elif op == "data_change_var":
        _validate_variable_select(params, field + ".params", errors, ctx)
        _validate_value_param(params, "delta", field + ".params", errors, ctx, "Giá trị đổi", allow_expression=True)
    elif op in ("data_show_var", "data_hide_var"):
        _validate_variable_select(params, field + ".params", errors, ctx)

    children = block.get("children")
    if children is not None:
        if not BLOCK_DEFS[op]["children"]:
            errors.append(_err(f"{field}.children", f"Khối {op} không có phần lồng bên trong"))
        elif not isinstance(children, list):
            errors.append(_err(f"{field}.children", "Danh sách khối lồng phải là mảng"))
        else:
            for idx, child in enumerate(children):
                if isinstance(child, dict) and child.get("op") in EVENT_OPS:
                    errors.append(_err(f"{field}.children[{idx}]", "Khối sự kiện chỉ được đặt ở đầu kịch bản"))
                else:
                    _validate_block(child, sprite, f"{field}.children[{idx}]", errors, block_ids, palette, for_publish, ctx)

    else_children = block.get("elseChildren")
    if else_children is not None:
        if op != "control_if_else":
            errors.append(_err(f"{field}.elseChildren", "Chỉ khối Nếu-không-thì mới có nhánh phụ"))
        elif not isinstance(else_children, list):
            errors.append(_err(f"{field}.elseChildren", "Danh sách khối nhánh phụ phải là mảng"))
        else:
            for idx, child in enumerate(else_children):
                if isinstance(child, dict) and child.get("op") in EVENT_OPS:
                    errors.append(_err(f"{field}.elseChildren[{idx}]", "Khối sự kiện chỉ được đặt ở đầu kịch bản"))
                else:
                    _validate_block(child, sprite, f"{field}.elseChildren[{idx}]", errors, block_ids, palette, for_publish, ctx)


def _iter_blocks(blocks: list[Any]):
    for block in blocks or []:
        if not isinstance(block, dict):
            continue
        yield block
        for key in ("children", "elseChildren"):
            children = block.get(key)
            if isinstance(children, list):
                yield from _iter_blocks(children)


def _gather_sprite_ids(sprites: Any) -> set[str]:
    ids: set[str] = set()
    if isinstance(sprites, list):
        for s in sprites:
            if isinstance(s, dict) and isinstance(s.get("id"), str):
                ids.add(s["id"])
    return ids


def _validate_sprites(
    sprites: Any,
    field: str,
    errors: list,
    *,
    palette: set[str],
    for_publish: bool,
    block_ids: set[str],
    variables: dict[str, dict],
    zone_ids: set[str],
    extra_sprite_ids: set[str] | None = None,
    empty_message: str = "Bài học phải có ít nhất một nhân vật",
):
    broadcast_sends: list[tuple[str, str, str]] = []
    receive_scripts: list[tuple[str, str]] = []
    if not isinstance(sprites, list) or len(sprites) == 0:
        errors.append(_err(field, empty_message))
        return broadcast_sends, receive_scripts
    all_ids = set(extra_sprite_ids or set()) | _gather_sprite_ids(sprites)
    ctx = {"variables": variables, "sprite_ids": all_ids, "zone_ids": zone_ids}
    max_sprites = 12
    if len(sprites) > max_sprites:
        errors.append(_err(field, f"Tối đa {max_sprites} nhân vật"))
    sprite_ids: set[str] = set()
    for s_idx, sprite in enumerate(sprites):
        sp = f"{field}[{s_idx}]"
        if not isinstance(sprite, dict):
            errors.append(_err(sp, "Nhân vật phải là đối tượng JSON"))
            continue
        sid = sprite.get("id")
        if not isinstance(sid, str) or not SPRITE_ID_RE.match(sid):
            errors.append(_err(sp + ".id", "Mã nhân vật chỉ gồm chữ, số, _ hoặc -, tối đa 30 ký tự"))
        elif sid in sprite_ids:
            errors.append(_err(sp + ".id", f"Mã nhân vật bị trùng: {sid}"))
        else:
            sprite_ids.add(sid)

        character = sprite.get("character")
        if character not in CHARACTERS:
            errors.append(_err(sp + ".character", f"Nhân vật không hợp lệ: {character!r}"))
            character = "monkey"
        costumes = sprite.get("costumes")
        valid_costumes = CHARACTERS[character]["costumes"]
        if costumes is None:
            costumes = valid_costumes
        elif not isinstance(costumes, list) or not costumes or any(c not in valid_costumes for c in costumes):
            errors.append(_err(sp + ".costumes", "Danh sách trang phục không hợp lệ"))
            costumes = valid_costumes
        name = sprite.get("name")
        if not isinstance(name, str) or not name.strip() or len(name) > 40:
            errors.append(_err(sp + ".name", "Tên nhân vật phải từ 1 đến 40 ký tự"))
        costume = sprite.get("costume", costumes[0])
        if costume not in costumes:
            errors.append(_err(sp + ".costume", f"Trang phục khởi đầu không hợp lệ: {costume!r}"))
        for num_name, lo, hi in (("x", -240, 240), ("y", -180, 180), ("direction", -720, 720), ("size", 10, 300)):
            val = sprite.get(num_name)
            if num_name in ("x", "y", "size") and val is None:
                continue
            if not _is_number(val) or val < lo or val > hi:
                errors.append(_err(f"{sp}.{num_name}", f"{num_name} phải là số từ {lo} đến {hi}"))
        if "visible" in sprite and not isinstance(sprite.get("visible"), bool):
            errors.append(_err(sp + ".visible", "visible phải là true/false"))

        scripts = sprite.get("scripts") or []
        if not isinstance(scripts, list):
            errors.append(_err(sp + ".scripts", "Danh sách kịch bản phải là mảng"))
            scripts = []
        script_ids: set[str] = set()
        for sc_idx, script in enumerate(scripts):
            sc = f"{sp}.scripts[{sc_idx}]"
            if not isinstance(script, dict):
                errors.append(_err(sc, "Kịch bản phải là đối tượng JSON"))
                continue
            sc_id = script.get("id")
            if not isinstance(sc_id, str) or not sc_id.strip():
                errors.append(_err(sc + ".id", "Kịch bản thiếu id"))
            elif sc_id in script_ids:
                errors.append(_err(sc + ".id", f"Mã kịch bản bị trùng trong nhân vật: {sc_id}"))
            else:
                script_ids.add(sc_id)
            blocks = script.get("blocks")
            if not isinstance(blocks, list):
                errors.append(_err(sc + ".blocks", "Danh sách khối phải là mảng"))
                continue
            if blocks:
                first_op = blocks[0].get("op") if isinstance(blocks[0], dict) else None
                if first_op not in EVENT_OPS:
                    errors.append(_err(sc + ".blocks[0]", "Kịch bản phải bắt đầu bằng một khối sự kiện"))
                for b_idx, block in enumerate(blocks):
                    bfield = f"{sc}.blocks[{b_idx}]"
                    if b_idx > 0 and isinstance(block, dict) and block.get("op") in EVENT_OPS:
                        errors.append(_err(bfield, "Mỗi kịch bản chỉ có một khối sự kiện ở đầu"))
                        continue
                    _validate_block(block, sprite, bfield, errors, block_ids, palette, for_publish, ctx)
                    if not isinstance(block, dict):
                        continue
                    for node in _iter_blocks([block]):
                        nop = node.get("op")
                        nparams = node.get("params") or {}
                        if nop == "event_broadcast" and isinstance(nparams.get("message"), str):
                            broadcast_sends.append((sid if isinstance(sid, str) else "?", nparams["message"], bfield))
                        if nop == "event_when_receive" and isinstance(nparams.get("message"), str):
                            receive_scripts.append((sid if isinstance(sid, str) else "?", nparams["message"]))
    return broadcast_sends, receive_scripts


def _validate_rule_defs(rules: Any, errors: list) -> dict[str, dict]:
    result: dict[str, dict] = {}
    if rules is None:
        return result
    if not isinstance(rules, dict):
        errors.append(_err("stage_config.project.rules", "Cấu hình quy tắc game phải là đối tượng JSON"))
        return result
    for key, defn in rules.items():
        rf = f"stage_config.project.rules.{key}"
        if key not in RULE_KEYS:
            errors.append(_err(rf, f"Quy tắc game không hợp lệ: {key!r}"))
            continue
        if not isinstance(defn, dict):
            errors.append(_err(rf, "Quy tắc game phải là đối tượng JSON"))
            continue
        label = defn.get("label")
        if not isinstance(label, str) or not label.strip() or len(label) > 60:
            errors.append(_err(rf + ".label", "Nhãn quy tắc phải từ 1 đến 60 ký tự"))
        default = defn.get("default")
        lo = defn.get("min")
        hi = defn.get("max")
        if not _is_number(default):
            errors.append(_err(rf + ".default", "Giá trị mặc định của quy tắc phải là số"))
        if not _is_number(lo):
            errors.append(_err(rf + ".min", "Giá trị nhỏ nhất của quy tắc phải là số"))
        if not _is_number(hi):
            errors.append(_err(rf + ".max", "Giá trị lớn nhất của quy tắc phải là số"))
        if _is_number(lo) and _is_number(hi):
            if lo > hi:
                errors.append(_err(rf + ".min", "Giá trị nhỏ nhất phải nhỏ hơn hoặc bằng giá trị lớn nhất"))
            elif _is_number(default) and (default < lo or default > hi):
                errors.append(_err(rf + ".default", "Giá trị mặc định phải nằm trong khoảng nhỏ nhất - lớn nhất"))
            result[key] = defn
        if "step" in defn and (not _is_number(defn.get("step")) or defn.get("step") <= 0):
            errors.append(_err(rf + ".step", "Bước nhảy của quy tắc phải là số dương"))
        if "unit" in defn and defn.get("unit") is not None:
            if not isinstance(defn.get("unit"), str) or len(defn.get("unit")) > 10:
                errors.append(_err(rf + ".unit", "Đơn vị quy tắc tối đa 10 ký tự"))
    return result


def _validate_template_program(
    program: Any,
    field: str,
    errors: list,
    *,
    palette: set[str],
    for_publish: bool,
    variables: dict[str, dict],
    zone_ids: set[str],
    main_sprite_ids: set[str],
    rule_defs: dict[str, dict],
) -> None:
    if not isinstance(program, dict):
        errors.append(_err(field, "Chương trình mẫu phải là đối tượng JSON"))
        return
    meta = program.get("meta")
    if meta is not None:
        if not isinstance(meta, dict):
            errors.append(_err(field + ".meta", "Thông tin mẫu phải là đối tượng JSON"))
        else:
            name = meta.get("name")
            if name is not None and (not isinstance(name, str) or len(name) > 40):
                errors.append(_err(field + ".meta.name", "Tên game tối đa 40 ký tự"))
            tid = meta.get("templateId")
            if tid is not None and (not isinstance(tid, str) or len(tid) > 30):
                errors.append(_err(field + ".meta.templateId", "Mã mẫu không hợp lệ"))
            rules = meta.get("rules")
            if rules is not None:
                if not isinstance(rules, dict):
                    errors.append(_err(field + ".meta.rules", "Quy tắc của mẫu phải là đối tượng JSON"))
                else:
                    for key, val in rules.items():
                        if key not in RULE_KEYS:
                            errors.append(_err(f"{field}.meta.rules.{key}", f"Quy tắc game không hợp lệ: {key!r}"))
                            continue
                        if not _is_number(val):
                            errors.append(_err(f"{field}.meta.rules.{key}", "Giá trị quy tắc phải là số"))
                            continue
                        defn = rule_defs.get(key)
                        if defn and _is_number(defn.get("min")) and _is_number(defn.get("max")):
                            if val < defn["min"] or val > defn["max"]:
                                errors.append(_err(f"{field}.meta.rules.{key}", "Giá trị quy tắc nằm ngoài khoảng cho phép"))
    backdrop = program.get("backdrop")
    if backdrop is not None and backdrop not in BACKDROPS:
        errors.append(_err(field + ".backdrop", f"Phông nền mẫu không hợp lệ: {backdrop!r}"))
    backdrops = program.get("backdrops")
    if backdrops is not None:
        if not isinstance(backdrops, list) or any(b not in BACKDROPS for b in backdrops):
            errors.append(_err(field + ".backdrops", "Danh sách phông nền mẫu không hợp lệ"))
        elif backdrop in BACKDROPS and backdrop not in backdrops:
            errors.append(_err(field + ".backdrops", "Phông nền mở đầu của mẫu phải nằm trong danh sách phông nền"))
    sprites = program.get("sprites")
    _validate_sprites(
        sprites,
        field + ".sprites",
        errors,
        palette=palette,
        for_publish=for_publish,
        block_ids=set(),
        variables=variables,
        zone_ids=zone_ids,
        extra_sprite_ids=main_sprite_ids,
        empty_message="Chương trình mẫu phải có ít nhất một nhân vật",
    )


def _validate_checklist(
    items: Any,
    field: str,
    errors: list,
    *,
    required: bool,
    for_publish: bool,
    ctx: dict | None = None,
) -> None:
    ctx = ctx or {"variables": {}, "sprite_ids": set(), "zone_ids": set()}
    if items is None:
        if for_publish and required:
            errors.append(_err(field, "Checklist hoàn thành không được rỗng"))
        return
    if not isinstance(items, list):
        errors.append(_err(field, "Checklist phải là mảng"))
        return
    if for_publish and required and len(items) == 0:
        errors.append(_err(field, "Checklist hoàn thành không được rỗng"))
    variables = ctx.get("variables") or {}
    sprite_ids = ctx.get("sprite_ids") or set()
    zone_ids = ctx.get("zone_ids") or set()

    def _check_sprite_param(prefix: str, name: str, *, allow_empty: bool = False) -> None:
        val = params.get(name)
        if val is None or (allow_empty and val == ""):
            return
        if not isinstance(val, str) or val not in sprite_ids:
            errors.append(_err(f"{prefix}.params.{name}", f"Nhân vật không hợp lệ: {val!r}"))

    seen: set[str] = set()
    for idx, item in enumerate(items):
        prefix = f"{field}[{idx}]"
        if not isinstance(item, dict):
            errors.append(_err(prefix, "Mục checklist phải là đối tượng JSON"))
            continue
        item_id = item.get("id")
        if not isinstance(item_id, str) or not item_id.strip():
            errors.append(_err(prefix + ".id", "Mục checklist thiếu id"))
        elif item_id in seen:
            errors.append(_err(prefix + ".id", f"id checklist bị trùng: {item_id}"))
        else:
            seen.add(item_id)
        label = item.get("label")
        if not isinstance(label, str) or not label.strip() or len(label) > 200:
            errors.append(_err(prefix + ".label", "Nhãn checklist phải từ 1 đến 200 ký tự"))
        ctype = item.get("type")
        if ctype not in CHECKLIST_TYPES:
            errors.append(_err(prefix + ".type", f"Loại checklist không hợp lệ: {ctype!r}"))
            continue
        params = item.get("params") or {}
        if not isinstance(params, dict):
            errors.append(_err(prefix + ".params", "Tham số checklist phải là đối tượng JSON"))
            continue
        if ctype in ("sprites_with_event",):
            if params.get("event") not in EVENT_OPS:
                errors.append(_err(prefix + ".params.event", "Sự kiện không hợp lệ"))
        elif ctype in ("sprites_with_block", "has_block"):
            if params.get("op") not in BLOCK_DEFS:
                errors.append(_err(prefix + ".params.op", "Loại khối không hợp lệ"))
        elif ctype == "has_any_block":
            ops = params.get("ops")
            if not isinstance(ops, list) or not ops or any(op not in BLOCK_DEFS for op in ops):
                errors.append(_err(prefix + ".params.ops", "Danh sách khối không hợp lệ"))
        elif ctype == "receiver_responds":
            ops = params.get("action_ops") or []
            if not isinstance(ops, list) or any(op not in BLOCK_DEFS for op in ops):
                errors.append(_err(prefix + ".params.action_ops", "Danh sách khối hành động không hợp lệ"))
            say_op = params.get("say_op", "looks_say_for")
            if say_op not in BLOCK_DEFS:
                errors.append(_err(prefix + ".params.say_op", "Khối nói không hợp lệ"))
        elif ctype == "alternating_dialogue":
            if not _is_int(params.get("turns")) or params.get("turns") < 1:
                errors.append(_err(prefix + ".params.turns", "Số lượt thoại phải là số nguyên dương"))
        elif ctype in ("backdrop_changes", "say_in_distinct_backdrops", "distinct_backdrops", "project_backdrops"):
            if not _is_int(params.get("min")) or params.get("min") < 1:
                errors.append(_err(prefix + ".params.min", "Số lượng tối thiểu phải là số nguyên dương"))
        elif ctype == "key_backdrop_changes":
            if params.get("key") not in KEYS:
                errors.append(_err(prefix + ".params.key", "Phím không hợp lệ"))
            if not _is_int(params.get("min")) or params.get("min") < 1:
                errors.append(_err(prefix + ".params.min", "Số lần tối thiểu phải là số nguyên dương"))
        elif ctype == "backdrop_sequence":
            seq = params.get("sequence")
            if not isinstance(seq, list) or not seq or any(b not in BACKDROPS for b in seq):
                errors.append(_err(prefix + ".params.sequence", "Chuỗi phông nền không hợp lệ"))
        elif ctype == "sprites_count":
            mn = params.get("min")
            mx = params.get("max")
            if not _is_int(mn) or mn < 1:
                errors.append(_err(prefix + ".params.min", "Số nhân vật tối thiểu không hợp lệ"))
            if mx is not None and (not _is_int(mx) or mx < mn):
                errors.append(_err(prefix + ".params.max", "Số nhân vật tối đa không hợp lệ"))
        elif ctype == "dialogue_lines":
            if not _is_int(params.get("min")) or params.get("min") < 1:
                errors.append(_err(prefix + ".params.min", "Số câu thoại tối thiểu không hợp lệ"))
        elif ctype == "has_condition":
            block_ops = params.get("block_ops")
            if block_ops is not None:
                if (
                    not isinstance(block_ops, list)
                    or not block_ops
                    or any(op not in BLOCK_DEFS for op in block_ops)
                ):
                    errors.append(_err(prefix + ".params.block_ops", "Danh sách khối điều kiện không hợp lệ"))
            if params.get("kind") is not None and params.get("kind") not in (
                "key_pressed",
                "touching_sprite",
                "touching_color",
                "touching_edge",
                "compare",
            ):
                errors.append(_err(prefix + ".params.kind", "Loại điều kiện không hợp lệ"))
            if params.get("op") is not None and params.get("op") not in ("gt", "lt", "eq"):
                errors.append(_err(prefix + ".params.op", "Phép so sánh không hợp lệ"))
            if params.get("key") is not None and params.get("key") not in KEYS:
                errors.append(_err(prefix + ".params.key", "Phím không hợp lệ"))
            _check_sprite_param(prefix, "sprite")
            _check_sprite_param(prefix, "target")
            if params.get("color") is not None and params.get("color") not in zone_ids:
                errors.append(_err(prefix + ".params.color", "Vùng màu không hợp lệ"))
            if params.get("variable") is not None and params.get("variable") not in variables:
                errors.append(_err(prefix + ".params.variable", "Biến không có trong bài"))
            if params.get("min") is not None and (not _is_int(params.get("min")) or params.get("min") < 1):
                errors.append(_err(prefix + ".params.min", "Số lượng tối thiểu phải là số nguyên dương"))
        elif ctype == "variable_initialized":
            var_name = params.get("variable", "score")
            if not isinstance(var_name, str) or var_name not in variables:
                errors.append(_err(prefix + ".params.variable", f"Biến không có trong bài: {var_name!r}"))
            if params.get("value") is not None and not _is_number(params.get("value")):
                errors.append(_err(prefix + ".params.value", "Giá trị khởi tạo phải là số"))
        elif ctype in ("var_once_per_touch", "score_matches_touches"):
            var_name = params.get("variable", "score" if ctype == "score_matches_touches" else "")
            if not isinstance(var_name, str) or var_name not in variables:
                errors.append(_err(prefix + ".params.variable", f"Biến không có trong bài: {var_name!r}"))
            _check_sprite_param(prefix, "sprite")
            _check_sprite_param(prefix, "target")
            for key in ("min_touches", "max_per_touch"):
                if params.get(key) is not None and (not _is_int(params.get(key)) or params.get(key) < 1):
                    errors.append(_err(f"{prefix}.params.{key}", "Giá trị phải là số nguyên dương"))
            for key in ("expected_delta", "delta"):
                if params.get(key) is not None and not _is_number(params.get(key)):
                    errors.append(_err(f"{prefix}.params.{key}", "Giá trị phải là số"))
        elif ctype == "returns_to_start_after_touch":
            _check_sprite_param(prefix, "sprite")
            _check_sprite_param(prefix, "target")
            for key in ("start_x", "start_y"):
                if params.get(key) is not None and not _is_number(params.get(key)):
                    errors.append(_err(f"{prefix}.params.{key}", "Tọa độ phải là số"))
            if params.get("tolerance") is not None and (not _is_number(params.get("tolerance")) or params.get("tolerance") <= 0):
                errors.append(_err(prefix + ".params.tolerance", "Sai số phải là số dương"))
            if params.get("min") is not None and (not _is_int(params.get("min")) or params.get("min") < 1):
                errors.append(_err(prefix + ".params.min", "Số lần tối thiểu phải là số nguyên dương"))
        elif ctype == "game_end":
            if params.get("result") is not None and params.get("result") not in ("win", "lose"):
                errors.append(_err(prefix + ".params.result", "Kết quả chỉ có thể là win hoặc lose"))
            if params.get("text") is not None:
                text_val = params.get("text")
                if not isinstance(text_val, str) or len(text_val) > 60:
                    errors.append(_err(prefix + ".params.text", "Câu kết thúc tối đa 60 ký tự"))
            if params.get("min") is not None and (not _is_int(params.get("min")) or params.get("min") < 1):
                errors.append(_err(prefix + ".params.min", "Số lần tối thiểu phải là số nguyên dương"))
        elif ctype == "game_end_rules":
            for key, default_name in (("win_variable", "score"), ("lose_variable", "lives")):
                var_name = params.get(key, default_name)
                if not isinstance(var_name, str) or var_name not in variables:
                    errors.append(_err(f"{prefix}.params.{key}", f"Biến không có trong bài: {var_name!r}"))
            for key, default_val in (("win_value", 5), ("lose_value", 0)):
                val = params.get(key, default_val)
                if not _is_number(val):
                    errors.append(_err(f"{prefix}.params.{key}", "Giá trị phải là số"))
        elif ctype == "clock_time_up":
            var_name = params.get("variable", "time")
            if not isinstance(var_name, str) or var_name not in variables:
                errors.append(_err(prefix + ".params.variable", f"Biến không có trong bài: {var_name!r}"))
            else:
                kind = variables[var_name].get("kind", "number") if isinstance(variables[var_name], dict) else "number"
                if kind != "countdown":
                    errors.append(_err(prefix + ".params.variable", "Biến thời gian phải có kiểu countdown (đếm ngược)"))
            tol = params.get("tolerance", 1.5)
            if not _is_number(tol) or tol < 0.2 or tol > 10:
                errors.append(_err(prefix + ".params.tolerance", "Sai số thời gian phải từ 0.2 đến 10 giây"))
        elif ctype == "speed_increases":
            _check_sprite_param(prefix, "sprite")
            if params.get("kind") is not None and params.get("kind") not in ("fall", "glide", "variable", "any"):
                errors.append(_err(prefix + ".params.kind", "Loại tốc độ không hợp lệ"))
            if params.get("min_falls") is not None and (not _is_int(params.get("min_falls")) or params.get("min_falls") < 2):
                errors.append(_err(prefix + ".params.min_falls", "Số lần rơi tối thiểu phải từ 2 trở lên"))
            ratio = params.get("ratio", 0.85)
            if not _is_number(ratio) or ratio <= 0 or ratio > 1:
                errors.append(_err(prefix + ".params.ratio", "Tỉ lệ tốc độ phải lớn hơn 0 và nhỏ hơn hoặc bằng 1"))
        elif ctype == "key_continuous_move":
            _check_sprite_param(prefix, "sprite")
            keys = params.get("keys")
            if keys is not None:
                if not isinstance(keys, list) or not keys or any(k not in KEYS for k in keys):
                    errors.append(_err(prefix + ".params.keys", "Danh sách phím không hợp lệ"))
            for key, lo in (("min_distance", 1), ("stop_tolerance", 0)):
                if params.get(key) is not None and (not _is_number(params.get(key)) or params.get(key) < lo):
                    errors.append(_err(f"{prefix}.params.{key}", "Giá trị phải là số không âm"))
        elif ctype == "sprite_inside_stage":
            sprite_val = params.get("sprite")
            if sprite_val is not None and sprite_val != "*":
                if not isinstance(sprite_val, str) or sprite_val not in sprite_ids:
                    errors.append(_err(prefix + ".params.sprite", f"Nhân vật không hợp lệ: {sprite_val!r}"))
        elif ctype == "random_safe_spawn":
            _check_sprite_param(prefix, "sprite")
            _check_sprite_param(prefix, "avoid", allow_empty=True)
            for key, lo in (("min", 1), ("distinct_min", 1)):
                if params.get(key) is not None and (not _is_int(params.get(key)) or params.get(key) < lo):
                    errors.append(_err(f"{prefix}.params.{key}", "Giá trị phải là số nguyên dương"))
        elif ctype == "project_game_rules":
            if params.get("min_custom_rules") is not None and (
                not _is_int(params.get("min_custom_rules")) or params.get("min_custom_rules") < 0
            ):
                errors.append(_err(prefix + ".params.min_custom_rules", "Số quy tắc tự chọn tối thiểu không hợp lệ"))
        elif ctype == "project_has_game_logic":
            vars_param = params.get("variables")
            if vars_param is not None:
                if not isinstance(vars_param, list) or any(not isinstance(v, str) for v in vars_param):
                    errors.append(_err(prefix + ".params.variables", "Danh sách biến không hợp lệ"))
            if params.get("min_conditions") is not None and (
                not _is_int(params.get("min_conditions")) or params.get("min_conditions") < 1
            ):
                errors.append(_err(prefix + ".params.min_conditions", "Số điều kiện tối thiểu phải là số nguyên dương"))


def validate_stage_config(
    config: Any,
    *,
    for_publish: bool = False,
) -> dict[str, Any]:
    """Validate stage_config_json. Returns {'errors': [...], 'warnings': [...]}."""
    errors: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []
    if not isinstance(config, dict):
        return {"errors": [_err("stage_config", "Cấu hình sân khấu phải là đối tượng JSON")], "warnings": []}

    palette = config.get("palette")
    palette_set: set[str] = set()
    if not isinstance(palette, list) or not palette:
        errors.append(_err("stage_config.palette", "Bảng khối mở khóa phải có ít nhất một khối"))
    else:
        for idx, op in enumerate(palette):
            if not isinstance(op, str) or op not in BLOCK_DEFS:
                errors.append(_err(f"stage_config.palette[{idx}]", f"Khối không hợp lệ: {op!r}"))
            elif not BLOCK_DEFS[op]["implemented"]:
                errors.append(_err(f"stage_config.palette[{idx}]", f"Khối {op} chưa được hỗ trợ trong phiên bản này"))
            else:
                palette_set.add(op)
        if not any(op in EVENT_OPS for op in palette_set):
            errors.append(_err("stage_config.palette", "Bảng khối phải có ít nhất một khối sự kiện"))

    # ----- Variables -----
    variables_cfg = config.get("variables")
    var_map: dict[str, dict] = {}
    if variables_cfg is not None:
        if not isinstance(variables_cfg, list):
            errors.append(_err("stage_config.variables", "Danh sách biến phải là mảng"))
        else:
            if len(variables_cfg) > 20:
                errors.append(_err("stage_config.variables", "Tối đa 20 biến"))
            for v_idx, var in enumerate(variables_cfg):
                vf = f"stage_config.variables[{v_idx}]"
                if not isinstance(var, dict):
                    errors.append(_err(vf, "Biến phải là đối tượng JSON"))
                    continue
                name = var.get("name")
                if not isinstance(name, str) or not VAR_NAME_RE.match(name):
                    errors.append(
                        _err(vf + ".name", "Tên biến chỉ gồm chữ không dấu, số hoặc _, bắt đầu bằng chữ, tối đa 30 ký tự")
                    )
                elif name in var_map:
                    errors.append(_err(vf + ".name", f"Tên biến bị trùng: {name}"))
                else:
                    var_map[name] = var
                label = var.get("label")
                if not isinstance(label, str) or not label.strip() or len(label) > 40:
                    errors.append(_err(vf + ".label", "Tên hiển thị của biến phải từ 1 đến 40 ký tự"))
                initial = var.get("initial")
                if not _is_number(initial) or abs(initial) > 100000:
                    errors.append(_err(vf + ".initial", "Giá trị ban đầu của biến phải là số từ -100000 đến 100000"))
                kind = var.get("kind", "number")
                if kind not in VARIABLE_KINDS:
                    errors.append(_err(vf + ".kind", "Loại biến phải là number, countdown hoặc countup"))
                if "showOnStage" in var and not isinstance(var.get("showOnStage"), bool):
                    errors.append(_err(vf + ".showOnStage", "showOnStage phải là true/false"))
                for bound_name in ("min", "max"):
                    if bound_name in var and var.get(bound_name) is not None:
                        bound_val = var.get(bound_name)
                        if not _is_number(bound_val) or abs(bound_val) > 100000:
                            errors.append(_err(vf + f".{bound_name}", f"{bound_name} của biến phải là số từ -100000 đến 100000"))
                if _is_number(var.get("min")) and _is_number(var.get("max")) and var.get("min") > var.get("max"):
                    errors.append(_err(vf + ".min", "min của biến phải nhỏ hơn hoặc bằng max"))
                unit = var.get("unit")
                if unit is not None and (not isinstance(unit, str) or len(unit) > 10):
                    errors.append(_err(vf + ".unit", "Đơn vị hiển thị tối đa 10 ký tự"))

    stage = config.get("stage")
    if not isinstance(stage, dict):
        errors.append(_err("stage_config.stage", "Thiếu cấu hình sân khấu (stage)"))
        stage = {}
    backdrop = stage.get("backdrop")
    if backdrop not in BACKDROPS:
        errors.append(_err("stage_config.stage.backdrop", f"Phông nền khởi đầu không hợp lệ: {backdrop!r}"))
    backdrops = stage.get("backdrops")
    if backdrops is not None:
        if not isinstance(backdrops, list) or any(b not in BACKDROPS for b in backdrops):
            errors.append(_err("stage_config.stage.backdrops", "Danh sách phông nền không hợp lệ"))
        elif backdrop in BACKDROPS and backdrop not in backdrops:
            errors.append(_err("stage_config.stage.backdrops", "Phông nền khởi đầu phải nằm trong danh sách phông nền"))
    if "showStartMarker" in stage and not isinstance(stage.get("showStartMarker"), bool):
        errors.append(_err("stage_config.stage.showStartMarker", "showStartMarker phải là true/false"))

    # ----- Stage color zones -----
    zones = stage.get("colorZones")
    zone_ids: set[str] = set()
    if zones is not None:
        if not isinstance(zones, list):
            errors.append(_err("stage_config.stage.colorZones", "Danh sách vùng màu phải là mảng"))
        else:
            if len(zones) > 8:
                errors.append(_err("stage_config.stage.colorZones", "Tối đa 8 vùng màu"))
            for z_idx, zone in enumerate(zones):
                zf = f"stage_config.stage.colorZones[{z_idx}]"
                if not isinstance(zone, dict):
                    errors.append(_err(zf, "Vùng màu phải là đối tượng JSON"))
                    continue
                zid = zone.get("id")
                if not isinstance(zid, str) or not SPRITE_ID_RE.match(zid):
                    errors.append(_err(zf + ".id", "Mã vùng màu chỉ gồm chữ, số, _ hoặc -, tối đa 30 ký tự"))
                elif zid in zone_ids:
                    errors.append(_err(zf + ".id", f"Mã vùng màu bị trùng: {zid}"))
                else:
                    zone_ids.add(zid)
                color = zone.get("color")
                if not isinstance(color, str) or not ZONE_COLOR_RE.match(color):
                    errors.append(_err(zf + ".color", "Màu vùng phải có dạng #RRGGBB"))
                if "label" in zone and zone.get("label") is not None:
                    if not isinstance(zone.get("label"), str) or len(zone.get("label")) > 30:
                        errors.append(_err(zf + ".label", "Nhãn vùng màu tối đa 30 ký tự"))
                for field_name, lo, hi in (("x", -240, 240), ("y", -180, 180), ("width", 1, 480), ("height", 1, 360)):
                    val = zone.get(field_name)
                    if not _is_number(val) or val < lo or val > hi:
                        errors.append(_err(f"{zf}.{field_name}", f"{field_name} phải là số từ {lo} đến {hi}"))

    # ----- Game config -----
    game_cfg = config.get("game")
    if game_cfg is not None:
        if not isinstance(game_cfg, dict):
            errors.append(_err("stage_config.game", "Cấu hình trò chơi phải là đối tượng JSON"))
        elif "allowExpressions" in game_cfg and not isinstance(game_cfg.get("allowExpressions"), bool):
            errors.append(_err("stage_config.game.allowExpressions", "allowExpressions phải là true/false"))

    # ----- Sprites -----
    sprites = config.get("sprites")
    block_ids: set[str] = set()
    main_sprite_ids = _gather_sprite_ids(sprites)
    broadcast_sends, receive_scripts = _validate_sprites(
        sprites,
        "stage_config.sprites",
        errors,
        palette=palette_set,
        for_publish=for_publish,
        block_ids=block_ids,
        variables=var_map,
        zone_ids=zone_ids,
    )

    # Broadcast sent names should have a receiver on another sprite (warning, not blocking:
    # debug lessons intentionally ship a broken broadcast for children to fix).
    for sender_sprite, message, field in broadcast_sends:
        has_receiver = any(sid != sender_sprite and msg == message for sid, msg in receive_scripts)
        if not has_receiver:
            warnings.append(_err(field, f"Tin '{message}' được phát đi nhưng chưa có nhân vật khác nhận tin này"))

    messages = config.get("messages")
    if messages is not None:
        if not isinstance(messages, list) or any(
            not isinstance(m, str) or not m.strip() or len(m) > 30 for m in messages
        ):
            errors.append(_err("stage_config.messages", "Danh sách tên tin phải là các chuỗi từ 1 đến 30 ký tự"))

    ctx = {"variables": var_map, "sprite_ids": main_sprite_ids, "zone_ids": zone_ids}
    _validate_checklist(
        config.get("checklist"),
        "stage_config.checklist",
        errors,
        required=True,
        for_publish=for_publish,
        ctx=ctx,
    )

    project = config.get("project")
    if project is not None:
        if not isinstance(project, dict):
            errors.append(_err("stage_config.project", "Cấu hình dự án phải là đối tượng JSON"))
        elif project.get("enabled"):
            title = project.get("title")
            if title is not None and (not isinstance(title, str) or len(title) > 120):
                errors.append(_err("stage_config.project.title", "Tên dự án tối đa 120 ký tự"))
            min_sprites = project.get("spritesMin", 2)
            max_sprites = project.get("spritesMax", 3)
            if not _is_int(min_sprites) or min_sprites < 1 or not _is_int(max_sprites) or max_sprites < min_sprites:
                errors.append(_err("stage_config.project.spritesMin", "Số nhân vật dự án không hợp lệ"))
            min_backdrops = project.get("backdropsMin", 3)
            if not _is_int(min_backdrops) or min_backdrops < 1 or min_backdrops > len(BACKDROPS):
                errors.append(_err("stage_config.project.backdropsMin", "Số phông nền dự án không hợp lệ"))

            project_palette_set: set[str] = set()
            project_palette = project.get("palette")
            if project_palette is not None:
                if not isinstance(project_palette, list) or not project_palette:
                    errors.append(_err("stage_config.project.palette", "Bảng khối dự án phải có ít nhất một khối"))
                else:
                    for idx, op in enumerate(project_palette):
                        if not isinstance(op, str) or op not in BLOCK_DEFS:
                            errors.append(_err(f"stage_config.project.palette[{idx}]", f"Khối không hợp lệ: {op!r}"))
                        elif not BLOCK_DEFS[op]["implemented"]:
                            errors.append(
                                _err(f"stage_config.project.palette[{idx}]", f"Khối {op} chưa được hỗ trợ trong phiên bản này")
                            )
                        else:
                            project_palette_set.add(op)

            if "requireName" in project and not isinstance(project.get("requireName"), bool):
                errors.append(_err("stage_config.project.requireName", "requireName phải là true/false"))
            if "requireRuleChange" in project and not isinstance(project.get("requireRuleChange"), bool):
                errors.append(_err("stage_config.project.requireRuleChange", "requireRuleChange phải là true/false"))
            if "minCustomRules" in project:
                mc = project.get("minCustomRules")
                if not _is_int(mc) or mc < 0 or mc > len(RULE_KEYS):
                    errors.append(_err("stage_config.project.minCustomRules", "Số quy tắc tự chọn tối thiểu không hợp lệ"))

            rule_defs = _validate_rule_defs(project.get("rules"), errors)
            rule_palette = project_palette_set or palette_set

            templates = project.get("templates")
            if templates is not None:
                if not isinstance(templates, list) or len(templates) > 6:
                    errors.append(_err("stage_config.project.templates", "Danh sách mẫu game phải là mảng tối đa 6 mẫu"))
                else:
                    seen_templates: set[str] = set()
                    for t_idx, tmpl in enumerate(templates):
                        tf = f"stage_config.project.templates[{t_idx}]"
                        if not isinstance(tmpl, dict):
                            errors.append(_err(tf, "Mẫu game phải là đối tượng JSON"))
                            continue
                        tid = tmpl.get("id")
                        if not isinstance(tid, str) or not SPRITE_ID_RE.match(tid):
                            errors.append(_err(tf + ".id", "Mã mẫu chỉ gồm chữ, số, _ hoặc -, tối đa 30 ký tự"))
                        elif tid in seen_templates:
                            errors.append(_err(tf + ".id", f"Mã mẫu bị trùng: {tid}"))
                        else:
                            seen_templates.add(tid)
                        tlabel = tmpl.get("label")
                        if not isinstance(tlabel, str) or not tlabel.strip() or len(tlabel) > 80:
                            errors.append(_err(tf + ".label", "Tên mẫu game phải từ 1 đến 80 ký tự"))
                        desc = tmpl.get("description")
                        if desc is not None and (not isinstance(desc, str) or len(desc) > 300):
                            errors.append(_err(tf + ".description", "Mô tả mẫu game tối đa 300 ký tự"))
                        if "initialProgram" in tmpl and tmpl.get("initialProgram") is not None:
                            _validate_template_program(
                                tmpl.get("initialProgram"),
                                tf + ".initialProgram",
                                errors,
                                palette=rule_palette,
                                for_publish=for_publish,
                                variables=var_map,
                                zone_ids=zone_ids,
                                main_sprite_ids=main_sprite_ids,
                                rule_defs=rule_defs,
                            )

            _validate_checklist(
                project.get("checklist"),
                "stage_config.project.checklist",
                errors,
                required=True,
                for_publish=for_publish,
                ctx=ctx,
            )

    return {"errors": errors, "warnings": warnings}


def validate_stage_lesson_meta(
    *,
    title: str | None,
    goal: str | None,
    hints: list[str] | None,
    status: str | None,
    for_publish: bool,
) -> list[dict[str, str]]:
    errors: list[dict[str, str]] = []
    if not isinstance(title, str) or not title.strip():
        errors.append(_err("title", "Tiêu đề bài học không được để trống"))
    if goal is not None and not isinstance(goal, str):
        errors.append(_err("goal", "Mục tiêu phải là chuỗi văn bản"))
    elif for_publish and (not isinstance(goal, str) or not goal.strip()):
        errors.append(_err("goal", "Bài xuất bản phải có mục tiêu hiển thị cho bé"))
    if hints is not None:
        if not isinstance(hints, list) or len(hints) > 3 or any(not isinstance(h, str) for h in hints):
            errors.append(_err("hints", "Gợi ý phải là danh sách tối đa 3 chuỗi"))
        elif any(len(h) > 500 for h in hints):
            errors.append(_err("hints", "Mỗi gợi ý tối đa 500 ký tự"))
    if status is not None and status not in LESSON_STATUSES:
        errors.append(_err("status", "Trạng thái chỉ có thể là draft hoặc published"))
    return errors


def parse_hints(value: Any) -> list[str]:
    parsed = parse_json_text(value, [])
    if isinstance(parsed, list):
        return [str(h) for h in parsed if isinstance(h, str) and h.strip()][:3]
    return []
