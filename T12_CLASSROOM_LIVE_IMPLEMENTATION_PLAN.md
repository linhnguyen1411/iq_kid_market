# PHASE T12 — CLASSROOM LIVE: REVISED IMPLEMENTATION PLAN

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Date:** 2026-10-03  
**Status:** DRAFT / PENDING REVIEW (AUDIT ONLY — DO NOT IMPLEMENT)  
**Parent Document:** `T12_CLASSROOM_LIVE_AUDIT.md`  

---

## 1. Architectural Guardrails & Ground Rules

1. **Classroom Live is an orchestration layer, NOT a new game engine.**  
   All gameplay is executed via existing game engines, `QuestionRenderer`, and `PlayGameRoute`.
2. **Authoritative Post-Commit Publication:**  
   Level attempts are evaluated and committed to PostgreSQL **before** broadcasting score updates.
3. **Single New Database Table:**  
   Only `live_sessions` is added. Ephemeral presence is stored in RAM/Redis, never in SQL tables.
4. **Database-Enforced Concurrency Constraint:**  
   Partial unique index guarantees at most **one active session** per Activity.
5. **Short-Lived One-Time Ticket Handshake:**  
   No long-lived JWTs in WebSocket URLs. Tickets expire in 60s and are consumed on first use.
6. **Multi-Worker Production Readiness:**  
   `LiveEventBroker` uses Redis Pub/Sub in production and In-Memory in dev/pytest.
7. **Strict State Machine:**  
   Only valid transitions permitted; `ENDED` is strictly terminal.

---

## 2. Revised Sub-Phase Roadmaps (T12.1 → T12.8)

### Phase T12.1: Foundation & Data Model (`LiveSession`)

#### Objective
Establish the minimal database schema for `LiveSession`, enforce the single-active-session database invariant, and define Pydantic schemas.

#### Affected Files & Modules
- `backend/app/models.py`: Add `LiveSession` model.
- `backend/app/schemas.py`: Add `LiveSessionCreateIn`, `LiveSessionOut`, `LiveSessionTicketOut`, `LiveSnapshotOut`.
- `backend/app/main.py`: Include `ensure_live_session_table` in schema compatibility checks.

#### Database Schema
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

-- Indices
CREATE INDEX ix_live_sessions_activity_id ON live_sessions(activity_id);
CREATE INDEX ix_live_sessions_classroom_id ON live_sessions(classroom_id);
CREATE INDEX ix_live_sessions_status ON live_sessions(status);

-- Database Invariant: At most 1 active session per Activity
CREATE UNIQUE INDEX uq_live_session_single_active 
ON live_sessions (activity_id) 
WHERE status IN ('waiting', 'live', 'paused');
```

#### API Endpoints
- `POST /api/teacher/activities/{activity_id}/live`:
  - Validates teacher ownership.
  - Checks if an active session already exists for this activity. If yes, returns error or requires explicit termination.
  - Generates a unique 6-character code (`session_code`).
  - Creates and commits `LiveSession` with `status = "waiting"`.
- `GET /api/teacher/live/sessions/{session_id}`:
  - Fetches session metadata and related activity snapshot details.
- `GET /api/live/sessions/code/{code}`:
  - Public/student preview of a live session.

#### Acceptance Criteria
- Database successfully enforces that attempting to create a second active session on the same activity raises an integrity error.
- Unique session code generated is collision-safe.

---

### Phase T12.2: Realtime Transport, Event Broker & WebSocket Auth

#### Objective
Implement the `LiveEventBroker` abstraction (Redis for production, In-Memory for dev/tests) and the single-use ticket handshake protocol.

#### Affected Files & Modules
- `backend/app/live_broker.py` [NEW]:
  - `LiveEventBroker` (abstract base class).
  - `RedisLiveBroker` (production multi-worker pub/sub).
  - `InMemoryLiveBroker` (development and pytest in-memory manager).
- `backend/app/routers/live.py` [NEW]:
  - `POST /api/live/sessions/{session_id}/ticket`: Issue short-lived ticket.
  - `GET /api/live/sessions/{session_id}/snapshot`: Authoritative snapshot.
  - `WebSocket /api/live/ws/{session_id}`: Ticket-authenticated WebSocket endpoint.

#### Ticket Authentication Protocol
1. Client calls `POST /api/live/sessions/{session_id}/ticket` with `Authorization: Bearer <jwt>`.
2. Server validates user and ensures user is not a removed member (`status != 'removed'`).
3. Server generates single-use ticket: `tkt_<uuid_hex>` with TTL = 60s.
4. Ticket stored in Redis / memory map: `{ "user_id": user.id, "session_id": session_id, "is_teacher": ... }`.
5. Client opens WebSocket connection: `ws://.../api/live/ws/{session_id}?ticket=tkt_xxx`.
6. Server validates and **immediately deletes** the ticket (preventing replay attacks).

