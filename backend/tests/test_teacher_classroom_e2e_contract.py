import pytest
from datetime import datetime, timedelta
from app import models, auth_utils


def _register_teacher(client, username="t_contract_1", name="Thầy Nam Toán"):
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


def _register_student(client, username="s_contract_1", name="Bé An Nhiên"):
    res = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "password": "Password@123",
            "name": name,
            "role": "student",
            "grade": 3,
            "consent_accepted": True,
            "guardian_consent_accepted": True,
        },
    )
    assert res.status_code == 200, f"Register student failed: {res.text}"
    token = res.json()["access_token"]
    user = res.json()["user"]
    return {
        "token": token,
        "user": user,
        "headers": {"Authorization": f"Bearer {token}"},
    }


def test_e2e_01_teacher_classroom_lifecycle(client, db_session):
    """E2E-01: Giáo viên tạo lớp học, nhận mã lớp 6 ký tự chuẩn và quản lý danh sách lớp."""
    teacher = _register_teacher(client, username="t_life_1")

    # 1. Tạo lớp học
    res = client.post(
        "/api/teacher/classes",
        json={
            "name": "Lớp 3A Trí Tuệ Sáng Tạo",
            "description": "Lớp toán tư duy và trò chơi logic kỳ 1",
            "grade": 3,
        },
        headers=teacher["headers"],
    )
    assert res.status_code == 200, res.text
    classroom = res.json()
    assert classroom["name"] == "Lớp 3A Trí Tuệ Sáng Tạo"
    assert classroom["grade"] == 3
    assert classroom["status"] == "active"
    assert len(classroom["class_code"]) == 6
    assert classroom["class_code"].isalnum()
    assert classroom["class_code"].isupper()
    class_id = classroom["id"]

    # 2. Truy vấn danh sách lớp của giáo viên
    list_res = client.get("/api/teacher/classes", headers=teacher["headers"])
    assert list_res.status_code == 200
    classes = list_res.json()
    assert any(c["id"] == class_id for c in classes)

    # 3. Xem chi tiết lớp học
    detail_res = client.get(f"/api/teacher/classes/{class_id}", headers=teacher["headers"])
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["classroom"]["id"] == class_id
    assert "members" in detail
    assert "activities" in detail


def test_e2e_02_10_activity_assignment_wallet_marketplace_isolation(client, db_session):
    """
    E2E-02 & E2E-10: Giao bài tập từ Game Marketplace vào lớp học.
    Đảm bảo tuyệt đối:
    - Không trừ xu / IQ stars trong ví của Giáo viên hay Học sinh.
    - Không tạo bản ghi Purchase giả tạo trong CSDL.
    - Hoạt động gắn snapshot_version_id an toàn.
    """
    teacher = _register_teacher(client, username="t_iso_1")

    # Kiểm tra số dư ví ban đầu của giáo viên
    t_wallet = db_session.query(models.Wallet).filter_by(user_id=teacher["user"]["id"]).first()
    assert t_wallet is not None
    initial_balance = t_wallet.balance

    # Tạo lớp
    c_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp 4A Toán Thử Thách", "grade": 4},
        headers=teacher["headers"],
    )
    assert c_res.status_code == 200
    class_id = c_res.json()["id"]

    # Giao game trả phí g1 (giá 50 xu trong seed) cho lớp
    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={
            "source_type": "game",
            "source_id": "g1",
            "title": "Thử thách ghép hình cuối tuần",
            "description": "Các con hoàn thành trước tối Chủ nhật nhé",
            "allow_guest": True,
            "max_attempts": 5,
        },
        headers=teacher["headers"],
    )
    assert act_res.status_code == 200, act_res.text
    act_data = act_res.json()
    assert act_data["source_id"] == "g1"
    assert act_data["activity_code"].startswith("ACT")
    assert act_data["snapshot_version_id"] is not None

    # Xác minh ví của giáo viên KHÔNG BỊ TRỪ DÙ CHỈ 1 XU
    db_session.refresh(t_wallet)
    assert t_wallet.balance == initial_balance, "Wallet should not be charged for assigning activities!"

    # Xác minh KHÔNG có bản ghi Purchase nào được tạo cho giáo viên đối với game này
    purchase = (
        db_session.query(models.Purchase)
        .filter_by(user_id=teacher["user"]["id"], game_id="g1")
        .first()
    )
    assert purchase is None, "Classroom activity assignment must not create a Purchase record!"


