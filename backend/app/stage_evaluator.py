"""Server-side checklist evaluation for stage-story Scratch lessons.

Mirrors the client stage runner telemetry so a submission is accepted only when the
submitted program + run report actually satisfy every configured checklist item.
"""

from __future__ import annotations

import math
from typing import Any

from .stage_schema import BLOCK_DEFS, parse_json_text, parse_hints

DEFAULT_DIALOGUE_LINES = {"xin chào!", "xin chào", "hmm...", "hmm"}
CONTROL_CONDITION_OPS = ("control_if", "control_if_else", "control_repeat_until")
KNOWN_RULE_DEFAULTS = {"speed": 1.5, "winScore": 5, "lives": 3, "time": 30}
MOTION_OPS = (
    "motion_move_xy",
    "motion_move_steps",
    "motion_goto_xy",
    "motion_glide_to_xy",
    "motion_goto_random",
    "motion_fall_random",
    "motion_change_x",
    "motion_change_y",
)
KEY_LABELS = {
    "ArrowLeft": "Mũi tên trái",
    "ArrowRight": "Mũi tên phải",
    "ArrowUp": "Mũi tên lên",
    "ArrowDown": "Mũi tên xuống",
    "Space": "Phím cách",
    "Enter": "Enter",
    "a": "A",
    "d": "D",
    "w": "W",
    "s": "S",
}


def _event_op(script: Any) -> str | None:
    if not isinstance(script, dict):
        return None
    blocks = script.get("blocks")
    if not isinstance(blocks, list) or not blocks or not isinstance(blocks[0], dict):
        return None
    return blocks[0].get("op")


def _first_block(script: Any) -> dict | None:
    if not isinstance(script, dict):
        return None
    blocks = script.get("blocks")
    if not isinstance(blocks, list) or not blocks or not isinstance(blocks[0], dict):
        return None
    return blocks[0]


def _scripts(sprite: dict) -> list[dict]:
    scripts = sprite.get("scripts")
    return [s for s in scripts if isinstance(s, dict)] if isinstance(scripts, list) else []


def _iter_blocks(blocks: Any):
    if not isinstance(blocks, list):
        return
    for block in blocks:
        if not isinstance(block, dict):
            continue
        yield block
        yield from _iter_blocks(block.get("children"))
        yield from _iter_blocks(block.get("elseChildren"))


def _sprite_all_blocks(sprite: dict) -> list[dict]:
    result: list[dict] = []
    for script in _scripts(sprite):
        result.extend(list(_iter_blocks(script.get("blocks"))))
    return result


def _program_blocks(program: dict) -> list[dict]:
    result: list[dict] = []
    for sprite in _program_sprites(program):
        result.extend(_sprite_all_blocks(sprite))
    return result


def _program_sprites(program: Any) -> list[dict]:
    if not isinstance(program, dict):
        return []
    sprites = program.get("sprites")
    return [s for s in sprites if isinstance(s, dict)] if isinstance(sprites, list) else []


def _matched_receivers(program: dict) -> list[dict]:
    """Broadcast blocks having at least one receive script on another sprite."""
    sprites = _program_sprites(program)
    matches: list[dict] = []
    for sender in sprites:
        sender_id = sender.get("id")
        for block in _sprite_all_blocks(sender):
            if block.get("op") != "event_broadcast":
                continue
            message = (block.get("params") or {}).get("message")
            if not isinstance(message, str) or not message.strip():
                continue
            for receiver in sprites:
                if receiver.get("id") == sender_id:
                    continue
                for script in _scripts(receiver):
                    event = _first_block(script)
                    if not event or event.get("op") != "event_when_receive":
                        continue
                    recv_msg = (event.get("params") or {}).get("message")
                    if recv_msg == message:
                        matches.append(
                            {
                                "sender": sender,
                                "receiver": receiver,
                                "script": script,
                                "message": message,
                            }
                        )
    return matches


def _report_list(report: Any, key: str) -> list[dict]:
    if not isinstance(report, dict):
        return []
    value = report.get(key)
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def _trigger_type(item: dict) -> str:
    trigger = item.get("trigger")
    return trigger.get("type") if isinstance(trigger, dict) else ""


def _int_or(value: Any, fallback: int) -> int:
    if isinstance(value, bool) or value is None or value == "":
        return fallback
    try:
        n = float(value)
    except (TypeError, ValueError):
        return fallback
    if not math.isfinite(n):
        return fallback
    t = int(math.trunc(n))
    return t if t != 0 else fallback


def _num_or(value: Any, fallback: float) -> float:
    if value is None or value == "":
        return fallback
    if isinstance(value, bool):
        return fallback
    try:
        n = float(value)
    except (TypeError, ValueError):
        return fallback
    return n if math.isfinite(n) else fallback


def _as_num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    if isinstance(value, dict):
        if value.get("kind") == "number":
            raw = value.get("value")
            if isinstance(raw, bool) or raw is None:
                return None
            try:
                n = float(raw)
            except (TypeError, ValueError):
                return None
            return n if math.isfinite(n) else None
        return None
    if isinstance(value, bool):
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if math.isfinite(n) else None


def _to_number(value: Any) -> float | None:
    return _as_num(value)


def _js_round(x: float) -> int:
    return int(math.floor(x + 0.5))


def _config_sprites(config: Any) -> list[dict]:
    if isinstance(config, dict) and isinstance(config.get("sprites"), list):
        return [s for s in config["sprites"] if isinstance(s, dict)]
    return []


def _default_sprite_id(config: Any, program: Any) -> str:
    init = _config_sprites(config)
    if any(s.get("id") == "monkey" for s in init):
        return "monkey"
    if init and isinstance(init[0].get("id"), str):
        return init[0]["id"]
    sprites = _program_sprites(program)
    return str(sprites[0].get("id") or "") if sprites else ""


def _operand_refs_variable(op: Any, name: str) -> bool:
    if not isinstance(op, dict) or not name:
        return False
    if op.get("kind") == "variable":
        return str(op.get("name") or "") == name
    if op.get("kind") in ("add", "sub"):
        return _operand_refs_variable(op.get("left"), name) or _operand_refs_variable(op.get("right"), name)
    return False


def _condition_refs_variable(cond: Any, name: str) -> bool:
    if not isinstance(cond, dict):
        return False
    if cond.get("kind") == "compare":
        return _operand_refs_variable(cond.get("left"), name) or _operand_refs_variable(cond.get("right"), name)
    return False