#### Redis Failure & Resilience
- If Redis connection fails, the broker logs `[REDIS_UNAVAILABLE]`.
- Existing connected WebSockets stay connected.
- Clients can fall back to snapshot fetch (`GET /api/live/sessions/{session_id}/snapshot`).
- **PostgreSQL data remains 100% intact.**

#### Acceptance Criteria
- Long-lived JWT is never exposed in the WebSocket URL.
- Reusing an expired or already-used ticket is rejected with WebSocket close code `4401`.

---

### Phase T12.3: Teacher Live Controls & Dashboard

#### Objective
Build the Teacher Live Control Room with real-time participant roster, explicit lifecycle state transitions, and responsive controls.

#### Affected Files & Modules
- `src/pages/teacher/LiveTeacherRoomPage.tsx` [NEW]: Teacher live control room.
- `src/pages/teacher/ActivityDetailPage.tsx`: Add "Bắt đầu Live" launch button.
- `src/services/api.ts`: Add live teacher API methods.

#### Explicit Lifecycle Transitions & Endpoints
- `POST /api/teacher/live/sessions/{id}/start`:
  - Allowed from: `WAITING`. Target: `LIVE`.
  - Records `started_at = NOW()`.
  - Publishes `session.state_changed: LIVE`.
- `POST /api/teacher/live/sessions/{id}/pause`:
  - Allowed from: `LIVE`. Target: `PAUSED`.
  - Publishes `session.state_changed: PAUSED`.
- `POST /api/teacher/live/sessions/{id}/resume`:
  - Allowed from: `PAUSED`. Target: `LIVE`.
  - Publishes `session.state_changed: LIVE`.
- `POST /api/teacher/live/sessions/{id}/end`:
  - Allowed from: `WAITING`, `LIVE`, `PAUSED`. Target: `ENDED`.
  - Records `ended_at = NOW()`.
  - Publishes `session.state_changed: ENDED`.
- `POST /api/teacher/live/sessions/{id}/kick/{user_id}`:
  - Disconnects student WebSocket and prevents rejoining.
- `POST /api/teacher/live/sessions/{id}/broadcast`:
  - Sends announcement banner to student screens.

#### Invalid Transitions Handled
- `ENDED` ──► Any: Returns `400 Bad Request` ("Phiên Live đã kết thúc và không thể mở lại").
- `PAUSED` ──► `PAUSED`: No-op / `400 Bad Request`.

#### Acceptance Criteria
- State machine rejects all invalid transitions.
- Teacher controls propagate to student screens within $p95 \le 200\text{ms}$.

---

### Phase T12.4: Student Live Experience & Self-Paced Gameplay

#### Objective
Deliver a synchronous live gameplay experience for students while preserving existing game engines and self-paced progression.

#### Affected Files & Modules
- `src/pages/live/LiveStudentRoomPage.tsx` [NEW]: Student live experience component.
- `src/pages/PlayGameRoute.tsx`: Support `liveSessionId` context.
- `src/components/game-engines/QuestionRenderer.tsx`: Full-screen unclosable pause overlay.
- `backend/app/routers/attempts.py`: Hook to publish live progress **after** DB commit.

#### Gameplay Integration
1. Student enters Lobby: Sees waiting animation until teacher clicks Start.
2. Upon `session.state_changed: LIVE`: Student automatically enters level 1.
3. Students progress **self-paced** through levels within the live window.
4. When student submits an attempt:
   - Evaluated server-side via `evaluate_game_answer`.
   - `Attempt` record inserted.
   - `ActivityParticipant.score = max(score, previous_score)`.
   - `db.commit()` executes.
   - `LiveEventBroker.publish("participant.progress", payload)` broadcasts to teacher room.
5. If teacher pauses: Gameplay shows blur overlay with "Thầy cô đang tạm dừng bài tập". Inputs disabled.
6. Upon `session.state_changed: ENDED`: Shows celebratory victory podium and final rank.

