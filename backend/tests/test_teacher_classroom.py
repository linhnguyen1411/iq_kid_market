import pytest
from datetime import datetime, timedelta
from app import models


def _login_teacher(client):
    res = client.post("/api/auth/login", json={"username": "giao_vien_lan", "password": "123456"})
    assert res.status_code == 200, f"Login teacher failed: {res.text}"
    return res.json()["access_token"]


def _login_student(client):
    res = client.post("/api/auth/login", json={"username": "kid_binh", "password": "123456"})
    assert res.status_code == 200, f"Login student failed: {res.text}"
    return res.json()["access_token"]


def test_teacher_create_classroom_and_class_code(client, db_session):
    """Giáo viên tạo lớp học thành công và nhận mã lớp 6 ký tự an toàn."""
    token = _login_teacher(client)
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 3A Toán Trí Tuệ", "description": "Lớp học toán kỳ 1", "grade": 3},
        headers=headers,
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["name"] == "Lớp 3A Toán Trí Tuệ"
    assert len(data["class_code"]) == 6
    assert data["status"] == "active"
    assert data["grade"] == 3

    # Kiểm tra danh sách lớp của giáo viên
    res_list = client.get("/api/teacher/classes", headers=headers)
    assert res_list.status_code == 200
    classes = res_list.json()
    assert any(c["id"] == data["id"] for c in classes)


def test_teacher_isolation_idor(client, db_session):
    """Giáo viên A không thể xem hoặc sửa lớp học của Giáo viên B (Bảo vệ IDOR)."""
    # Tạo lớp cho giáo viên 1 (u2 - giao_vien_lan)
    c1 = models.Classroom(
        id="cr_teacher1_class",
        teacher_id="u2",
        name="Lớp Thầy Hùng",
        class_code="THHUNG",
        status="active",
    )
    db_session.add(c1)
    db_session.commit()

    # Login as student (kid_binh) trying to access teacher classes -> 403
    student_token = _login_student(client)
    res_student = client.get(
        "/api/teacher/classes",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res_student.status_code == 403

    # Login as student trying to access detail -> 403
    res_student_detail = client.get(
        "/api/teacher/classes/cr_teacher1_class",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res_student_detail.status_code == 403

    # Tạo giáo viên thứ 2 qua register và thử truy cập lớp của giáo viên 1 -> 404 (IDOR protected)
    t2_res = client.post("/api/auth/register", json={
        "username": "teacher_second",
        "password": "password123",
        "name": "Cô Mai Hương",
        "role": "teacher",
        "consent_accepted": True,
    })
    assert t2_res.status_code == 200
    t2_token = t2_res.json()["access_token"]
    res_t2 = client.get(
        "/api/teacher/classes/cr_teacher1_class",
        headers={"Authorization": f"Bearer {t2_token}"},
    )
    assert res_t2.status_code in (403, 404)


def test_create_activity_locks_immutable_snapshot(client, db_session):
    """Hoạt động lớp học khóa cứng GameVersion published snapshot."""
    teacher_token = _login_teacher(client)
    headers = {"Authorization": f"Bearer {teacher_token}"}

    # Tạo lớp
    c_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 4B", "grade": 4},
        headers=headers,
    )
    assert c_res.status_code == 200
    class_id = c_res.json()["id"]

    # Giao game g1 cho lớp
    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={
            "source_type": "game",
            "source_id": "g1",
            "title": "Bài tập Ghép Hình Tuần 2",
            "description": "Làm hết màn 5 nhé",
            "allow_guest": True,
            "max_attempts": 3,
        },
        headers=headers,
    )
    assert act_res.status_code == 200, act_res.text
    act_data = act_res.json()
    assert act_data["title"] == "Bài tập Ghép Hình Tuần 2"
    assert act_data["source_id"] == "g1"
    assert act_data["snapshot_version_id"] is not None
    assert act_data["activity_code"].startswith("ACT")


def test_guest_registration_and_auto_login(client, db_session):
    """Tạo tài khoản Guest 1-click thành công, có token JWT và role student."""
    res = client.post("/api/auth/guest", json={"display_name": "Bé Minh Khang"})
    assert res.status_code == 200, res.text
    data = res.json()

    assert "access_token" in data
    assert data["user"]["name"] == "Bé Minh Khang"
    assert data["user"]["role"] == "student"
    assert data["user"]["is_guest"] is True
    assert data["user"]["username"].startswith("guest_")
    assert data["wallet"]["balance"] == 0

    # Dùng access_token của guest để gọi /api/auth/me
    guest_headers = {"Authorization": f"Bearer {data['access_token']}"}
    me_res = client.get("/api/auth/me", headers=guest_headers)
    assert me_res.status_code == 200
    assert me_res.json()["user"]["is_guest"] is True


