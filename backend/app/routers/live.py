"""
Classroom Live Session Router (Phase T12).
Endpoints:
- POST /api/teacher/activities/{activity_id}/live : Create / open a live session
- GET  /api/teacher/live/sessions/{session_id} : Get teacher's live session details
- POST /api/live/sessions/{session_id}/ticket : Issue short-lived, single-use ticket for WS connection
- GET  /api/live/sessions/{session_id}/snapshot : Authoritative live state snapshot
- POST /api/teacher/live/sessions/{session_id}/start : Teacher starts the session (waiting -> live)
- POST /api/teacher/live/sessions/{session_id}/pause : Teacher pauses the session (live -> paused)
- POST /api/teacher/live/sessions/{session_id}/resume : Teacher resumes the session (paused -> live)
- POST /api/teacher/live/sessions/{session_id}/end : Teacher ends the session (live/paused -> ended)
- POST /api/teacher/live/sessions/{session_id}/kick : Teacher kicks a student from the live session
- POST /api/teacher/live/sessions/{session_id}/broadcast : Teacher broadcasts an announcement
- WebSocket /api/live/ws/{session_id} : Realtime bidirectional communication
"""

import asyncio
import json
import logging
import secrets
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import text

from .. import models, schemas
from ..auth_utils import decode_access_token, get_current_user_required, require_roles
from ..database import SessionLocal, get_db
from ..live_broker import get_live_broker
from ..sanitizer import sanitize_text

logger = logging.getLogger("iqkids.live")

router = APIRouter(tags=["classroom_live"])

# In-memory ticket storage: ticket_str -> { user_id: str, session_id: str, role: str, expires_at: float }
_LIVE_TICKETS: Dict[str, dict[str, Any]] = {}
TICKET_TTL_SECONDS = 60

# Connection Manager for WebSocket clients
class LiveConnectionManager:
    def __init__(self):
        # session_id -> dict of websocket -> { user_id: str, role: str, display_name: str }
        self.rooms: Dict[str, Dict[WebSocket, dict[str, Any]]] = {}
        # session_id -> int event sequence counter
        self.seq_counters: Dict[str, int] = {}
        # session_id -> async subscriber callback registered with broker
        self._broker_subscribed: Set[str] = set()

    def get_next_seq(self, session_id: str) -> int:
        self.seq_counters[session_id] = self.seq_counters.get(session_id, 0) + 1
        return self.seq_counters[session_id]

    async def connect(self, session_id: str, websocket: WebSocket, client_info: dict[str, Any]):
        await websocket.accept()
        if session_id not in self.rooms:
            self.rooms[session_id] = {}
        self.rooms[session_id][websocket] = client_info

        # Ensure broker subscription for this session
        if session_id not in self._broker_subscribed:
            broker = get_live_broker()
            async def _on_broker_event(event: dict[str, Any]):
                await self._broadcast_local(session_id, event)
            await broker.subscribe(session_id, _on_broker_event)
            self._broker_subscribed.add(session_id)

    async def disconnect(self, session_id: str, websocket: WebSocket) -> Optional[dict[str, Any]]:
        client_info = None
        if session_id in self.rooms and websocket in self.rooms[session_id]:
            client_info = self.rooms[session_id].pop(websocket)
            if not self.rooms[session_id]:
                del self.rooms[session_id]
        return client_info

    async def _broadcast_local(self, session_id: str, envelope: dict[str, Any]):
        if session_id not in self.rooms:
            return
        dead_sockets = []
        for ws in list(self.rooms[session_id].keys()):
            try:
                await ws.send_text(json.dumps(envelope))
            except Exception:
                dead_sockets.append(ws)
        for ws in dead_sockets:
            await self.disconnect(session_id, ws)

    async def broadcast(self, session_id: str, event_type: str, data: dict[str, Any]):
        seq = self.get_next_seq(session_id)
        envelope = {
            "type": event_type,
            "session_id": session_id,
            "seq": seq,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "data": data,
        }
        broker = get_live_broker()
        await broker.publish(session_id, envelope)

    def get_online_users(self, session_id: str) -> Set[str]:
        if session_id not in self.rooms:
            return set()
        return {info["user_id"] for info in self.rooms[session_id].values()}

    def get_online_count(self, session_id: str) -> int:
        return len(self.get_online_users(session_id))