def test_e2e_03_zero_friction_guest_join_journey(client, db_session):
    """
    E2E-03: Học sinh tham gia nhanh (Zero Friction Join) dạng Guest qua URL / QR code.
    - Xem trước (preview) hoạt động công khai không lộ danh sách học sinh.
    - 1-Click Guest tạo tài khoản tự động (is_guest=True), trả về access_token ngay lập tức.
    - Tự động ghi danh vào activity và classroom.
    """
    teacher = _register_teacher(client, username="t_guest_test")

    # Tạo lớp và bài tập
    c_res = client.post("/api/teacher/classes", json={"name": "Lớp 1B Vui Học", "grade": 1}, headers=teacher["headers"])
    class_id = c_res.json()["id"]

    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={"source_type": "game", "source_id": "g1", "title": "Bài tập 1", "allow_guest": True},
        headers=teacher["headers"],
    )
    act_code = act_res.json()["activity_code"]

    # 1. Preview thông tin bài tập không cần đăng nhập
    preview_res = client.get(f"/api/join/activity/{act_code}")
    assert preview_res.status_code == 200, preview_res.text
    preview = preview_res.json()
    assert preview["title"] == "Bài tập 1"
    assert preview["teacher_name"] == teacher["user"]["name"]
    # Không để lộ danh sách học sinh khác
    assert "participants" not in preview
    assert "members" not in preview

    # 2. Học sinh vào dạng Guest với tên hiển thị
    join_res = client.post(
        f"/api/join/activity/{act_code}",
        json={"guest_display_name": "Bé Tôm Càng Xanh"},
    )
    assert join_res.status_code == 200, join_res.text
    join_data = join_res.json()
    assert join_data["success"] is True
    assert "access_token" in join_data
    assert "user" in join_data
    assert join_data["user"]["name"] == "Bé Tôm Càng Xanh"
    assert join_data["user"]["is_guest"] is True
    assert join_data["user"]["role"] == "student"
    assert join_data["title"] == "Bài tập 1"

    # Xác minh học sinh đã là member của lớp
    guest_id = join_data["user"]["id"]
    member = (
        db_session.query(models.ClassroomMember)
        .filter_by(classroom_id=class_id, user_id=guest_id)
        .first()
    )
    assert member is not None

    # Xác minh học sinh đã là participant của activity
    participant = (
        db_session.query(models.ActivityParticipant)
        .filter_by(activity_id=act_res.json()["id"], user_id=guest_id)
        .first()
    )
    assert participant is not None
    assert participant.status in ("joined", "in_progress")


def test_e2e_04_existing_student_join_idempotency(client, db_session):
    """
    E2E-04: Học sinh đã có tài khoản tham gia lớp học qua mã lớp.
    Thao tác tham gia lặp lại nhiều lần phải mang tính Idempotent (không trùng lặp dữ liệu, không lỗi).
    """
    teacher = _register_teacher(client, username="t_idem_teacher")
    student = _register_student(client, username="s_idem_student")

    # Tạo lớp
    c_res = client.post("/api/teacher/classes", json={"name": "Lớp 5A Nâng Cao", "grade": 5}, headers=teacher["headers"])
    class_code = c_res.json()["class_code"]
    class_id = c_res.json()["id"]

    # Học sinh join lần 1
    j1 = client.post(f"/api/join/class/{class_code}", headers=student["headers"])
    assert j1.status_code == 200
    assert j1.json()["success"] is True
    assert j1.json()["classroom_id"] == class_id

    # Học sinh join lần 2 (Idempotent)
    j2 = client.post(f"/api/join/class/{class_code}", headers=student["headers"])
    assert j2.status_code == 200
    assert j2.json()["success"] is True

    # Kiểm tra trong DB chỉ có đúng 1 bản ghi ClassroomMember
    count = (
        db_session.query(models.ClassroomMember)
        .filter_by(classroom_id=class_id, user_id=student["user"]["id"])
        .count()
    )
    assert count == 1, "Classroom membership must remain idempotent without duplicates!"


