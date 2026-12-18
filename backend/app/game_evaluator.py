import json
from typing import Any, Dict, List, Optional, Tuple


class EvaluationResult:
    def __init__(
        self,
        is_correct: bool,
        score: int = 0,
        stars: int = 0,
        feedback: str = "",
        hint: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ):
        self.is_correct = is_correct
        self.score = score
        self.stars = stars
        self.feedback = feedback
        self.hint = hint
        self.metadata = metadata or {}

    def to_dict(self) -> Dict[str, Any]:
        return {
            "is_correct": self.is_correct,
            "score": self.score,
            "stars": self.stars,
            "feedback": self.feedback,
            "hint": self.hint,
            "metadata": self.metadata,
        }


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    return str(val).strip().lower()


def _hint_from(data: Dict[str, Any], default: str) -> str:
    candidate = data.get("hint") or data.get("explanation")
    if isinstance(candidate, str) and candidate.strip():
        return candidate.strip()
    return default


def _normalize_choice_target(data: Dict[str, Any], raw_answer: Any) -> str:
    """Chuẩn hoá đáp án: nếu dữ liệu cũ lưu 'A'/'B'... thì quy về nội dung option tương ứng."""
    target = _clean_str(raw_answer)
    if not target:
        return target
    options = data.get("options")
    if not isinstance(options, list) or not options:
        return target
    if any(_clean_str(opt) == target for opt in options):
        return target
    if len(target) == 1 and target.upper() in "ABCDEFGH":
        idx = ord(target.upper()) - ord("A")
        if 0 <= idx < len(options):
            return _clean_str(options[idx])
    return target


