"""HỒI QUY P0: Luồng khách chơi không cần tài khoản, phản hồi khi trả lời sai,
tài khoản Phụ huynh + quyền riêng tư trẻ em, và giai đoạn học miễn phí (payments off)."""

import pytest
from app import models, config


PAIRS_L1 = [
    {"left": "Cat 🐱", "right": "Con mèo"},
    {"left": "Dog 🐶", "right": "Con chó"},
    {"left": "Fish 🐟", "right": "Con cá"},
    {"left": "Bird 🐦", "right": "Con chim"},
]
PAIRS_WRONG = [
    {"left": "Cat 🐱", "right": "Con chó"},
    {"left": "Dog 🐶", "right": "Con mèo"},
    {"left": "Fish 🐟", "right": "Con chim"},
    {"left": "Bird 🐦", "right": "Con cá"},
]


# ---------------------------------------------------------------------------
# P0.1: Khách chơi không cần tài khoản
# ---------------------------------------------------------------------------
def test_guest_can_complete_play_wrong_retry_and_replay_without_account(client, db_session):
    assert config.PAYMENTS_ENABLED is False
    attempts_before = db_session.query(models.Attempt).count()

    # Trả lời sai: được phản hồi + gợi ý + cho thử lại, không phải dead-end
    wrong = client.post("/api/attempts/submit", json={
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_WRONG},
    })
    assert wrong.status_code == 200
    wdata = wrong.json()
    assert wdata["isCorrect"] is False
    assert wdata["retryAllowed"] is True
    assert wdata["feedback"]
    assert wdata["hint"]
    assert wdata["guest"] is True
    assert wdata["requiresAccount"] is True
    assert wdata["xpAwarded"] == 0

    # Thử lại đúng: thấy chúc mừng/điểm, không bị chặn đăng nhập, không lưu DB
    right = client.post("/api/attempts/submit", json={
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_L1},
    })
    assert right.status_code == 200
    rdata = right.json()
    assert rdata["isCorrect"] is True
    assert rdata["success"] is True
    assert rdata["score"] > 0
    assert rdata["message"]
    assert rdata["guest"] is True
    assert rdata["requiresAccount"] is True
    assert rdata["xpAwarded"] == 0
    assert rdata["levelCompleted"] is True
    assert rdata["levelScore"] > 0

    # Chơi lại màn khác không cần tài khoản (kể cả màn 6 vì đang giai đoạn miễn phí)
    replay = client.post("/api/attempts/submit", json={
        "gameId": "g1",
        "levelNum": 6,
        "submittedAnswer": {"pairs": PAIRS_WRONG},
    })
    assert replay.status_code == 200
    assert db_session.query(models.Attempt).count() == attempts_before


def test_logged_in_wrong_answer_returns_hint_and_retry(client, student_auth, db_session):
    headers = student_auth["headers"]
    uid = student_auth["user_id"]

    wrong = client.post("/api/attempts/submit", json={
        "userId": uid,
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_WRONG},
    }, headers=headers)
    assert wrong.status_code == 200
    data = wrong.json()
    assert data["isCorrect"] is False
    assert data["retryAllowed"] is True
    assert data["feedback"] and data["hint"]
    assert data["xpAwarded"] == 0
    assert data["guest"] is False
    # Không được ghi nhận hoàn thành màn
    assert db_session.query(models.Attempt).filter_by(user_id=uid, completed=True).count() == 0

    # Thử lại đúng ngay trên cùng màn
    user_before = db_session.get(models.User, uid)
    xp_before = user_before.xp or 0
    retry = client.post("/api/attempts/submit", json={
        "userId": uid,
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_L1},
    }, headers=headers)
    assert retry.status_code == 200
    retry_data = retry.json()
    assert retry_data["isCorrect"] is True
    assert retry_data["retryAllowed"] is False
    assert retry_data["xpAwarded"] == 30  # 50% XP cấu hình của màn g1 (60) do sai trước đó
    db_session.refresh(user_before)
    assert (user_before.xp or 0) == xp_before + 30