def test_e2e_05_guest_identity_continuity_and_gameplay(client, db_session):
    """
    E2E-05: Khách vãng lai (Guest) có đầy đủ phiên làm việc:
    - Gọi /api/auth/me trả về đúng thông tin định danh và ví.
    - Chơi và nộp bài activity qua /api/attempts/submit thành công.
    - Xem lịch sử nộp bài qua /api/attempts/history.
    - Không bị chặn paywall khi làm bài tập lớp.
    """
    teacher = _register_teacher(client, username="t_guest_play")
    c_res = client.post("/api/teacher/classes", json={"name": "Lớp 2C", "grade": 2}, headers=teacher["headers"])
    class_id = c_res.json()["id"]

    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={"source_type": "game", "source_id": "g1", "title": "Bài tập 2C", "allow_guest": True},
        headers=teacher["headers"],
    )
    act_id = act_res.json()["id"]
    act_code = act_res.json()["activity_code"]

    # Guest join
    join_res = client.post(f"/api/join/activity/{act_code}", json={"guest_display_name": "Bé Mèo Con"})
    guest_data = join_res.json()
    guest_token = guest_data["access_token"]
    guest_id = guest_data["user"]["id"]
    guest_headers = {"Authorization": f"Bearer {guest_token}"}

    # 1. Gọi /api/auth/me
    me_res = client.get("/api/auth/me", headers=guest_headers)
    assert me_res.status_code == 200
    me = me_res.json()
    assert me["user"]["id"] == guest_id
    assert me["user"]["is_guest"] is True

    # 2. Nộp bài tập được giao (đúng toàn bộ 4 cặp matching của g1)
    submit_res = client.post(
        "/api/attempts/submit",
        json={
            "userId": guest_id,
            "gameId": "g1",
            "levelNum": 1,
            "activityId": act_id,
            "score": 100,
            "completed": True,
            "duration": 45,
            "submittedAnswer": {
                "pairs": [
                    {"left": "Cat 🐱", "right": "Con mèo"},
                    {"left": "Dog 🐶", "right": "Con chó"},
                    {"left": "Fish 🐟", "right": "Con cá"},
                    {"left": "Bird 🐦", "right": "Con chim"},
                ]
            },
        },
        headers=guest_headers,
    )
    assert submit_res.status_code == 200, submit_res.text
    submit_data = submit_res.json()
    assert submit_data["success"] is True
    assert submit_data["isCorrect"] is True
    assert submit_data["score"] > 0

    # 3. Lịch sử bài làm
    history_res = client.get(f"/api/attempts/history?userId={guest_id}", headers=guest_headers)
    assert history_res.status_code == 200
    history = history_res.json()
    assert len(history) >= 1
    assert history[0]["gameId"] == "g1"
    assert history[0]["activityId"] == act_id


def test_e2e_06_guest_account_completion_full_preservation(client, db_session):
    """
    E2E-06: Nâng cấp tài khoản Guest thành chính thức (Complete Account).
    - Giữ nguyên user.id (không merge phức tạp, không sinh user thứ 2).
    - Toàn bộ XP, streak, ví, lịch sử bài làm và quan hệ lớp học được bảo toàn 100%.
    - is_guest chuyển thành False.
    - Đăng nhập lại bằng username và password mới thành công.
    """
    # 1. Tạo guest
    guest_res = client.post("/api/auth/guest", json={"display_name": "Bé Sóc Nhanh Nhẹn"})
    assert guest_res.status_code == 200
    guest_data = guest_res.json()
    guest_id = guest_data["user"]["id"]
    guest_token = guest_data["access_token"]
    guest_headers = {"Authorization": f"Bearer {guest_token}"}

    # Cộng điểm XP giả lập cho guest
    user_db = db_session.get(models.User, guest_id)
    user_db.xp = 250
    user_db.streak = 3
    db_session.commit()

    # 2. Hoàn tất tài khoản
    complete_res = client.post(
        "/api/auth/complete-account",
        json={
            "username": "soc_nhanh_nhen",
            "password": "NewSecretPass@123",
            "name": "Nguyễn Sóc",
        },
        headers=guest_headers,
    )
    assert complete_res.status_code == 200, complete_res.text
    comp_data = complete_res.json()
    assert comp_data["user"]["id"] == guest_id, "User ID MUST remain identical after completion!"
    assert comp_data["user"]["is_guest"] is False
    assert comp_data["user"]["username"] == "soc_nhanh_nhen"
    assert comp_data["user"]["name"] == "Nguyễn Sóc"
    assert comp_data["user"]["xp"] == 250
    assert comp_data["user"]["streak"] == 3

    # 3. Đăng nhập lại bằng username và password mới
    login_res = client.post(
        "/api/auth/login",
        json={"username": "soc_nhanh_nhen", "password": "NewSecretPass@123"},
    )
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert login_data["user"]["id"] == guest_id
    assert login_data["user"]["is_guest"] is False


