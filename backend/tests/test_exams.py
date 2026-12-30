from datetime import datetime, timedelta

from app import models, schemas
from app.content_hasher import compute_dual_hashes


# ==================== HELPERS ====================

def _manual_questions(count=30, prefix="Câu"):
    return [
        {
            "prompt": f"{prefix} {i}: 1 + {i} bằng mấy?",
            "options": [str(i), str(i + 1), str(i + 2), str(i + 3)],
            "answer_index": 1,
            "explanation": f"1 + {i} = {i + 1}",
        }
        for i in range(1, count + 1)
    ]


def _create_exam(client, headers, title="Đề ôn thi thử", questions=None, **extra):
    payload = {
        "title": title,
        "description": "Đề ôn thi trắc nghiệm 30 câu",
        "subject": "toan",
        "grade": 3,
        "questions": questions if questions is not None else _manual_questions(),
    }
    payload.update(extra)
    res = client.post("/api/exams", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


def _create_class(client, headers, name="Lớp 3A Ôn Thi"):
    res = client.post("/api/teacher/classes", json={"name": name, "grade": 3}, headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


def _assign(client, headers, exam_id, classroom_id, **extra):
    payload = {"classroom_id": classroom_id, **extra}
    res = client.post(f"/api/exams/{exam_id}/assign", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


def _register_student(client, username="student_other"):
    res = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "password": "password123",
            "name": "Bé Khác 🧠",
            "role": "student",
            "grade": 2,
            "consent_accepted": True,
            "guardian_consent_accepted": True,
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    return {
        "user": data["user"],
        "user_id": data["user"]["id"],
        "headers": {"Authorization": f"Bearer {data['access_token']}"},
    }


def _make_bank_question(db_session, qid, creator_id, prompt, options, answer, visibility="private"):
    data = {"options": options, "answer": answer}
    c_hash, n_hash = compute_dual_hashes("quiz", prompt, data)
    q = models.Question(
        id=qid,
        engine_code="quiz",
        grade=3,
        subject="toan",
        topic="Ôn thi",
        difficulty=1,
        prompt=prompt,
        data=data,
        content_hash=c_hash,
        normalized_hash=n_hash,
        creator_id=creator_id,
        visibility=visibility,
        status="ready",
        usage_count=0,
    )
    db_session.add(q)
    db_session.commit()
    return q


def _setup_exam_activity(client, db_session, teacher_auth, student_auth, **assign_extra):
    classroom = _create_class(client, teacher_auth["headers"])
    exam = _create_exam(client, teacher_auth["headers"])
    act = _assign(client, teacher_auth["headers"], exam["id"], classroom["id"], **assign_extra)
    join_res = client.post(f"/api/join/activity/{act['activity_code']}", headers=student_auth["headers"])
    assert join_res.status_code == 200, join_res.text
    return classroom, exam, act


# ==================== 1. TẠO ĐỀ & KIỂM TRA 30 CÂU / 25 PHÚT ====================

def test_exam_create_requires_exactly_30_questions(client, teacher_auth):
    headers = teacher_auth["headers"]

    # Thiếu câu -> 400
    res = client.post("/api/exams", json={"title": "Đề thiếu", "questions": _manual_questions(29)}, headers=headers)
    assert res.status_code == 400
    assert "30" in res.json()["detail"]

    # Thừa câu -> 400
    res = client.post("/api/exams", json={"title": "Đề thừa", "questions": _manual_questions(31)}, headers=headers)
    assert res.status_code == 400

    # Đáp án ngoài phạm vi -> 400
    bad = _manual_questions()
    bad[5]["answer_index"] = 9
    res = client.post("/api/exams", json={"title": "Đề lỗi đáp án", "questions": bad}, headers=headers)
    assert res.status_code == 400

    # Lựa chọn trùng nhau -> 400
    dup = _manual_questions()
    dup[0]["options"] = ["A", "A", "B", "C"]
    res = client.post("/api/exams", json={"title": "Đề lỗi trùng", "questions": dup}, headers=headers)
    assert res.status_code == 400

    # Hợp lệ 30 câu -> 201, 25 phút, 30 câu
    exam = _create_exam(client, headers, title="Đề Ôn Tập Toán 3")
    assert exam["title"] == "Đề Ôn Tập Toán 3"
    assert exam["duration_minutes"] == 25
    assert exam["question_count"] == 30
    assert exam["status"] == "published"
    assert exam["assigned_count"] == 0
    assert len(exam["questions"]) == 30
    assert [q["order_num"] for q in exam["questions"]] == list(range(1, 31))
    assert exam["questions"][0]["answer_index"] == 1
    assert exam["questions"][0]["source"] == "manual"

    # Danh sách đề của giáo viên
    res = client.get("/api/exams", headers=headers)
    assert res.status_code == 200
    assert any(e["id"] == exam["id"] for e in res.json())


def test_exam_bank_scope_personal_vs_system(client, db_session, teacher_auth, admin_auth):
    """Giáo viên chỉ dùng ngân hàng câu hỏi cá nhân; admin dùng toàn hệ thống."""
    student = _register_student(client, "student_bank")
    t_headers = teacher_auth["headers"]
    a_headers = admin_auth["headers"]

    # Quyền: học sinh không được truy cập quản lý đề / ngân hàng
    for method, path in [
        ("get", "/api/exams"),
        ("get", "/api/exams/bank"),
        ("get", "/api/exams/bank/random"),
    ]:
        r = getattr(client, method)(path, headers=student["headers"])
        assert r.status_code == 403, (path, r.status_code)
    r = client.post("/api/exams", json={"title": "X", "questions": _manual_questions()}, headers=student["headers"])
    assert r.status_code == 403

    # Tạo câu hỏi ngân hàng
    _make_bank_question(db_session, "q_bank_teacher2", "u2", "Câu giáo viên Lan", ["A", "B", "C"], "B")
    _make_bank_question(db_session, "q_bank_own", teacher_auth["user_id"], "Câu riêng của tôi", ["4", "5", "6"], "5")
    _make_bank_question(db_session, "q_bank_admin", admin_auth["user_id"], "Câu admin hệ thống", ["7", "8", "9"], "8", visibility="system")
    # Câu không phải trắc nghiệm (bị loại khỏi ngân hàng ôn thi)
    _make_bank_question(db_session, "q_bank_essay", admin_auth["user_id"], "Câu tự luận", [], "8", visibility="system")

    # Giáo viên chỉ thấy câu của mình
    res = client.get("/api/exams/bank", headers=t_headers)
    assert res.status_code == 200
    t_ids = {i["id"] for i in res.json()["items"]}
    assert t_ids == {"q_bank_own"}
    item = res.json()["items"][0]
    assert item["options"] == ["4", "5", "6"]
    assert item["answer_index"] == 1
    assert item["explanation"] is None

    # Admin thấy toàn hệ thống (trừ câu tự luận)
    res = client.get("/api/exams/bank", headers=a_headers)
    assert res.status_code == 200
    a_ids = {i["id"] for i in res.json()["items"]}
    assert {"q_bank_teacher2", "q_bank_own", "q_bank_admin"} <= a_ids
    assert "q_bank_essay" not in a_ids

    # Giáo viên bốc ngẫu nhiên chỉ nhận câu của mình
    res = client.get("/api/exams/bank/random?count=30", headers=t_headers)
    assert res.status_code == 200
    assert [i["id"] for i in res.json()["items"]] == ["q_bank_own"]

    # Admin bốc ngẫu nhiên từ toàn hệ thống; vượt quá 30 câu -> 422
    res = client.get("/api/exams/bank/random?count=30", headers=a_headers)
    assert res.status_code == 200
    picked = {i["id"] for i in res.json()["items"]}
    assert {"q_bank_teacher2", "q_bank_own", "q_bank_admin"} <= picked
    assert client.get("/api/exams/bank/random?count=31", headers=a_headers).status_code == 422

    # Giáo viên KHÔNG được dùng câu ngân hàng của người khác/admin
    questions = _manual_questions(29) + [{"bank_question_id": "q_bank_admin"}]
    res = client.post("/api/exams", json={"title": "Đề mượn câu", "questions": questions}, headers=t_headers)
    assert res.status_code == 403

    # Giáo viên tạo đề dùng câu ngân hàng của chính mình (chốt bản sao)
    questions = _manual_questions(29) + [{"bank_question_id": "q_bank_own"}]
    exam = _create_exam(client, t_headers, title="Đề có câu ngân hàng", questions=questions)
    bank_q = [q for q in exam["questions"] if q["source"] == "bank"]
    assert len(bank_q) == 1
    assert bank_q[0]["bank_question_id"] == "q_bank_own"
    assert bank_q[0]["options"] == ["4", "5", "6"]
    assert bank_q[0]["answer_index"] == 1
    db_session.expire_all()
    assert db_session.get(models.Question, "q_bank_own").usage_count == 1

    # Admin tạo đề dùng câu từ ngân hàng toàn hệ thống (kể cả của giáo viên)
    questions = _manual_questions(28) + [
        {"bank_question_id": "q_bank_teacher2"},
        {"bank_question_id": "q_bank_admin"},
    ]
    admin_exam = _create_exam(client, a_headers, title="Đề admin", questions=questions)
    assert len(admin_exam["questions"]) == 30

    # IDOR: giáo viên không xem/sửa/xóa được đề của admin/người khác
    assert client.get(f"/api/exams/{admin_exam['id']}", headers=t_headers).status_code == 403
    assert client.put(f"/api/exams/{admin_exam['id']}", json={"title": "Hack"}, headers=t_headers).status_code == 403
    assert client.delete(f"/api/exams/{admin_exam['id']}", headers=t_headers).status_code == 403
    t_list = client.get("/api/exams", headers=t_headers).json()
    assert all(e["id"] != admin_exam["id"] for e in t_list)
    # Admin xem được đề của giáo viên
    assert client.get(f"/api/exams/{exam['id']}", headers=a_headers).status_code == 200


def test_exam_save_to_bank_dedupe(client, db_session, teacher_auth, admin_auth):
    headers = teacher_auth["headers"]
    questions = _manual_questions()

    _create_exam(client, headers, title="Đề lần 1", questions=questions, save_to_bank=True)
    own_count = db_session.query(models.Question).filter_by(creator_id=teacher_auth["user_id"]).count()
    assert own_count == 30

    # Tạo đề lần 2 với đúng các câu đó -> không nhân bản câu trong ngân hàng
    _create_exam(client, headers, title="Đề lần 2", questions=questions, save_to_bank=True)
    own_count_2 = db_session.query(models.Question).filter_by(creator_id=teacher_auth["user_id"]).count()
    assert own_count_2 == 30

    # Câu lưu từ giáo viên là private; từ admin là system
    q = db_session.query(models.Question).filter_by(creator_id=teacher_auth["user_id"]).first()
    assert q.visibility == "private"
    assert q.engine_code == "quiz"
    assert q.data["answer"] == q.data["options"][1]

    _create_exam(client, admin_auth["headers"], title="Đề admin lưu bank", questions=_manual_questions(prefix="CâuA"), save_to_bank=True)
    aq = db_session.query(models.Question).filter(
        models.Question.creator_id == admin_auth["user_id"],
        models.Question.visibility == "system",
    ).all()
    assert len(aq) >= 30


# ==================== 2. LUỒNG LÀM BÀI HỌC SINH & CHẤM ĐIỂM ====================

def test_exam_full_flow_assign_join_take_submit_review(client, db_session, teacher_auth, student_auth):
    t_headers = teacher_auth["headers"]
    s_headers = student_auth["headers"]
    classroom = _create_class(client, t_headers)
    exam = _create_exam(client, t_headers, title="Đề Ôn Thi Giữa Kỳ")
    act = _assign(client, t_headers, exam["id"], classroom["id"], max_attempts=3)
    assert act["activity_code"].startswith("ACT")
    assert act["exam_id"] == exam["id"]
    assert act["max_attempts"] == 3

    # Preview công khai hiển thị đúng thông tin đề ôn thi
    preview = client.get(f"/api/join/activity/{act['activity_code']}")
    assert preview.status_code == 200, preview.text
    pdata = preview.json()
    assert pdata["source_type"] == "exam"
    assert pdata["template_code"] == "exam"
    assert pdata["exam_id"] == exam["id"]
    assert pdata["exam_question_count"] == 30
    assert pdata["exam_duration_minutes"] == 25
    assert pdata["activity_title"] == "Đề Ôn Thi Giữa Kỳ"

    # Học sinh vào hoạt động -> nhận template exam, không có levels game
    join_res = client.post(f"/api/join/activity/{act['activity_code']}", headers=s_headers)
    assert join_res.status_code == 200, join_res.text
    jdata = join_res.json()
    assert jdata["template_code"] == "exam"
    assert jdata["exam_id"] == exam["id"]
    assert jdata["levels"] == []

    # Bắt đầu làm bài
    start = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    assert start.status_code == 200, start.text
    state = start.json()
    assert state["status"] == "in_progress"
    assert state["duration_minutes"] == 25
    assert len(state["questions"]) == 30
    assert state["result"] is None
    for q in state["questions"]:
        assert q["selected_index"] is None
        assert "correct_index" not in q
        assert "answer_index" not in q
    started_at = datetime.fromisoformat(state["started_at"])
    expires_at = datetime.fromisoformat(state["expires_at"])
    assert expires_at - started_at == timedelta(minutes=25)
    attempt_id = state["attempt_id"]

    # Làm 8 câu: 6 đúng (index 1) + 2 sai
    for i in range(6):
        r = client.put(
            f"/api/exams/attempts/{attempt_id}/answer",
            json={"exam_question_id": state["questions"][i]["id"], "selected_index": 1},
            headers=s_headers,
        )
        assert r.status_code == 200, r.text
    r = client.put(
        f"/api/exams/attempts/{attempt_id}/answer",
        json={"exam_question_id": state["questions"][6]["id"], "selected_index": 0},
        headers=s_headers,
    )
    assert r.status_code == 200
    r = client.put(
        f"/api/exams/attempts/{attempt_id}/answer",
        json={"exam_question_id": state["questions"][7]["id"], "selected_index": 2},
        headers=s_headers,
    )
    assert r.status_code == 200
    # Đáp án ngoài phạm vi -> 400
    r = client.put(
        f"/api/exams/attempts/{attempt_id}/answer",
        json={"exam_question_id": state["questions"][0]["id"], "selected_index": 99},
        headers=s_headers,
    )
    assert r.status_code == 400

    # Tải lại trang (resume) vẫn giữ nguyên lượt làm và đáp án đã chọn
    resume = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    assert resume.status_code == 200
    rdata = resume.json()
    assert rdata["attempt_id"] == attempt_id
    assert rdata["status"] == "in_progress"
    assert rdata["questions"][0]["selected_index"] == 1
    assert rdata["questions"][6]["selected_index"] == 0
    assert rdata["questions"][7]["selected_index"] == 2
    assert rdata["questions"][8]["selected_index"] is None

    # Nộp bài -> tổng kết & tính điểm thang 10
    submit = client.post(f"/api/exams/attempts/{attempt_id}/submit", headers=s_headers)
    assert submit.status_code == 200, submit.text
    result = submit.json()
    assert result["status"] == "submitted"
    assert result["question_count"] == 30
    assert result["correct_count"] == 6
    assert result["score"] == round(6 * 10 / 30, 1)
    assert result["score"] == 2.0
    assert result["attempts_used"] == 1
    assert result["max_attempts"] == 3
    assert result["can_retry"] is True
    assert result["auto_submitted"] is False
    assert result["time_spent_sec"] >= 0
    assert len(result["review"]) == 30
    assert result["review"][0]["selected_index"] == 1
    assert result["review"][0]["correct_index"] == 1
    assert result["review"][0]["is_correct"] is True
    assert result["review"][6]["is_correct"] is False
    assert result["review"][8]["selected_index"] is None
    assert result["review"][8]["is_correct"] is False

    # Nộp lại (idempotent) không đổi kết quả
    submit2 = client.post(f"/api/exams/attempts/{attempt_id}/submit", headers=s_headers)
    assert submit2.status_code == 200
    assert submit2.json()["score"] == result["score"]
    assert submit2.json()["attempts_used"] == 1

    # Không thể sửa đáp án sau khi nộp
    r = client.put(
        f"/api/exams/attempts/{attempt_id}/answer",
        json={"exam_question_id": state["questions"][0]["id"], "selected_index": 0},
        headers=s_headers,
    )
    assert r.status_code == 400

    # Học sinh xem lại bài của mình; học sinh khác không được xem
    other = _register_student(client, "student_other_view")
    assert client.get(f"/api/exams/attempts/{attempt_id}", headers=s_headers).status_code == 200
    assert client.get(f"/api/exams/attempts/{attempt_id}", headers=other["headers"]).status_code == 403
    # Giáo viên tạo đề xem được kết quả
    assert client.get(f"/api/exams/attempts/{attempt_id}", headers=t_headers).status_code == 200

    # Đồng bộ ActivityParticipant
    db_session.expire_all()
    participant = db_session.query(models.ActivityParticipant).filter_by(
        activity_id=act["activity_id"], user_id=student_auth["user_id"]
    ).first()
    assert participant is not None
    assert participant.status == "completed"
    assert participant.attempt_count == 1
    assert participant.score == 2
    assert participant.completed_at is not None

    # Bảng theo dõi của giáo viên
    res = client.get(f"/api/exams/activities/{act['activity_id']}/results", headers=t_headers)
    assert res.status_code == 200, res.text
    board = res.json()
    assert board["exam_id"] == exam["id"]
    assert board["question_count"] == 30
    assert board["duration_minutes"] == 25
    assert board["classroom_name"] == classroom["name"]
    assert board["total_students"] == 1
    assert board["submitted_count"] == 1
    assert board["in_progress_count"] == 0
    assert board["not_started_count"] == 0
    assert board["average_best_score"] == 2.0
    item = board["items"][0]
    assert item["user_id"] == student_auth["user_id"]
    assert item["status"] == "SUBMITTED"
    assert item["best_score"] == 2.0
    assert item["latest_score"] == 2.0
    assert item["attempt_count"] == 1
    assert len(item["attempts"]) == 1
    assert item["attempts"][0]["attempt_id"] == attempt_id

    # Danh sách lớp có thể giao đề (giáo viên thấy lớp mình, học sinh bị chặn)
    rooms = client.get("/api/exams/classrooms", headers=t_headers)
    assert rooms.status_code == 200
    assert any(r["id"] == classroom["id"] and r["teacher_name"] for r in rooms.json())
    assert client.get("/api/exams/classrooms", headers=s_headers).status_code == 403

    # Danh sách lớp đã giao đề kèm số đã nộp
    assigned = client.get(f"/api/exams/{exam['id']}/assignments", headers=t_headers)
    assert assigned.status_code == 200
    assert len(assigned.json()) == 1
    entry = assigned.json()[0]
    assert entry["activity_id"] == act["activity_id"]
    assert entry["classroom_name"] == classroom["name"]
    assert entry["submitted_count"] == 1
    assert entry["total_students"] == 1

    # Danh sách hoạt động của học sinh có metadata đề ôn thi + điểm
    acts = client.get("/api/student/activities", headers=s_headers)
    assert acts.status_code == 200
    exam_item = next(a for a in acts.json() if a["activity_id"] == act["activity_id"])
    assert exam_item["source_type"] == "exam"
    assert exam_item["exam_id"] == exam["id"]
    assert exam_item["exam_question_count"] == 30
    assert exam_item["exam_duration_minutes"] == 25
    assert exam_item["exam_best_score"] == 2.0
    assert exam_item["exam_latest_score"] == 2.0
    assert exam_item["my_score"] == 2
    assert exam_item["my_status"] == "completed"


def test_exam_expiry_auto_submit_and_idor(client, db_session, teacher_auth, student_auth):
    t_headers = teacher_auth["headers"]
    s_headers = student_auth["headers"]
    classroom = _create_class(client, t_headers, name="Lớp 4C Hết Giờ")
    exam = _create_exam(client, t_headers, title="Đề Hết Giờ")
    act = _assign(client, t_headers, exam["id"], classroom["id"])
    join_res = client.post(f"/api/join/activity/{act['activity_code']}", headers=s_headers)
    assert join_res.status_code == 200

    start = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    state = start.json()
    attempt_id = state["attempt_id"]

    # Học sinh khác không được sửa / nộp / xem bài đang làm
    other = _register_student(client, "student_idor")
    q0 = state["questions"][0]["id"]
    r = client.put(
        f"/api/exams/attempts/{attempt_id}/answer",
        json={"exam_question_id": q0, "selected_index": 1},
        headers=other["headers"],
    )
    assert r.status_code == 403
    assert client.post(f"/api/exams/attempts/{attempt_id}/submit", headers=other["headers"]).status_code == 403
    assert client.get(f"/api/exams/attempts/{attempt_id}", headers=other["headers"]).status_code == 400

    # Làm đúng 3 câu rồi bị quá giờ
    for i in range(3):
        r = client.put(
            f"/api/exams/attempts/{attempt_id}/answer",
            json={"exam_question_id": state["questions"][i]["id"], "selected_index": 1},
            headers=s_headers,
        )
        assert r.status_code == 200

    db_session.expire_all()
    attempt = db_session.get(models.ExamAttempt, attempt_id)
    assert attempt.status == "in_progress"
    attempt.expires_at = datetime.utcnow() - timedelta(minutes=1)
    db_session.commit()

    # Hết giờ: không lưu thêm đáp án được, bài tự động nộp
    r = client.put(
        f"/api/exams/attempts/{attempt_id}/answer",
        json={"exam_question_id": state["questions"][3]["id"], "selected_index": 1},
        headers=s_headers,
    )
    assert r.status_code == 400
    assert "hết" in r.json()["detail"].lower()

    db_session.expire_all()
    attempt = db_session.get(models.ExamAttempt, attempt_id)
    assert attempt.status == "submitted"
    assert attempt.auto_submitted is True
    assert attempt.correct_count == 3
    assert attempt.score == round(3 * 10 / 30, 1)
    assert attempt.time_spent_sec <= 25 * 60

    result = client.get(f"/api/exams/attempts/{attempt_id}", headers=s_headers)
    assert result.status_code == 200
    assert result.json()["auto_submitted"] is True
    assert result.json()["correct_count"] == 3

    # Lượt mới sau đó: làm 1 câu rồi để quá giờ, gọi start sẽ tự chốt và trả kết quả
    start2 = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    assert start2.status_code == 200
    state2 = start2.json()
    assert state2["attempt_id"] != attempt_id
    assert state2["status"] == "in_progress"
    r = client.put(
        f"/api/exams/attempts/{state2['attempt_id']}/answer",
        json={"exam_question_id": state2["questions"][0]["id"], "selected_index": 1},
        headers=s_headers,
    )
    assert r.status_code == 200

    db_session.expire_all()
    att2 = db_session.get(models.ExamAttempt, state2["attempt_id"])
    att2.expires_at = datetime.utcnow() - timedelta(seconds=5)
    db_session.commit()

    again = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    assert again.status_code == 200
    again_data = again.json()
    assert again_data["status"] == "submitted"
    assert again_data["questions"] == []
    assert again_data["result"]["auto_submitted"] is True
    assert again_data["result"]["correct_count"] == 1
    assert again_data["result"]["score"] == round(1 * 10 / 30, 1)
    assert again_data["result"]["attempts_used"] == 2


def test_exam_max_attempts_and_retry(client, db_session, teacher_auth, student_auth):
    t_headers = teacher_auth["headers"]
    s_headers = student_auth["headers"]
    classroom = _create_class(client, t_headers, name="Lớp 5A Một Lượt")
    exam = _create_exam(client, t_headers, title="Đề Một Lượt")
    act = _assign(client, t_headers, exam["id"], classroom["id"], max_attempts=1)
    assert client.post(f"/api/join/activity/{act['activity_code']}", headers=s_headers).status_code == 200

    state = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers).json()
    result = client.post(f"/api/exams/attempts/{state['attempt_id']}/submit", headers=s_headers).json()
    assert result["score"] == 0.0
    assert result["can_retry"] is False
    assert result["attempts_used"] == 1
    assert result["max_attempts"] == 1

    # Không thể bắt đầu lượt mới
    res = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    assert res.status_code == 400
    assert "lần" in res.json()["detail"].lower()

    # Đề không giới hạn lượt (max_attempts=0): làm lại được
    act2 = _assign(client, t_headers, exam["id"], classroom["id"], max_attempts=0, title="Đề Không Giới Hạn")
    assert client.post(f"/api/join/activity/{act2['activity_code']}", headers=s_headers).status_code == 200
    s1 = client.post(f"/api/exams/activities/{act2['activity_id']}/start", headers=s_headers).json()
    r1 = client.post(f"/api/exams/attempts/{s1['attempt_id']}/submit", headers=s_headers).json()
    assert r1["can_retry"] is True
    s2 = client.post(f"/api/exams/activities/{act2['activity_id']}/start", headers=s_headers)
    assert s2.status_code == 200
    assert s2.json()["attempt_id"] != s1["attempt_id"]
    assert s2.json()["status"] == "in_progress"


# ==================== 3. GIAO ĐỀ, PHÂN QUYỀN & THEO DÕI ====================

def test_exam_assign_permissions_and_guards(client, db_session, teacher_auth, admin_auth, student_auth):
    t_headers = teacher_auth["headers"]
    # Giáo viên thứ hai
    res = client.post(
        "/api/auth/register",
        json={
            "username": "teacher_second",
            "password": "password123",
            "name": "Thầy Hai",
            "role": "teacher",
            "consent_accepted": True,
        },
    )
    assert res.status_code == 200, res.text
    t2_headers = {"Authorization": f"Bearer {res.json()['access_token']}"}

    classroom = _create_class(client, t_headers, name="Lớp Của Cô Pytest")
    exam = _create_exam(client, t_headers, title="Đề Của Cô Pytest")
    exam2 = _create_exam(client, t2_headers, title="Đề Của Thầy Hai")

    # Không giao được đề người khác
    r = client.post(f"/api/exams/{exam['id']}/assign", json={"classroom_id": classroom["id"]}, headers=t2_headers)
    assert r.status_code == 403
    # Không giao được vào lớp người khác
    r = client.post(f"/api/exams/{exam2['id']}/assign", json={"classroom_id": classroom["id"]}, headers=t2_headers)
    assert r.status_code == 403
    # Lớp không tồn tại -> 404
    r = client.post(f"/api/exams/{exam['id']}/assign", json={"classroom_id": "cr_missing"}, headers=t_headers)
    assert r.status_code == 404

    # Admin giao được đề của giáo viên vào lớp của giáo viên
    r = client.post(f"/api/exams/{exam['id']}/assign", json={"classroom_id": classroom["id"]}, headers=admin_auth["headers"])
    assert r.status_code == 201, r.text
    admin_act = r.json()
    assert admin_act["exam_id"] == exam["id"]

    # Không tạo hoạt động exam trực tiếp qua API lớp học
    r = client.post(
        f"/api/teacher/classes/{classroom['id']}/activities",
        json={"source_type": "exam", "source_id": exam["id"], "title": "Lách luật"},
        headers=t_headers,
    )
    assert r.status_code == 400

    # Giáo viên khác không xem được bảng kết quả/hoạt động đề này
    assert client.get(f"/api/exams/activities/{admin_act['activity_id']}/results", headers=t2_headers).status_code == 403
    assert client.get(f"/api/exams/activities/{admin_act['activity_id']}/results", headers=student_auth["headers"]).status_code == 403
    # Hoạt động không phải đề ôn thi -> 404
    assert client.get(f"/api/exams/activities/act_not_exist/results", headers=t_headers).status_code == 404

    # Giáo viên không được làm bài như học sinh
    assert client.post(f"/api/exams/activities/{admin_act['activity_id']}/start", headers=t_headers).status_code == 403

    # Học sinh chưa vào lớp thì không làm được
    r = client.post(f"/api/exams/activities/{admin_act['activity_id']}/start", headers=student_auth["headers"])
    assert r.status_code == 403

    # Theo dõi: học sinh chưa làm -> NOT_STARTED
    board = client.get(f"/api/exams/activities/{admin_act['activity_id']}/results", headers=t_headers).json()
    assert board["total_students"] == 0
    assert board["not_started_count"] == 0

    # Học sinh vào lớp bằng activity code (chưa làm) -> NOT_STARTED
    join_res = client.post(f"/api/join/activity/{admin_act['activity_code']}", headers=student_auth["headers"])
    assert join_res.status_code == 200
    board = client.get(f"/api/exams/activities/{admin_act['activity_id']}/results", headers=t_headers).json()
    assert board["total_students"] == 1
    assert board["not_started_count"] == 1
    assert board["items"][0]["status"] == "NOT_STARTED"
    assert board["items"][0]["best_score"] is None

    # Học sinh bắt đầu làm -> IN_PROGRESS
    state = client.post(f"/api/exams/activities/{admin_act['activity_id']}/start", headers=student_auth["headers"]).json()
    board = client.get(f"/api/exams/activities/{admin_act['activity_id']}/results", headers=t_headers).json()
    assert board["in_progress_count"] == 1
    assert board["items"][0]["status"] == "IN_PROGRESS"
    assert len(board["items"][0]["attempts"]) == 1
    assert board["items"][0]["attempts"][0]["status"] == "in_progress"


def test_exam_update_delete_archive_rules(client, db_session, teacher_auth, student_auth):
    t_headers = teacher_auth["headers"]
    s_headers = student_auth["headers"]

    # Đề chưa giao: cập nhật câu hỏi nâng cấp được, xóa cứng được
    exam = _create_exam(client, t_headers, title="Đề Nháp")
    new_questions = _manual_questions(prefix="Câu Mới")
    res = client.put(f"/api/exams/{exam['id']}", json={"title": "Đề Đã Sửa", "questions": new_questions}, headers=t_headers)
    assert res.status_code == 200, res.text
    updated = res.json()
    assert updated["title"] == "Đề Đã Sửa"
    assert updated["questions"][0]["prompt"].startswith("Câu Mới 1")
    assert len(updated["questions"]) == 30

    # Cập nhật sai (thiếu câu) -> 400 và giữ nguyên đề cũ
    res = client.put(f"/api/exams/{exam['id']}", json={"questions": _manual_questions(10)}, headers=t_headers)
    assert res.status_code == 400
    still = client.get(f"/api/exams/{exam['id']}", headers=t_headers).json()
    assert still["title"] == "Đề Đã Sửa"
    assert len(still["questions"]) == 30

    del_res = client.delete(f"/api/exams/{exam['id']}", headers=t_headers)
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "deleted"
    assert client.get(f"/api/exams/{exam['id']}", headers=t_headers).status_code == 404

    # Đề đã giao: sửa tiêu đề được, sửa câu hỏi bị chặn sau khi có học sinh làm, xóa -> lưu trữ
    classroom = _create_class(client, t_headers, name="Lớp 2B Lưu Trữ")
    exam2 = _create_exam(client, t_headers, title="Đề Sắp Giao")
    act = _assign(client, t_headers, exam2["id"], classroom["id"])
    assert client.post(f"/api/join/activity/{act['activity_code']}", headers=s_headers).status_code == 200
    state = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers).json()
    assert state["status"] == "in_progress"

    res = client.put(f"/api/exams/{exam2['id']}", json={"questions": _manual_questions(prefix="Câu Khác")}, headers=t_headers)
    assert res.status_code == 400
    res = client.put(f"/api/exams/{exam2['id']}", json={"title": "Đề Đổi Tên"}, headers=t_headers)
    assert res.status_code == 200
    assert res.json()["title"] == "Đề Đổi Tên"
    assert res.json()["assigned_count"] == 1

    del_res = client.delete(f"/api/exams/{exam2['id']}", headers=t_headers)
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "archived"
    listed = client.get("/api/exams", headers=t_headers).json()
    assert all(e["id"] != exam2["id"] for e in listed)
    with_archived = client.get("/api/exams?include_archived=true", headers=t_headers).json()
    assert any(e["id"] == exam2["id"] and e["status"] == "archived" for e in with_archived)
    # Đề lưu trữ: không giao được, không sửa được, học sinh không làm được
    assert client.put(f"/api/exams/{exam2['id']}", json={"title": "X"}, headers=t_headers).status_code == 400
    assert client.post(f"/api/exams/{exam2['id']}/assign", json={"classroom_id": classroom["id"]}, headers=t_headers).status_code == 400
    res = client.post(f"/api/exams/activities/{act['activity_id']}/start", headers=s_headers)
    assert res.status_code == 404
    # Kết quả lượt đã làm vẫn xem được sau khi đề bị lưu trữ (học sinh nộp bài trước)
    assert client.get(f"/api/exams/attempts/{state['attempt_id']}", headers=t_headers).status_code == 400
    assert client.post(f"/api/exams/attempts/{state['attempt_id']}/submit", headers=s_headers).status_code == 200
    assert client.get(f"/api/exams/attempts/{state['attempt_id']}", headers=t_headers).status_code == 200


def test_exam_guest_policy_and_non_exam_activity_regression(client, db_session, teacher_auth, student_auth):
    t_headers = teacher_auth["headers"]
    s_headers = student_auth["headers"]
    classroom = _create_class(client, t_headers, name="Lớp Khách Vãng Lai")
    exam = _create_exam(client, t_headers, title="Đề Không Cho Khách")

    # allow_guest=False: khách vãng lai bị chặn
    act = _assign(client, t_headers, exam["id"], classroom["id"], allow_guest=False)
    r = client.post(f"/api/join/activity/{act['activity_code']}", json={"guest_display_name": "Bé Vãng Lai"})
    assert r.status_code == 403

    # allow_guest=True: khách vào được và làm bài bình thường
    act2 = _assign(client, t_headers, exam["id"], classroom["id"], allow_guest=True, title="Đề Cho Khách")
    guest_join = client.post(f"/api/join/activity/{act2['activity_code']}", json={"guest_display_name": "Bé Vãng Lai"})
    assert guest_join.status_code == 200, guest_join.text
    gdata = guest_join.json()
    assert gdata["template_code"] == "exam"
    guest_headers = {"Authorization": f"Bearer {gdata['access_token']}"}
    state = client.post(f"/api/exams/activities/{act2['activity_id']}/start", headers=guest_headers)
    assert state.status_code == 200, state.text
    result = client.post(f"/api/exams/attempts/{state.json()['attempt_id']}/submit", headers=guest_headers)
    assert result.status_code == 200
    # Giáo viên thấy học sinh khách trong bảng theo dõi
    board = client.get(f"/api/exams/activities/{act2['activity_id']}/results", headers=t_headers).json()
    guest_item = next(i for i in board["items"] if i["is_guest"])
    assert guest_item["status"] == "SUBMITTED"
    assert guest_item["attempt_count"] == 1

    # Hoạt động game thường không bị ảnh hưởng bởi tính năng ôn thi
    act_game = client.post(
        f"/api/teacher/classes/{classroom['id']}/activities",
        json={"source_type": "game", "source_id": "g1", "title": "Bài game thường", "allow_guest": True},
        headers=t_headers,
    )
    assert act_game.status_code == 200, act_game.text
    g_join = client.post(f"/api/join/activity/{act_game.json()['activity_code']}", headers=s_headers)
    assert g_join.status_code == 200, g_join.text
    assert g_join.json()["template_code"] != "exam"
    assert isinstance(g_join.json()["levels"], list)
    assert len(g_join.json()["levels"]) >= 1