# ---------------------------------------------------------------------------
# P0.3: Tài khoản Phụ huynh, hồ sơ con tối giản, đồng thuận, quên mật khẩu
# ---------------------------------------------------------------------------
def _register_parent(client, email="phuhuynh.qa@example.test", password="ParentPass123",
                     child_nickname="Mèo Con", username=None):
    payload = {
        "role": "parent",
        "password": password,
        "name": "Phụ Huynh QA",
        "email": email,
        "consent_accepted": True,
    }
    if username:
        payload["username"] = username
    if child_nickname:
        payload["child_nickname"] = child_nickname
        payload["child_grade"] = 2
    return client.post("/api/auth/register", json=payload)


def test_parent_registration_requires_consent_and_email(client):
    # Thiếu đồng thuận
    res_no_consent = client.post("/api/auth/register", json={
        "role": "parent",
        "password": "ParentPass123",
        "name": "PH Thiếu Đồng Thuận",
        "email": "noconsent@example.test",
        "consent_accepted": False,
    })
    assert res_no_consent.status_code == 400

    # Thiếu email hợp lệ
    res_bad_email = client.post("/api/auth/register", json={
        "role": "parent",
        "password": "ParentPass123",
        "name": "PH Sai Email",
        "email": "khong-phai-email",
        "consent_accepted": True,
    })
    assert res_bad_email.status_code == 400

    # Hợp lệ: tạo tài khoản phụ huynh + hồ sơ con tối giản (biệt danh), không có ví xu âm
    res_ok = _register_parent(client, username="ph_qa_1", child_nickname="Mèo Con")
    assert res_ok.status_code == 200
    data = res_ok.json()
    assert data["user"]["role"] == "parent"
    assert data["features"]["paymentsEnabled"] is False
    assert data["wallet"]["balance"] == 0
    assert len(data.get("children", [])) == 1
    child = data["children"][0]
    assert child["nickname"] == "Mèo Con"
    assert child["grade"] == 2
    assert child["leaderboard_opt_in"] is False
    assert child["leaderboard_nickname"] is None

    # Không tự nâng quyền admin qua đăng ký công khai
    res_admin = client.post("/api/auth/register", json={
        "username": "hacker_qa_admin",
        "password": "password123",
        "name": "Hacker QA",
        "role": "admin",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })
    assert res_admin.status_code == 200
    assert res_admin.json()["user"]["role"] == "student"


def test_parent_login_by_email_child_crud_enter_and_delete(client, db_session):
    reg = _register_parent(client, email="ph.login.qa@example.test", username=None, child_nickname=None)
    assert reg.status_code == 200
    parent_id = reg.json()["user"]["id"]
    parent_username = reg.json()["user"]["username"]

    # Đăng nhập bằng email
    login = client.post("/api/auth/login", json={
        "username": "ph.login.qa@example.test",
        "password": "ParentPass123",
    })
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Thêm con
    created = client.post("/api/parent/children", json={"nickname": "Gấu Nhỏ", "grade": 3}, headers=headers)
    assert created.status_code == 200
    child = created.json()
    assert child["nickname"] == "Gấu Nhỏ"
    assert child["parent_id"] == parent_id

    # Học sinh thường không được dùng API phụ huynh
    stu = client.post("/api/auth/register", json={
        "username": "not_parent_qa", "password": "password123", "name": "HS", "role": "student", "consent_accepted": True, "guardian_consent_accepted": True,
    }).json()
    forbidden = client.get("/api/parent/children", headers={"Authorization": f"Bearer {stu['access_token']}"})
    assert forbidden.status_code == 403

    # Phụ huynh khác không được đụng hồ sơ con
    other = _register_parent(client, email="ph.other.qa@example.test", username="ph_other_qa", child_nickname=None).json()
    other_headers = {"Authorization": f"Bearer {other['access_token']}"}
    assert client.patch(f"/api/parent/children/{child['id']}", json={"nickname": "Hack"}, headers=other_headers).status_code == 404
    assert client.delete(f"/api/parent/children/{child['id']}", headers=other_headers).status_code == 404

    # Cập nhật biệt danh / khối lớp
    patched = client.patch(f"/api/parent/children/{child['id']}", json={"nickname": "Gấu Lớn", "grade": 4}, headers=headers)
    assert patched.status_code == 200
    assert patched.json()["nickname"] == "Gấu Lớn"
    assert patched.json()["grade"] == 4

    # Vào hồ sơ con để chơi và lưu tiến trình
    entered = client.post(f"/api/parent/children/{child['id']}/enter", headers=headers)
    assert entered.status_code == 200
    entered_data = entered.json()
    assert entered_data["user"]["id"] == child["id"]
    child_headers = {"Authorization": f"Bearer {entered_data['access_token']}"}
    submit = client.post("/api/attempts/submit", json={
        "userId": child["id"],
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_L1},
    }, headers=child_headers)
    assert submit.status_code == 200
    assert submit.json()["isCorrect"] is True
    assert submit.json()["xpAwarded"] == 60  # XP cấu hình màn 1 của g1
    assert submit.json()["requiresAccount"] is False

    # Xóa hồ sơ con: xóa luôn dữ liệu học tập của con
    deleted = client.delete(f"/api/parent/children/{child['id']}", headers=headers)
    assert deleted.status_code == 200
    assert db_session.get(models.User, child["id"]) is None
    assert db_session.query(models.Attempt).filter_by(user_id=child["id"]).count() == 0
    assert db_session.get(models.User, parent_id) is not None
    assert parent_username


