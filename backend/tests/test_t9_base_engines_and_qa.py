import pytest
from datetime import datetime, timedelta
from app import models, auth_utils

BASE_ENGINES = [
    "quiz",
    "matching",
    "sequence",
    "memory",
    "flashcard",
    "language",
    "observation",
    "sorting",
    "math",
    "logic_grid",
]


def _register_teacher(client, username="t_t9_master", name="Thầy Cô T9"):
    res = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "password": "Password@123",
            "name": name,
            "role": "teacher",
            "consent_accepted": True,
        },
    )
    assert res.status_code == 200, f"Register teacher failed: {res.text}"
    token = res.json()["access_token"]
    user = res.json()["user"]
    return {
        "token": token,
        "user": user,
        "headers": {"Authorization": f"Bearer {token}"},
    }


def test_t9_10_base_engines_classroom_assignment(client, db_session):
    """
    T9-01: Kiểm tra toàn bộ 10 Base Game Engines được gán vào hoạt động lớp học:
    quiz, matching, sequence, memory, flashcard, language, observation, sorting, math, logic_grid.
    Tất cả tạo immutable snapshot version thành công và có mã hoạt động (activity_code) độc lập.
    """
    teacher = _register_teacher(client, username="t_engines_t9")

    # 1. Tạo lớp học
    res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp Đủ 10 Engine Base", "grade": 2},
        headers=teacher["headers"],
    )
    assert res.status_code == 200
    class_id = res.json()["id"]

    created_activities = []

    for engine in BASE_ENGINES:
        # Create game via /api/admin/games
        res_g = client.post(
            "/api/admin/games",
            json={
                "title": f"Thử Thách {engine.upper()}",
                "description": f"Mô tả game {engine}",
                "category": "logic",
                "template_code": engine,
            },
            headers=teacher["headers"],
        )
        assert res_g.status_code == 200, f"Failed creating engine game {engine}: {res_g.text}"
        game_id = res_g.json()["game"]["id"]

        # Assign to classroom activity
        res_act = client.post(
            f"/api/teacher/classes/{class_id}/activities",
            json={
                "title": f"Bài Tập {engine.capitalize()}",
                "source_type": "game",
                "source_id": game_id,
                "allow_guest": True,
                "max_attempts": 3,
            },
            headers=teacher["headers"],
        )
        assert res_act.status_code == 200, f"Failed assigning {engine} to activity: {res_act.text}"
        act_data = res_act.json()
        assert act_data["activity_code"] is not None
        assert act_data["snapshot_version_id"] is not None
        created_activities.append((engine, act_data["activity_code"]))

    assert len(created_activities) == 10

    # 2. Preview kiểm tra từng engine activity
    for engine, act_code in created_activities:
        res_prev = client.get(f"/api/join/activity/{act_code}")
        assert res_prev.status_code == 200
        preview = res_prev.json()
        assert preview["template_code"] == engine
        assert preview["status"] == "active"
        assert preview["allow_guest"] is True


