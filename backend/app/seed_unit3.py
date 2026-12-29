"""Nạp Unit 3 · Kể chuyện và sự kiện (6 bài sân khấu, trạng thái nháp).

Chạy tay:  python -m app.seed_unit3
Cập nhật lại nội dung đã có:  python -m app.seed_unit3 --update

Idempotent: khóa học sc5 và 6 bài được nhận diện theo lesson_code; chạy lại không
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

UNIT3_COURSE_ID = "sc5"
UNIT3_COURSE = {
    "id": UNIT3_COURSE_ID,
    "title": "Unit 3 · Kể chuyện và sự kiện",
    "description": (
        "Sân khấu mini nhiều nhân vật: kể chuyện bằng sự kiện bấm nhân vật, phím bấm, "
        "phát tin và đổi phông nền (lớp 2–3)."
    ),
    "thumbnail": "🎭",
    "difficulty": "Cơ bản",
    "course_type": "stage_story",
    "price": 0,
}

MONKEY_COSTUMES = ["cheer", "run", "celebrate", "think", "surprise"]
CAT_COSTUMES = ["normal", "happy", "dizzy", "active"]

L6_PALETTE = [
    "event_when_flag_clicked",
    "event_when_sprite_clicked",
    "event_when_key_pressed",
    "event_when_receive",
    "event_broadcast",
    "motion_move_steps",
    "motion_goto_xy",
    "motion_glide_to_xy",
    "looks_say_for",
    "looks_think_for",
    "looks_switch_backdrop",
    "looks_next_backdrop",
    "looks_switch_costume",
    "looks_show",
    "looks_hide",
    "sound_play",
    "control_wait",
    "control_repeat",
]


def _sprite(
    sid: str,
    character: str,
    name: str,
    x: float,
    y: float,
    direction: int,
    scripts: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    costumes = MONKEY_COSTUMES if character == "monkey" else CAT_COSTUMES
    return {
        "id": sid,
        "character": character,
        "name": name,
        "costume": costumes[0],
        "costumes": list(costumes),
        "x": x,
        "y": y,
        "direction": direction,
        "size": 100,
        "visible": True,
        "scripts": scripts or [],
    }


def _block(bid: str, op: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"id": bid, "op": op, "params": params or {}}


def _script(sid: str, blocks: list[dict[str, Any]]) -> dict[str, Any]:
    return {"id": sid, "blocks": blocks}


def _lesson1_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_sprite_clicked",
            "looks_say_for",
            "sound_play",
            "looks_switch_costume",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"]},
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -90, -10, 90),
            _sprite("cat", "cat", "Mèo", 90, -10, 270),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "click_scripts",
                "label": "Cả Khỉ Con và Mèo đều có kịch bản Khi bấm vào nhân vật",
                "type": "sprites_with_event",
                "params": {"event": "event_when_sprite_clicked", "min_sprites": 2},
            },
            {
                "id": "both_say",
                "label": "Mỗi nhân vật nói một câu khi được bấm vào",
                "type": "sprites_with_block",
                "params": {"op": "looks_say_for", "min_sprites": 2},
            },
            {
                "id": "sound_used",
                "label": "Có dùng khối Phát tiếng",
                "type": "has_block",
                "params": {"op": "sound_play", "min": 1},
            },
        ],
    }


def _lesson2_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "looks_say_for",
            "control_wait",
            "sound_play",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"]},
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -100, -10, 90),
            _sprite("cat", "cat", "Mèo", 100, -10, 270),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "flag_start",
                "label": "Cả hai bạn đều có kịch bản Khi bấm cờ xanh",
                "type": "sprites_with_event",
                "params": {"event": "event_when_flag_clicked", "min_sprites": 2},
            },
            {
                "id": "turns_4",
                "label": "Hai bạn nói luân phiên đủ 4 câu, không nói chồng lên nhau",
                "type": "alternating_dialogue",
                "params": {"turns": 4, "min_sprites": 2},
            },
            {
                "id": "wait_or_timed",
                "label": "Có dùng khối Chờ hoặc Nói trong giây để canh nhịp thoại",
                "type": "has_any_block",
                "params": {"ops": ["control_wait", "looks_say_for"], "min": 1},
            },
        ],
    }


def _lesson3_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "event_broadcast",
            "event_when_receive",
            "looks_say_for",
            "motion_move_steps",
            "motion_glide_to_xy",
            "motion_goto_xy",
            "looks_switch_costume",
            "sound_play",
            "control_wait",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest"]},
        "sprites": [
            _sprite("monkey", "monkey", "Khỉ Con", -170, -10, 90),
            _sprite("cat", "cat", "Mèo", 170, -10, 270),
        ],
        "messages": ["Khỉ gọi", "Mèo trả lời"],
        "checklist": [
            {
                "id": "broadcast_used",
                "label": "Có dùng khối Phát tin",
                "type": "has_block",
                "params": {"op": "event_broadcast", "min": 1},
            },
            {
                "id": "receiver_script",
                "label": "Có kịch bản Khi nhận tin ở nhân vật còn lại, đúng tên tin",
                "type": "matched_receiver",
                "params": {"min": 1},
            },
            {
                "id": "receiver_responds",
                "label": "Nhân vật nhận tin vừa di chuyển hoặc đổi trang phục, vừa nói một câu",
                "type": "receiver_responds",
                "params": {
                    "action_ops": [
                        "motion_move_steps",
                        "motion_glide_to_xy",
                        "motion_goto_xy",
                        "looks_switch_costume",
                    ],
                    "say_op": "looks_say_for",
                    "min": 1,
                },
            },
        ],
    }


def _lesson4_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "control_wait",
            "looks_switch_backdrop",
            "looks_say_for",
            "motion_goto_xy",
            "looks_switch_costume",
            "looks_show",
            "looks_hide",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest", "space", "beach"]},
        "sprites": [_sprite("monkey", "monkey", "Khỉ Con", 0, -20, 90)],
        "messages": [],
        "checklist": [
            {
                "id": "two_backdrop_changes",
                "label": "Đổi phông nền ít nhất 2 lần để đi qua 3 cảnh",
                "type": "backdrop_changes",
                "params": {"min": 2},
            },
            {
                "id": "say_each_scene",
                "label": "Nhân vật nói một câu ở mỗi cảnh (đủ 3 cảnh)",
                "type": "say_in_distinct_backdrops",
                "params": {"min": 3},
            },
            {
                "id": "wait_between",
                "label": "Có dùng khối Chờ giữa các cảnh",
                "type": "has_block",
                "params": {"op": "control_wait", "min": 1},
            },
        ],
    }


def _lesson5_config() -> dict[str, Any]:
    return {
        "palette": [
            "event_when_flag_clicked",
            "event_when_key_pressed",
            "event_when_sprite_clicked",
            "looks_next_backdrop",
            "looks_say_for",
            "sound_play",
        ],
        "stage": {"backdrop": "forest", "backdrops": ["forest", "space", "beach"]},
        "sprites": [
            _sprite(
                "monkey",
                "monkey",
                "Khỉ Con",
                -100,
                -10,
                90,
                scripts=[
                    _script(
                        "s_opening",
                        [
                            _block("u3l5_m_flag", "event_when_flag_clicked"),
                            _block(
                                "u3l5_m_say",
                                "looks_say_for",
                                {"text": "Ngày xửa ngày xưa, có một bạn nhỏ rất tò mò.", "seconds": 2},
                            ),
                        ],
                    )
                ],
            ),
            _sprite("cat", "cat", "Mèo", 110, -10, 270),
        ],
        "messages": [],
        "checklist": [
            {
                "id": "space_changes_scene",
                "label": "Bấm phím cách chuyển cảnh ít nhất 2 lần",
                "type": "key_backdrop_changes",
                "params": {"key": "space", "min": 2},
            },
            {
                "id": "next_backdrop_block",
                "label": "Dùng khối Nền tiếp theo để mỗi lần bấm phím cách đi đúng một cảnh",
                "type": "has_block",
                "params": {"op": "looks_next_backdrop", "min": 1},
            },
            {
                "id": "click_secret_line",
                "label": "Bấm vào nhân vật để nghe một câu thoại bí mật",
                "type": "sprite_click_dialogue",
                "params": {"min": 1},
            },
            {
                "id": "three_scenes",
                "label": "Câu chuyện đi qua đủ 3 cảnh",
                "type": "distinct_backdrops",
                "params": {"min": 3},
            },
        ],
    }


def _lesson6_config() -> dict[str, Any]:
    # Kịch bản mẫu cố tình có 3 lỗi để bé gỡ:
    #  1. Mèo nói ngay từ đầu, thiếu Chờ trước câu đầu -> nói chồng với Khỉ Con.
    #  2. Khỉ phát tin "Sang cảnh 3", Mèo lại nghe tin "Chuyển cảnh" -> không nhận được.
    #  3. Khỉ đổi sang Bãi biển quá sớm (phải là Không gian) -> cảnh 3 không hiện đúng thứ tự.
    monkey = _sprite(
        "monkey",
        "monkey",
        "Khỉ Con",
        -110,
        -10,
        90,
        scripts=[
            _script(
                "s_m_dialogue",
                [
                    _block("u3l6_m_flag_1", "event_when_flag_clicked"),
                    _block(
                        "u3l6_m_say_1",
                        "looks_say_for",
                        {"text": "Chào Mèo, mình là Khỉ Con!", "seconds": 2},
                    ),
                    _block("u3l6_m_wait_1", "control_wait", {"seconds": 2}),
                    _block(
                        "u3l6_m_say_2",
                        "looks_say_for",
                        {"text": "Hôm nay mình đi thăm ba vùng đất nhé!", "seconds": 2},
                    ),
                ],
            ),
            _script(
                "s_m_scene",
                [
                    _block("u3l6_m_flag_2", "event_when_flag_clicked"),
                    _block("u3l6_m_wait_2", "control_wait", {"seconds": 8}),
                    _block("u3l6_m_backdrop_1", "looks_switch_backdrop", {"backdrop": "beach"}),
                    _block("u3l6_m_wait_3", "control_wait", {"seconds": 2}),
                    _block("u3l6_m_broadcast", "event_broadcast", {"message": "Sang cảnh 3"}),
                ],
            ),
        ],
    )
    cat = _sprite(
        "cat",
        "cat",
        "Mèo",
        110,
        -10,
        270,
        scripts=[
            _script(
                "s_c_dialogue",
                [
                    _block("u3l6_c_flag_1", "event_when_flag_clicked"),
                    _block(
                        "u3l6_c_say_1",
                        "looks_say_for",
                        {"text": "Chào Khỉ Con, mình là Mèo!", "seconds": 2},
                    ),
                    _block("u3l6_c_wait_1", "control_wait", {"seconds": 2}),
                    _block(
                        "u3l6_c_say_2",
                        "looks_say_for",
                        {"text": "Tuyệt quá, mình cùng đi thôi!", "seconds": 2},
                    ),
                ],
            ),
            _script(
                "s_c_scene",
                [
                    _block("u3l6_c_receive", "event_when_receive", {"message": "Chuyển cảnh"}),
                    _block("u3l6_c_backdrop_1", "looks_switch_backdrop", {"backdrop": "beach"}),
                ],
            ),
        ],
    )
    return {
        "palette": list(L6_PALETTE),
        "stage": {"backdrop": "forest", "backdrops": ["forest", "space", "beach"]},
        "sprites": [monkey, cat],
        "messages": ["Sang cảnh 3", "Chuyển cảnh", "Bắt đầu"],
        "checklist": [
            {
                "id": "debug_dialogue",
                "label": "Hai bạn nói luân phiên, không nói chồng lên nhau",
                "type": "alternating_dialogue",
                "params": {"turns": 4, "min_sprites": 2},
            },
            {
                "id": "debug_broadcast",
                "label": "Tin phát đi và tin nhận khớp đúng tên nhau",
                "type": "broadcast_paired",
                "params": {"min": 1},
            },
            {
                "id": "debug_scenes",
                "label": "Đủ 3 cảnh hiện đúng thứ tự: Khu rừng → Không gian → Bãi biển",
                "type": "backdrop_sequence",
                "params": {"sequence": ["forest", "space", "beach"]},
            },
        ],
        "project": {
            "enabled": True,
            "title": "Truyện 3 cảnh của bé",
            "spritesMin": 2,
            "spritesMax": 3,
            "backdropsMin": 3,
            "palette": list(L6_PALETTE),
            "initialProgram": {
                "sprites": [
                    _sprite("monkey", "monkey", "Khỉ Con", -120, -10, 90),
                    _sprite("cat", "cat", "Mèo", 120, -10, 270),
                ],
                "backdrops": ["forest"],
                "backdrop": "forest",
            },
            "checklist": [
                {
                    "id": "project_sprites",
                    "label": "Dự án có từ 2 đến 3 nhân vật",
                    "type": "sprites_count",
                    "params": {"min": 2, "max": 3},
                },
                {
                    "id": "project_backdrops",
                    "label": "Dự án có đủ 3 phông nền",
                    "type": "project_backdrops",
                    "params": {"min": 3},
                },
                {
                    "id": "project_dialogue",
                    "label": "Có ít nhất 2 câu thoại do bé tự viết, khác câu mặc định và khác nhau",
                    "type": "dialogue_lines",
                    "params": {"min": 2},
                },
                {
                    "id": "project_event",
                    "label": "Dùng ít nhất một sự kiện bấm nhân vật hoặc phát tin",
                    "type": "has_any_block",
                    "params": {"ops": ["event_when_sprite_clicked", "event_broadcast"], "min": 1},
                },
            ],
        },
    }


UNIT3_LESSONS: list[dict[str, Any]] = [
    {
        "lesson_num": 1,
        "lesson_code": "sc5_u3_l1",
        "title": "Bấm vào Khỉ Con",
        "description": "Sự kiện bấm nhân vật: Khỉ Con và Mèo phản hồi bằng câu nói và âm thanh.",
        "grade_level": 2,
        "xp_reward": 120,
        "goal": (
            "Bấm vào mỗi bạn sẽ có điều bất ngờ. Hãy làm cho Khỉ Con và Mèo, "
            "mỗi bạn nói một câu và phát một tiếng kêu khi được bấm vào nhé!"
        ),
        "hints": [
            "Sự kiện 'Khi bấm vào nhân vật' giúp nhân vật phản hồi khi bé chạm vào nó. Mỗi nhân vật cần một kịch bản riêng.",
            "Chọn Khỉ Con trong danh sách nhân vật, rồi thêm khối 'Khi bấm vào nhân vật' vào khu vực kịch bản của bạn ấy.",
            "Trong kịch bản của Khỉ Con, sau khối sự kiện hãy thêm khối nói một câu và một khối phát tiếng. Làm tương tự cho Mèo, rồi bấm Chạy và bấm thử vào từng bạn để kiểm tra.",
        ],
        "config": _lesson1_config(),
    },
    {
        "lesson_num": 2,
        "lesson_code": "sc5_u3_l2",
        "title": "Hai bạn hội thoại",
        "description": "Sự kiện cờ xanh: hai bạn nói luân phiên, canh nhịp bằng khối Chờ.",
        "grade_level": 2,
        "xp_reward": 150,
        "goal": (
            "Khỉ Con và Mèo muốn trò chuyện mà không nói chồng lên nhau. "
            "Hãy xếp cho hai bạn nói luân phiên đủ 4 câu khi bấm cờ xanh nhé!"
        ),
        "hints": [
            "Muốn hai bạn nói luân phiên, mỗi bạn cần một kịch bản cùng chạy khi bấm cờ xanh và biết canh thời gian để không nói chồng lên nhau.",
            "Hãy bắt đầu kịch bản của Khỉ Con bằng khối 'Khi bấm cờ xanh' và cho bạn ấy nói câu đầu tiên.",
            "Bạn còn lại cần chờ một chút rồi mới nói câu của mình; sau mỗi câu nói, cả hai tiếp tục chờ để nhường lượt cho nhau tới khi đủ 4 câu.",
        ],
        "config": _lesson2_config(),
    },
    {
        "lesson_num": 3,
        "lesson_code": "sc5_u3_l3",
        "title": "Khỉ gọi, Mèo trả lời",
        "description": "Phát tin và nhận tin: hai nhân vật phối hợp hành động và lời thoại.",
        "grade_level": 2,
        "xp_reward": 180,
        "goal": (
            "Khỉ Con gọi một tiếng, Mèo nghe thấy sẽ chạy lại gần và chào. "
            "Hãy dùng tin nhắn để hai bạn phối hợp với nhau nhé!"
        ),
        "hints": [
            "Phát tin và Khi nhận tin là một cặp: tên tin ở hai khối phải giống hệt nhau thì tin mới tới nơi.",
            "Hãy tạo kịch bản 'Khi bấm cờ xanh' cho Khỉ Con và đặt khối Phát tin vào đó.",
            "Mèo cần kịch bản bắt đầu bằng 'Khi nhận tin' cùng tên với tin Khỉ Con phát; bên trong, cho Mèo di chuyển hoặc lướt lại gần Khỉ Con rồi nói một câu chào.",
        ],
        "config": _lesson3_config(),
    },
    {
        "lesson_num": 4,
        "lesson_code": "sc5_u3_l4",
        "title": "Chuyển cảnh",
        "description": "Đổi phông nền để kể câu chuyện đi qua ba cảnh.",
        "grade_level": 2,
        "xp_reward": 180,
        "goal": (
            "Câu chuyện đi qua ba nơi khác nhau. "
            "Hãy đưa nhân vật qua đủ 3 phông nền, mỗi nơi nói một câu nhé!"
        ),
        "hints": [
            "Mỗi phông nền là một cảnh khác nhau. Khối 'Đổi phông nền' sẽ đưa câu chuyện sang cảnh mới.",
            "Bắt đầu kịch bản bằng 'Khi bấm cờ xanh', rồi cho nhân vật nói một câu ở cảnh đầu tiên.",
            "Sau mỗi câu nói, cho nhân vật chờ một chút rồi đổi sang phông nền tiếp theo; đi đủ 3 cảnh để nhân vật nói ở cả mỗi nơi.",
        ],
        "config": _lesson4_config(),
    },
    {
        "lesson_num": 5,
        "lesson_code": "sc5_u3_l5",
        "title": "Kể chuyện bằng phím cách",
        "description": "Sự kiện phím cách và bấm nhân vật điều khiển câu chuyện ba cảnh.",
        "grade_level": 2,
        "xp_reward": 200,
        "goal": (
            "Bấm phím cách để câu chuyện sang cảnh tiếp theo, bấm vào nhân vật để nghe câu thoại bí mật. "
            "Hãy hoàn thành câu chuyện 3 cảnh nhé!"
        ),
        "hints": [
            "Phím cách và cú bấm vào nhân vật là hai sự kiện giúp người xem tự điều khiển câu chuyện; mỗi lần bấm phím cách chỉ nên sang một cảnh mới.",
            "Hãy tạo một kịch bản 'Khi bấm phím cách' cho nhân vật và tìm khối giúp chuyển sang phông nền kế tiếp trong danh sách cảnh.",
            "Một khối 'Nền tiếp theo' trong kịch bản phím cách sẽ tự quay vòng qua đủ 3 cảnh khi bé bấm phím cách 2 lần; nhớ thêm kịch bản 'Khi bấm vào nhân vật' có câu nói bí mật, rồi bấm Chạy và thử lại cả phím cách lẫn bấm nhân vật.",
        ],
        "config": _lesson5_config(),
    },
    {
        "lesson_num": 6,
        "lesson_code": "sc5_u3_l6",
        "title": "Bắt bọ truyện rối & Truyện 3 cảnh của bé",
        "description": "Gỡ lỗi kịch bản rối và tự sáng tác truyện 3 cảnh của bé.",
        "grade_level": 2,
        "xp_reward": 250,
        "goal": (
            "Câu chuyện đang bị rối: hai bạn nói chồng nhau và cảnh cuối không hiện. "
            "Hãy chạy thử, tìm chỗ sai và sửa cho câu chuyện chạy đúng nhé!"
        ),
        "hints": [
            "Hãy bấm Chạy và quan sát thật kỹ: chỗ nào hai bạn nói cùng lúc, tên tin nào không khớp, và các phông nền có hiện đúng thứ tự không.",
            "Thử xem kịch bản của Mèo thiếu điều gì để bạn ấy nói sau Khỉ Con thay vì nói cùng lúc.",
            "So sánh tên tin ở khối Phát tin và khối Khi nhận tin, rồi kiểm tra xem phông nền nào được đổi trước để cả ba cảnh hiện đúng thứ tự.",
        ],
        "config": _lesson6_config(),
    },
]


def validate_unit3_data() -> None:
    """Kiểm tra toàn bộ dữ liệu Unit 3 bằng đúng bộ schema dùng khi xuất bản."""
    problems: list[str] = []
    seen_codes: set[str] = set()
    for lesson in UNIT3_LESSONS:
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
    if problems:
        raise ValueError("Dữ liệu Unit 3 không hợp lệ:\n" + "\n".join(problems))


def seed_unit3(db: Session, *, update_existing: bool = False) -> dict[str, Any]:
    """Nạp khóa học Unit 3 và 6 bài nháp. Trả về báo cáo thao tác."""
    validate_unit3_data()

    course = db.get(models.ScratchCourse, UNIT3_COURSE_ID)
    course_created = False
    if course is None:
        course = models.ScratchCourse(
            id=UNIT3_COURSE_ID,
            title=UNIT3_COURSE["title"],
            description=UNIT3_COURSE["description"],
            thumbnail=UNIT3_COURSE["thumbnail"],
            difficulty=UNIT3_COURSE["difficulty"],
            total_lessons=len(UNIT3_LESSONS),
            course_type=UNIT3_COURSE["course_type"],
            price=UNIT3_COURSE["price"],
        )
        db.add(course)
        db.flush()
        course_created = True
    elif update_existing:
        course.title = UNIT3_COURSE["title"]
        course.description = UNIT3_COURSE["description"]
        course.thumbnail = UNIT3_COURSE["thumbnail"]
        course.difficulty = UNIT3_COURSE["difficulty"]
        course.course_type = UNIT3_COURSE["course_type"]
        course.price = UNIT3_COURSE["price"]

    report: dict[str, Any] = {
        "course_id": UNIT3_COURSE_ID,
        "course_created": course_created,
        "created": [],
        "updated": [],
        "skipped": [],
    }

    for item in UNIT3_LESSONS:
        existing = (
            db.query(models.ScratchLesson)
            .filter_by(course_id=UNIT3_COURSE_ID, lesson_code=item["lesson_code"])
            .first()
        )
        if existing is None:
            existing = (
                db.query(models.ScratchLesson)
                .filter_by(course_id=UNIT3_COURSE_ID, lesson_num=item["lesson_num"])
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
                    course_id=UNIT3_COURSE_ID,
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
        .filter_by(course_id=UNIT3_COURSE_ID)
        .count()
    )
    course.total_lessons = existing_count
    db.commit()
    report["total_lessons"] = existing_count
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Nạp Unit 3 (6 bài sân khấu, bản nháp)")
    parser.add_argument(
        "--update",
        action="store_true",
        help="Cập nhật lại nội dung các bài Unit 3 đã có (không đổi trạng thái xuất bản)",
    )
    args = parser.parse_args(argv)

    from .database import SessionLocal

    with SessionLocal() as db:
        try:
            report = seed_unit3(db, update_existing=args.update)
        except ValueError as exc:
            print(f"[seed_unit3] {exc}")
            return 1
    print(
        "[seed_unit3] course={course_id} created_course={course_created} "
        "created={created} updated={updated} skipped={skipped} total={total_lessons}".format(**report)
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