def test_parent_leaderboard_opt_in_nickname_hide_and_account_delete(client, db_session):
    reg = _register_parent(client, email="ph.leader.qa@example.test", username="ph_leader_qa", child_nickname="Sóc Nhỏ")
    assert reg.status_code == 200
    parent_id = reg.json()["user"]["id"]
    parent_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    child = reg.json()["children"][0]
    child_id = child["id"]

    # Con chơi 1 màn để có dữ liệu xếp hạng
    entered = client.post(f"/api/parent/children/{child_id}/enter", headers=parent_headers).json()
    child_headers = {"Authorization": f"Bearer {entered['access_token']}"}
    client.post("/api/attempts/submit", json={
        "userId": child_id,
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_L1},
    }, headers=child_headers)

    # Mặc định: không xuất hiện công khai
    assert client.get("/api/scores/leaderboard").json() == []
    assert client.get("/api/scores/leaderboard?gameId=g1").json() == []

    # Bật opt-in phải có biệt danh hợp lệ
    bad_nick = client.patch(f"/api/parent/children/{child_id}", json={"leaderboard_opt_in": True, "leaderboard_nickname": "A"}, headers=parent_headers)
    assert bad_nick.status_code == 400

    opt_in = client.patch(f"/api/parent/children/{child_id}", json={"leaderboard_opt_in": True, "leaderboard_nickname": "Sóc Vui Vẻ"}, headers=parent_headers)
    assert opt_in.status_code == 200
    assert opt_in.json()["leaderboard_nickname"] == "Sóc Vui Vẻ"

    # Công khai chỉ hiện biệt danh, không lộ tên thật/khối lớp/user id gốc
    board = client.get("/api/scores/leaderboard").json()
    assert len(board) == 1
    assert board[0]["name"] == "Sóc Vui Vẻ"
    assert board[0]["username"] == "Sóc Vui Vẻ"
    assert board[0]["grade"] is None
    assert board[0]["userId"] != child_id
    game_board = client.get("/api/scores/leaderboard?gameId=g1").json()
    assert len(game_board) == 1

    # Tắt opt-in: ẩn ngay lập tức và xóa biệt danh công khai
    opt_out = client.patch(f"/api/parent/children/{child_id}", json={"leaderboard_opt_in": False}, headers=parent_headers)
    assert opt_out.status_code == 200
    assert opt_out.json()["leaderboard_opt_in"] is False
    assert opt_out.json()["leaderboard_nickname"] is None
    assert client.get("/api/scores/leaderboard").json() == []
    assert client.get("/api/scores/leaderboard?gameId=g1").json() == []

    # Xóa tài khoản phụ huynh: cần đúng mật khẩu, xóa sạch phụ huynh + con + dữ liệu
    wrong_pw = client.request("DELETE", "/api/auth/account", json={"password": "sai-mat-khau"}, headers=parent_headers)
    assert wrong_pw.status_code == 400
    ok_del = client.request("DELETE", "/api/auth/account", json={"password": "ParentPass123"}, headers=parent_headers)
    assert ok_del.status_code == 200
    assert db_session.get(models.User, parent_id) is None
    assert db_session.get(models.User, child_id) is None
    assert db_session.query(models.Attempt).filter_by(user_id=child_id).count() == 0
    assert db_session.query(models.Wallet).filter_by(user_id=child_id).first() is None