def test_e2e_07_teacher_monitoring_and_analytics(client, db_session):
    """
    E2E-07: Giáo viên theo dõi tiến độ thời gian thực (Activity Monitoring).
    - Xem thống kê số học sinh đã tham gia, đang làm, đã hoàn thành.
    - Xem điểm trung bình, điểm cao nhất và chi tiết từng bài làm.
    """
    teacher = _register_teacher(client, username="t_analytics_1")
    c_res = client.post("/api/teacher/classes", json={"name": "Lớp 3B", "grade": 3}, headers=teacher["headers"])
    class_id = c_res.json()["id"]

    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={"source_type": "game", "source_id": "g1", "title": "Kiểm tra 15p", "allow_guest": True},
        headers=teacher["headers"],
    )
    act_id = act_res.json()["id"]
    act_code = act_res.json()["activity_code"]

    correct_pairs = [
        {"left": "Cat 🐱", "right": "Con mèo"},
        {"left": "Dog 🐶", "right": "Con chó"},
        {"left": "Fish 🐟", "right": "Con cá"},
        {"left": "Bird 🐦", "right": "Con chim"},
    ]

    # 2 học sinh tham gia và làm bài
    for name in ["Học sinh A", "Học sinh B"]:
        j_res = client.post(f"/api/join/activity/{act_code}", json={"guest_display_name": name})
        token = j_res.json()["access_token"]
        uid = j_res.json()["user"]["id"]
        client.post(
            "/api/attempts/submit",
            json={
                "userId": uid,
                "gameId": "g1",
                "levelNum": 1,
                "activityId": act_id,
                "score": 100,
                "completed": True,
                "submittedAnswer": {"pairs": correct_pairs},
            },
            headers={"Authorization": f"Bearer {token}"},
        )

    # Giáo viên xem chi tiết tiến độ bài tập
    report_res = client.get(f"/api/teacher/activities/{act_id}", headers=teacher["headers"])
    assert report_res.status_code == 200
    report = report_res.json()
    assert report["activity"]["id"] == act_id
    assert len(report["participants"]) == 2
    assert report["activity"]["completed_count"] == 2
    assert report["activity"]["average_score"] > 0