def test_public_preview_does_not_leak_students(client, db_session):
    """Endpoint preview công khai không làm rò rỉ danh sách học sinh hay điểm số."""
    teacher_token = _login_teacher(client)
    headers = {"Authorization": f"Bearer {teacher_token}"}

    c_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 2A Khám Phá", "grade": 2},
        headers=headers,
    )
    class_code = c_res.json()["class_code"]

    # Public preview không cần header Auth
    preview_res = client.get(f"/api/join/class/{class_code}")
    assert preview_res.status_code == 200, preview_res.text
    pdata = preview_res.json()
    assert pdata["class_name"] == "Lớp 2A Khám Phá"
    assert "teacher_name" in pdata
    # Đảm bảo không có trường members hay students trong response preview
    assert "members" not in pdata
    assert "students" not in pdata


def test_student_join_classroom_and_idempotency(client, db_session):
    """Học sinh tham gia lớp bằng code; gọi nhiều lần không sinh duplicate member."""
    # 1. Giáo viên tạo lớp
    teacher_token = _login_teacher(client)
    c_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 1C", "grade": 1},
        headers={"Authorization": f"Bearer {teacher_token}"},
    )
    class_code = c_res.json()["class_code"]
    class_id = c_res.json()["id"]

    # 2. Học sinh (kid_binh) tham gia lần 1
    student_token = _login_student(client)
    s_headers = {"Authorization": f"Bearer {student_token}"}

    join1 = client.post(f"/api/join/class/{class_code}", json={"display_name": "Trần Tí"}, headers=s_headers)
    assert join1.status_code == 200
    assert join1.json()["already_joined"] is False

    # 3. Học sinh tham gia lần 2 (nhấn đúp hoặc refresh) -> Idempotent
    join2 = client.post(f"/api/join/class/{class_code}", json={"display_name": "Trần Tí"}, headers=s_headers)
    assert join2.status_code == 200
    assert join2.json()["already_joined"] is True

    # Kiểm tra trong DB chỉ có duy nhất 1 bản ghi
    count = db_session.query(models.ClassroomMember).filter_by(classroom_id=class_id, user_id="u1").count()
    assert count == 1


def test_student_join_activity_and_submit(client, db_session):
    """Học sinh vào hoạt động, tự động join lớp, và nộp bài cập nhật ActivityParticipant."""
    # 1. Giáo viên tạo lớp và hoạt động
    teacher_token = _login_teacher(client)
    t_headers = {"Authorization": f"Bearer {teacher_token}"}

    c_res = client.post("/api/teacher/classes", json={"name": "Lớp 5A"}, headers=t_headers)
    class_id = c_res.json()["id"]

    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={"source_type": "game", "source_id": "g1", "title": "Bài Thi Cuối Tuần"},
        headers=t_headers,
    )
    act_code = act_res.json()["activity_code"]
    act_id = act_res.json()["id"]

    # 2. Tạo Guest học sinh
    guest_res = client.post("/api/auth/guest", json={"display_name": "Bé Na"})
    guest_token = guest_res.json()["access_token"]
    g_headers = {"Authorization": f"Bearer {guest_token}"}

    # 3. Guest vào làm bài bằng activity code
    join_act = client.post(f"/api/join/activity/{act_code}", headers=g_headers)
    assert join_act.status_code == 200, join_act.text
    act_content = join_act.json()
    assert act_content["activity_id"] == act_id
    assert len(act_content["levels"]) > 0

    # 4. Học sinh nộp bài với activityId
    submit_res = client.post(
        "/api/attempts/submit",
        json={
            "gameId": "g1",
            "levelNum": 1,
            "activityId": act_id,
            "duration": 20,
            "submittedAnswer": {"matched_pairs": [["A", "1"], ["B", "2"]]},  # placeholder
        },
        headers=g_headers,
    )
    assert submit_res.status_code == 200

    # 5. Giáo viên xem kết quả hoạt động
    detail_res = client.get(f"/api/teacher/activities/{act_id}", headers=t_headers)
    assert detail_res.status_code == 200
    detail_data = detail_res.json()
    assert detail_data["activity"]["participant_count"] >= 1
    assert any(p["display_name"] == "Bé Na" for p in detail_data["participants"])