def test_forgot_password_generic_and_single_use_token(client):
    client.post("/api/auth/register", json={
        "username": "forgot_qa_user",
        "password": "oldpass123",
        "name": "Quên Mật Khẩu QA",
        "role": "student",
        "email": "forgot.qa@example.test",
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })

    # Không tồn tại -> vẫn 200 trung tính, không lộ token
    unknown = client.post("/api/auth/password/forgot", json={"identifier": "khong_ton_tai_qa"})
    assert unknown.status_code == 200
    assert "dev_reset_token" not in unknown.json()

    # Tồn tại -> tạo mã một lần (môi trường test/dev trả kèm để kiểm thử)
    forgot = client.post("/api/auth/password/forgot", json={"identifier": "forgot.qa@example.test"})
    assert forgot.status_code == 200
    token = forgot.json()["dev_reset_token"]

    # Đặt lại thành công
    reset = client.post("/api/auth/password/reset", json={"token": token, "new_password": "newpass456"})
    assert reset.status_code == 200

    # Mã dùng một lần: không thể tái sử dụng
    reuse = client.post("/api/auth/password/reset", json={"token": token, "new_password": "newpass789"})
    assert reuse.status_code == 400

    # Đăng nhập bằng mật khẩu mới
    login = client.post("/api/auth/login", json={"username": "forgot_qa_user", "password": "newpass456"})
    assert login.status_code == 200


# ---------------------------------------------------------------------------
# P0.5: Giai đoạn học miễn phí — tắt ví/xu/nạp/mua bằng xu ở cả UI lẫn backend
# ---------------------------------------------------------------------------
def test_payments_off_backend_enforces_no_wallet_topup_purchase_and_free_levels(
    client, student_auth, teacher_auth, admin_auth, db_session
):
    assert config.PAYMENTS_ENABLED is False
    uid = student_auth["user_id"]
    headers = student_auth["headers"]
    wallet = db_session.get(models.Wallet, uid)
    balance_before = wallet.balance

    # 1. Không tạo được yêu cầu nạp tiền / tự xác nhận / tự cộng số dư
    intent = client.post("/api/wallet/create-topup-intent", json={"userId": uid, "amount": 50000}, headers=headers)
    assert intent.status_code == 403

    confirm = client.post("/api/wallet/confirm-topup", json={
        "userId": uid, "tx_id": "tx_fake_qa", "amount": 50000,
    }, headers=headers)
    assert confirm.status_code == 403

    # Học sinh (và cả admin khi tính năng tắt) không thể nạp trực tiếp
    assert client.post("/api/wallet/topup", json={"userId": uid, "amount": 50000}, headers=headers).status_code == 403
    assert client.post("/api/wallet/topup", json={"userId": uid, "amount": 50000}, headers=admin_auth["headers"]).status_code == 403

    # 2. Không thể mua game/khóa học bằng xu
    game_buy = client.post("/api/games/purchase", json={"gameId": "g2", "userId": uid}, headers=headers)
    assert game_buy.status_code == 403
    scratch_buy = client.post("/api/scratch/courses/sc4/purchase", headers=headers)
    assert scratch_buy.status_code == 403
    earnings = client.get("/api/wallet/creator-earnings", headers=teacher_auth["headers"])
    assert earnings.status_code == 403

    # 3. Ví không đổi, không có giao dịch mới, không có lượt mua mới
    db_session.expire_all()
    wallet_after = db_session.get(models.Wallet, uid)
    assert wallet_after.balance == balance_before
    assert db_session.query(models.WalletTransaction).filter_by(wallet_user_id=uid).count() == 0
    assert db_session.query(models.Purchase).filter_by(user_id=uid).count() == 0

    # 4. Mọi màn đều miễn phí (không bị chặn màn 6+)
    submit_l6 = client.post("/api/attempts/submit", json={
        "userId": uid,
        "gameId": "g1",
        "levelNum": 6,
        "submittedAnswer": {"pairs": PAIRS_WRONG},
    }, headers=headers)
    assert submit_l6.status_code == 200
    assert submit_l6.json()["isCorrect"] is False
    assert submit_l6.json()["retryAllowed"] is True


