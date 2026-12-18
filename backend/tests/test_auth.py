import pytest


def test_register_and_login_success(client):
    # Đăng ký
    res = client.post("/api/auth/register", json={
        "username": "auth_user_1",
        "password": "mypassword123",
        "name": "Bé Thử Nghiệm",
        "role": "student",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["user"]["username"] == "auth_user_1"

    # Đăng nhập
    login_res = client.post("/api/auth/login", json={
        "username": "auth_user_1",
        "password": "mypassword123",
    })
    assert login_res.status_code == 200
    assert "access_token" in login_res.json()


def test_rate_limiting_brute_force(client):
    # Đăng ký tài khoản
    client.post("/api/auth/register", json={
        "username": "brute_target",
        "password": "correct_pass",
        "name": "Nạn nhân brute force",
        "role": "student",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })

    # Nhập sai mật khẩu liên tiếp 5 lần
    for _ in range(5):
        res = client.post("/api/auth/login", json={
            "username": "brute_target",
            "password": "wrong_password",
        })
        assert res.status_code in (401, 429)

    # Lần thứ 6 phải bị chặn bởi mã lỗi 429
    res_blocked = client.post("/api/auth/login", json={
        "username": "brute_target",
        "password": "wrong_password",
    })
    assert res_blocked.status_code == 429
    detail_msg = res_blocked.json()["detail"].lower()
    assert "quá nhiều lần" in detail_msg or "quá nhanh" in detail_msg


def test_refresh_token_flow(client):
    reg = client.post("/api/auth/register", json={
        "username": "refresh_user",
        "password": "password123",
        "name": "Người dùng Refresh",
        "role": "student",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })
    refresh_tok = reg.json()["refresh_token"]

    res = client.post("/api/auth/refresh", json={"refresh_token": refresh_tok})
    assert res.status_code == 200
    assert "access_token" in res.json()
    assert res.json()["token_type"] == "bearer"


def test_reset_password_with_pin(client):
    client.post("/api/auth/register", json={
        "username": "forgot_user",
        "password": "old_password",
        "name": "Bé Quên Mật Khẩu",
        "role": "student",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })

    # Endpoint PIN tĩnh cũ đã bị vô hiệu hóa
    legacy = client.post("/api/auth/reset-password", json={
        "username": "forgot_user",
        "parent_pin": "1234",
        "new_password": "new_password123",
    })
    assert legacy.status_code == 410

    # Yêu cầu đặt lại mật khẩu (non-production trả dev_reset_token để kiểm thử)
    forgot = client.post("/api/auth/password/forgot", json={"identifier": "forgot_user"})
    assert forgot.status_code == 200
    token = forgot.json().get("dev_reset_token")
    assert token

    # Mã sai bị từ chối
    bad = client.post("/api/auth/password/reset", json={
        "token": "wrong-token",
        "new_password": "new_password123",
    })
    assert bad.status_code == 400

    # Mã đúng đặt lại mật khẩu thành công
    res_ok = client.post("/api/auth/password/reset", json={
        "token": token,
        "new_password": "new_password123",
    })
    assert res_ok.status_code == 200

    # Dùng lại mã cũ bị từ chối (single-use)
    reuse = client.post("/api/auth/password/reset", json={
        "token": token,
        "new_password": "another_password123",
    })
    assert reuse.status_code == 400

    # Đăng nhập với mật khẩu mới
    res_login = client.post("/api/auth/login", json={
        "username": "forgot_user",
        "password": "new_password123",
    })
    assert res_login.status_code == 200


def test_rbac_permissions(client, student_auth, teacher_auth, admin_auth):
    # Học sinh gọi endpoint của Admin -> 403 Forbidden
    res_student = client.get("/api/admin/review/queue", headers=student_auth["headers"])
    assert res_student.status_code == 403

    # Giáo viên không được duyệt / xem hàng đợi kiểm duyệt -> 403
    res_teacher = client.get("/api/admin/review/queue", headers=teacher_auth["headers"])
    assert res_teacher.status_code == 403

    res_teacher_decide = client.post(
        "/api/admin/review/decide",
        json={"gameId": "any", "action": "approve"},
        headers=teacher_auth["headers"],
    )
    assert res_teacher_decide.status_code == 403

    # Admin xem hàng đợi -> 200
    res_admin_queue = client.get("/api/admin/review/queue", headers=admin_auth["headers"])
    assert res_admin_queue.status_code == 200

    # Học sinh gọi reset custom games -> 403
    res_student_reset = client.post("/api/admin/games/reset", headers=student_auth["headers"])
    assert res_student_reset.status_code == 403

    # Admin gọi reset custom games -> 200
    res_admin_reset = client.post("/api/admin/games/reset", headers=admin_auth["headers"])
    assert res_admin_reset.status_code == 200