#### Acceptance Criteria
- Gameplay uses existing engines; server-side grading remains authoritative.
- Student attempt commits to database before broadcast is emitted.

---

### Phase T12.5: Reconnection, State Recovery & Gap Detection

#### Objective
Provide resilient reconnection for mobile devices, backgrounding tabs, and temporary network drops.

#### Technical Protocol
- **Monotonic Sequence**: Server increments integer `seq` on every broadcast.
- **Client Duplicate Detection**: Drops events with `seq <= last_seen_seq`.
- **Client Gap Detection**: If `seq > last_seen_seq + 1`, client requests `/api/live/sessions/{session_id}/snapshot`.
- **Snapshot Endpoint (`GET /api/live/sessions/{session_id}/snapshot`)**:
  - Returns current session status, current student score, and room summary.
- **Reconnection Loop**:
  - Automatically reconnects with exponential backoff (1s, 2s, 4s, 8s).
  - Fetches snapshot to re-hydrate React state without restarting game levels.

#### Acceptance Criteria
- Reloading the page or waking phone from sleep immediately recovers live session state without loss of progress.

---

### Phase T12.6: Security Hardening & Authorization Audit

#### Objective
Audit and enforce all security boundaries against IDOR, privilege escalation, and token leakage.

#### Security Checks
1. **Teacher IDOR**: Every teacher control endpoint verifies `classroom.teacher_id == current_user.id` or `current_user.role == 'admin'`.
2. **Removed Member Blocking**: Students with `ClassroomMember.status in ['removed', 'blocked']` cannot obtain a ticket (`403 Forbidden`).
3. **No Solution In Payloads**: WebSockets never broadcast question answers or solutions.
4. **Rate Limiting**: WebSocket connections limited to 10 incoming messages per second per client.

#### Acceptance Criteria
- All unauthorized access attempts are blocked and logged.

---

### Phase T12.7: Automated Test Suite

#### Objective
Construct a dedicated test suite verifying functional, security, and edge-case behaviors.

#### Test File: `backend/tests/test_t12_classroom_live.py`
Target: $\ge 25$ assertions covering:
1. `test_create_live_session`: Teacher creates session in `waiting` status.
2. `test_duplicate_active_session_prevented`: Database constraint blocks second active session on same activity.
3. `test_ticket_issuance_and_single_use`: Ticket expires or cannot be used twice.
4. `test_removed_member_cannot_get_ticket`: Removed student receives 403.
5. `test_teacher_lifecycle_transitions`: `waiting -> live -> paused -> live -> ended`.
6. `test_invalid_transition_rejected`: Cannot resume ended session.
7. `test_post_commit_attempt_broadcast`: Score broadcast only occurs after successful DB commit.
8. `test_snapshot_resync`: Snapshot returns authoritative state during reconnect.
9. `test_teacher_idor_blocked`: Teacher B cannot control Teacher A's session.

#### Acceptance Criteria
- `pytest backend/tests/test_t12_classroom_live.py` passes 100%.
- Full test suite passes with zero regressions (`>= 180 passed`).

---

### Phase T12.8: Mobile Responsive QA & Edge Case Validation

#### Objective
Verify that teacher and student live views render cleanly across all target mobile screen widths.

#### Verification Dimensions
- Phones: 320px, 360px, 375px, 390px, 414px, 430px.
- Tablets: 768px, 820px, 1024px.
- Touch targets $\ge 44 \times 44$ px on all controls.
- Viewport uses `100dvh` to avoid mobile address bar cutoffs.
- Pause overlay blocks 100% of viewport without scrolling leaks.

---

## 3. Measurable Benchmark Targets

| Metric | Staging Target | Production Target |
| :--- | :--- | :--- |
| **Teacher Control Latency** | $p95 \le 200\text{ms}$ | $p95 \le 200\text{ms}$ |
| **Attempt Broadcast Latency** | $p95 \le 300\text{ms}$ | $p95 \le 300\text{ms}$ |
| **Concurrent Capacity** | 50 students per room | 100+ students per room |
| **Polling Overhead** | 0 requests during gameplay | 0 requests during gameplay |

---

## 4. Final Rule

**AUDIT / PLAN ONLY — DO NOT IMPLEMENT.**
No source code, migrations, or dependencies will be altered until explicit user authorization is provided.