def _operand_matches_literal(op: Any, expected: float) -> bool:
    if isinstance(op, bool):
        return False
    if isinstance(op, (int, float)):
        return abs(float(op) - expected) < 1e-9
    if isinstance(op, str) and op.strip() != "":
        n = _to_number(op)
        return n is not None and abs(n - expected) < 1e-9
    if isinstance(op, dict) and op.get("kind") == "number":
        n = _to_number(op.get("value"))
        return n is not None and abs(n - expected) < 1e-9
    return False


def _condition_matches(cond: Any, params: dict) -> bool:
    if not isinstance(cond, dict):
        return False
    if params.get("kind") and cond.get("kind") != params.get("kind"):
        return False
    if params.get("key") and cond.get("key") != params.get("key"):
        return False
    if params.get("target") and cond.get("target") != params.get("target"):
        return False
    if params.get("color") and cond.get("color") != params.get("color"):
        return False
    if params.get("op") and cond.get("op") != params.get("op"):
        return False
    if params.get("variable"):
        if cond.get("kind") != "compare":
            return False
        var_name = str(params.get("variable"))
        if not _operand_refs_variable(cond.get("left"), var_name) and not _operand_refs_variable(
            cond.get("right"), var_name
        ):
            return False
    expected = _as_num(params.get("value"))
    if expected is not None:
        if not _operand_matches_literal(cond.get("left"), expected) and not _operand_matches_literal(
            cond.get("right"), expected
        ):
            return False
    return True


def _touch_pair_matches(ep: dict, sprite: str, target: str) -> bool:
    a = str(ep.get("a") or "")
    b = str(ep.get("b") or "")
    if sprite and target:
        return (a == sprite and b == target) or (a == target and b == sprite)
    if target:
        return a == target or b == target
    if sprite:
        return a == sprite or b == sprite
    return True


def _matching_touches(report: Any, sprite: str, target: str) -> list[dict]:
    episodes = [ep for ep in _report_list(report, "touches") if _touch_pair_matches(ep, sprite, target)]
    episodes.sort(key=lambda ep: _num_or(ep.get("start"), 0))
    return episodes


def _build_condition_ok(cond: Any) -> bool:
    return isinstance(cond, dict) and isinstance(cond.get("kind"), str)


def _check_condition_checklist(params: dict, sprites: list[dict]) -> bool:
    block_ops = params.get("block_ops")
    if isinstance(block_ops, list) and block_ops:
        ops = set(str(o) for o in block_ops)
    else:
        ops = set(CONTROL_CONDITION_OPS)
    min_count = _int_or(params.get("min"), 1)
    scope = [s for s in sprites if s.get("id") == params.get("sprite")] if params.get("sprite") else sprites
    keys_param = params.get("keys")
    keys = [k for k in keys_param if isinstance(k, str) and k] if isinstance(keys_param, list) else []
    if keys:
        found: set[str] = set()
        for sp in scope:
            for block in _sprite_all_blocks(sp):
                if block.get("op") not in ops:
                    continue
                cond = (block.get("params") or {}).get("condition")
                if not isinstance(cond, dict) or cond.get("kind") != "key_pressed":
                    continue
                key = cond.get("key")
                if isinstance(key, str) and key:
                    found.add(key)
        return all(k in found for k in keys)
    count = 0
    for sp in scope:
        for block in _sprite_all_blocks(sp):
            if block.get("op") not in ops:
                continue
            if _condition_matches((block.get("params") or {}).get("condition"), params):
                count += 1
    return count >= min_count


def _condition_keys_missing_detail(params: dict, sprites: list[dict]) -> str | None:
    keys_param = params.get("keys")
    keys = [k for k in keys_param if isinstance(k, str) and k] if isinstance(keys_param, list) else []
    if not keys:
        return None
    block_ops = params.get("block_ops")
    if isinstance(block_ops, list) and block_ops:
        ops = set(str(o) for o in block_ops)
    else:
        ops = set(CONTROL_CONDITION_OPS)
    scope = [s for s in sprites if s.get("id") == params.get("sprite")] if params.get("sprite") else sprites
    found: set[str] = set()
    for sp in scope:
        for block in _sprite_all_blocks(sp):
            if block.get("op") not in ops:
                continue
            cond = (block.get("params") or {}).get("condition")
            if not isinstance(cond, dict) or cond.get("kind") != "key_pressed":
                continue
            key = cond.get("key")
            if isinstance(key, str) and key:
                found.add(key)
    missing = [k for k in keys if k not in found]
    if not missing:
        return None
    return "thiếu " + ", ".join(KEY_LABELS.get(k, k) for k in missing)


def _has_touch_condition_for_pair(program: dict, sprite: str, target: str) -> bool:
    if not target:
        return True
    for block in _program_blocks(program):
        if block.get("op") not in CONTROL_CONDITION_OPS:
            continue
        cond = (block.get("params") or {}).get("condition")
        if not isinstance(cond, dict) or cond.get("kind") != "touching_sprite":
            continue
        cond_target = cond.get("target")
        if cond_target == target or (sprite and cond_target == sprite):
            return True
    return False


def _has_variable_change_block(program: dict, variable: str, expected_delta: float | None) -> bool:
    if not variable:
        return False
    for block in _program_blocks(program):
        if block.get("op") != "data_change_var":
            continue
        params = block.get("params") or {}
        if str(params.get("variable") or "") != variable:
            continue
        if expected_delta is None:
            return True
        if _operand_matches_literal(params.get("delta"), expected_delta):
            return True
        delta = params.get("delta")
        if isinstance(delta, dict) and delta.get("kind") != "number":
            return True
    return False


def _program_has_motion(program: dict) -> bool:
    return any(block.get("op") in MOTION_OPS for block in _program_blocks(program))


def _check_variable_initialized(params: dict, sprites: list[dict], report: Any) -> bool:
    variable = str(params.get("variable") or "score")
    expected = _num_or(params.get("value"), 0)
    static_ok = False
    for sp in sprites:
        for script in _scripts(sp):
            if _event_op(script) != "event_when_flag_clicked":
                continue
            blocks = script.get("blocks") if isinstance(script.get("blocks"), list) else []
            for block in blocks[1:]:
                if not isinstance(block, dict) or block.get("op") != "data_set_var":
                    continue
                p = block.get("params") or {}
                if str(p.get("variable") or "") != variable:
                    continue
                if _operand_matches_literal(p.get("value"), expected):
                    static_ok = True
    if not static_ok:
        return False
    if not isinstance(report, dict):
        return False
    events = [e for e in _report_list(report, "variableEvents") if e.get("name") == variable]
    events.sort(key=lambda e: _num_or(e.get("time"), 0))
    if not events:
        return False
    first = events[0]
    if first.get("kind") != "set":
        return False
    if abs(_num_or(first.get("value"), 0) - expected) > 1e-6:
        return False
    return _num_or(first.get("time"), 0) <= 1.5


