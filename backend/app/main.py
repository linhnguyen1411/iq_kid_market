import os
import sys

# Đảm bảo in Tiếng Việt UTF-8 không bị lỗi cp1252 trên Windows
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine, SessionLocal
from .routers import session, games, wallet, attempts, admin, misc, auth, scratch, quests, projects, questions, blueprints, classrooms, join, live, satellite, parent, notifications, exams
from . import seed as seed_module
from .migrate_currency import run_currency_migration

app = FastAPI(title="IQ Kids API", version="1.0.0")

# CORS: cho phép frontend Vite (dev) gọi thẳng /api/* khi không dùng proxy
origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(parent.router)
app.include_router(session.router)
app.include_router(games.router)
app.include_router(wallet.router)
app.include_router(attempts.router)
app.include_router(admin.router)
app.include_router(scratch.router)
app.include_router(projects.router)
app.include_router(misc.router)
app.include_router(quests.router)
app.include_router(questions.router)
app.include_router(blueprints.router)
app.include_router(classrooms.router)
app.include_router(exams.router)
app.include_router(join.router)
app.include_router(live.router)
app.include_router(satellite.router)
app.include_router(notifications.router)



from sqlalchemy import inspect, text


def ensure_scratch_columns(target_engine):
    try:
        insp = inspect(target_engine)
        tables = insp.get_table_names()
        with target_engine.connect() as conn:
            if "users" in tables:
                user_cols = [c["name"] for c in insp.get_columns("users")]
                is_pg = target_engine.dialect.name == "postgresql"
                bool_false = "FALSE" if is_pg else "0"
                user_additions = [
                    ("email", "VARCHAR(200)"),
                    ("phone", "VARCHAR(30)"),
                    ("parent_id", "VARCHAR(50)"),
                    ("consent_accepted_at", "TIMESTAMP WITHOUT TIME ZONE" if is_pg else "DATETIME"),
                    ("consent_version", "VARCHAR(30)"),
                    ("guardian_consent_accepted_at", "TIMESTAMP WITHOUT TIME ZONE" if is_pg else "DATETIME"),
                    ("leaderboard_opt_in", f"BOOLEAN DEFAULT {bool_false} NOT NULL"),
                    ("leaderboard_nickname", "VARCHAR(50)"),
                ]
                for col_name, col_def in user_additions:
                    if col_name not in user_cols:
                        conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_def}"))
                        conn.commit()
            if "scratch_courses" in tables:
                course_cols = [c["name"] for c in insp.get_columns("scratch_courses")]
                if "course_type" not in course_cols:
                    conn.execute(text("ALTER TABLE scratch_courses ADD COLUMN course_type VARCHAR(50) DEFAULT 'algorithm_maze'"))
                    conn.commit()
                if "price" not in course_cols:
                    conn.execute(text("ALTER TABLE scratch_courses ADD COLUMN price INTEGER DEFAULT 0"))
                    conn.commit()
            if "scratch_lessons" in tables:
                lesson_cols = [c["name"] for c in insp.get_columns("scratch_lessons")]
                if "engine_type" not in lesson_cols:
                    conn.execute(text("ALTER TABLE scratch_lessons ADD COLUMN engine_type VARCHAR(50) DEFAULT 'algorithm_maze'"))
                    conn.commit()
                stage_columns = [
                    ("lesson_code", "VARCHAR(80)"),
                    ("status", "VARCHAR(20) NOT NULL DEFAULT 'published'"),
                    ("grade_level", "INTEGER"),
                    ("goal", "TEXT"),
                    ("hints_json", "TEXT"),
                    ("stage_config_json", "TEXT"),
                ]
                for col_name, col_def in stage_columns:
                    if col_name not in lesson_cols:
                        conn.execute(text(f"ALTER TABLE scratch_lessons ADD COLUMN {col_name} {col_def}"))
                        conn.commit()
                if "status" not in lesson_cols:
                    conn.execute(text("UPDATE scratch_lessons SET status = 'published' WHERE status IS NULL"))
                    conn.commit()
            if "games" in tables:
                game_cols = [c["name"] for c in insp.get_columns("games")]
                if "current_version_num" not in game_cols:
                    conn.execute(text("ALTER TABLE games ADD COLUMN current_version_num INTEGER DEFAULT 1"))
                    conn.commit()
            if "purchases" in tables:
                pur_cols = [c["name"] for c in insp.get_columns("purchases")]
                if "game_version_id" not in pur_cols:
                    conn.execute(text("ALTER TABLE purchases ADD COLUMN game_version_id VARCHAR(80)"))
                    conn.commit()
            if "attempts" in tables:
                att_cols = [c["name"] for c in insp.get_columns("attempts")]
                if "game_version_id" not in att_cols:
                    conn.execute(text("ALTER TABLE attempts ADD COLUMN game_version_id VARCHAR(80)"))
                    conn.commit()
                if "question_index" not in att_cols:
                    conn.execute(text("ALTER TABLE attempts ADD COLUMN question_index INTEGER DEFAULT 0 NOT NULL"))
                    conn.commit()
            if "live_sessions" in tables:
                # Tạo partial unique index bảo đảm tại 1 thời điểm 1 hoạt động chỉ có tối đa 1 session active (waiting/live/paused)
                try:
                    conn.execute(text(
                        "CREATE UNIQUE INDEX IF NOT EXISTS uq_live_session_single_active "
                        "ON live_sessions (activity_id) WHERE status IN ('waiting', 'live', 'paused')"
                    ))
                    conn.commit()
                except Exception as ex_idx:
                    pass
            if "topup_intents" in tables:
                topup_cols = [c["name"] for c in insp.get_columns("topup_intents")]
                is_pg = target_engine.dialect.name == "postgresql"
                ts_type = "TIMESTAMP WITHOUT TIME ZONE" if is_pg else "DATETIME"
                topup_additions = [
                    ("created_by", "VARCHAR(50)"),
                    ("reviewed_by", "VARCHAR(50)"),
                    ("reviewed_at", ts_type),
                    ("review_note", "VARCHAR(255)"),
                ]
                for col_name, col_def in topup_additions:
                    if col_name not in topup_cols:
                        conn.execute(text(f"ALTER TABLE topup_intents ADD COLUMN {col_name} {col_def}"))
                        conn.commit()
    except Exception as e:
        print(f"[db_compat] Notice: {e}")



@app.on_event("startup")
def on_startup():
    # MVP: dùng create_all thay vì Alembic. Khi lên production thật,
    # thay bằng migration có version (xem ghi chú trong README backend).
    Base.metadata.create_all(bind=engine)
    ensure_scratch_columns(engine)
    with SessionLocal() as db:
        seed_module.run_seed(db)
        seed_module.ensure_admin_user(db)
        seed_module.ensure_game_categories(db)
        seed_module.ensure_game_blueprints(db)
        seed_module.ensure_scratch_catalog(db)
        seed_module.cleanup_demo_metrics(db)
        run_currency_migration(db)