def test_free_phase_true_game_metadata_level_count_and_xp(client, db_session):
    res = client.get("/api/games/g2")
    assert res.status_code == 200
    data = res.json()
    game = db_session.get(models.Game, "g2")
    assert data["level_count"] == len(game.levels) == 30
    assert data["total_xp"] == 2400  # tổng xp_reward đã cấu hình của 30 màn g2
    assert data["all_levels_free"] is True
    assert data["plays_count"] == db_session.query(models.Attempt).filter_by(game_id="g2").count()
    assert data["rating_avg"] == 0

    # Danh sách game cũng có thông tin thật, không số liệu demo
    listing = client.get("/api/games")
    assert listing.status_code == 200
    by_id = {item["id"]: item for item in listing.json()}
    for item in listing.json():
        expected_plays = db_session.query(models.Attempt).filter_by(game_id=item["id"]).count()
        assert item["plays_count"] == expected_plays
        assert item["rating_avg"] == 0
        assert isinstance(item["level_count"], int)
        assert item["all_levels_free"] is True
    assert by_id["g2"]["level_count"] == 30
    assert by_id["g2"]["total_xp"] == 2400

    # Danh mục trả về số game thật đang xuất bản
    cats = client.get("/api/categories").json()
    counts = {c["code"]: c["game_count"] for c in cats}
    assert counts["iq"] == 3
    assert counts["math"] == 1
    assert counts["scratch"] == 1
    assert counts["vietnamese"] == 0
    assert counts["english"] == 0


def test_search_handles_vietnamese_accents_and_stem(client):
    # Không dấu vẫn tìm thấy tiêu đề/mô tả có dấu
    res = client.get("/api/games?search=toan")
    assert res.status_code == 200
    ids = {g["id"] for g in res.json()}
    assert "g2" in ids

    res_ghe = client.get("/api/games?search=ghep cap")
    assert res_ghe.status_code == 200
    assert any(g["id"] == "g1" for g in res_ghe.json())

    # Có dấu vẫn tìm đúng
    res_accent = client.get("/api/games?search=Ghép Cặp")
    assert res_accent.status_code == 200
    assert [g["id"] for g in res_accent.json()] == ["g1"]

    # Tìm chuỗi không khớp -> rỗng
    assert client.get("/api/games?search=zzz_khong_khop_zzz").json() == []


def test_guest_account_still_persists_progress_for_classroom(client, db_session):
    """Tài khoản khách có token (/auth/guest) vẫn lưu tiến trình để giáo viên theo dõi lớp."""
    guest = client.post("/api/auth/guest", json={"display_name": "Khách Lớp Học"})
    assert guest.status_code == 200
    gdata = guest.json()
    assert gdata["user"]["id"]
    headers = {"Authorization": f"Bearer {gdata['access_token']}"}
    res = client.post("/api/attempts/submit", json={
        "userId": gdata["user"]["id"],
        "gameId": "g1",
        "levelNum": 1,
        "submittedAnswer": {"pairs": PAIRS_L1},
    }, headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["isCorrect"] is True
    assert data["requiresAccount"] is True
    assert db_session.query(models.Attempt).filter_by(user_id=gdata["user"]["id"]).count() == 1