def _check_var_once_per_touch(params: dict, program: dict, report: Any) -> bool:
    variable = str(params.get("variable") or "")
    if not variable:
        return False
    sprite = params.get("sprite") if isinstance(params.get("sprite"), str) else ""
    target = params.get("target") if isinstance(params.get("target"), str) else ""
    max_per = max(1, _int_or(params.get("max_per_touch"), 1))
    min_touches = max(1, _int_or(params.get("min_touches"), 1))
    expected_delta = _as_num(params.get("expected_delta"))
    if not _has_variable_change_block(program, variable, expected_delta):
        return False
    if target and not _has_touch_condition_for_pair(program, sprite, target):
        return False
    episodes = _matching_touches(report, sprite, target)
    if len(episodes) < min_touches:
        return False
    changes = [
        e for e in _report_list(report, "variableEvents") if e.get("name") == variable and e.get("kind") == "change"
    ]
    good_episodes = 0
    for ep in episodes:
        start = _num_or(ep.get("start"), 0)
        end_raw = ep.get("end")
        end = _num_or(end_raw, start) if end_raw is not None else start
        in_ep = []
        for e in changes:
            t = _as_num(e.get("time"))
            if t is not None and start - 0.12 <= t <= end + 0.12:
                in_ep.append(e)
        if len(in_ep) > max_per:
            return False
        if in_ep:
            total = sum(_num_or(e.get("delta"), 0) for e in in_ep)
            if expected_delta is not None and abs(total - expected_delta) > 1e-6:
                return False
            good_episodes += 1
    return good_episodes >= min_touches


def _check_score_matches_touches(params: dict, program: dict, report: Any) -> bool:
    variable = str(params.get("variable") or "score")
    sprite = params.get("sprite") if isinstance(params.get("sprite"), str) else ""
    target = params.get("target") if isinstance(params.get("target"), str) else ""
    expected = _num_or(params.get("expected_delta"), 1)
    min_touches = max(1, _int_or(params.get("min_touches"), 1))
    max_per = max(1, _int_or(params.get("max_per_touch"), 1))
    if not _has_variable_change_block(program, variable, expected):
        return False
    if target and not _has_touch_condition_for_pair(program, sprite, target):
        return False
    if not isinstance(report, dict):
        return False
    episodes = _matching_touches(report, sprite, target)
    if len(episodes) < min_touches:
        return False
    all_events = [e for e in _report_list(report, "variableEvents") if e.get("name") == variable]
    changes = [e for e in all_events if e.get("kind") == "change"]
    if not changes:
        return False

    buckets: list[list[dict]] = [[] for _ in episodes]
    for e in changes:
        t = _as_num(e.get("time"))
        if t is None:
            return False
        idx = -1
        for i, ep in enumerate(episodes):
            start = _num_or(ep.get("start"), 0)
            end_raw = ep.get("end")
            end = _num_or(end_raw, start) if end_raw is not None else start
            if start - 0.12 <= t <= end + 0.12:
                idx = i
                break
        if idx < 0:
            return False
        buckets[idx].append(e)

    touched_episodes = 0
    for bucket in buckets:
        if len(bucket) > max_per:
            return False
        if bucket:
            if len(bucket) != 1:
                return False
            if abs(_num_or(bucket[0].get("delta"), 0) - expected) > 1e-6:
                return False
            touched_episodes += 1
    if touched_episodes < min_touches:
        return False

    sets = [e for e in all_events if e.get("kind") == "set"]
    sets.sort(key=lambda e: _num_or(e.get("time"), 0))
    first_change_time = min(_num_or(c.get("time"), 0) for c in changes)
    starts = report.get("variableStarts") if isinstance(report.get("variableStarts"), dict) else {}
    base = _num_or(starts.get(variable), 0)
    sets_before = [s for s in sets if _num_or(s.get("time"), 0) <= first_change_time]
    if sets_before:
        base = _num_or(sets_before[-1].get("value"), 0)
    elif sets:
        base = _num_or(sets[0].get("value"), 0)

    total_delta = sum(_num_or(c.get("delta"), 0) for c in changes)
    finals = report.get("variableFinal") if isinstance(report.get("variableFinal"), dict) else {}
    final_val = _num_or(finals.get(variable), base + total_delta)
    if abs(final_val - (base + total_delta)) > 1e-6:
        return False
    if abs(final_val - (base + touched_episodes * expected)) > 1e-6:
        return False
    return True


def _check_returns_to_start(params: dict, config: Any, program: dict, report: Any) -> bool:
    sprites = _program_sprites(program)
    sprite = params.get("sprite") if isinstance(params.get("sprite"), str) and params.get("sprite") else _default_sprite_id(config, program)
    init_list = [s for s in _config_sprites(config) if isinstance(s.get("id"), str) and s.get("id") != sprite]
    if isinstance(params.get("target"), str) and params.get("target"):
        target = params["target"]
    elif init_list:
        target = init_list[0]["id"]
    else:
        target = next((str(s.get("id")) for s in sprites if s.get("id") != sprite and s.get("id")), "")
    if not sprite or not target or sprite == target:
        return False
    has_touch_condition = False
    for block in _program_blocks(program):
        if block.get("op") not in CONTROL_CONDITION_OPS:
            continue
        cond = (block.get("params") or {}).get("condition")
        if isinstance(cond, dict) and cond.get("kind") == "touching_sprite" and cond.get("target") == target:
            has_touch_condition = True
    if not has_touch_condition:
        return False

    init_sprite = next((s for s in _config_sprites(config) if s.get("id") == sprite), None)
    prog_sprite = next((s for s in sprites if s.get("id") == sprite), None)
    sx = _as_num(params.get("start_x"))
    if sx is None:
        sx = _as_num(init_sprite.get("x")) if init_sprite else None
    if sx is None:
        sx = _as_num(prog_sprite.get("x")) if prog_sprite else None
    start_x = sx if sx is not None else 0
    sy = _as_num(params.get("start_y"))
    if sy is None:
        sy = _as_num(init_sprite.get("y")) if init_sprite else None
    if sy is None:
        sy = _as_num(prog_sprite.get("y")) if prog_sprite else None
    start_y = sy if sy is not None else 0
    tol = max(8, _num_or(params.get("tolerance"), 25))
    min_count = max(1, _int_or(params.get("min"), 1))
    episodes = _matching_touches(report, sprite, target)
    if not episodes:
        return False
    gotos = [
        g
        for g in _report_list(report, "gotoEvents")
        if g.get("spriteId") == sprite
        and g.get("kind") in ("goto", "glide")
        and abs(_num_or(g.get("x"), 0) - start_x) <= tol
        and abs(_num_or(g.get("y"), 0) - start_y) <= tol
    ]
    returns = 0
    for ep in episodes:
        start = _num_or(ep.get("start"), 0)
        end_raw = ep.get("end")
        end = _num_or(end_raw, start) if end_raw is not None else start
        if any(start - 0.15 <= _num_or(g.get("time"), 0) <= end + 1.2 for g in gotos):
            returns += 1
    return returns >= min_count