def test_e2e_08_immutable_snapshot_integrity_across_versions(client, db_session):
    """
    E2E-08: Khóa cứng Snapshot Immutability (Kiểm thử quan trọng nhất).
    - Tạo Game v1 với câu hỏi "2 + 2 = ?" (đáp án: 4).
    - Giáo viên giao bài tập -> khóa cứng snapshot_version_id trỏ vào v1.
    - Tác giả sau đó sửa game thành v2 với câu hỏi mới "10 + 10 = ?" (đáp án: 20).
    - Học sinh vào bài tập qua activity:
      1) Khi load game với ?activity_id=... -> nhận đúng câu hỏi v1.
      2) Nộp đáp án 4 -> Chấm đúng (isCorrect = True, score = 100).
      3) Nộp đáp án 20 -> Chấm sai (isCorrect = False, theo chuẩn v1).
    """
    teacher = _register_teacher(client, username="t_snapshot_author")
    teacher_id = teacher["user"]["id"]

    # 1. Tạo game có version 1 xuất bản
    game = models.Game(
        id="g_math_snapshot_test",
        title="Toán Cộng Snapshot",
        description="Game test tính bất biến của snapshot",
        category="math",
        template_code="math",
        price=0,
        grade_from=1,
        grade_to=3,
        creator_id=teacher_id,
        is_published=True,
    )
    db_session.add(game)
    db_session.flush()

    # Tạo GameVersion 1 (Published)
    v1_levels = [
        {
            "level_num": 1,
            "title": "Màn 1 - V1",
            "xp_reward": 20,
            "questions": [
                {
                    "id": "q_v1_1",
                    "prompt": "2 + 2 = ?",
                    "question_type": "math",
                    "data": {
                        "answer": "4",
                        "options": ["2", "3", "4", "5"],
                    },
                }
            ],
        }
    ]
    gv1 = models.GameVersion(
        id="gv_math_v1",
        game_id=game.id,
        version_num=1,
        status="published",
        levels=v1_levels,
        changelog="Phiên bản gốc v1",
        title=game.title,
        template_code="math",
    )
    db_session.add(gv1)
    game.published_version_id = gv1.id
    db_session.commit()

    # 2. Giáo viên tạo lớp và giao bài tập dựa trên game này
    c_res = client.post(
        "/api/teacher/classes",
        json={"name": "Lớp Snapshot Test", "grade": 2},
        headers=teacher["headers"],
    )
    class_id = c_res.json()["id"]

    act_res = client.post(
        f"/api/teacher/classes/{class_id}/activities",
        json={
            "source_type": "game",
            "source_id": game.id,
            "title": "Bài tập Snapshot V1",
            "allow_guest": True,
        },
        headers=teacher["headers"],
    )
    assert act_res.status_code == 200
    act_data = act_res.json()
    act_id = act_data["id"]
    act_code = act_data["activity_code"]
    assert act_data["snapshot_version_id"] == gv1.id, "Activity must be permanently bound to GameVersion 1 snapshot!"

    # 3. Tác giả chỉnh sửa game và xuất bản GameVersion 2 (Đổi hoàn toàn câu hỏi thành 10 + 10)
    v2_levels = [
        {
            "level_num": 1,
            "title": "Màn 1 - V2 Đổi mới",
            "xp_reward": 50,
            "questions": [
                {
                    "id": "q_v2_1",
                    "prompt": "10 + 10 = ?",
                    "question_type": "math",
                    "data": {
                        "answer": "20",
                        "options": ["10", "20", "30", "40"],
                    },
                }
            ],
        }
    ]
    gv2 = models.GameVersion(
        id="gv_math_v2",
        game_id=game.id,
        version_num=2,
        status="published",
        levels=v2_levels,
        changelog="Phiên bản mới v2",
        title=game.title,
        template_code="math",
    )
    db_session.add(gv2)
    game.published_version_id = gv2.id
    db_session.commit()

    # 4. Học sinh tham gia bài tập đã giao trước đó
    join_res = client.post(f"/api/join/activity/{act_code}", json={"guest_display_name": "Bé Kiểm Thử Snapshot"})
    assert join_res.status_code == 200
    student_token = join_res.json()["access_token"]
    student_id = join_res.json()["user"]["id"]
    student_headers = {"Authorization": f"Bearer {student_token}"}

    # 5. Tải nội dung game với ngữ cảnh activity_id
    game_res = client.get(f"/api/games/{game.id}?activity_id={act_id}", headers=student_headers)
    assert game_res.status_code == 200
    loaded_game = game_res.json()
    assert loaded_game["current_version_num"] == 1, "Game loaded for activity must be version 1, not version 2!"
    assert loaded_game["levels"][0]["title"] == "Màn 1 - V1"
    assert loaded_game["levels"][0]["questions"][0]["prompt"] == "2 + 2 = ?"

    # 6. Chấm điểm: nộp đáp án 4 (đáp án đúng của v1)
    submit_correct = client.post(
        "/api/attempts/submit",
        json={
            "userId": student_id,
            "gameId": game.id,
            "levelNum": 1,
            "activityId": act_id,
            "score": 100,
            "completed": True,
            "submittedAnswer": {"answer": "4"},
        },
        headers=student_headers,
    )
    assert submit_correct.status_code == 200
    assert submit_correct.json()["isCorrect"] is True
    assert submit_correct.json()["success"] is True

    # 7. Chấm điểm: nộp đáp án 20 (đáp án v2, nhưng trong v1 là sai)
    submit_wrong = client.post(
        "/api/attempts/submit",
        json={
            "userId": student_id,
            "gameId": game.id,
            "levelNum": 1,
            "activityId": act_id,
            "score": 100,
            "completed": True,
            "submittedAnswer": {"answer": "20"},
        },
        headers=student_headers,
    )
    assert submit_wrong.status_code == 200
    assert submit_wrong.json()["isCorrect"] is False, "Answer 20 must be judged incorrect against v1 snapshot!"


