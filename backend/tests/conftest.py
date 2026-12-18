import pytest
import sys
import os
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Đảm bảo import app và models
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app
from app.database import Base, get_db
from app import seed as seed_module

TEST_DB_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="function", autouse=True)
def reset_rate_limits():
    """Reset rate limiter caches between tests."""
    from app.rate_limiter import limiter
    from app.auth_utils import _FAILED_LOGIN_ATTEMPTS
    limiter._history.clear()
    _FAILED_LOGIN_ATTEMPTS.clear()
    yield
    limiter._history.clear()
    _FAILED_LOGIN_ATTEMPTS.clear()


@pytest.fixture(scope="function")
def db_session():
    """Tạo schema CSDL in-memory sạch và nạp seed data cho mỗi test function."""
    Base.metadata.create_all(bind=test_engine)
    session = TestingSessionLocal()
    seed_module.run_seed(session, force=True)
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(scope="function")
def client(db_session):
    """FastAPI TestClient với override get_db trỏ vào test session."""
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(scope="function")
def payments_enabled(monkeypatch, db_session):
    """Bật tạm cờ thanh toán cho các test kiểm tra hành vi khi monetization được bật."""
    from app import config, models, game_config
    from app.routers import wallet

    monkeypatch.setattr(config, "PAYMENTS_ENABLED", True)
    monkeypatch.setattr(game_config, "beta_unlock_all_enabled", lambda db=None: False)
    monkeypatch.setattr(wallet, "DEFAULT_BANK_ID", "970436")
    monkeypatch.setattr(wallet, "DEFAULT_BANK_NAME", "Test Bank")
    monkeypatch.setattr(wallet, "DEFAULT_ACCOUNT_NO", "0000000000")
    monkeypatch.setattr(wallet, "DEFAULT_ACCOUNT_NAME", "TEST ACCOUNT")
    setting = (
        db_session.query(models.PlatformSetting)
        .filter_by(key="beta_unlock_all")
        .first()
    )
    if setting:
        setting.value = "false"
    else:
        db_session.add(
            models.PlatformSetting(
                key="beta_unlock_all",
                value="false",
                description="Tắt beta unlock-all trong test thanh toán",
            )
        )
    db_session.commit()
    yield


@pytest.fixture(scope="function")
def student_auth(client):
    """Tạo tài khoản học sinh và trả về token."""
    res = client.post("/api/auth/register", json={
        "username": "student_pytest",
        "password": "password123",
        "name": "Bé Pytest 🧠",
        "role": "student",
        "grade": 2,
        "consent_accepted": True,
        "guardian_consent_accepted": True,
    })
    data = res.json()
    token = data["access_token"]
    return {
        "user": data["user"],
        "user_id": data["user"]["id"],
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
    }


@pytest.fixture(scope="function")
def parent_auth(client):
    """Tạo tài khoản phụ huynh kèm hồ sơ con tối giản và trả về token."""
    res = client.post("/api/auth/register", json={
        "role": "parent",
        "password": "ParentPass123",
        "name": "Phụ Huynh Pytest",
        "email": "parent_pytest@example.test",
        "consent_accepted": True,
        "child_nickname": "Bé Con Pytest",
        "child_grade": 2,
    })
    assert res.status_code == 200, res.text
    data = res.json()
    token = data["access_token"]
    child = data["children"][0]
    return {
        "user": data["user"],
        "user_id": data["user"]["id"],
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
        "child": child,
        "child_id": child["id"],
    }


@pytest.fixture(scope="function")
def teacher_auth(client):
    """Tạo tài khoản giáo viên và trả về token."""
    res = client.post("/api/auth/register", json={
        "username": "teacher_pytest",
        "password": "password123",
        "name": "Cô Lan Pytest 👩‍🏫",
        "role": "teacher",
        "consent_accepted": True,
    })
    data = res.json()
    token = data["access_token"]
    return {
        "user": data["user"],
        "user_id": data["user"]["id"],
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
    }


@pytest.fixture(scope="function")
def admin_auth(db_session):
    """Tạo tài khoản admin trực tiếp qua DB session (không qua public registration) và trả về token."""
    from app import models
    from app.auth_utils import hash_password, create_access_token

    admin_user = db_session.query(models.User).filter_by(username="admin_pytest").first()
    if not admin_user:
        admin_user = models.User(
            id="u_admin_pytest",
            username="admin_pytest",
            password_hash=hash_password("password123"),
            name="Quản Trị Viên Pytest 🛡️",
            role="admin",
            xp=0,
            level=1,
            streak=0,
        )
        db_session.add(admin_user)
        wallet = models.Wallet(user_id=admin_user.id, balance=1000000)
        db_session.add(wallet)
        db_session.commit()
        db_session.refresh(admin_user)

    token = create_access_token({"sub": admin_user.id, "username": admin_user.username, "role": "admin"})
    return {
        "user": {
            "id": admin_user.id,
            "username": admin_user.username,
            "name": admin_user.name,
            "role": admin_user.role,
        },
        "user_id": admin_user.id,
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
    }