manager = LiveConnectionManager()


def _clean_expired_tickets():
    now = time.time()
    expired = [t for t, data in _LIVE_TICKETS.items() if data["expires_at"] < now]
    for t in expired:
        _LIVE_TICKETS.pop(t, None)


def _generate_live_code() -> str:
    from .classrooms import _generate_code
    return f"L{_generate_code(5)}"


# ==================== 1. TEACHER LIVE SESSION CONTROLS ====================

@router.post("/api/teacher/activities/{activity_id}/live", response_model=schemas.LiveSessionOut)
def create_or_get_live_session(
    activity_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """
    Teacher opens a live session for a classroom activity.
    If an active session ('waiting', 'live', 'paused') exists, returns it.
    Otherwise, creates a new one in 'waiting' status.
    """
    act = db.get(models.ClassroomActivity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động lớp học!")

    # Verify IDOR: current_user must own the classroom or activity or be admin
    if current_user.role != "admin" and act.teacher_id != current_user.id:
        cls = db.get(models.Classroom, act.classroom_id)
        if not cls or cls.teacher_id != current_user.id:
            raise HTTPException(status_code=403, detail="Bạn không có quyền mở phiên trực tiếp cho hoạt động này!")

    # Check for existing active session
    active_session = (
        db.query(models.LiveSession)
        .filter(
            models.LiveSession.activity_id == activity_id,
            models.LiveSession.status.in_(["waiting", "live", "paused"]),
        )
        .order_by(models.LiveSession.created_at.desc())
        .first()
    )
    if active_session:
        return _format_live_session_out(active_session, act)

    # Generate unique session code
    session_code = _generate_live_code()
    for _ in range(10):
        if not db.query(models.LiveSession).filter_by(session_code=session_code).first():
            break
        session_code = _generate_live_code()

    session_id = f"live_{act.id}_{uuid.uuid4().hex[:6]}"
    new_session = models.LiveSession(
        id=session_id,
        activity_id=act.id,
        classroom_id=act.classroom_id,
        teacher_id=current_user.id,
        session_code=session_code,
        status="waiting",
        current_level_num=1,
        settings={},
        created_at=datetime.utcnow(),
    )
    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    return _format_live_session_out(new_session, act)


def _format_live_session_out(session: models.LiveSession, act: Optional[models.ClassroomActivity] = None) -> schemas.LiveSessionOut:
    return schemas.LiveSessionOut(
        id=session.id,
        activity_id=session.activity_id,
        classroom_id=session.classroom_id,
        teacher_id=session.teacher_id,
        session_code=session.session_code,
        status=session.status,
        current_level_num=session.current_level_num or 1,
        settings=session.settings or {},
        started_at=session.started_at,
        ended_at=session.ended_at,
        created_at=session.created_at,
        activity_title=act.title if act else (session.activity.title if session.activity else None),
        classroom_name=session.classroom.name if session.classroom else None,
    )


@router.get("/api/teacher/live/sessions/{session_id}", response_model=schemas.LiveSessionOut)
def get_live_session(
    session_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Get live session by ID."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    # Check IDOR: teacher or member of class
    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        # Check if student is an active member
        mem = db.query(models.ClassroomMember).filter_by(classroom_id=live_sess.classroom_id, user_id=current_user.id).first()
        if not mem or mem.status in ["removed", "blocked"]:
            raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập phiên chơi này!")

    return _format_live_session_out(live_sess)


@router.get("/api/live/lookup/{code}")
def lookup_live_session_by_code(
    code: str,
    db: Session = Depends(get_db),
):
    """Student finds active live session by session code."""
    clean_code = code.strip().upper()
    live_sess = (
        db.query(models.LiveSession)
        .filter(models.LiveSession.session_code == clean_code)
        .first()
    )
    if not live_sess:
        raise HTTPException(status_code=404, detail="Mã phiên chơi không tồn tại!")

    act = live_sess.activity
    return {
        "session_id": live_sess.id,
        "session_code": live_sess.session_code,
        "activity_id": live_sess.activity_id,
        "activity_code": act.activity_code if act else None,
        "classroom_id": live_sess.classroom_id,
        "activity_title": act.title if act else "Hoạt động Live",
        "status": live_sess.status,
    }


# ==================== 2. SINGLE-USE TICKET ISSUANCE ====================

@router.post("/api/live/sessions/{session_id}/ticket", response_model=schemas.LiveSessionTicketOut)
def issue_live_ticket(
    session_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Issue a single-use, 60s short-lived WebSocket ticket for the user.
    Prevents leaking long-lived JWT in WebSocket query parameters.
    """
    _clean_expired_tickets()

    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if live_sess.status == "ended":
        raise HTTPException(status_code=400, detail="Phiên chơi trực tiếp đã kết thúc!")

    # Verify authorization
    is_teacher = (current_user.role == "admin" or live_sess.teacher_id == current_user.id)
    if not is_teacher:
        mem = db.query(models.ClassroomMember).filter_by(classroom_id=live_sess.classroom_id, user_id=current_user.id).first()
        if not mem or mem.status in ["removed", "blocked"]:
            raise HTTPException(status_code=403, detail="Bạn không phải thành viên lớp học hoặc đã bị xóa!")

    ticket_code = f"tkt_{secrets.token_hex(16)}"
    _LIVE_TICKETS[ticket_code] = {
        "user_id": current_user.id,
        "session_id": session_id,
        "role": "teacher" if is_teacher else "student",
        "display_name": current_user.name or current_user.username or "Người dùng",
        "expires_at": time.time() + TICKET_TTL_SECONDS,
    }

    return schemas.LiveSessionTicketOut(
        ticket=ticket_code,
        expires_in=TICKET_TTL_SECONDS,
        session_id=session_id,
        ws_url=f"/api/live/ws/{session_id}?ticket={ticket_code}",
    )


# ==================== 3. AUTHORITATIVE SNAPSHOT ====================

@router.get("/api/live/sessions/{session_id}/snapshot", response_model=schemas.LiveSnapshotOut)
def get_live_snapshot(
    session_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Get authoritative state snapshot of the live session.
    Used for initial load or sequence gap resync.
    """
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    # Load participants of the underlying activity
    participants = (
        db.query(models.ActivityParticipant)
        .filter_by(activity_id=live_sess.activity_id)
        .all()
    )

    online_uids = manager.get_online_users(session_id)

    part_out_list = []
    leaderboard = []

    for p in participants:
        u = p.user
        is_online = p.user_id in online_uids
        part_out_list.append(
            schemas.LiveParticipantProgress(
                user_id=p.user_id,
                display_name=p.display_name,
                avatar=u.avatar if u else "smile_tiger",
                score=p.score,
                current_level=live_sess.current_level_num or 1,
                last_active=p.last_attempt_at or p.first_attempt_at,
                status=p.status,
                online=is_online,
            )
        )
        leaderboard.append({
            "user_id": p.user_id,
            "display_name": p.display_name,
            "avatar": u.avatar if u else "smile_tiger",
            "score": p.score,
            "attempt_count": p.attempt_count,
            "status": p.status,
            "completed_at": p.completed_at.isoformat() if p.completed_at else None,
            "online": is_online,
        })

    # Sort leaderboard by score desc, then completed_at asc
    leaderboard.sort(key=lambda x: (-x["score"], x["completed_at"] or "9999"))

    return schemas.LiveSnapshotOut(
        session=_format_live_session_out(live_sess),
        participants=part_out_list,
        leaderboard=leaderboard,
        current_level_num=live_sess.current_level_num or 1,
        online_count=manager.get_online_count(session_id),
        server_time=datetime.utcnow(),
    )


# ==================== 4. TEACHER STATE TRANSITIONS ====================

@router.post("/api/teacher/live/sessions/{session_id}/start")
async def start_live_session(
    session_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Teacher starts the live session: WAITING -> LIVE."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Chỉ giáo viên tạo phiên mới có quyền bắt đầu!")

    if live_sess.status != "waiting":
        raise HTTPException(status_code=400, detail=f"Không thể bắt đầu phiên từ trạng thái '{live_sess.status}'!")

    live_sess.status = "live"
    live_sess.started_at = datetime.utcnow()
    db.commit()

    # Broadcast session.started
    await manager.broadcast(
        session_id,
        "session.started",
        {
            "status": "live",
            "started_at": live_sess.started_at.isoformat(),
            "current_level_num": live_sess.current_level_num,
        },
    )
    return {"success": True, "status": "live"}


@router.post("/api/teacher/live/sessions/{session_id}/pause")
async def pause_live_session(
    session_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Teacher pauses the live session: LIVE -> PAUSED."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Chỉ giáo viên tạo phiên mới có quyền tạm dừng!")

    if live_sess.status != "live":
        raise HTTPException(status_code=400, detail=f"Chỉ có thể tạm dừng phiên đang chơi (hiện tại: '{live_sess.status}')!")

    live_sess.status = "paused"
    db.commit()

    await manager.broadcast(
        session_id,
        "session.paused",
        {"status": "paused"},
    )
    return {"success": True, "status": "paused"}


@router.post("/api/teacher/live/sessions/{session_id}/resume")
async def resume_live_session(
    session_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Teacher resumes the live session: PAUSED -> LIVE."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Chỉ giáo viên tạo phiên mới có quyền tiếp tục!")

    if live_sess.status != "paused":
        raise HTTPException(status_code=400, detail=f"Chỉ có thể tiếp tục phiên đang tạm dừng (hiện tại: '{live_sess.status}')!")

    live_sess.status = "live"
    db.commit()

    await manager.broadcast(
        session_id,
        "session.resumed",
        {"status": "live"},
    )
    return {"success": True, "status": "live"}


@router.post("/api/teacher/live/sessions/{session_id}/end")
async def end_live_session(
    session_id: str,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Teacher ends the live session: LIVE / PAUSED / WAITING -> ENDED (terminal)."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Chỉ giáo viên tạo phiên mới có quyền kết thúc!")

    if live_sess.status == "ended":
        return {"success": True, "status": "ended"}

    live_sess.status = "ended"
    live_sess.ended_at = datetime.utcnow()
    db.commit()

    # Build final podium leaderboard
    participants = (
        db.query(models.ActivityParticipant)
        .filter_by(activity_id=live_sess.activity_id)
        .all()
    )
    leaderboard = []
    for p in participants:
        u = p.user
        leaderboard.append({
            "user_id": p.user_id,
            "display_name": p.display_name,
            "avatar": u.avatar if u else "smile_tiger",
            "score": p.score,
            "attempt_count": p.attempt_count,
            "status": p.status,
            "completed_at": p.completed_at.isoformat() if p.completed_at else None,
        })
    leaderboard.sort(key=lambda x: (-x["score"], x["completed_at"] or "9999"))

    await manager.broadcast(
        session_id,
        "session.ended",
        {
            "status": "ended",
            "ended_at": live_sess.ended_at.isoformat(),
            "final_leaderboard": leaderboard,
        },
    )
    return {"success": True, "status": "ended", "leaderboard": leaderboard}


class KickIn(BaseModel):
    user_id: str
    reason: Optional[str] = "Giáo viên đã mời bạn ra khỏi phiên chơi."


@router.post("/api/teacher/live/sessions/{session_id}/kick")
async def kick_student(
    session_id: str,
    body: KickIn,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Teacher kicks a student from the live session."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền mời học sinh ra khỏi phiên!")

    await manager.broadcast(
        session_id,
        "participant.kicked",
        {
            "user_id": body.user_id,
            "reason": body.reason,
        },
    )
    return {"success": True, "kicked_user_id": body.user_id}


class BroadcastIn(BaseModel):
    message: str


@router.post("/api/teacher/live/sessions/{session_id}/broadcast")
async def broadcast_announcement(
    session_id: str,
    body: BroadcastIn,
    current_user: models.User = Depends(require_roles(["teacher", "creator", "admin"])),
    db: Session = Depends(get_db),
):
    """Teacher sends an announcement toast/banner to all students in session."""
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên chơi trực tiếp!")

    if current_user.role != "admin" and live_sess.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền phát thông báo!")

    clean_msg = sanitize_text(body.message)
    await manager.broadcast(
        session_id,
        "teacher.announcement",
        {
            "message": clean_msg,
            "teacher_name": current_user.name,
        },
    )
    return {"success": True}


# ==================== 5. WEBSOCKET REALTIME ROUTE ====================

@router.websocket("/api/live/ws/{session_id}")
async def live_websocket_endpoint(
    websocket: WebSocket,
    session_id: str,
    ticket: str = Query(...),
    db: Session = Depends(get_db),
):
    """
    WebSocket endpoint authenticated via short-lived single-use ticket.
    Ticket is validated and consumed immediately.
    """
    _clean_expired_tickets()

    ticket_data = _LIVE_TICKETS.pop(ticket, None)
    if not ticket_data:
        # Invalid or expired ticket
        await websocket.close(code=4001, reason="Invalid or expired ticket")
        return

    if ticket_data["session_id"] != session_id or ticket_data["expires_at"] < time.time():
        await websocket.close(code=4001, reason="Invalid ticket destination or ticket expired")
        return

    user_id = ticket_data["user_id"]
    role = ticket_data["role"]
    display_name = ticket_data["display_name"]

    # Verify session existence and user authorization via database session
    live_sess = db.get(models.LiveSession, session_id)
    if not live_sess or live_sess.status == "ended":
        await websocket.close(code=4004, reason="Live session not found or already ended")
        return

    if role == "student":
        mem = db.query(models.ClassroomMember).filter_by(classroom_id=live_sess.classroom_id, user_id=user_id).first()
        if not mem or mem.status in ["removed", "blocked"]:
            await websocket.close(code=4003, reason="Forbidden: removed or blocked member")
            return

    client_info = {

        "user_id": user_id,
        "role": role,
        "display_name": display_name,
        "connected_at": time.time(),
    }

    await manager.connect(session_id, websocket, client_info)

    # Broadcast participant.joined event
    await manager.broadcast(
        session_id,
        "participant.joined",
        {
            "user_id": user_id,
            "display_name": display_name,
            "role": role,
            "online_count": manager.get_online_count(session_id),
        },
    )

    try:
        while True:
            # Client heartbeats or messages
            text_data = await websocket.receive_text()
            try:
                msg = json.loads(text_data)
                msg_type = msg.get("type")
                if msg_type == "ping":
                    await websocket.send_text(json.dumps({"type": "pong", "timestamp": time.time()}))
            except Exception:
                pass
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.warning(f"[live_ws] Connection terminated with exception: {e}")
    finally:
        info = await manager.disconnect(session_id, websocket)
        if info:
            await manager.broadcast(
                session_id,
                "participant.left",
                {
                    "user_id": info["user_id"],
                    "display_name": info["display_name"],
                    "role": info["role"],
                    "online_count": manager.get_online_count(session_id),
                },
            )
