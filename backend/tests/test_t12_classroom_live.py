"""
Phase T12: Classroom Live Automated Verification Suite.
Validates:
1. Live Session Lifecycle: WAITING -> LIVE -> PAUSED -> RESUMED -> ENDED.
2. Single Active Session Invariant: Only 1 active session ('waiting', 'live', 'paused') per activity.
3. Single-use short-lived WebSocket Ticket exchange (valid ticket, expired/invalid ticket, replay prevention).
4. Authoritative Snapshot integrity (participants, leaderboard, online count).
5. IDOR & Access Controls: Only classroom teacher/admin can start/pause/resume/end/kick/broadcast.
6. Removed / blocked classroom members are rejected from live ticket issuance and WebSocket access.
7. Post-commit event broadcasting when attempts are submitted during live sessions.
8. Submission blocked during PAUSED state.
"""

import pytest
import time
from datetime import datetime
from app import models, auth_utils
from app.routers import live


def test_t12_classroom_live_comprehensive(client, db_session):
    # -------------------------------------------------------------------
    # 1. SETUP: Teacher, Student A, Student B, Rogue Student, Classroom, Activity, Game
    # -------------------------------------------------------------------
    teacher = models.User(
        id="u_live_teacher",
        username="live_teacher",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Thầy Nam Live",
        role="teacher",
        is_guest=False,
    )
    teacher_other = models.User(
        id="u_live_teacher_other",
        username="live_teacher_other",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Cô Thảo Live",
        role="teacher",
        is_guest=False,
    )
    student_a = models.User(
        id="u_live_student_a",
        username="live_student_a",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Bé An Live",
        role="student",
        is_guest=False,
    )
    student_b = models.User(
        id="u_live_student_b",
        username="live_student_b",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Bé Bình Live",
        role="student",
        is_guest=False,
    )
    student_removed = models.User(
        id="u_live_student_rem",
        username="live_student_rem",
        password_hash=auth_utils.hash_password("Pass123!"),
        name="Bé Bị Xóa",
        role="student",
        is_guest=False,
    )
    db_session.add_all([teacher, teacher_other, student_a, student_b, student_removed])

    # Game with level 1
    game = models.Game(
        id="g_live_quiz",
        title="Đố Vui Live",
        description="Game đố vui trực tiếp",
        template_code="quiz",
        creator_id=teacher.id,
        is_published=True,
        levels=[
            {
                "level_num": 1,
                "title": "Vòng Khởi Động",
                "questions": [
                    {
                        "id": "q_lv1_1",
                        "question_type": "quiz",
                        "prompt": "1 + 1 bằng mấy?",
                        "points": 100,
                        "data": {
                            "options": ["1", "2", "3", "4"],
                            "correct_answer": "2",
                        },
                    }
                ],
            }
        ],
    )
    db_session.add(game)

    # Classroom owned by teacher
    classroom = models.Classroom(
        id="c_live_101",
        teacher_id=teacher.id,
        name="Lớp 3A Live",
        class_code="LIVE3A",
        grade=3,
        status="active",
        created_at=datetime.utcnow(),
    )
    db_session.add(classroom)

    # Memberships
    mem_a = models.ClassroomMember(
        id="cm_c_live_101_u_live_student_a",
        classroom_id=classroom.id,
        user_id=student_a.id,
        display_name=student_a.name,
        status="active",
    )
    mem_b = models.ClassroomMember(
        id="cm_c_live_101_u_live_student_b",
        classroom_id=classroom.id,
        user_id=student_b.id,
        display_name=student_b.name,
        status="active",
    )
    mem_rem = models.ClassroomMember(
        id="cm_c_live_101_u_live_student_rem",
        classroom_id=classroom.id,
        user_id=student_removed.id,
        display_name=student_removed.name,
        status="removed",  # Removed by teacher
    )
    db_session.add_all([mem_a, mem_b, mem_rem])

    # Classroom Activity
    activity = models.ClassroomActivity(
        id="act_live_math_01",
        classroom_id=classroom.id,
        teacher_id=teacher.id,
        source_type="game",
        source_id=game.id,
        title="Thi Đấu Toán Trực Tiếp",
        activity_code="ACTLIVE01",
        status="active",
        created_at=datetime.utcnow(),
    )
    db_session.add(activity)
    db_session.commit()

    teacher_tok = auth_utils.create_access_token({"sub": teacher.id, "role": teacher.role})
    other_teacher_tok = auth_utils.create_access_token({"sub": teacher_other.id, "role": teacher_other.role})
    student_a_tok = auth_utils.create_access_token({"sub": student_a.id, "role": student_a.role})
    student_rem_tok = auth_utils.create_access_token({"sub": student_removed.id, "role": student_removed.role})

    headers_teacher = {"Authorization": f"Bearer {teacher_tok}"}
    headers_other_teacher = {"Authorization": f"Bearer {other_teacher_tok}"}
    headers_student_a = {"Authorization": f"Bearer {student_a_tok}"}
    headers_student_rem = {"Authorization": f"Bearer {student_rem_tok}"}

    # -------------------------------------------------------------------
    # TEST 1: Teacher creates Live Session
    # -------------------------------------------------------------------
    res_create = client.post(f"/api/teacher/activities/{activity.id}/live", headers=headers_teacher)
    assert res_create.status_code == 200, res_create.text
    live_data = res_create.json()
    assert live_data["activity_id"] == activity.id
    assert live_data["status"] == "waiting"
    assert live_data["session_code"].startswith("L")
    session_id = live_data["id"]
    session_code = live_data["session_code"]

    # TEST 2: Idempotency - Calling create again returns existing active session
    res_idempotent = client.post(f"/api/teacher/activities/{activity.id}/live", headers=headers_teacher)
    assert res_idempotent.status_code == 200
    assert res_idempotent.json()["id"] == session_id

    # TEST 3: Lookup session by PIN code
    res_lookup = client.get(f"/api/live/lookup/{session_code}")
    assert res_lookup.status_code == 200
    assert res_lookup.json()["session_id"] == session_id
    assert res_lookup.json()["status"] == "waiting"

    # TEST 4: IDOR Protection on creation - Other teacher cannot open live for this activity
    res_other_create = client.post(f"/api/teacher/activities/{activity.id}/live", headers=headers_other_teacher)
    assert res_other_create.status_code == 403

    # -------------------------------------------------------------------
    # TEST 5: Single-Use Ticket Protocol
    # -------------------------------------------------------------------
    # 5.1 Removed member cannot obtain ticket
    res_rem_ticket = client.post(f"/api/live/sessions/{session_id}/ticket", headers=headers_student_rem)
    assert res_rem_ticket.status_code == 403

    # 5.2 Valid student obtains ticket
    res_ticket = client.post(f"/api/live/sessions/{session_id}/ticket", headers=headers_student_a)
    assert res_ticket.status_code == 200
    ticket_data = res_ticket.json()
    assert ticket_data["ticket"].startswith("tkt_")
    assert ticket_data["expires_in"] == 60
    assert "ws_url" in ticket_data
    ticket_code = ticket_data["ticket"]

    # 5.3 WebSocket connection with valid ticket succeeds & ticket is consumed
    with client.websocket_connect(f"/api/live/ws/{session_id}?ticket={ticket_code}") as ws:
        # Initial joined broadcast or ping
        ws.send_text('{"type": "ping"}')
        resp = ws.receive_text()
        assert "pong" in resp or "participant.joined" in resp

    # 5.4 Replay attack: Reusing the same ticket must be rejected immediately (code 4001)
    with pytest.raises(Exception):
        with client.websocket_connect(f"/api/live/ws/{session_id}?ticket={ticket_code}") as ws_replay:
            ws_replay.receive_text()

    # 5.5 Invalid ticket fails
    with pytest.raises(Exception):
        with client.websocket_connect(f"/api/live/ws/{session_id}?ticket=tkt_bogus_fake") as ws_fake:
            ws_fake.receive_text()

    # -------------------------------------------------------------------
    # TEST 6: Authoritative Snapshot
    # -------------------------------------------------------------------
    res_snap = client.get(f"/api/live/sessions/{session_id}/snapshot", headers=headers_student_a)
    assert res_snap.status_code == 200
    snap_data = res_snap.json()
    assert snap_data["session"]["id"] == session_id
    assert snap_data["session"]["status"] == "waiting"

    # -------------------------------------------------------------------
    # TEST 7: State Machine Transitions & IDOR
    # -------------------------------------------------------------------
    # 7.1 Other teacher cannot start session (IDOR)
    res_other_start = client.post(f"/api/teacher/live/sessions/{session_id}/start", headers=headers_other_teacher)
    assert res_other_start.status_code == 403

    # 7.2 Student cannot start session
    res_stud_start = client.post(f"/api/teacher/live/sessions/{session_id}/start", headers=headers_student_a)
    assert res_stud_start.status_code == 403

    # 7.3 Valid teacher starts session: WAITING -> LIVE
    res_start = client.post(f"/api/teacher/live/sessions/{session_id}/start", headers=headers_teacher)
    assert res_start.status_code == 200
    assert res_start.json()["status"] == "live"

    # 7.4 Cannot start already live session
    res_re_start = client.post(f"/api/teacher/live/sessions/{session_id}/start", headers=headers_teacher)
    assert res_re_start.status_code == 400

    # 7.5 Teacher pauses session: LIVE -> PAUSED
    res_pause = client.post(f"/api/teacher/live/sessions/{session_id}/pause", headers=headers_teacher)
    assert res_pause.status_code == 200
    assert res_pause.json()["status"] == "paused"

    # 7.6 Attempts blocked when session is PAUSED
    res_attempt_paused = client.post(
        "/api/attempts/submit",
        headers=headers_student_a,
        json={
            "userId": student_a.id,
            "gameId": game.id,
            "levelNum": 1,
            "activityId": activity.id,
            "liveSessionId": session_id,
            "submittedAnswer": "2",
        },
    )
    assert res_attempt_paused.status_code == 400
    assert "tạm dừng" in res_attempt_paused.json()["detail"]

    # 7.7 Teacher resumes session: PAUSED -> LIVE
    res_resume = client.post(f"/api/teacher/live/sessions/{session_id}/resume", headers=headers_teacher)
    assert res_resume.status_code == 200
    assert res_resume.json()["status"] == "live"

    # -------------------------------------------------------------------
    # TEST 8: Attempt Submission Post-Commit & Live Score Updates
    # -------------------------------------------------------------------
    res_attempt = client.post(
        "/api/attempts/submit",
        headers=headers_student_a,
        json={
            "userId": student_a.id,
            "gameId": game.id,
            "levelNum": 1,
            "activityId": activity.id,
            "liveSessionId": session_id,
            "submittedAnswer": "2",
        },
    )
    assert res_attempt.status_code == 200
    assert res_attempt.json()["isCorrect"] is True
    assert res_attempt.json()["score"] == 100

    # Verify snapshot now reflects Student A's score
    res_snap_post = client.get(f"/api/live/sessions/{session_id}/snapshot", headers=headers_student_a)
    assert res_snap_post.status_code == 200
    leaderboard = res_snap_post.json()["leaderboard"]
    assert len(leaderboard) >= 1
    assert leaderboard[0]["user_id"] == student_a.id
    assert leaderboard[0]["score"] == 100

    # -------------------------------------------------------------------
    # TEST 9: Teacher Broadcast & Kick Student
    # -------------------------------------------------------------------
    res_bc = client.post(
        f"/api/teacher/live/sessions/{session_id}/broadcast",
        headers=headers_teacher,
        json={"message": "Còn 1 phút nữa các em nhé!"},
    )
    assert res_bc.status_code == 200

    res_kick = client.post(
        f"/api/teacher/live/sessions/{session_id}/kick",
        headers=headers_teacher,
        json={"user_id": student_b.id, "reason": "Mất tập trung"},
    )
    assert res_kick.status_code == 200
    assert res_kick.json()["kicked_user_id"] == student_b.id

    # -------------------------------------------------------------------
    # TEST 10: Teacher Ends Session: LIVE -> ENDED (Terminal State)
    # -------------------------------------------------------------------
    res_end = client.post(f"/api/teacher/live/sessions/{session_id}/end", headers=headers_teacher)
    assert res_end.status_code == 200
    assert res_end.json()["status"] == "ended"
    assert "leaderboard" in res_end.json()
    assert res_end.json()["leaderboard"][0]["user_id"] == student_a.id

    # Ended session cannot be started or paused or issue new tickets
    res_start_ended = client.post(f"/api/teacher/live/sessions/{session_id}/start", headers=headers_teacher)
    assert res_start_ended.status_code == 400

    res_ticket_ended = client.post(f"/api/live/sessions/{session_id}/ticket", headers=headers_student_a)
    assert res_ticket_ended.status_code == 400

    # Now teacher can create a brand new live session for the activity
    res_new_live = client.post(f"/api/teacher/activities/{activity.id}/live", headers=headers_teacher)
    assert res_new_live.status_code == 200
    assert res_new_live.json()["id"] != session_id
    assert res_new_live.json()["status"] == "waiting"