def test_guest_complete_account_preserves_data(client, db_session):
    """Nâng cấp Guest thành Normal User giữ nguyên user.id, cúp, và lịch sử lớp học."""
    # 1. Tạo Guest
    guest_res = client.post("/api/auth/guest", json={"display_name": "Học Sinh Tạm"})
    guest_data = guest_res.json()
    guest_id = guest_data["user"]["id"]
    guest_token = guest_data["access_token"]
    g_headers = {"Authorization": f"Bearer {guest_token}"}

    # 2. Hoàn thiện tài khoản
    complete_res = client.post(
        "/api/auth/complete-account",
        json={
            "username": f"user_real_{int(datetime.utcnow().timestamp())}",
            "password": "permanentPassword123",
            "name": "Nguyễn Hoàng Minh",
        },
        headers=g_headers,
    )
    assert complete_res.status_code == 200, complete_res.text
    completed_data = complete_res.json()

    # user.id BẮT BUỘC giữ nguyên, is_guest chuyển thành False
    assert completed_data["user"]["id"] == guest_id
    assert completed_data["user"]["is_guest"] is False
    assert completed_data["user"]["name"] == "Nguyễn Hoàng Minh"

    # Đăng nhập lại bằng username và password mới thành công
    login_new = client.post(
        "/api/auth/login",
        json={"username": completed_data["user"]["username"], "password": "permanentPassword123"},
    )
    assert login_new.status_code == 200
    assert login_new.json()["user"]["id"] == guest_id


def test_guest_cannot_access_teacher_or_admin(client, db_session):
    """Tài khoản Guest bị chặn 403 khi cố truy cập các endpoint quản trị Teacher/Admin."""
    guest_res = client.post("/api/auth/guest", json={"display_name": "Bé Tí"})
    token = guest_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Cố xem lớp của giáo viên
    res1 = client.get("/api/teacher/classes", headers=headers)
    assert res1.status_code == 403

    # Cố gọi endpoint admin
    res2 = client.get("/api/admin/stats", headers=headers)
    assert res2.status_code == 403


def test_teacher_permission_matrix_strict_teacher_only(client, db_session, admin_auth, teacher_auth, student_auth):
    """
    Ma trận cấp quyền: CHỈ cấp quyền phần giáo viên (/api/teacher/*) cho role teacher.
    - Admin -> 403
    - Creator -> 403
    - Student -> 403
    - Teacher -> 200
    """
    # 1. Admin try teacher endpoints -> 403
    admin_headers = admin_auth["headers"]

    res_admin_list = client.get("/api/teacher/classes", headers=admin_headers)
    assert res_admin_list.status_code == 403
    res_admin_create = client.post("/api/teacher/classes", json={"name": "Lớp Admin"}, headers=admin_headers)
    assert res_admin_create.status_code == 403

    # 2. Creator login & try teacher endpoints
    creator_login = client.post("/api/auth/login", json={"username": "creator_hoa", "password": "password123"})
    if creator_login.status_code != 200:
        # Register creator if not existing in test db
        c_reg = client.post("/api/auth/register", json={
            "username": "creator_test_role",
            "password": "password123",
            "name": "Creator Test",
            "role": "creator",
            "consent_accepted": True,
        })
        assert c_reg.status_code == 200
        creator_token = c_reg.json()["access_token"]
    else:
        creator_token = creator_login.json()["access_token"]
    creator_headers = {"Authorization": f"Bearer {creator_token}"}

    res_creator_list = client.get("/api/teacher/classes", headers=creator_headers)
    assert res_creator_list.status_code == 403
    res_creator_create = client.post("/api/teacher/classes", json={"name": "Lớp Creator"}, headers=creator_headers)
    assert res_creator_create.status_code == 403

    # 3. Student try teacher endpoints -> 403
    student_headers = student_auth["headers"]
    res_student = client.get("/api/teacher/classes", headers=student_headers)
    assert res_student.status_code == 403

    # 4. Teacher access granted -> 200
    teacher_headers = teacher_auth["headers"]
    res_teacher = client.get("/api/teacher/classes", headers=teacher_headers)
    assert res_teacher.status_code == 200