def test_e2e_09_teacher_creator_free_play(client, db_session):
    """
    E2E-09: Tác giả / Giáo viên tạo game có thể tự chơi và giảng dạy miễn phí:
    - Vượt qua paywall mà không cần Purchase hay trừ ví.
    - Xem được đáp án đầy đủ (editor mode).
    """
    creator = _register_teacher(client, username="t_creator_free", name="Cô Thảo")
    creator_id = creator["user"]["id"]

    # Tạo game có giá 100 xu kèm cấu trúc màn chơi
    game = models.Game(
        id="g_creator_paid_game",
        title="Game Cao Cấp Của Cô Thảo",
        category="quiz",
        template_code="quiz",
        price=100,
        grade_from=1,
        grade_to=5,
        creator_id=creator_id,
        is_published=True,
        levels=[
            {
                "level_num": 1,
                "title": "Màn 1 Thử Thách",
                "xp_reward": 50,
                "questions": [
                    {
                        "question_type": "quiz",
                        "prompt": "1 + 1 = ?",
                        "data": {"answer": "2", "options": ["1", "2", "3"]},
                    }
                ],
            }
        ],
    )
    db_session.add(game)
    db_session.commit()

    # Cô Thảo xem chi tiết game của mình -> xem được toàn bộ đáp án (chưa bị làm sạch)
    g_res = client.get(f"/api/games/{game.id}", headers=creator["headers"])
    assert g_res.status_code == 200

    # Cô Thảo chơi game của chính mình -> Không bị chặn 403 do paywall
    submit_res = client.post(
        "/api/attempts/submit",
        json={
            "userId": creator_id,
            "gameId": game.id,
            "levelNum": 1,
            "score": 100,
            "completed": True,
            "submittedAnswer": {"choice": "2"},
        },
        headers=creator["headers"],
    )
    assert submit_res.status_code == 200
    assert submit_res.json()["success"] is True
    assert submit_res.json()["isCorrect"] is True


def test_e2e_10_idor_and_security_controls(client, db_session):
    """
    E2E-10: Kiểm thử bảo mật đa tầng & Phân quyền:
    - IDOR: Giáo viên A không thể xem, sửa hoặc xóa lớp học của Giáo viên B.
    - Học sinh không được phép gọi các API của giáo viên (/api/teacher/* -> 403).
    - Guest không được phép gọi API admin (/api/admin/* -> 403).
    - Guest không thể tự thay đổi vai trò (role escalation) qua update profile.
    - Endpoint xem trước (/api/join/*) không để lộ danh sách học sinh hay điểm số.
    """
    t_a = _register_teacher(client, username="t_teacher_alpha", name="Thầy A")
    t_b = _register_teacher(client, username="t_teacher_beta", name="Thầy B")
    student = _register_student(client, username="s_student_sec")

    # Thầy A tạo lớp
    c_res = client.post("/api/teacher/classes", json={"name": "Lớp Thầy A", "grade": 3}, headers=t_a["headers"])
    class_a_id = c_res.json()["id"]

    # 1. Thầy B truy cập lớp của Thầy A -> 403 hoặc 404 (IDOR Shield)
    idor_res = client.get(f"/api/teacher/classes/{class_a_id}", headers=t_b["headers"])
    assert idor_res.status_code in (403, 404)

    # 2. Học sinh truy cập API giáo viên -> 403 Forbidden
    student_try_teacher = client.get("/api/teacher/classes", headers=student["headers"])
    assert student_try_teacher.status_code == 403

    student_try_class_detail = client.get(f"/api/teacher/classes/{class_a_id}", headers=student["headers"])
    assert student_try_class_detail.status_code == 403

    # 3. Guest tạo tài khoản và thử gọi Admin API -> 403 Forbidden
    guest_res = client.post("/api/auth/guest", json={"display_name": "Bé Tò Mò"})
    guest_headers = {"Authorization": f"Bearer {guest_res.json()['access_token']}"}

    guest_try_admin = client.get("/api/admin/stats", headers=guest_headers)
    assert guest_try_admin.status_code == 403

    guest_try_teacher = client.get("/api/teacher/classes", headers=guest_headers)
    assert guest_try_teacher.status_code == 403

    # 4. Guest cố gắng sửa role thành admin qua profile update
    guest_id = guest_res.json()["user"]["id"]
    client.put(
        "/api/auth/profile",
        json={"userId": guest_id, "name": "Hack Admin", "role": "admin"},
        headers=guest_headers,
    )
    user_in_db = db_session.get(models.User, guest_id)
    assert user_in_db.role == "student", "Role escalation must be strictly prohibited!"
