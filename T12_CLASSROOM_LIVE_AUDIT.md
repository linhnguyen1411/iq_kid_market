# PHASE T12 — CLASSROOM LIVE: ARCHITECTURE AUDIT & DESIGN SPECIFICATION (REVISED)

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Date:** 2026-10-03  
**Status:** ARCHITECTURE AUDIT ONLY — DO NOT IMPLEMENT  
**Baseline Test Suite:** 180 passed in 49.64s (`pytest backend/tests/ -q`)  
**TypeScript Baseline:** 0 errors (`npx tsc --noEmit`)  
**Production Build:** Clean (`npm run build`)  

---

## 1. Executive Summary

Phase T12 ("Classroom Live") expands the asynchronous assignment model of Classroom 2.0 (Phase T11) into a synchronous, interactive classroom teaching mode.

### Product Mission
> **Teacher UX:** The teacher selects an existing Classroom Activity, clicks **"Bắt đầu Live" (Start Live)**, monitors a live classroom lobby as students join, launches the synchronized start, observes student progress in real-time, pauses or resumes gameplay as needed, and ends the session with instant podium results and persistent gradebook updates.
>
> **Student UX:** Students join via class code or session code, wait in an interactive lobby, start simultaneously when the teacher launches the session, play the immutable game version using the existing engine, receive real-time teacher announcements and pauses, and view the final podium/results when the session concludes.

### Core Architectural Invariants
1. **Classroom Live is an orchestration layer, NOT a second game engine.** All gameplay uses existing game engines, `QuestionRenderer`, and `PlayGameRoute`.
2. **Authoritative Server Grading First:** Level submissions are evaluated and committed to the database **before** any real-time score events are published.
3. **Only ONE New Database Table:** `live_sessions`. Student presence is strictly ephemeral and never persisted to SQL tables.
4. **Database Invariant on Active Sessions:** An Activity may have multiple historical sessions, but at most **one active session** (`waiting`, `live`, `paused`), enforced by a database partial unique index.
5. **Production Multi-Worker Architecture:** Powered by `LiveEventBroker` with Redis Pub/Sub for multi-worker production and an In-Memory implementation for tests and local development.
6. **Ticket-Based WebSocket Authentication:** No long-lived JWTs in WebSocket query strings. Short-lived (60s), single-use tickets prevent token leakage.

---

## 2. Current Architecture Review (T11 Context)

The platform entity hierarchy follows this strict relationship:

```
User (Teacher / Creator / Student)
  │
  ▼
Classroom (id, teacher_id, class_code, status)
  │
  ├──► ClassroomMember (classroom_id, user_id, display_name, status: active|removed|blocked)
  │
  ▼
ClassroomActivity (id, classroom_id, teacher_id, source_id, snapshot_version_id, status: active|closed|archived)
  │
  ├──► GameVersion (immutable snapshot: version_num, levels, points)
  │
  ├──► ActivityParticipant (activity_id, user_id, score [Best Score], attempt_count, status)
  │
  ▼
Attempt (historical record: user_id, game_id, game_version_id, activity_id, score, completed, duration_secs)
```

### Architectural Boundaries to Uphold
1. **Teacher = Creator**: No distinct `Teacher` table exists. Teachers are `User` records with `role in ["teacher", "creator", "admin"]`.
2. **Snapshot Immutability**: All activity plays and attempts bind to `ClassroomActivity.snapshot_version_id`. If a creator edits game draft content to V2, active sessions remain locked to V1.
3. **Attempt as Single Source of Truth**: All student plays are recorded in the `attempts` table. Scores are derived via Best Score semantics, not client claims.
4. **Removed Member Prohibition**: Students with `status == "removed"` in `classroom_members` cannot access or submit attempts.
5. **No Solution Leaks**: Game question answers are stripped on the server via `schemas.sanitize_question_data_for_learner` prior to delivery.

---

## 3. Existing Realtime Infrastructure Audit

A physical inspection of the codebase yields the following findings:

### Backend Dependencies (`backend/requirements.txt`)
- `fastapi==0.115.6`
- `uvicorn[standard]==0.32.1` (bundles `websockets`)
- `sqlalchemy==2.0.36`
- `psycopg2-binary==2.9.10`
- `python-jose[cryptography]==3.3.0`
- `pytest-asyncio==0.25.0`

**Key Findings:**
1. **WebSocket capability is natively present** in FastAPI and `uvicorn[standard]`. No new package is needed for basic WebSocket routing.
2. **Redis is NOT currently in `requirements.txt`**. Production multi-worker requires adding the `redis` client package.
3. The database is PostgreSQL.

### Frontend Dependencies (`package.json`)
- `react==19.0.1`
- `react-dom==19.0.1`
- `react-router-dom==7.18.2`
- `vite==6.2.3`

**Key Findings:**
1. Browser native `WebSocket` API is supported without third-party socket libraries.
2. Audio/sound effects are available via `soundUtils.ts` (`playSynthSound`).

---

## 4. Live Session Model & Database Impact

### Model Decision
- **Option A (ClassroomActivity itself is Live)**: Rejected. Conflates assignment deadlines with live execution.
- **Option B (ClassroomActivity ──► LiveSession)**: **SELECTED**.
- **Option C (LiveSession + LiveParticipant)**: Rejected. Duplicates student records and causes score drift.

### The Single Database Table: `live_sessions`

```sql
CREATE TABLE live_sessions (
    id VARCHAR(60) PRIMARY KEY,
    activity_id VARCHAR(50) NOT NULL REFERENCES classroom_activities(id) ON DELETE CASCADE,
    classroom_id VARCHAR(50) NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
    teacher_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_code VARCHAR(10) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'waiting',
    started_at TIMESTAMP NULL,
    ended_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indices for rapid lookup
CREATE INDEX ix_live_sessions_activity_id ON live_sessions(activity_id);
CREATE INDEX ix_live_sessions_classroom_id ON live_sessions(classroom_id);
CREATE INDEX ix_live_sessions_status ON live_sessions(status);
```

### Concurrent Live Session Invariant (Database Row Lock & Partial Unique Index)
To prevent race conditions where two simultaneous teacher clicks or requests hit different workers:
```sql
CREATE UNIQUE INDEX uq_live_session_single_active 
ON live_sessions (activity_id) 
WHERE status IN ('waiting', 'live', 'paused');
```
This guarantees that **at most ONE active session** can exist per Activity in the database, even under extreme concurrent requests.

---

## 5. Persistent vs. Ephemeral State Partitioning

| Data Dimension | Classification | Storage Location | Rationale |
| :--- | :--- | :--- | :--- |
| **Session Metadata & Status** | **Persistent** | PostgreSQL (`live_sessions`) | Needed for history, audit, and resumption. |
| **Gradebook Scores (Best/Latest)** | **Persistent** | PostgreSQL (`activity_participants`) | Authoritative student grades. |
| **Attempt Records** | **Persistent** | PostgreSQL (`attempts`) | Permanent immutable submission audit log. |
| **WebSocket Connection Registry**| **Ephemeral** | Worker RAM (`dict[str, WebSocket]`) | Node-local socket handles cannot be serialized. |
| **Room Occupancy / Presence** | **Ephemeral** | Redis Set / In-Memory Set | Pings & presence drop frequently; writing to SQL causes high disk IO. |
| **One-Time Auth Tickets** | **Ephemeral** | Redis Key / In-Memory (TTL 60s) | Single-use ticket invalidated immediately upon handshake. |
| **Live Broadcast Sequence Counter** | **Ephemeral** | Redis Counter / In-Memory Counter | Rebuilt or snapshot-synchronized on session launch. |

---

## 6. Multi-Worker Production Architecture

In a production environment running `uvicorn --workers 4` or multiple Docker containers:

```
[Teacher Browser]                 [Student A Browser]                 [Student B Browser]
       │                                   │                                   │
       │ WebSocket                         │ WebSocket                         │ WebSocket
       ▼                                   ▼                                   ▼
┌──────────────────┐               ┌──────────────────┐               ┌──────────────────┐
│  FastAPI Worker 1│               │  FastAPI Worker 2│               │  FastAPI Worker 3│
│  (Teacher WS)    │               │  (Student A WS)  │               │  (Student B WS)  │
└────────┬─────────┘               └────────┬─────────┘               └────────┬─────────┘
         │                                  │                                  │
         │ Publish / Subscribe              │ Publish / Subscribe              │ Publish / Subscribe
         └──────────────────────────────────┼──────────────────────────────────┘
                                            ▼
                             ┌──────────────────────────────┐
                             │        Redis Pub/Sub         │
                             │  Channel: "live:{sessionId}" │
                             └──────────────────────────────┘
```

### The `LiveEventBroker` Abstraction

```python
class LiveEventBroker(ABC):
    @abstractmethod
    async def publish(self, session_id: str, event: dict) -> None:
        """Phát sự kiện đến tất cả worker đang phục vụ session_id."""
        pass

    @abstractmethod
    async def subscribe(self, session_id: str, callback: Callable) -> None:
        """Đăng ký nhận sự kiện của session_id từ broker."""
        pass
```

1. **`RedisLiveBroker` (Production)**:
   - Publishes to Redis channel `live:{session_id}`.
   - All workers subscribed to `live:{session_id}` receive the message and forward it to their local WebSockets.
2. **`InMemoryLiveBroker` (Development & Automated Pytest)**:
   - For single-process dev and test suites (`pytest`), routing is handled locally in-process without requiring a running Redis instance.

### Redis Failure & Fallback Mode
If the Redis broker disconnects or encounters an outage:
- The server logs a critical alert `[REDIS_CONNECTION_ERROR]`.
- Existing WebSockets remain connected to their respective workers.
- The system gracefully degrades to REST-based snapshot polling until the broker reconnects.
- **Database data is 100% safe**: All grading and attempts are stored in PostgreSQL, independent of Redis.

---

## 7. WebSocket Authentication: Single-Use Ticket Protocol

### Why Long-Lived JWT in Query Params is Rejected
Passing `ws://host/path?token=<jwt>` exposes long-lived tokens in access logs, reverse proxy logs (NGINX/Cloudflare), and browser inspection history.

### The Short-Lived Ticket Solution

```
[Client]                                                        [FastAPI Server]
   │                                                                   │
   │ 1. POST /api/live/sessions/{session_id}/ticket                    │
   │    Headers: Authorization: Bearer <Long-Lived JWT>                │
   ├──────────────────────────────────────────────────────────────────►│
   │                                                                   │ 2. Validate user & classroom membership
   │                                                                   │    Generate ticket: "tkt_<uuid4_hex>"
   │                                                                   │    Store in Redis/RAM with TTL = 60s
   │                                                                   │    Binds: { user_id, session_id, is_teacher }
   │ 3. Return { "ticket": "tkt_a1b2c3d4", "expires_in": 60 }          │
   │◄──────────────────────────────────────────────────────────────────┤
   │                                                                   │
   │ 4. WebSocket Handshake:                                           │
   │    GET /api/live/ws/{session_id}?ticket=tkt_a1b2c3d4              │
   ├──────────────────────────────────────────────────────────────────►│
   │                                                                   │ 5. Validate ticket exists and matches session
   │                                                                   │    DELETE ticket (Single-Use, Replay Protected)
   │ 6. Handshake Accepted (101 Switching Protocols)                   │
   │◄──────────────────────────────────────────────────────────────────┤
```

- **Replay Protection**: The ticket is deleted immediately upon consumption. A captured URL cannot be re-used.
- **Strict Binding**: The ticket is valid ONLY for the specified `session_id` and `user_id`.

---

## 8. State Machine & Transitions

The Live Session lifecycle is strictly defined with zero ambiguous transitions:

```
                  ┌──────────────────────┐
                  │       WAITING        │
                  └───┬──────────────┬───┘
                      │              │
        [live.start]  │              │ [live.end (aborted)]
                      ▼              │
                  ┌──────────┐       │
            ┌────►│   LIVE   │       │
            │     └───┬──┬───┘       │
[live.resume]│         │  │           │
            │         │  │           │
            │[live.pause]│[live.end] │
            │         │  │           │
            │         ▼  │           │
            │     ┌──────┴───┐       │
            └─────┤  PAUSED  │       │
                  └───┬──────┘       │
                      │ [live.end]   │
                      ▼              │
                  ┌──────────┐       │
                  │  ENDED   │◄──────┘  (Terminal State)
                  └──────────┘
```

### Valid Transition Matrix

| Current State | Target State | Triggering Action | Authorized Role | Result |
| :--- | :--- | :--- | :--- | :--- |
| `WAITING` | `LIVE` | `POST /api/live/{id}/start` | Classroom Teacher / Admin | Session started; students begin gameplay. |
| `WAITING` | `ENDED` | `POST /api/live/{id}/end` | Classroom Teacher / Admin | Session aborted before start; archived. |
| `LIVE` | `PAUSED` | `POST /api/live/{id}/pause` | Classroom Teacher / Admin | Gameplay paused; screen overlay displayed. |
| `LIVE` | `ENDED` | `POST /api/live/{id}/end` | Classroom Teacher / Admin | Session completed; final results saved. |
| `PAUSED` | `LIVE` | `POST /api/live/{id}/resume` | Classroom Teacher / Admin | Gameplay resumed; overlay dismissed. |
| `PAUSED` | `ENDED` | `POST /api/live/{id}/end` | Classroom Teacher / Admin | Session ended while paused. |
| `ENDED` | *Any* | — | — | **INVALID (400 Bad Request)**. Terminal. |

---

## 9. Semantics of Gameplay Progression (Self-Paced vs Lockstep)

### MVP Progression Model: Self-Paced within Live Window
- In Classroom Live MVP, students progress through the levels of the game **at their own pace** during the live window.
- The teacher does **NOT** manually click "Next Question" for the entire class.
- **Why?** IQ Kid Market games feature rich interactive engines (Memory, Sequence, Math, Logic Grid) with varying completion times. Forcing a global lockstep degrades the student experience.
- **`current_level_num` Semantics**:
  - `current_level_num` in `live_sessions` is **NOT** an authoritative barrier that restricts students.
  - Instead, individual student progress is tracked on their own `ActivityParticipant` and `Attempt` records.
  - `LiveSession` tracks the macro lifecycle: `WAITING`, `LIVE`, `PAUSED`, `ENDED`.

---

## 10. Realtime Event Contract & Ordering Protocol

### Envelope Schema
```json
{
  "event": "participant.progress",
  "session_id": "ls_1710000000_a1b2c3",
  "seq": 14,
  "timestamp": "2026-10-03T12:00:00.123Z",
  "payload": {
    "user_id": "u_student_1",
    "display_name": "Bé An",
    "level_num": 2,
    "score": 85,
    "best_score": 100,
    "status": "completed"
  }
}
```

### Essential MVP Events

| Event Name | Direction | Payload Description |
| :--- | :--- | :--- |
| `session.state_changed` | Server ──► Clients | `{ "status": "waiting"|"live"|"paused"|"ended" }` |
| `participant.progress` | Server ──► Clients | `{ "user_id", "display_name", "level_num", "score", "best_score", "status" }` |
| `lobby.roster_update` | Server ──► Clients | `{ "active_count": 18, "students": [...] }` |
| `teacher.announcement` | Server ──► Clients | `{ "message": "Còn 1 phút nữa kết thúc bài!" }` |
| `participant.kicked` | Server ──► Student | `{ "user_id", "message": "Bị mời ra khỏi phòng" }` |
| `system.pong` | Server ──► Client | `{ "timestamp": "..." }` |

### Ordering & Gap Detection
1. **Monotonic `seq`**: Server assigns sequentially increasing integers per session.
2. **Duplicate Safe**: Client drops events where `seq <= last_seen_seq`.
3. **Gap Detection**: If client receives `seq > last_seen_seq + 1`, a network gap occurred. Client triggers `GET /api/live/{session_id}/snapshot` to resynchronize authoritative state.