def _check_game_end(params: dict, all_blocks: list[dict], report: Any) -> bool:
    result = params.get("result") if params.get("result") in ("win", "lose") else ""
    text = params.get("text").strip().lower() if isinstance(params.get("text"), str) else ""
    min_count = max(1, _int_or(params.get("min"), 1))
    blocks = []
    for block in all_blocks:
        if block.get("op") != "control_end_game":
            continue
        p = block.get("params") or {}
        if result and p.get("result") != result:
            continue
        if text and text not in str(p.get("text") or "").lower():
            continue
        blocks.append(block)
    if len(blocks) < min_count:
        return False
    if not isinstance(report, dict):
        return False
    if not report.get("gameResult"):
        return False
    if report.get("controlsLocked") is not True:
        return False
    if result and report.get("gameResult") != result:
        return False
    ends = _report_list(report, "gameEnds")
    if not ends:
        return False
    if text and not any(text in str(g.get("text") or "").lower() for g in ends):
        return False
    return True


def _check_game_end_rules(params: dict, all_blocks: list[dict], report: Any) -> bool:
    win_var = str(params.get("win_variable") or "score")
    win_value = _num_or(params.get("win_value"), 5)
    lose_var = str(params.get("lose_variable") or "lives")
    lose_value = _num_or(params.get("lose_value"), 0)
    end_blocks = [b for b in all_blocks if b.get("op") == "control_end_game"]
    has_win = any((b.get("params") or {}).get("result") == "win" for b in end_blocks)
    has_lose = any((b.get("params") or {}).get("result") == "lose" for b in end_blocks)
    if not has_win or not has_lose:
        return False
    conditions = [
        (b.get("params") or {}).get("condition") for b in all_blocks if b.get("op") in CONTROL_CONDITION_OPS
    ]
    conditions = [c for c in conditions if _build_condition_ok(c)]
    has_win_cond = any(
        c.get("kind") == "compare"
        and (_operand_refs_variable(c.get("left"), win_var) or _operand_refs_variable(c.get("right"), win_var))
        for c in conditions
    )
    has_lose_cond = any(
        c.get("kind") == "compare"
        and (_operand_refs_variable(c.get("left"), lose_var) or _operand_refs_variable(c.get("right"), lose_var))
        for c in conditions
    )
    if not has_win_cond or not has_lose_cond:
        return False
    if not isinstance(report, dict) or not report.get("gameResult") or report.get("controlsLocked") is not True:
        return False
    ends = _report_list(report, "gameEnds")
    if not ends:
        return False
    last = ends[-1]
    variables = last.get("variables") if isinstance(last.get("variables"), dict) else {}
    if last.get("result") == "win":
        v = _as_num(variables.get(win_var))
        return v is not None and v >= win_value - 1e-6
    if last.get("result") == "lose":
        v = _as_num(variables.get(lose_var))
        return v is not None and v <= lose_value + 1e-6
    return False


def _check_clock_time_up(params: dict, config: Any, all_blocks: list[dict], report: Any) -> bool:
    variable = str(params.get("variable") or "time")
    tolerance = max(0.2, _num_or(params.get("tolerance"), 1.5))
    var_list = config.get("variables") if isinstance(config, dict) and isinstance(config.get("variables"), list) else []
    var_def = next((v for v in var_list if isinstance(v, dict) and v.get("name") == variable), None)
    if not var_def or (var_def.get("kind") or "number") != "countdown":
        return False
    initial = _as_num(var_def.get("initial"))
    if initial is None or initial < 1:
        return False
    loop_ok = any(
        b.get("op") == "control_repeat_until"
        and _condition_refs_variable((b.get("params") or {}).get("condition"), variable)
        for b in all_blocks
    )
    end_ok = any(b.get("op") == "control_end_game" for b in all_blocks)
    if not loop_ok or not end_ok:
        return False
    if not isinstance(report, dict):
        return False
    if report.get("controlsLocked") is not True:
        return False
    ends = _report_list(report, "gameEnds")
    if not ends:
        return False
    last = ends[-1]
    at = _as_num(last.get("time"))
    if at is None:
        return False
    if at < initial - tolerance or at > initial + tolerance:
        return False
    snap = last.get("variables") if isinstance(last.get("variables"), dict) else {}
    time_left = _as_num(snap.get(variable))
    if time_left is None or time_left > tolerance:
        return False
    return True


def _check_speed_increases(params: dict, sprites: list[dict], all_blocks: list[dict], report: Any) -> bool:
    sprite = params.get("sprite") if isinstance(params.get("sprite"), str) else ""
    kind = params.get("kind") if isinstance(params.get("kind"), str) and params.get("kind") else "fall"
    min_falls = max(2, _int_or(params.get("min_falls"), 4))
    ratio = max(0.1, _num_or(params.get("ratio"), 0.85))
    static_ok = False
    for sp in sprites:
        if sprite and sp.get("id") != sprite:
            continue
        for block in _sprite_all_blocks(sp):
            if block.get("op") not in ("motion_fall_random", "motion_glide_to_xy"):
                continue
            sec = (block.get("params") or {}).get("seconds")
            if not isinstance(sec, dict):
                continue
            if sec.get("kind") == "variable":
                name = str(sec.get("name") or "")
                changed = any(
                    x.get("op") in ("data_change_var", "data_set_var")
                    and str((x.get("params") or {}).get("variable") or "") == name
                    for x in all_blocks
                )
                if changed:
                    static_ok = True
            elif sec.get("kind") in ("add", "sub", "random"):
                static_ok = True
    if not static_ok:
        return False
    glides = [
        g
        for g in _report_list(report, "glides")
        if (not sprite or g.get("spriteId") == sprite)
        and (kind == "any" or g.get("kind") == kind)
        and isinstance(g.get("duration"), (int, float))
        and not isinstance(g.get("duration"), bool)
        and math.isfinite(float(g.get("duration")))
        and float(g.get("duration")) > 0
    ]
    glides.sort(key=lambda g: _num_or(g.get("start"), 0))
    if len(glides) < min_falls:
        return False
    half = len(glides) // 2
    first = glides[:half]
    second = glides[len(glides) - half :]
    if not first:
        return False

    def avg(items: list[dict]) -> float:
        return sum(float(g["duration"]) for g in items) / len(items)

    first_avg = avg(first)
    second_avg = avg(second)
    if first_avg <= 0:
        return False
    return second_avg <= first_avg * ratio