def test_teacher_create_activity_with_custom_authored_content(client, db_session, teacher_auth, student_auth):
    """Giáo viên soạn bài trực tiếp ngay trong màn lớp học và giao ngay cho học sinh."""
    teacher_headers = teacher_auth["headers"]

    # 1. Tạo lớp học
    c_res = client.post("/api/teacher/classes", json={"name": "Lớp 5A Toán Nâng Cao", "grade": 5}, headers=teacher_headers)
    assert c_res.status_code == 200
    class_id = c_res.json()["id"]

    # 2. Soạn bài tập trực tiếp ngay tại màn hình lớp học
    authored_levels = [
        {
            "id": "authored_l1",
            "level_num": 1,
            "title": "Câu hỏi 1: Đố vui logic",
            "xp_reward": 50,
            "coin_reward": 10,
            "questions": [
                {
                    "id": "q1",
                    "question_type": "quiz",
                    "prompt": "Một tuần có bao nhiêu ngày?",
                    "points": 20,
                    "data": {
                        "options": ["5 ngày", "6 ngày", "7 ngày", "8 ngày"],
                        "answer": "7 ngày",
                        "explanation": "Một tuần lễ có đúng 7 ngày từ Thứ Hai đến Chủ Nhật.",
                    },
                }
            ],
        },
        {
            "id": "authored_l2",
            "level_num": 2,
            "title": "Câu hỏi 2: Phép tính nhanh",
            "xp_reward": 50,
            "coin_reward": 10,
            "questions": [
                {
                    "id": "q2",
                    "question_type": "quiz",
                    "prompt": "15 + 25 = ?",
                    "points": 20,
                    "data": {
                        "options": ["30", "40", "45", "50"],
                        "answer": "40",
                        "explanation": "15 + 25 = 40.",
                    },
                }
            ],
        },
    ]

    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={
            "title": "Bài kiểm tra nhanh Toán 5",
            "description": "Làm bài nghiêm túc nhé các em",
            "allow_guest": True,
            "max_attempts": 2,
            "new_game": {
                "title": "Bài kiểm tra nhanh Toán 5",
                "template_code": "quiz",
                "category": "math",
                "levels": authored_levels,
            },
        },
        headers=teacher_headers,
    )
    assert act_res.status_code == 200, act_res.text
    act_data = act_res.json()
    assert act_data["title"] == "Bài kiểm tra nhanh Toán 5"
    assert act_data["source_id"].startswith("custom_g_")
    assert act_data["snapshot_version_id"] is not None
    assert act_data["activity_code"].startswith("ACT")

    # 3. Học sinh tham gia bài tập qua mã
    student_headers = student_auth["headers"]
    join_res = client.post(f"/api/join/activity/{act_data['activity_code']}", headers=student_headers)
    assert join_res.status_code == 200, join_res.text
    join_data = join_res.json()
    assert len(join_data["levels"]) == 2
    assert join_data["levels"][0]["title"] == "Câu hỏi 1: Đố vui logic"
    # Đảm bảo đáp án đã được giấu khỏi phía học sinh
    assert "answer" not in join_data["levels"][0]["questions"][0]["data"]