---

## 11. Authoritative Post-Commit Event Publication Flow

To guarantee data integrity, no score or progress event is broadcast over WebSockets until the database transaction is safely committed:

```
[Student Device]                          [FastAPI Worker]                           [PostgreSQL DB]
       │                                         │                                          │
       │ 1. POST /api/attempts/submit            │                                          │
       ├────────────────────────────────────────►│                                          │
       │                                         │ 2. Authenticate student JWT              │
       │                                         │ 3. Server-side grading (evaluator)       │
       │                                         │ 4. Insert Attempt record                 │
       │                                         │ 5. Update ActivityParticipant score      │
       │                                         │                                          │
       │                                         │ 6. db.commit()                           │
       │                                         ├─────────────────────────────────────────►│
       │                                         │◄─────────────────────────────────────────┤
       │                                         │    (Transaction Successfully Committed!) │
       │                                         │                                          │
       │                                         │ 7. Publish to LiveEventBroker            │
       │                                         │    event: "participant.progress"         │
       │ 8. HTTP 200 { "isCorrect": true, ... }   │                                          │
       │◄────────────────────────────────────────┤                                          │
```

If `db.commit()` raises an exception:
- The transaction rolls back.
- Error 500 is returned to the client.
- **NO event is published to the broker**. Phantom scores can never leak into the live room.

---

## 12. Latency & Performance Benchmark Targets

Rather than unrealistic arbitrary limits, latency requirements are defined contextually:

1. **Teacher Control Broadcast (Start/Pause/Resume/End)**:
   - Target: **$p95 \le 200\text{ms}$** from teacher action to student UI reaction under 50 concurrent students per room.
2. **Student Attempt Leaderboard Update**:
   - Target: **$p95 \le 300\text{ms}$** (including DB commit + PubSub broadcast + UI render).
3. **No Polling Dependency**:
   - Zero short-polling HTTP requests during active gameplay. All updates push through the active WebSocket channel.
4. **Staging Benchmark**:
   - Load test verification: 1 teacher + 50 students running on a single 2-core staging worker with Redis must maintain zero dropped events and $p99 \le 500\text{ms}$.

---

## 13. Security & Access Control

1. **Classroom Ownership (IDOR)**:
   - Only the classroom owner (`classroom.teacher_id == current_user.id`) or Admin can create or control sessions.
2. **Removed Member Protection**:
   - Students whose `ClassroomMember.status` is `"removed"` or `"blocked"` are rejected at the ticket generation step with `403 Forbidden`.
3. **Guest Student Compatibility**:
   - Guest accounts have standard JWTs and receive live tickets like registered students.
   - If a guest completes their account during or after the live session, their `user_id` is preserved and scores remain intact.
4. **Zero Solution Leaking**:
   - Answers and solutions are NEVER included in WebSocket payloads.

---

## 14. Observability & Auditing

Structured log events (JSON format):
- `[LIVE_SESSION_CREATED]` session_id, activity_id, teacher_id
- `[LIVE_SESSION_STATE_CHANGED]` session_id, old_state, new_state, actor_id
- `[LIVE_ATTEMPT_COMMITTED]` session_id, user_id, level_num, score, attempt_count
- `[LIVE_WS_DISCONNECTED]` session_id, user_id, reason
- `[LIVE_SECURITY_BLOCKED]` session_id, user_id, reason

---

## 15. Automated Test Strategy

1. **Backend Functional Tests (`backend/tests/test_t12_classroom_live.py`)**:
   - Single-active-session partial index constraint.
   - Ticket issuance and single-use consumption.
   - State machine transition restrictions.
   - Post-commit broadcast verification.
2. **WebSocket Integration Tests**:
   - Connection handshake via ticket.
   - Rejection of invalid/expired tickets.
   - Broadcast delivery to multiple mock sockets.
3. **Regression Tests**:
   - Ensure all 180 existing tests continue to pass.