def _key_axis_progress(key: str, dx: float, dy: float) -> float:
    if key == "ArrowLeft":
        return -dx
    if key == "ArrowRight":
        return dx
    if key == "ArrowUp":
        return dy
    if key == "ArrowDown":
        return -dy
    return 0.0


def _position_of(mapping: Any, sprite_id: str) -> tuple[float, float] | None:
    if not isinstance(mapping, dict):
        return None
    p = mapping.get(sprite_id)
    if not isinstance(p, dict):
        return None
    x = _as_num(p.get("x"))
    y = _as_num(p.get("y"))
    if x is None or y is None:
        return None
    return x, y


def _check_key_continuous_move(params: dict, config: Any, program: dict, report: Any) -> bool:
    sprite = params.get("sprite") if isinstance(params.get("sprite"), str) and params.get("sprite") else _default_sprite_id(config, program)
    if not sprite:
        return False
    keys_param = params.get("keys")
    if isinstance(keys_param, list) and keys_param:
        keys = [k for k in keys_param if isinstance(k, str)]
    else:
        keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]
    if not keys:
        return False
    for key in keys:
        has_key_condition = False
        for block in _program_blocks(program):
            if block.get("op") not in CONTROL_CONDITION_OPS:
                continue
            cond = (block.get("params") or {}).get("condition")
            if isinstance(cond, dict) and cond.get("kind") == "key_pressed" and cond.get("key") == key:
                has_key_condition = True
                break
        if not has_key_condition:
            return False
    if not _program_has_motion(program):
        return False
    min_distance = max(1, _num_or(params.get("min_distance"), 8))
    stop_tolerance = max(0, _num_or(params.get("stop_tolerance"), 25))
    holds = _report_list(report, "keyHolds")
    for key in keys:
        key_holds = [h for h in holds if h.get("key") == key]
        satisfied = False
        for h in key_holds:
            start = _position_of(h.get("startPositions"), sprite)
            end = _position_of(h.get("endPositions"), sprite)
            if not start or not end:
                continue
            dx = end[0] - start[0]
            dy = end[1] - start[1]
            progress = _key_axis_progress(key, dx, dy)
            if progress < min_distance:
                continue
            off_axis = abs(dy) if key in ("ArrowLeft", "ArrowRight") else abs(dx)
            if off_axis > progress:
                continue
            if h.get("insideStage") is False:
                continue

            samples = h.get("samples") if isinstance(h.get("samples"), list) else []
            sample_progress: list[float] = []
            for s in samples:
                if not isinstance(s, dict):
                    continue
                p = _position_of(s.get("positions"), sprite)
                if p:
                    sample_progress.append(_key_axis_progress(key, p[0] - start[0], p[1] - start[1]))
            hold_end_raw = h.get("end")
            hold_end = _num_or(hold_end_raw, 0) if hold_end_raw is not None else _num_or(h.get("start"), 0)
            duration = max(0.0, hold_end - _num_or(h.get("start"), 0))
            if duration >= 0.3:
                if len(sample_progress) < 2:
                    continue
                min_sample = min(sample_progress)
                max_sample = max(sample_progress)
                if max_sample < min_distance * 0.35:
                    continue
                if max_sample - min_sample < min_distance * 0.25:
                    continue
                if max_sample > progress + max(4, progress * 0.2):
                    continue

            post_map = h.get("postPositions")
            has_post = isinstance(post_map, dict) and len(post_map) > 0
            if has_post and h.get("end") is not None:
                post = _position_of(post_map, sprite)
                if not post:
                    continue
                drift = math.hypot(post[0] - end[0], post[1] - end[1])
                if drift > stop_tolerance:
                    continue
            satisfied = True
            break
        if not satisfied:
            return False
    return True


def _check_sprite_inside_stage(params: dict, config: Any, program: dict, report: Any) -> bool:
    sprites = _program_sprites(program)
    sprite_param = params.get("sprite") if isinstance(params.get("sprite"), str) and params.get("sprite") else _default_sprite_id(config, program)
    ids = [str(s.get("id")) for s in sprites if s.get("id")] if sprite_param == "*" else [sprite_param]
    if not ids or any(not i for i in ids):
        return False
    if not _program_has_motion(program):
        return False
    if not isinstance(report, dict):
        return False
    violations = _report_list(report, "boundsViolations")
    finals = report.get("finalPositions") if isinstance(report.get("finalPositions"), dict) else {}
    for sid in ids:
        if any(v.get("spriteId") == sid for v in violations):
            return False
        pos = _position_of(finals, sid)
        if not pos:
            return False
        prog_sprite = next((s for s in sprites if s.get("id") == sid), None)
        init_sprite = next((s for s in _config_sprites(config) if s.get("id") == sid), None)
        size = _as_num(prog_sprite.get("size")) if prog_sprite else None
        if size is None:
            size = _as_num(init_sprite.get("size")) if init_sprite else None
        if size is None:
            size = 100
        clamped = min(300, max(10, size))
        half = (40 * clamped) / 100
        if (
            pos[0] < -240 + half - 1.5
            or pos[0] > 240 - half + 1.5
            or pos[1] < -180 + half - 1.5
            or pos[1] > 180 - half + 1.5
        ):
            return False
    return True