def test_t9_guest_multi_student_progress_and_teacher_monitoring(client, db_session):
    """
    T9-02: Kiểm tra 3 học sinh (khách / đăng nhập) cùng tham gia 1 hoạt động:
    - Học sinh 1: Chỉ mới vào (joined)
    - Học sinh 2: Đang làm bài dở dang (in_progress)
    - Học sinh 3: Đã hoàn thành (completed) với điểm số và cúp
    - Dashboard giáo viên thống kê chính xác: total=3, completed=1, in_progress=1, not_started=1.
    """
    teacher = _register_teacher(client, username="t_monitor_t9")

    # 1. Tạo lớp và hoạt động với game g1 (matching)
    res_cls = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp Kiểm Thử Tiến Trình", "grade": 3},
        headers=teacher["headers"],
    )
    class_id = res_cls.json()["id"]

    res_act = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={
            "title": "Kiểm tra 15 phút Matching g1",
            "source_type": "game",
            "source_id": "g1",
            "allow_guest": True,
        },
        headers=teacher["headers"],
    )
    act_data = res_act.json()
    act_code = act_data["activity_code"]
    act_id = act_data["id"]

    correct_pairs = [
        {"left": "Cat 🐱", "right": "Con mèo"},
        {"left": "Dog 🐶", "right": "Con chó"},
        {"left": "Fish 🐟", "right": "Con cá"},
        {"left": "Bird 🐦", "right": "Con chim"},
    ]

    # Học sinh 1 (Guest 1): Chỉ vào hoạt động (status = 'joined')
    res_s1 = client.post(
        f"/api/join/activity/{act_code}",
        json={"display_name": "Bé Hải 1"},
    )
    assert res_s1.status_code == 200

    # Học sinh 2 (Guest 2): Trả lời chưa chính xác -> status chuyển sang 'in_progress'
    res_s2 = client.post(
        f"/api/join/activity/{act_code}",
        json={"display_name": "Bé Lan 2"},
    )
    assert res_s2.status_code == 200
    s2_token = res_s2.json()["access_token"]
    s2_uid = res_s2.json()["user"]["id"]

    res_sub2 = client.post(
        "/api/attempts/submit",
        json={
            "userId": s2_uid,
            "gameId": "g1",
            "levelNum": 1,
            "activityId": act_id,
            "score": 0,
            "completed": False,
            "submittedAnswer": {"pairs": [{"left": "Cat 🐱", "right": "Con cá"}]},
        },
        headers={"Authorization": f"Bearer {s2_token}"},
    )
    assert res_sub2.status_code == 200
    assert res_sub2.json()["isCorrect"] is False

    # Học sinh 3 (Guest 3): Trả lời chính xác -> status chuyển sang 'completed'
    res_s3 = client.post(
        f"/api/join/activity/{act_code}",
        json={"display_name": "Bé Hùng 3"},
    )
    assert res_s3.status_code == 200
    s3_token = res_s3.json()["access_token"]
    s3_uid = res_s3.json()["user"]["id"]

    res_sub3 = client.post(
        "/api/attempts/submit",
        json={
            "userId": s3_uid,
            "gameId": "g1",
            "levelNum": 1,
            "activityId": act_id,
            "score": 100,
            "completed": True,
            "submittedAnswer": {"pairs": correct_pairs},
        },
        headers={"Authorization": f"Bearer {s3_token}"},
    )
    assert res_sub3.status_code == 200
    assert res_sub3.json()["isCorrect"] is True

    # 3. Giáo viên kiểm tra Teacher Monitoring (/api/teacher/activities/{act_id})
    res_report = client.get(
        f"/api/teacher/activities/{act_id}",
        headers=teacher["headers"],
    )
    assert res_report.status_code == 200
    report = res_report.json()

    assert report["activity"]["id"] == act_id
    assert report["activity"]["participant_count"] == 3
    assert report["activity"]["completed_count"] == 1
    assert len(report["participants"]) == 3

    statuses = [p["status"] for p in report["participants"]]
    assert "joined" in statuses
    assert "in_progress" in statuses
    assert "completed" in statuses


def test_t9_guest_account_completion_validation_and_uniqueness(client, db_session):
    """
    T9-03: Kiểm tra nghiệp vụ hoàn thiện tài khoản:
    - Bắt lỗi tên đăng nhập quá ngắn (< 3 ký tự).
    - Bắt lỗi mật khẩu quá ngắn (< 4 ký tự).
    - Bắt lỗi tên đăng nhập bị trùng với user khác đã tồn tại.
    - Hoàn thiện thành công: is_guest chuyển thành False, bảo lưu nguyên vẹn ID và lịch sử.
    """
    # 1. Đăng ký một user chính thức trước để thử nghiệm trùng lặp
    client.post(
        "/api/auth/register",
        json={
            "username": "t9_existing_star",
            "password": "Password@123",
            "name": "Sao Vàng Đã Có",
            "role": "student",
            "consent_accepted": True,
            "guardian_consent_accepted": True,
        },
    )

    # 2. Tạo guest user
    res_guest = client.post("/api/auth/guest", json={"display_name": "Bé Tập Sự"})
    assert res_guest.status_code == 200
    guest_data = res_guest.json()
    guest_token = guest_data["access_token"]
    guest_id = guest_data["user"]["id"]
    guest_headers = {"Authorization": f"Bearer {guest_token}"}

    # Case 1: Tên đăng nhập quá ngắn (< 3 ký tự)
    res_fail1 = client.post(
        "/api/auth/complete-account",
        json={"username": "ab", "password": "Pass@123", "name": "Bé A"},
        headers=guest_headers,
    )
    assert res_fail1.status_code == 400
    assert "3 ký tự" in res_fail1.json()["detail"]

    # Case 2: Mật khẩu quá ngắn (< 4 ký tự)
    res_fail2 = client.post(
        "/api/auth/complete-account",
        json={"username": "be_nam_2016", "password": "12", "name": "Bé Nam"},
        headers=guest_headers,
    )
    assert res_fail2.status_code == 400
    assert "4 ký tự" in res_fail2.json()["detail"]

    # Case 3: Trùng tên đăng nhập đã có
    res_fail3 = client.post(
        "/api/auth/complete-account",
        json={"username": "t9_existing_star", "password": "Password@123", "name": "Bé Sao Vàng"},
        headers=guest_headers,
    )
    assert res_fail3.status_code == 400
    assert "đã có người sử dụng" in res_fail3.json()["detail"]

    # Case 4: Thành công hợp lệ
    res_success = client.post(
        "/api/auth/complete-account",
        json={"username": "be_nam_official_t9", "password": "SecurePassword123", "name": "Bé Nam VIP"},
        headers=guest_headers,
    )
    assert res_success.status_code == 200
    upgraded_user = res_success.json()["user"]
    assert upgraded_user["id"] == guest_id  # Tuyệt đối giữ nguyên user_id
    assert upgraded_user["is_guest"] is False
    assert upgraded_user["username"] == "be_nam_official_t9"
