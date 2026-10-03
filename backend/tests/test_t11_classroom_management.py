import pytest
from datetime import datetime, timedelta
from app import models, auth_utils


def test_t11_classroom_score_semantics_and_management(client, db_session):
    # ---------------------------------------------------------
    # Setup: Teacher 1, Teacher 2, Students (A, B, C), Game, Classroom
    # ---------------------------------------------------------
    teacher_1 = models.User(
        id="u_t11_teacher_1",
        username="teacher_t11_1",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Thầy Hoàng T11",
        role="teacher",
        is_guest=False,
    )
    teacher_2 = models.User(
        id="u_t11_teacher_2",
        username="teacher_t11_2",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Cô Mai T11",
        role="teacher",
        is_guest=False,
    )
    student_a = models.User(
        id="u_t11_student_a",
        username="student_t11_a",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Bé An T11",
        role="student",
        is_guest=False,
    )
    student_b = models.User(
        id="u_t11_student_b",
        username="student_t11_b",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Bé Bình T11",
        role="student",
        is_guest=False,
    )
    student_c = models.User(
        id="u_t11_student_c",
        username="student_t11_c",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Bé Chi T11",
        role="student",
        is_guest=False,
    )
    db_session.add_all([teacher_1, teacher_2, student_a, student_b, student_c])

    # Game with multiple question levels to test different scores
    game = models.Game(
        id="g_t11_math_game",
        title="Toán Thông Minh T11",
        description="Luyện tập toán",
        template_code="math",
        creator_id=teacher_1.id,
        is_published=True,
        levels=[
            {
                "level_num": 1,
                "points": 100,
                "questions": [
                    {
                        "question_type": "math",
                        "points": 100,
                        "data": {
                            "prompt": "10 + 20 = ?",
                            "options": ["30", "40", "50"],
                            "answer": "30",
                        },
                    }
                ],
            }
        ],
    )
    db_session.add(game)

    # Classroom
    classroom = models.Classroom(
        id="c_t11_class_1",
        teacher_id=teacher_1.id,
        name="Lớp 4A Toán IQ",
        class_code="T11CLS",
        status="active",
        grade=4,
    )
    db_session.add(classroom)

    # Activity
    activity = models.ClassroomActivity(
        id="act_t11_act_1",
        classroom_id=classroom.id,
        teacher_id=teacher_1.id,
        source_type="game",
        source_id=game.id,
        title="Bài Tập Tuần 1",
        activity_code="ACTT1101",
        status="active",
        allow_guest=True,
        max_attempts=0,
    )
    db_session.add(activity)

    # Add student A, B, C as members
    mem_a = models.ClassroomMember(
        id=f"cm_{classroom.id}_{student_a.id}",
        classroom_id=classroom.id,
        user_id=student_a.id,
        display_name=student_a.name,
        status="active",
        join_method="code",
    )
    mem_b = models.ClassroomMember(
        id=f"cm_{classroom.id}_{student_b.id}",
        classroom_id=classroom.id,
        user_id=student_b.id,
        display_name=student_b.name,
        status="active",
        join_method="code",
    )
    mem_c = models.ClassroomMember(
        id=f"cm_{classroom.id}_{student_c.id}",
        classroom_id=classroom.id,
        user_id=student_c.id,
        display_name=student_c.name,
        status="active",
        join_method="code",
    )
    db_session.add_all([mem_a, mem_b, mem_c])
    db_session.commit()

    t1_headers = {"Authorization": f"Bearer {auth_utils.create_access_token({'sub': teacher_1.id, 'username': teacher_1.username, 'role': teacher_1.role})}"}
    t2_headers = {"Authorization": f"Bearer {auth_utils.create_access_token({'sub': teacher_2.id, 'username': teacher_2.username, 'role': teacher_2.role})}"}
    sa_headers = {"Authorization": f"Bearer {auth_utils.create_access_token({'sub': student_a.id, 'username': student_a.username, 'role': student_a.role})}"}
    sb_headers = {"Authorization": f"Bearer {auth_utils.create_access_token({'sub': student_b.id, 'username': student_b.username, 'role': student_b.role})}"}

    # =========================================================================
    # 1. P0: SCORE SEMANTICS (Best Score vs Accumulative Sum)
    # =========================================================================
    # Student A joins activity
    res_join = client.post(f"/api/join/activity/{activity.activity_code}", headers=sa_headers)
    assert res_join.status_code == 200

    # Attempt 1: Correct answer (score = 100)
    res_att1 = client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "30",
            "activityId": activity.id,
            "duration": 10,
        },
        headers=sa_headers,
    )
    assert res_att1.status_code == 200
    assert res_att1.json()["isCorrect"] is True
    assert res_att1.json()["score"] == 100

    # Check participant score after attempt 1
    part_a = db_session.query(models.ActivityParticipant).filter_by(activity_id=activity.id, user_id=student_a.id).first()
    assert part_a is not None
    assert part_a.score == 100
    assert part_a.attempt_count == 1
    assert part_a.status == "completed"

    # Attempt 2: Incorrect answer (score = 0)
    res_att2 = client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "wrong",
            "activityId": activity.id,
            "duration": 5,
        },
        headers=sa_headers,
    )
    assert res_att2.status_code == 200
    assert res_att2.json()["isCorrect"] is False
    assert res_att2.json()["score"] == 0

    # P0 Assertion 1 & 2: Score must NOT accumulate to 100 + 0 or be reduced. Best score remains 100!
    db_session.refresh(part_a)
    assert part_a.score == 100  # NOT 100 + 0 and NOT 0
    assert part_a.attempt_count == 2
    assert part_a.status == "completed"

    # P0 Assertion 3 & 4: Check Attempt table preserves ALL historical attempts
    attempts_a = db_session.query(models.Attempt).filter_by(activity_id=activity.id, user_id=student_a.id).order_by(models.Attempt.created_at.asc()).all()
    assert len(attempts_a) == 2
    assert attempts_a[0].score == 100
    assert attempts_a[1].score == 0

    # Check teacher detail endpoint exposes best_score and latest_score
    res_act_detail = client.get(f"/api/teacher/activities/{activity.id}", headers=t1_headers)
    assert res_act_detail.status_code == 200
    p_data = next(p for p in res_act_detail.json()["participants"] if p["user_id"] == student_a.id)
    assert p_data["best_score"] == 100
    assert p_data["latest_score"] == 0  # Most recent attempt had score 0
    assert p_data["attempt_count"] == 2

    # Student B joins and submits attempt 1 (wrong -> score 0)
    client.post(f"/api/join/activity/{activity.activity_code}", headers=sb_headers)
    client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "wrong",
            "activityId": activity.id,
            "duration": 8,
        },
        headers=sb_headers,
    )
    part_b = db_session.query(models.ActivityParticipant).filter_by(activity_id=activity.id, user_id=student_b.id).first()
    assert part_b.status == "in_progress"
    assert part_b.score == 0

    # Student C has NOT joined or attempted this activity yet

    # =========================================================================
    # 2. P1: PROGRESS MATRIX
    # =========================================================================
    # Progress Matrix endpoint for Teacher 1
    res_matrix = client.get(f"/api/teacher/activities/{activity.id}/progress-matrix", headers=t1_headers)
    assert res_matrix.status_code == 200
    matrix = res_matrix.json()

    # Total students in class = 3 (A, B, C)
    assert matrix["total_students"] == 3
    assert matrix["completed_count"] == 1    # Student A
    assert matrix["in_progress_count"] == 1  # Student B
    assert matrix["not_started_count"] == 1  # Student C

    # Verify each student's progress item
    items_map = {item["user_id"]: item for item in matrix["items"]}
    assert items_map[student_a.id]["status"] == "COMPLETED"
    assert items_map[student_a.id]["best_score"] == 100
    assert items_map[student_a.id]["latest_score"] == 0
    assert items_map[student_a.id]["attempt_count"] == 2

    assert items_map[student_b.id]["status"] == "IN_PROGRESS"
    assert items_map[student_b.id]["best_score"] == 0
    assert items_map[student_b.id]["latest_score"] == 0
    assert items_map[student_b.id]["attempt_count"] == 1

    assert items_map[student_c.id]["status"] == "NOT_STARTED"
    assert items_map[student_c.id]["best_score"] is None
    assert items_map[student_c.id]["latest_score"] is None
    assert items_map[student_c.id]["attempt_count"] == 0

    # IDOR Check: Teacher 2 cannot view Progress Matrix of Teacher 1's activity
    res_t2_matrix = client.get(f"/api/teacher/activities/{activity.id}/progress-matrix", headers=t2_headers)
    assert res_t2_matrix.status_code == 403

    # =========================================================================
    # 3. P0: MEMBER REMOVAL & ACCESS BLOCKING
    # =========================================================================
    # Non-teacher (Student A) cannot remove members
    res_stu_del = client.delete(f"/api/teacher/classes/{classroom.id}/members/{student_b.id}", headers=sa_headers)
    assert res_stu_del.status_code == 403

    # Teacher 2 (IDOR) cannot delete member from Teacher 1's class
    res_idor_del = client.delete(f"/api/teacher/classes/{classroom.id}/members/{student_b.id}", headers=t2_headers)
    assert res_idor_del.status_code == 403

    # Teacher 1 removes Student B
    res_del = client.delete(f"/api/teacher/classes/{classroom.id}/members/{student_b.id}", headers=t1_headers)
    assert res_del.status_code == 200
    assert res_del.json()["success"] is True

    # Check soft removal: status == 'removed', but User and Attempt records are preserved
    db_session.expire_all()
    mem_b_refreshed = db_session.query(models.ClassroomMember).filter_by(classroom_id=classroom.id, user_id=student_b.id).first()
    assert mem_b_refreshed.status == "removed"
    assert db_session.get(models.User, student_b.id) is not None

    # Removed student B cannot view classroom in active list
    res_stu_classes = client.get("/api/student/classrooms", headers=sb_headers)
    assert res_stu_classes.status_code == 200
    assert all(c["classroom_id"] != classroom.id for c in res_stu_classes.json())

    # Removed student B cannot submit new attempts for the activity
    res_att_removed = client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "30",
            "activityId": activity.id,
            "duration": 5,
        },
        headers=sb_headers,
    )
    assert res_att_removed.status_code == 403

    # Removed student B cannot rejoin the class using class code
    res_rejoin_class = client.post(f"/api/join/class/{classroom.class_code}", headers=sb_headers)
    assert res_rejoin_class.status_code == 403

    # Removed student B cannot rejoin via activity code
    res_rejoin_act = client.post(f"/api/join/activity/{activity.activity_code}", headers=sb_headers)
    assert res_rejoin_act.status_code == 403

    # Student B's past attempts and participant data are still preserved in teacher analytics
    res_act_after_del = client.get(f"/api/teacher/activities/{activity.id}", headers=t1_headers)
    assert res_act_after_del.status_code == 200
    b_in_analytics = next((p for p in res_act_after_del.json()["participants"] if p["user_id"] == student_b.id), None)
    assert b_in_analytics is not None
    assert b_in_analytics["attempt_count"] == 1

    # =========================================================================
    # 4. P1: ACTIVITY LIFECYCLE (Close -> Archive -> Reopen)
    # =========================================================================
    # Close activity
    res_close = client.post(f"/api/teacher/activities/{activity.id}/close", headers=t1_headers)
    assert res_close.status_code == 200

    # Student A cannot submit when activity is closed
    res_att_closed = client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "30",
            "activityId": activity.id,
            "duration": 5,
        },
        headers=sa_headers,
    )
    assert res_att_closed.status_code == 400

    # Archive activity
    res_archive = client.post(f"/api/teacher/activities/{activity.id}/archive", headers=t1_headers)
    assert res_archive.status_code == 200
    assert res_archive.json()["status"] == "archived"

    # Archived activity is read-only accessible to teacher
    res_act_archived = client.get(f"/api/teacher/activities/{activity.id}", headers=t1_headers)
    assert res_act_archived.status_code == 200
    assert res_act_archived.json()["activity"]["status"] == "archived"

    # Student cannot submit to archived activity
    res_att_archived = client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "30",
            "activityId": activity.id,
            "duration": 5,
        },
        headers=sa_headers,
    )
    assert res_att_archived.status_code == 400

    # Reopen activity
    res_reopen = client.post(f"/api/teacher/activities/{activity.id}/reopen", headers=t1_headers)
    assert res_reopen.status_code == 200
    assert res_reopen.json()["status"] == "active"

    # Student A can submit again once reopened
    res_att_reopened = client.post(
        "/api/attempts/submit",
        json={
            "gameId": game.id,
            "levelNum": 1,
            "submittedAnswer": "30",
            "activityId": activity.id,
            "duration": 5,
        },
        headers=sa_headers,
    )
    assert res_att_reopened.status_code == 200

    # =========================================================================
    # 5. P2: REGENERATE CLASS CODE
    # =========================================================================
    old_code = classroom.class_code
    res_regen = client.post(f"/api/teacher/classes/{classroom.id}/regenerate-code", headers=t1_headers)
    assert res_regen.status_code == 200
    new_code = res_regen.json()["class_code"]
    assert new_code != old_code
    assert len(new_code) == 6

    # Old code is invalidated
    res_old_preview = client.get(f"/api/join/class/{old_code}")
    assert res_old_preview.status_code == 404

    # New code works for previews
    res_new_preview = client.get(f"/api/join/class/{new_code}")
    assert res_new_preview.status_code == 200

    # Existing active members are retained
    res_class_detail = client.get(f"/api/teacher/classes/{classroom.id}", headers=t1_headers)
    assert res_class_detail.status_code == 200
    assert res_class_detail.json()["classroom"]["member_count"] == 2  # A and C active

    # =========================================================================
    # 6. P2: MEMBER DISPLAY NAME UPDATE
    # =========================================================================
    # Teacher 2 (IDOR) cannot change Student A's display name
    res_idor_rename = client.patch(
        f"/api/teacher/classes/{classroom.id}/members/{student_a.id}",
        json={"display_name": "Tên Giả Mạo"},
        headers=t2_headers,
    )
    assert res_idor_rename.status_code == 403

    # Teacher 1 updates Student A's display name
    res_rename = client.patch(
        f"/api/teacher/classes/{classroom.id}/members/{student_a.id}",
        json={"display_name": "Bé An (Nhóm 1)"},
        headers=t1_headers,
    )
    assert res_rename.status_code == 200
    assert res_rename.json()["display_name"] == "Bé An (Nhóm 1)"

    # Verify User.name globally is NOT changed
    db_session.expire_all()
    user_a = db_session.get(models.User, student_a.id)
    assert user_a.name == "Bé An T11"  # Global user name intact

    # Verify ClassroomMember.display_name in class view is updated
    res_class_check = client.get(f"/api/teacher/classes/{classroom.id}", headers=t1_headers)
    m_check = next(m for m in res_class_check.json()["members"] if m["user_id"] == student_a.id)
    assert m_check["display_name"] == "Bé An (Nhóm 1)"