def _check_random_safe_spawn(params: dict, config: Any, program: dict, report: Any) -> bool:
    sprite = params.get("sprite") if isinstance(params.get("sprite"), str) and params.get("sprite") else _default_sprite_id(config, program)
    avoid = params.get("avoid") if isinstance(params.get("avoid"), str) else ""
    min_count = max(1, _int_or(params.get("min"), 2))
    distinct_min = max(1, _int_or(params.get("distinct_min"), min(2, min_count)))
    if not sprite:
        return False
    sprites = _program_sprites(program)
    owner = next((s for s in sprites if s.get("id") == sprite), None)
    if not owner:
        return False
    static_ok = False
    for block in _sprite_all_blocks(owner):
        if block.get("op") not in ("motion_goto_random", "motion_fall_random"):
            continue
        if avoid and str((block.get("params") or {}).get("avoid") or "") != avoid:
            continue
        static_ok = True
    if not static_ok:
        return False
    spawns = [
        s
        for s in _report_list(report, "spawns")
        if s.get("spriteId") == sprite and (not avoid or s.get("avoid") == avoid)
    ]
    if len(spawns) < min_count:
        return False
    if not all(
        s.get("safe") is True and s.get("inBounds") is True and s.get("overlapsAvoid") is False for s in spawns
    ):
        return False
    points = {
        f"{_js_round(_num_or(s.get('x'), 0))}|{_js_round(_num_or(s.get('y'), 0))}" for s in spawns
    }
    return len(points) >= distinct_min


def _check_project_game_rules(params: dict, config: Any, program: dict) -> bool:
    project_cfg = config.get("project") if isinstance(config, dict) and isinstance(config.get("project"), dict) else {}
    meta = program.get("meta") if isinstance(program, dict) and isinstance(program.get("meta"), dict) else {}
    require_name = params.get("require_name") is not False and project_cfg.get("requireName") is not False
    name = meta.get("name").strip() if isinstance(meta.get("name"), str) else ""
    if require_name and not name:
        return False

    templates_raw = project_cfg.get("templates")
    templates = (
        [t for t in templates_raw if isinstance(t, dict) and isinstance(t.get("id"), str)]
        if isinstance(templates_raw, list)
        else []
    )
    selected_template: dict | None = None
    if templates:
        tid = meta.get("templateId")
        if not isinstance(tid, str) or not tid:
            return False
        selected_template = next((t for t in templates if t.get("id") == tid), None)
        if not selected_template:
            return False

    rule_defs_raw = project_cfg.get("rules") if isinstance(project_cfg.get("rules"), dict) else {}
    rule_keys = list(rule_defs_raw.keys()) if rule_defs_raw else list(KNOWN_RULE_DEFAULTS.keys())
    template_rules: dict = {}
    if selected_template:
        ip = selected_template.get("initialProgram")
        if isinstance(ip, dict) and isinstance(ip.get("meta"), dict) and isinstance(ip["meta"].get("rules"), dict):
            template_rules = ip["meta"]["rules"]
    meta_rules = meta.get("rules") if isinstance(meta.get("rules"), dict) else {}
    custom_count = 0
    for key in rule_keys:
        defn = rule_defs_raw.get(key) if isinstance(rule_defs_raw.get(key), dict) else {}
        default_n = _to_number(defn.get("default"))
        base_value = default_n if default_n is not None else float(KNOWN_RULE_DEFAULTS.get(key, 0))
        if key in template_rules:
            t_val = _to_number(template_rules.get(key))
            if t_val is not None:
                base_value = t_val
        raw = meta_rules.get(key)
        chosen_val = _to_number(raw)
        chosen = chosen_val if chosen_val is not None else base_value
        lo_val = _to_number(defn.get("min"))
        hi_val = _to_number(defn.get("max"))
        lo = lo_val if lo_val is not None else -1e9
        hi = hi_val if hi_val is not None else 1e9
        if chosen < lo - 1e-9 or chosen > hi + 1e-9:
            return False
        if abs(chosen - base_value) > 1e-9:
            custom_count += 1
    fallback_min = project_cfg.get("minCustomRules", 2)
    if fallback_min is None:
        fallback_min = 2
    min_custom = max(0, _int_or(params.get("min_custom_rules"), _int_or(fallback_min, 2)))
    return custom_count >= min_custom


def _check_project_has_game_logic(params: dict, config: Any, program: dict, report: Any) -> bool:
    vars_raw = config.get("variables") if isinstance(config, dict) and isinstance(config.get("variables"), list) else []
    configured_vars = [
        str(v.get("name")) for v in vars_raw if isinstance(v, dict) and isinstance(v.get("name"), str) and v.get("name")
    ]
    if isinstance(params.get("variables"), list) and params.get("variables"):
        preferred = [v for v in params["variables"] if isinstance(v, str)]
    else:
        preferred = ["score", "lives"]
    candidates = [n for n in preferred if not configured_vars or n in configured_vars]
    if not candidates and configured_vars:
        candidates = configured_vars
    candidate_set = set(candidates)
    if not candidate_set:
        return False
    all_blocks = _program_blocks(program)
    uses_var = any(
        b.get("op") in ("data_set_var", "data_change_var")
        and str((b.get("params") or {}).get("variable") or "") in candidate_set
        for b in all_blocks
    )
    if not uses_var:
        return False
    conditions = [
        b for b in all_blocks if b.get("op") in CONTROL_CONDITION_OPS and _build_condition_ok((b.get("params") or {}).get("condition"))
    ]
    min_conds = max(1, _int_or(params.get("min_conditions"), 1))
    if len(conditions) < min_conds:
        return False
    if not any(b.get("op") == "control_end_game" for b in all_blocks):
        return False
    if not isinstance(report, dict):
        return False
    if not report.get("gameResult") or report.get("controlsLocked") is not True:
        return False
    return True


