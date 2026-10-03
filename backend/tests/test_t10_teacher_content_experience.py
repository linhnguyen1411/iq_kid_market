import pytest
from datetime import datetime, timedelta
from app import models, auth_utils

def test_t10_teacher_content_experience_flow(client, db_session):
    # 1. Tạo Teacher
    teacher_id = "u_t10_teacher_01"
    teacher = models.User(
        id=teacher_id,
        username="teacher_t10_01",
        password_hash=auth_utils.hash_password("Pass1234!"),
        name="Cô Hương T10",
        role="teacher",
        is_guest=False,
    )
    db_session.add(teacher)
    
    # 2. Tạo Game do chính Teacher làm Creator
    game_id = "g_t10_teacher_math"
    game = models.Game(
        id=game_id,
        title="Toán Vui Khám Phá T10",
        description="Luyện tính nhanh cho bé",
        template_code="math",
        creator_id=teacher_id,
        is_published=True,
        levels=[
            {
                "level_num": 1,
                "prompt": "15 + 25 bằng bao nhiêu?",
                "data": {"question_type": "math", "options": ["30", "40", "50"], "answer": "40"}
            }
        ]
    )
    db_session.add(game)

    # 3. Tạo Game của Creator khác (Chưa mua)
    other_game_id = "g_t10_other_game"
    other_game = models.Game(
        id=other_game_id,
        title="Game Chưa Mua",
        description="Không được phép giao khi chưa sở hữu",
        template_code="quiz",
        creator_id="u_someone_else",
        is_published=False,
        is_seed=False,
        levels=[]
    )
    db_session.add(other_game)
    
    # 4. Tạo Lớp học
    classroom_id = "c_t10_class_01"
    classroom = models.Classroom(
        id=classroom_id,
        teacher_id=teacher_id,
        name="Lớp 3A T10",
        class_code="T10CLS1",
        status="active",
    )
    db_session.add(classroom)
    db_session.commit()

    teacher_token = auth_utils.create_access_token({"sub": teacher_id, "role": "teacher"})
    headers = {"Authorization": f"Bearer {teacher_token}"}

    # TEST 1: Giao game không sở hữu/chưa mua -> Bị từ chối 403
    resp_unauth = client.post(
        f"/api/teacher/classes/{classroom_id}/activities",
        json={
            "source_type": "game",
            "source_id": other_game_id,
            "title": "Bài tập không hợp lệ",
        },
        headers=headers,
    )
    assert resp_unauth.status_code == 403
    assert "chưa sở hữu hoặc không có quyền" in resp_unauth.json()["detail"]

    # TEST 2: Giao game của chính mình -> Thành công, tạo immutable snapshot
    resp_success = client.post(
        f"/api/teacher/classes/{classroom_id}/activities",
        json={
            "source_type": "game",
            "source_id": game_id,
            "title": "Bài tập Toán Tuần 1",
            "allow_guest": True,
            "max_attempts": 3,
        },
        headers=headers,
    )
    assert resp_success.status_code == 200
    act_data = resp_success.json()
    assert act_data["title"] == "Bài tập Toán Tuần 1"
    assert act_data["snapshot_version_id"] is not None
    assert act_data["activity_code"] is not None
    activity_code = act_data["activity_code"]

    # TEST 3: Double-submit protection (Idempotency) trong vòng 5 giây
    resp_dup = client.post(
        f"/api/teacher/classes/{classroom_id}/activities",
        json={
            "source_type": "game",
            "source_id": game_id,
            "title": "Bài tập Toán Tuần 1",
            "allow_guest": True,
            "max_attempts": 3,
        },
        headers=headers,
    )
    assert resp_dup.status_code == 200
    # Cùng activity_code do bắt được duplicate idempotency
    assert resp_dup.json()["activity_code"] == activity_code
    assert resp_dup.json()["id"] == act_data["id"]

    # TEST 4: Học sinh (Guest) join activity nhận được dữ liệu snapshot sạch (đáp án đã sanitize)
    resp_join = client.post(
        f"/api/join/activity/{activity_code}",
        json={"guest_display_name": "Bé Bi T10"}
    )
    assert resp_join.status_code == 200
    join_data = resp_join.json()
    assert join_data["title"] == "Bài tập Toán Tuần 1"
    assert len(join_data["levels"]) == 1
    # Đáp án bí mật 'answer' đã được làm sạch, không lộ về client
    assert "answer" not in join_data["levels"][0]["data"]
    assert join_data["levels"][0]["data"]["options"] == ["30", "40", "50"]