def test_teacher_classroom_matrix_grading_and_export(client, db_session, teacher_auth, student_auth):
    """Kiểm tra ma trận tiến độ học tập, xuất CSV sổ điểm và giáo viên chấm bài."""
    teacher_headers = teacher_auth["headers"]
    student_headers = student_auth["headers"]
    student_id = student_auth["user_id"]

    # 1. Tạo lớp học
    class_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 4A Toán & Tiếng Việt", "grade": 4, "description": "Lớp học thực nghiệm"},
        headers=teacher_headers,
    )
    assert class_res.status_code == 200
    class_id = class_res.json()["id"]
    class_code = class_res.json()["class_code"]

    # 2. Học sinh gia nhập lớp
    join_c = client.post(f"/api/join/class/{class_code}", headers=student_headers)
    assert join_c.status_code == 200

    # 3. Giáo viên giao 2 bài tập
    act1 = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={"title": "Toán tuần 1", "new_game": {"title": "Toán tuần 1", "template_code": "quiz", "category": "math"}},
        headers=teacher_headers,
    ).json()

    act2 = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={"title": "Tiếng Việt tuần 1", "new_game": {"title": "Tiếng Việt tuần 1", "template_code": "matching", "category": "vietnamese"}},
        headers=teacher_headers,
    ).json()

    # 4. Học sinh làm bài 1
    join_res = client.post(f"/api/join/activity/{act1['activity_code']}", headers=student_headers)
    assert join_res.status_code == 200
    sub_res = client.post(
        "/api/attempts/submit",
        json={
            "gameId": act1["source_id"],
            "activityId": act1["id"],
            "levelNum": 1,
            "score": 95,
            "completed": True,
            "submittedAnswer": {"answer": "Đáp án Đúng"},
        },
        headers=student_headers,
    )
    assert sub_res.status_code == 200

    # 5. Kiểm tra ma trận tiến độ lớp
    matrix_res = client.get(f"/api/teacher/classes/{class_id}/matrix", headers=teacher_headers)
    assert matrix_res.status_code == 200, matrix_res.text
    matrix_data = matrix_res.json()
    assert matrix_data["classroom"]["name"] == "Lớp 4A Toán & Tiếng Việt"
    assert len(matrix_data["activities"]) == 2
    assert len(matrix_data["students"]) == 1
    student_row = matrix_data["students"][0]
    assert student_row["completed_count"] == 1
    assert student_row["grades"][act1["id"]]["score"] == 25
    assert student_row["grades"][act2["id"]]["status"] == "not_started"
    assert matrix_data["summary"]["total_students"] == 1

    # 6. Giáo viên chấm bài / ghi nhận xét cho học sinh
    grade_res = client.post(
        f"/api/teacher/activities/{act1['id']}/grade/{student_id}",
        json={"score": 100, "teacher_feedback": "Con làm bài rất tốt, tiếp tục phát huy nhé!"},
        headers=teacher_headers,
    )
    assert grade_res.status_code == 200, grade_res.text
    assert grade_res.json()["participant"]["score"] == 100
    assert grade_res.json()["participant"]["teacher_feedback"] == "Con làm bài rất tốt, tiếp tục phát huy nhé!"

    # 7. Xuất file CSV sổ điểm lớp
    csv_res = client.get(f"/api/teacher/classes/{class_id}/export-matrix", headers=teacher_headers)
    assert csv_res.status_code == 200
    assert csv_res.headers["content-type"].startswith("text/csv")
    assert b"S\xef\xbb\xbf" in csv_res.content or b"\xef\xbb\xbf" in csv_res.content  # UTF-8 BOM


def test_teacher_blocked_from_student_join_and_student_my_classes(client, db_session):
    """Giáo viên không thể tham gia lớp bằng mã lớp (bị chặn 400) và học sinh xem được danh sách lớp, bài tập đã tham gia."""
    teacher_token = _login_teacher(client)
    teacher_headers = {"Authorization": f"Bearer {teacher_token}"}
    student_token = _login_student(client)
    student_headers = {"Authorization": f"Bearer {student_token}"}

    # 1. Giáo viên tạo lớp
    c_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 5A Học Tập", "grade": 5},
        headers=teacher_headers,
    )
    assert c_res.status_code == 200
    class_code = c_res.json()["class_code"]
    class_id = c_res.json()["id"]

    # 2. Thầy cô thử join chính lớp hoặc bất kỳ lớp nào bằng mã học sinh -> 400
    join_teacher_res = client.post(
        f"/api/join/class/{class_code}",
        headers=teacher_headers,
    )
    assert join_teacher_res.status_code == 400
    assert "Giáo viên không thể tham gia lớp học với vai trò học sinh" in join_teacher_res.json()["detail"]

    # 3. Học sinh tham gia lớp học
    join_student_res = client.post(
        f"/api/join/class/{class_code}",
        headers=student_headers,
    )
    assert join_student_res.status_code == 200

    # 4. Học sinh gọi API lấy danh sách lớp của mình
    student_classes_res = client.get("/api/student/classrooms", headers=student_headers)
    assert student_classes_res.status_code == 200
    classes = student_classes_res.json()
    assert any(c["id"] == class_id for c in classes)

    # Alias /api/join/my-classes cũng phải hoạt động
    alias_classes_res = client.get("/api/join/my-classes", headers=student_headers)
    assert alias_classes_res.status_code == 200
    assert len(alias_classes_res.json()) >= 1

    # 5. Học sinh gọi API lấy bài tập của mình
    student_acts_res = client.get("/api/student/activities", headers=student_headers)
    assert student_acts_res.status_code == 200
    alias_acts_res = client.get("/api/join/my-activities", headers=student_headers)
    assert alias_acts_res.status_code == 200