def _check_item(item: dict, config: dict, program: dict, report: Any) -> bool:
    ctype = item.get("type")
    params = item.get("params") if isinstance(item.get("params"), dict) else {}
    sprites = _program_sprites(program)
    all_blocks = _program_blocks(program)

    if ctype == "sprites_with_event":
        event = params.get("event")
        min_sprites = int(params.get("min_sprites", 1) or 1)
        count = sum(1 for s in sprites if any(_event_op(sc) == event for sc in _scripts(s)))
        return count >= min_sprites

    if ctype == "sprites_with_block":
        op = params.get("op")
        min_sprites = int(params.get("min_sprites", 1) or 1)
        count = sum(
            1 for s in sprites if any(b.get("op") == op for b in _sprite_all_blocks(s))
        )
        return count >= min_sprites

    if ctype == "has_block":
        op = params.get("op")
        min_count = int(params.get("min", 1) or 1)
        return sum(1 for b in all_blocks if b.get("op") == op) >= min_count

    if ctype == "has_any_block":
        ops = set(params.get("ops") or [])
        min_count = int(params.get("min", 1) or 1)
        return sum(1 for b in all_blocks if b.get("op") in ops) >= min_count

    if ctype == "matched_receiver":
        min_count = int(params.get("min", 1) or 1)
        return len(_matched_receivers(program)) >= min_count

    if ctype == "receiver_responds":
        action_ops = set(params.get("action_ops") or [])
        say_op = params.get("say_op", "looks_say_for")
        min_count = int(params.get("min", 1) or 1)
        receiver_ids: set[str] = set()
        for match in _matched_receivers(program):
            receiver = match["receiver"]
            blocks = _sprite_all_blocks(receiver)
            has_action = any(b.get("op") in action_ops for b in blocks)
            has_say = any(b.get("op") == say_op for b in blocks)
            if has_action and has_say:
                receiver_ids.add(str(receiver.get("id")))
        return len(receiver_ids) >= min_count

    if ctype == "broadcast_paired":
        min_count = int(params.get("min", 1) or 1)
        sends = [b for b in all_blocks if b.get("op") == "event_broadcast"]
        if len(sends) < min_count:
            return False
        sprites_all = sprites
        for block in sends:
            message = (block.get("params") or {}).get("message")
            if not isinstance(message, str) or not message.strip():
                return False
            matched = False
            for sender in sprites_all:
                if not any(block is b for b in _sprite_all_blocks(sender)):
                    continue
                sender_id = sender.get("id")
                for receiver in sprites_all:
                    if receiver.get("id") == sender_id:
                        continue
                    for script in _scripts(receiver):
                        event = _first_block(script)
                        if (
                            event
                            and event.get("op") == "event_when_receive"
                            and (event.get("params") or {}).get("message") == message
                        ):
                            matched = True
                            break
                    if matched:
                        break
                break
            if not matched:
                return False
        delivered = sum(
            1 for b in _report_list(report, "broadcasts") if b.get("delivered") is True
        )
        return delivered >= min_count

    if ctype == "alternating_dialogue":
        if not isinstance(report, dict):
            return False
        turns = int(params.get("turns", 1) or 1)
        min_sprites = int(params.get("min_sprites", 2) or 2)
        entries = []
        for d in _report_list(report, "dialogue"):
            sprite_id = d.get("spriteId")
            start = d.get("start")
            end = d.get("end")
            if not isinstance(sprite_id, str) or not isinstance(start, (int, float)):
                continue
            if not isinstance(end, (int, float)) or end < start:
                end = start
            entries.append({"spriteId": sprite_id, "start": float(start), "end": float(end)})
        entries.sort(key=lambda e: e["start"])
        if len(entries) < turns:
            return False
        if len({e["spriteId"] for e in entries}) < min_sprites:
            return False
        for prev, cur in zip(entries, entries[1:]):
            if prev["spriteId"] == cur["spriteId"]:
                return False
        tolerance = 0.08
        for i in range(len(entries)):
            for j in range(i + 1, len(entries)):
                a, b = entries[i], entries[j]
                if a["spriteId"] == b["spriteId"]:
                    continue
                if a["start"] < b["end"] - tolerance and b["start"] < a["end"] - tolerance:
                    return False
        return True

    if ctype == "backdrop_changes":
        min_count = int(params.get("min", 1) or 1)
        return len(_report_list(report, "backdropChanges")) >= min_count

    if ctype == "say_in_distinct_backdrops":
        min_count = int(params.get("min", 1) or 1)
        says = _report_list(report, "says")
        if not says:
            says = _report_list(report, "dialogue")
        backdrops = {
            s.get("backdrop")
            for s in says
            if isinstance(s.get("backdrop"), str) and s.get("backdrop")
        }
        return len(backdrops) >= min_count

    if ctype == "key_backdrop_changes":
        key = params.get("key")
        min_count = int(params.get("min", 1) or 1)
        count = 0
        for change in _report_list(report, "backdropChanges"):
            trigger = change.get("trigger")
            if isinstance(trigger, dict) and trigger.get("type") == "key" and trigger.get("key") == key:
                count += 1
        return count >= min_count

    if ctype == "sprite_click_dialogue":
        min_count = int(params.get("min", 1) or 1)
        speakers: set[str] = set()
        for d in _report_list(report, "dialogue"):
            trigger = d.get("trigger")
            if (
                isinstance(trigger, dict)
                and trigger.get("type") == "sprite_click"
                and trigger.get("spriteId") == d.get("spriteId")
            ):
                speakers.add(str(d.get("spriteId")))
        return len(speakers) >= min_count

    if ctype == "distinct_backdrops":
        min_count = int(params.get("min", 1) or 1)
        timeline = report.get("backdropTimeline") if isinstance(report, dict) else None
        if not isinstance(timeline, list):
            timeline = report.get("visitedBackdrops") if isinstance(report, dict) else None
        values = {b for b in (timeline or []) if isinstance(b, str)}
        return len(values) >= min_count

    if ctype == "backdrop_sequence":
        sequence = [b for b in (params.get("sequence") or []) if isinstance(b, str)]
        if not sequence or not isinstance(report, dict):
            return False
        timeline = report.get("backdropTimeline")
        if not isinstance(timeline, list):
            timeline = report.get("visitedBackdrops")
        if not isinstance(timeline, list):
            return False
        idx = 0
        for backdrop in timeline:
            if idx < len(sequence) and backdrop == sequence[idx]:
                idx += 1
        return idx == len(sequence)

    if ctype == "sprites_count":
        min_count = int(params.get("min", 1) or 1)
        max_count = params.get("max")
        count = len(sprites)
        if count < min_count:
            return False
        if isinstance(max_count, int) and count > max_count:
            return False
        return True

    if ctype == "project_backdrops":
        min_count = int(params.get("min", 1) or 1)
        raw = program.get("backdrops") if isinstance(program, dict) else None
        values = {b for b in raw if isinstance(b, str)} if isinstance(raw, list) else set()
        return len(values) >= min_count

    if ctype == "dialogue_lines":
        min_count = int(params.get("min", 1) or 1)
        lines: set[str] = set()
        for block in all_blocks:
            if block.get("op") in ("looks_say_for", "looks_think_for"):
                text = (block.get("params") or {}).get("text")
                if isinstance(text, str):
                    normalized = " ".join(text.strip().split()).lower()
                    if normalized and normalized not in DEFAULT_DIALOGUE_LINES:
                        lines.add(normalized)
        return len(lines) >= min_count

    if ctype == "has_condition":
        return _check_condition_checklist(params, sprites)

    if ctype == "variable_initialized":
        return _check_variable_initialized(params, sprites, report)

    if ctype == "var_once_per_touch":
        return _check_var_once_per_touch(params, program, report)

    if ctype == "score_matches_touches":
        return _check_score_matches_touches(params, program, report)

    if ctype == "returns_to_start_after_touch":
        return _check_returns_to_start(params, config, program, report)

    if ctype == "game_end":
        return _check_game_end(params, all_blocks, report)

    if ctype == "game_end_rules":
        return _check_game_end_rules(params, all_blocks, report)

    if ctype == "clock_time_up":
        return _check_clock_time_up(params, config, all_blocks, report)

    if ctype == "speed_increases":
        return _check_speed_increases(params, sprites, all_blocks, report)

    if ctype == "key_continuous_move":
        return _check_key_continuous_move(params, config, program, report)

    if ctype == "sprite_inside_stage":
        return _check_sprite_inside_stage(params, config, program, report)

    if ctype == "random_safe_spawn":
        return _check_random_safe_spawn(params, config, program, report)

    if ctype == "project_game_rules":
        return _check_project_game_rules(params, config, program)

    if ctype == "project_has_game_logic":
        return _check_project_has_game_logic(params, config, program, report)

    return False