def evaluate_game_answer(
    question_type: str,
    question_data: Any,
    submitted_answer: Any,
    max_points: int = 25,
) -> EvaluationResult:
    """
    Bo cham diem trung tam (Server-side Grading) cho toan bo Classic Game Engines:
    - quiz
    - matching
    - sequence
    - memory
    - flashcard
    - language (unscramble, fill_blank)
    - observation
    - sorting
    - math
    - logic_grid / logic
    - coding
    - scratch (classic maze sequence)
    """
    q_type = (question_type or "quiz").strip().lower()
    data = question_data if isinstance(question_data, dict) else {}

    if submitted_answer is None:
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Mình chưa nhận được câu trả lời của bạn. Hãy thử làm thử thách rồi nộp lại nhé!",
            hint="Hãy hoàn thành thử thách trước khi bấm nộp bài.",
        )

    # 1. QUIZ (Trac nghiem)
    if q_type == "quiz":
        target = _normalize_choice_target(
            data, data.get("answer") or data.get("correct_answer")
        )
        if isinstance(submitted_answer, dict):

            user_choice = _clean_str(
                submitted_answer.get("selectedOption")
                or submitted_answer.get("choice")
                or submitted_answer.get("answer")
            )
        else:
            user_choice = _clean_str(submitted_answer)

        if not target:
            return EvaluationResult(
                is_correct=False,
                score=0,
                stars=0,
                feedback="Câu hỏi này chưa có đáp án hợp lệ.",
            )

        is_match = (user_choice == target)
        if not is_match and len(user_choice) == 1 and (
            target.startswith(f"{user_choice}.")
            or target.startswith(f"{user_choice})")
            or target.startswith(f"{user_choice}:")
            or target.startswith(f"{user_choice} ")
        ):
            is_match = True
        elif not is_match and len(target) == 1 and (
            user_choice.startswith(f"{target}.")
            or user_choice.startswith(f"{target})")
            or user_choice.startswith(f"{target}:")
            or user_choice.startswith(f"{target} ")
        ):
            is_match = True

        if is_match:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Chính xác! Bạn đã chọn đáp án hoàn hảo! 🎉",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Đáp án chưa chính xác. Đừng lo, hãy đọc kỹ câu hỏi và thử lại nhé!",
            hint=_hint_from(data, "Hãy đọc lại câu hỏi, loại bỏ phương án chưa hợp lý rồi thử lại."),
        )

    # 2. MATCHING (Noi cap)
    elif q_type == "matching":
        expected_pairs = data.get("pairs") or data.get("matching_pairs") or []
        if not isinstance(expected_pairs, list) or len(expected_pairs) == 0:
            return EvaluationResult(is_correct=False, score=0, feedback="Dữ liệu cặp ghép chưa hợp lệ.")

        canonical_pairs = set()
        for p in expected_pairs:
            if isinstance(p, dict):
                l = _clean_str(p.get("left") or p.get("term") or p.get("question"))
                r = _clean_str(p.get("right") or p.get("match") or p.get("answer"))
                if l and r:
                    canonical_pairs.add((l, r))

        sub_list = []
        if isinstance(submitted_answer, dict):
            sub_list = submitted_answer.get("pairs") or submitted_answer.get("matchedPairs") or []
        elif isinstance(submitted_answer, list):
            sub_list = submitted_answer

        matched_count = 0
        user_pairs_set = set()
        for sp in sub_list:
            if isinstance(sp, dict):
                l = _clean_str(sp.get("left"))
                r = _clean_str(sp.get("right"))
                if (l, r) in canonical_pairs and (l, r) not in user_pairs_set:
                    user_pairs_set.add((l, r))
                    matched_count += 1
            elif isinstance(sp, (list, tuple)) and len(sp) >= 2:
                l = _clean_str(sp[0])
                r = _clean_str(sp[1])
                if (l, r) in canonical_pairs and (l, r) not in user_pairs_set:
                    user_pairs_set.add((l, r))
                    matched_count += 1

        total_needed = len(canonical_pairs)
        if total_needed > 0 and matched_count == total_needed:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback=f"Xuất sắc! Bạn đã ghép đúng toàn bộ {total_needed}/{total_needed} cặp! 🎯",
            )
        return EvaluationResult(
            is_correct=False,
            score=int(max_points * (matched_count / max(1, total_needed))),
            stars=1 if matched_count > 0 else 0,
            feedback=f"Bạn đã ghép đúng {matched_count}/{total_needed} cặp. Hãy thử lại để hoàn thiện nhé!",
            hint=_hint_from(data, "Hãy đọc kỹ từng thẻ và tìm điểm chung giữa hai cột trước khi ghép."),
        )

    # 3. SEQUENCE (Quy luat day so)
    elif q_type == "sequence":
        target = _clean_str(data.get("answer"))
        if isinstance(submitted_answer, dict):
            user_val = _clean_str(submitted_answer.get("answer") or submitted_answer.get("value"))
        else:
            user_val = _clean_str(submitted_answer)

        if not target:
            return EvaluationResult(is_correct=False, score=0, feedback="Câu hỏi chưa có đáp án chuẩn.")

        if user_val == target:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Chính xác! Bạn đã tìm ra quy luật chuẩn xác! 🧩",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Số bạn điền chưa đúng với quy luật dãy số. Hãy thử lại nhé!",
            hint=_hint_from(data, "Hãy xem khoảng cách giữa các số liên tiếp để tìm ra quy luật."),
        )

    # 4. MEMORY (Lat the tri nho - Yeu cau chung thuc matchedPairs)
    elif q_type == "memory":
        items = data.get("items") or []
        total_unique = len(items)

        matched_pairs = []
        flips = 0
        if isinstance(submitted_answer, dict):
            matched_pairs = submitted_answer.get("matchedPairs") or submitted_answer.get("pairs") or []
            flips = int(submitted_answer.get("flipsCount") or submitted_answer.get("flips") or 0)
        elif isinstance(submitted_answer, list):
            matched_pairs = submitted_answer
            flips = len(matched_pairs) * 2

        # Từ chối nếu không có bằng chứng cặp thẻ (R12.A)
        if total_unique > 0 and not matched_pairs:
            return EvaluationResult(
                is_correct=False,
                score=0,
                stars=0,
                feedback="Bạn chưa lật đủ các cặp thẻ giống nhau. Cố lên nhé!",
                hint="Hãy lật từng cặp thẻ và ghi nhớ vị trí các hình giống nhau.",
            )

        # Tham dinh cac cap the da ghep co hop le voi question data hay khong
        if total_unique > 0:
            canonical_items = set()
            for it in items:
                if isinstance(it, dict):
                    v = str(it.get("id") or it.get("value") or it.get("content") or it.get("symbol") or "")
                    if v:
                        canonical_items.add(v)
                    if it.get("left"):
                        canonical_items.add(str(it.get("left")))
                    if it.get("right"):
                        canonical_items.add(str(it.get("right")))
                else:
                    canonical_items.add(str(it))

            matched_symbols = set()
            valid_pairs_count = 0
            for pair in matched_pairs:
                if isinstance(pair, dict):
                    c1 = str(pair.get("left") or pair.get("card1") or pair.get("first") or "")
                    c2 = str(pair.get("right") or pair.get("card2") or pair.get("second") or "")
                elif isinstance(pair, (list, tuple)) and len(pair) >= 2:
                    c1, c2 = str(pair[0]), str(pair[1])
                else:
                    continue

                if c1 and c2 and c1 == c2 and c1 in canonical_items:
                    matched_symbols.add(c1)
                    valid_pairs_count += 1
                elif c1 and c2 and c1 in canonical_items and c2 in canonical_items:
                    matched_symbols.add(c1)
                    matched_symbols.add(c2)
                    valid_pairs_count += 1

            min_flips = total_unique * 2
            if valid_pairs_count >= total_unique and len(matched_symbols) >= total_unique and (flips >= min_flips or flips == 0):
                return EvaluationResult(
                    is_correct=True,
                    score=max_points,
                    stars=3,
                    feedback=f"Siêu trí nhớ! Bạn đã tìm ra tất cả các cặp thẻ hợp lệ sau {flips} lượt lật! 🧠✨",
                )
            return EvaluationResult(
                is_correct=False,
                score=0,
                stars=0,
                feedback="Các cặp thẻ chưa đầy đủ hoặc chưa chính xác. Thử lại nhé!",
                hint="Hãy lật hết các thẻ để tìm đủ cặp hình giống nhau.",
            )
        else:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Hoàn thành màn chơi!",
            )

    # 5. FLASHCARD (The ghi nho - Review/Completion only, khong tinh diem quiz)
    elif q_type == "flashcard":
        cards = data.get("cards") or []
        total_cards = len(cards)
        cards_viewed = 0
        completed = False
        if isinstance(submitted_answer, dict):
            cards_viewed = int(submitted_answer.get("cardsViewed") or (total_cards if submitted_answer.get("viewed") else 0))
            completed = bool(submitted_answer.get("completed", True if submitted_answer.get("viewed") else False))
        elif isinstance(submitted_answer, bool):
            completed = submitted_answer
            cards_viewed = total_cards
        elif isinstance(submitted_answer, (int, float)):
            cards_viewed = int(submitted_answer)
            completed = cards_viewed >= total_cards

        if completed and cards_viewed >= total_cards and total_cards > 0:
            return EvaluationResult(
                is_correct=True,
                score=0,  # Thẻ ghi nhớ thuần túy không chấm điểm thi đua trắc nghiệm
                stars=1,
                feedback="Bạn đã đọc và ghi nhớ toàn bộ nội dung bài học! 📚🎉",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Hãy lật xem đầy đủ các thẻ trước khi hoàn thành nhé!",
            hint="Lật từng thẻ để xem hết nội dung bài học.",
        )

    # 6. LANGUAGE (Ghep tu unscramble & Dien o trong fill_blank)
    elif q_type == "language":
        subtype = data.get("type") or ("unscramble" if "correct_order" in data else "fill_blank")

        if subtype == "unscramble":
            correct_order = [_clean_str(w) for w in (data.get("correct_order") or []) if _clean_str(w)]
            if isinstance(submitted_answer, dict):
                user_tokens = submitted_answer.get("tokens") or submitted_answer.get("words") or []
            elif isinstance(submitted_answer, list):
                user_tokens = submitted_answer
            elif isinstance(submitted_answer, str):
                user_tokens = [w.strip() for w in submitted_answer.split() if w.strip()]
            else:
                user_tokens = []

            clean_user_words = []
            for t in user_tokens:
                if isinstance(t, dict):
                    clean_user_words.append(_clean_str(t.get("text") or t.get("word") or t.get("label")))
                else:
                    clean_user_words.append(_clean_str(t))

            if len(clean_user_words) == len(correct_order) and clean_user_words == correct_order:
                return EvaluationResult(
                    is_correct=True,
                    score=max_points,
                    stars=3,
                    feedback="Xuất sắc! Bạn đã sắp xếp câu hoàn chỉnh đúng ngữ pháp! ✍️",
                )
            return EvaluationResult(
                is_correct=False,
                score=0,
                stars=0,
                feedback="Thứ tự các từ ghép lại chưa đúng. Hãy kiểm tra lại nhé!",
                hint=_hint_from(data, "Hãy đọc to các từ đã chọn để nghe xem câu có xuôi tai không."),
            )

        else:
            target = _normalize_choice_target(data, data.get("answer"))
            if isinstance(submitted_answer, dict):
                user_val = _clean_str(
                    submitted_answer.get("answer")
                    or submitted_answer.get("selectedOption")
                    or submitted_answer.get("value")
                )
            else:
                user_val = _clean_str(submitted_answer)

            if target and user_val == target:
                return EvaluationResult(
                    is_correct=True,
                    score=max_points,
                    stars=3,
                    feedback="Chính xác! Bạn đã điền từ thích hợp vào chỗ trống! 🔤",
                )
            return EvaluationResult(
                is_correct=False,
                score=0,
                stars=0,
                feedback="Từ bạn chọn chưa phải phương án chính xác nhất. Thử lại nhé!",
                hint=_hint_from(data, "Hãy đọc cả câu để đoán từ còn thiếu cho phù hợp nghĩa."),
            )

    # 7. OBSERVATION (Quan sat tinh mat)
    elif q_type == "observation":
        target_val = _clean_str(data.get("answer"))
        target_r = data.get("target_row")
        target_c = data.get("target_col")

        if isinstance(submitted_answer, dict):
            user_val = _clean_str(submitted_answer.get("answer") or submitted_answer.get("cell"))
            user_r = submitted_answer.get("row")
            user_c = submitted_answer.get("col")
        else:
            user_val = _clean_str(submitted_answer)
            user_r = None
            user_c = None

        is_match = False
        if target_r is not None and target_c is not None and user_r is not None and user_c is not None:
            is_match = (int(user_r) == int(target_r) and int(user_c) == int(target_c))
        elif target_val:
            is_match = (user_val == target_val)

        if is_match:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Mắt bạn thật tinh tường! Đã tìm ra điểm khác biệt! 👀⭐",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Vị trí bạn chọn chưa đúng. Hãy quan sát kỹ từng ô nhé!",
            hint=_hint_from(data, "Hãy so sánh từng hàng, từng cột để tìm ô khác biệt."),
        )

    # 8. SORTING (Sap xep quy trinh)
    elif q_type == "sorting":
        correct_ids = [str(x).strip() for x in (data.get("correct_sequence_ids") or []) if str(x).strip()]
        if isinstance(submitted_answer, dict):
            user_ids = submitted_answer.get("orderedIds") or submitted_answer.get("sequence") or []
        elif isinstance(submitted_answer, list):
            user_ids = submitted_answer
        else:
            user_ids = [str(submitted_answer).strip()]

        clean_user_ids = []
        for item in user_ids:
            if isinstance(item, dict):
                clean_user_ids.append(str(item.get("id")).strip())
            else:
                clean_user_ids.append(str(item).strip())

        if len(clean_user_ids) == len(correct_ids) and clean_user_ids == correct_ids:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Hoàn hảo! Bạn đã sắp xếp quy trình theo đúng trình tự khoa học! ⏳🏆",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Thứ tự các bước chưa chuẩn xác. Hãy thử xếp lại nhé!",
            hint=_hint_from(data, "Hãy nghĩ xem bước nào cần làm trước rồi mới đến bước tiếp theo."),
        )

    # 9. MATH (Toan hoc logic)
    elif q_type == "math":
        target = _clean_str(data.get("answer"))
        if isinstance(submitted_answer, dict):
            user_val = _clean_str(submitted_answer.get("value") or submitted_answer.get("answer"))
        else:
            user_val = _clean_str(submitted_answer)

        if not target:
            return EvaluationResult(is_correct=False, score=0, feedback="Câu hỏi chưa có đáp án toán học.")

        if user_val == target:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Thiên tài toán học! Bạn đã tính ra kết quả chuẩn xác! 🧮✨",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Kết quả phép tính chưa đúng. Hãy tính nhẩm cẩn thận lại nhé!",
            hint=_hint_from(data, "Hãy tính từng bước một thật cẩn thận rồi thử lại."),
        )

    # 10. LOGIC_GRID / LOGIC (Ma tran logic)
    elif q_type in ("logic_grid", "logic"):
        target = _normalize_choice_target(data, data.get("answer"))
        if isinstance(submitted_answer, dict):
            user_val = _clean_str(submitted_answer.get("selectedOption") or submitted_answer.get("answer"))
        else:
            user_val = _clean_str(submitted_answer)

        if not target:
            return EvaluationResult(is_correct=False, score=0, feedback="Câu hỏi chưa có đáp án ma trận logic.")

        if user_val == target:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Tuyệt đỉnh tư duy! Bạn đã giải mã thành công quy luật ma trận! 💡🧩",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Hình bạn chọn chưa khớp với quy luật hàng và cột. Thử lại nhé!",
            hint=_hint_from(data, "Hãy quan sát quy luật thay đổi của các hình theo từng hàng ngang."),
        )

    # 11. CODING (Sua loi ma nguon)
    elif q_type == "coding":
        target = _normalize_choice_target(data, data.get("answer"))
        if isinstance(submitted_answer, dict):
            user_val = _clean_str(submitted_answer.get("selectedOption") or submitted_answer.get("answer"))
        else:
            user_val = _clean_str(submitted_answer)

        if not target:
            return EvaluationResult(is_correct=False, score=0, feedback="Câu hỏi chưa có phương án sửa lỗi chuẩn.")

        if user_val == target:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Lập trình viên xuất sắc! Bạn đã tìm ra giải pháp sửa lỗi chính xác! 💻🐞",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Phương án sửa lỗi này chưa giải quyết được vấn đề. Thử lại nhé!",
            hint=_hint_from(data, "Hãy đọc kỹ từng dòng lệnh để tìm chỗ chưa đúng."),
        )

    # 12. SCRATCH (Classic Algorithm Maze sequence)
    elif q_type == "scratch":
        raw_target = data.get("target_block_sequence") or ""
        if isinstance(raw_target, list):
            target_seq = [_clean_str(x) for x in raw_target if _clean_str(x)]
        else:
            target_seq = [_clean_str(x) for x in str(raw_target).split(",") if _clean_str(x)]

        if isinstance(submitted_answer, dict):
            user_seq_raw = submitted_answer.get("sequence") or submitted_answer.get("blocks") or []
        elif isinstance(submitted_answer, list):
            user_seq_raw = submitted_answer
        else:
            user_seq_raw = str(submitted_answer).split(",")

        clean_user_seq = [_clean_str(x) for x in user_seq_raw if _clean_str(x)]

        if target_seq and clean_user_seq == target_seq:
            return EvaluationResult(
                is_correct=True,
                score=max_points,
                stars=3,
                feedback="Tuyệt vời! Bạn đã sắp xếp thuật toán điều khiển chú khỉ thành công! 🐒⭐",
            )
        return EvaluationResult(
            is_correct=False,
            score=0,
            stars=0,
            feedback="Chuỗi lệnh chưa đưa nhân vật đến đích. Hãy kiểm tra lại nhé!",
            hint=_hint_from(data, "Hãy đếm số bước cần đi và số lần rẽ để chọn đủ khối lệnh."),
        )

    return EvaluationResult(
        is_correct=False,
        score=0,
        stars=0,
        feedback=f"Chưa hỗ trợ chấm điểm cho loại câu hỏi: '{q_type}'.",
    )