def evaluate_checklist(
    items: list[dict],
    config: dict,
    program: dict,
    report: Any,
) -> list[dict]:
    if isinstance(report, list):
        variants = [r for r in report if isinstance(r, dict)]
    elif isinstance(report, dict):
        variants = [report]
    else:
        variants = []
    program_dict = program if isinstance(program, dict) else {}
    results = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        if variants:
            passed = any(_check_item(item, config, program_dict, rep) for rep in variants)
        else:
            passed = bool(_check_item(item, config, program_dict, None))
        entry: dict[str, Any] = {"id": item.get("id"), "passed": bool(passed)}
        if not passed and item.get("type") == "has_condition":
            params = item.get("params") if isinstance(item.get("params"), dict) else {}
            detail = _condition_keys_missing_detail(params, _program_sprites(program_dict))
            if detail:
                entry["detail"] = detail
        results.append(entry)
    return results


def _collect_part_reports(part: Any) -> list[dict]:
    if not isinstance(part, dict):
        return []
    reports: list[dict] = []
    run_reports = part.get("runReports")
    if isinstance(run_reports, list):
        reports.extend([r for r in run_reports if isinstance(r, dict)])
    single = part.get("runReport")
    if isinstance(single, dict):
        reports.append(single)
    return reports


def _program_uses_palette(program: dict, palette: set[str]) -> bool:
    if not palette:
        return True
    for block in _program_blocks(program):
        if block.get("op") not in palette:
            return False
    return True


def _program_uses_implemented(program: dict, allowed: set[str] | None = None) -> bool:
    for block in _program_blocks(program):
        op = block.get("op")
        if op not in BLOCK_DEFS or not BLOCK_DEFS[op]["implemented"]:
            return False
        if allowed is not None and op not in allowed:
            return False
    return True


def evaluate_stage_submission(lesson: Any, submitted: Any) -> tuple[bool, str, str | None, list[dict]]:
    """Return (is_correct, message, hint, checklist_results)."""
    config = parse_json_text(getattr(lesson, "stage_config_json", None), {})
    if not isinstance(config, dict):
        return False, "Bài học chưa có cấu hình sân khấu hợp lệ.", None, []
    palette = set(op for op in (config.get("palette") or []) if isinstance(op, str))
    payload = submitted if isinstance(submitted, dict) else {}
    project_cfg = config.get("project") if isinstance(config.get("project"), dict) else None
    hints = parse_hints(getattr(lesson, "hints_json", None))
    hint = hints[0] if hints else None

    if project_cfg and project_cfg.get("enabled"):
        debug_part = payload.get("debug") if isinstance(payload.get("debug"), dict) else {}
        project_part = payload.get("project") if isinstance(payload.get("project"), dict) else {}
        debug_program = debug_part.get("program") if isinstance(debug_part.get("program"), dict) else {}
        project_program = project_part.get("program") if isinstance(project_part.get("program"), dict) else {}
        if (
            not debug_program
            or not project_program
            or not isinstance(debug_program.get("sprites"), list)
            or not isinstance(project_program.get("sprites"), list)
        ):
            return (
                False,
                "Bé cần hoàn thành phần gỡ lỗi rồi làm dự án của bé trước khi nộp bài nhé!",
                hint,
                [],
            )
        if not _program_uses_palette(debug_program, palette):
            return False, "Chương trình có khối không nằm trong bảng khối của bài.", hint, []
        project_palette = project_cfg.get("palette")
        allowed_project_ops = (
            set(op for op in project_palette if isinstance(op, str))
            if isinstance(project_palette, list) and project_palette
            else None
        )
        if not _program_uses_implemented(project_program, allowed_project_ops):
            return False, "Dự án có khối không hợp lệ hoặc chưa được hỗ trợ.", hint, []
        debug_results = evaluate_checklist(
            config.get("checklist") or [], config, debug_program, _collect_part_reports(debug_part)
        )
        project_results = evaluate_checklist(
            project_cfg.get("checklist") or [], config, project_program, _collect_part_reports(project_part)
        )
        results = debug_results + project_results
        if all(r["passed"] for r in results) and results:
            return True, "Tuyệt vời! Bé đã sửa xong lỗi và hoàn thành dự án của bé!", None, results
        return (
            False,
            "Bài chưa đạt đủ các mục cần có. Bé hãy chạy thử và kiểm tra lại checklist nhé!",
            hint,
            results,
        )

    program = payload.get("program") if isinstance(payload.get("program"), dict) else {}
    if not program:
        return False, "Chưa có chương trình để chấm. Bé hãy xếp khối và bấm Chạy nhé!", hint, []
    if palette and not _program_uses_palette(program, palette):
        return False, "Chương trình có khối không nằm trong bảng khối của bài.", hint, []
    results = evaluate_checklist(config.get("checklist") or [], config, program, _collect_part_reports(payload))
    if results and all(r["passed"] for r in results):
        return True, "Tuyệt vời! Bé đã hoàn thành đủ các mục của bài.", None, results
    return (
        False,
        "Chưa đủ checklist hoàn thành. Bé hãy chạy thử chương trình và làm thêm các mục còn thiếu nhé!",
        hint,
        results,
    )
