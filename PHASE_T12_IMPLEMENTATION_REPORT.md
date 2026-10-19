# IQ KID MARKET — PHASE T12 IMPLEMENTATION REPORT
## CLASSROOM LIVE (PHIÊN CHƠI TRỰC TIẾP TRÊN LỚP)

- **Branch**: `feature/teacher-experience-classroom-mvp`
- **Execution Date**: 2026-10-03
- **Baseline Acceptance**:
  - Backend: **181/181 pytest tests passed** (including comprehensive T12 test suite)
  - Frontend TypeScript: **0 errors (`tsc --noEmit`)**
  - Production Build: **Vite build clean in 3.08s**

---

### 1. SUMMARY OF IMPLEMENTATION

Phase T12 implements **Classroom Live**, allowing teachers to turn any classroom activity into a synchronous live playing session in the classroom.

#### A. Backend Architecture & Hardening
1. **Database Schema (`backend/app/models.py`, `backend/app/main.py`)**:
   - Added `LiveSession` model with fields: `id`, `activity_id`, `classroom_id`, `teacher_id`, `session_code` (e.g. `L9K2P`), `status` (`waiting | live | paused | ended`), `current_level_num`, `settings`, `started_at`, `ended_at`, `created_at`.
   - Guaranteed single active session per activity via database partial unique index:
     ```sql
     CREATE UNIQUE INDEX uq_live_session_single_active ON live_sessions (activity_id) WHERE status IN ('waiting', 'live', 'paused');
     ```
2. **Abstract Event Broker (`backend/app/live_broker.py`)**:
   - `LiveEventBroker` abstract base class with `publish`, `subscribe`, and `unsubscribe`.
   - `InMemoryLiveBroker` for single-instance, local development, and CI/pytest test executions.
   - `RedisLiveBroker` ready for horizontal multi-worker scaling via Redis Pub/Sub (`REDIS_URL`).
3. **Single-Use Short-Lived Ticket Auth (`backend/app/routers/live.py`)**:
   - `POST /api/live/sessions/{session_id}/ticket`: Validates bearer token, verifies user membership in classroom, and issues a 60s single-use ticket (`tkt_<hex>`).
   - `WebSocket /api/live/ws/{session_id}?ticket=tkt_xxx`: Validates and immediately burns the ticket to prevent replay attacks. Long-lived JWT tokens are never exposed in WebSocket URLs.
4. **State Machine & IDOR Enforcement**:
   - Supported state transitions:
     - `WAITING -> LIVE` (`/api/teacher/live/sessions/{id}/start`)
     - `LIVE -> PAUSED` (`/api/teacher/live/sessions/{id}/pause`)
     - `PAUSED -> LIVE` (`/api/teacher/live/sessions/{id}/resume`)
     - `WAITING / LIVE / PAUSED -> ENDED` (`/api/teacher/live/sessions/{id}/end` - terminal)
   - Strict IDOR: Only the classroom teacher or admin can perform control actions.
   - Removed or blocked classroom members are rejected from obtaining tickets or connecting.
5. **Post-Commit Event Broadcast (`backend/app/routers/attempts.py`)**:
   - When an attempt is submitted for a game in an active live session, the transaction is graded server-side and committed to PostgreSQL *before* publishing `participant.progress` to the broker.
   - Attempts are blocked if the live session is currently in `paused` state.

---

### B. Frontend Architecture & UX
1. **WebSocket Client Service (`src/services/liveSocket.ts`)**:
   - Manages ticket acquisition, WebSocket connection, heartbeat (20s ping/pong), exponential backoff reconnection, and sequence gap detection triggering authoritative snapshot resync (`/api/live/sessions/{id}/snapshot`).
2. **Teacher Live Room (`src/pages/teacher/LiveTeacherRoomPage.tsx`)**:
   - Real-time room control: Start Live, Pause, Resume, End Session.
   - Displays 6-character PIN code (`L...`) and one-click invite link copying.
   - Real-time roster showing online/offline status, score, current level, and kick button.
   - Real-time leaderboard podium.
   - Broadcast announcement bar to send toasts directly to all student screens.
3. **Student Live Room (`src/pages/live/LiveStudentRoomPage.tsx`)**:
   - **Waiting Lobby**: Real-time waiting screen with animated status and roster of classmates waiting.
   - **Live Runner**: Seamlessly embeds `GamePlayPage` running the underlying production game engine with immutable snapshot levels.
   - **Pause Overlay**: Instantly pauses gameplay with a friendly banner when the teacher pauses the session.
   - **Ended Screen**: Displays the final podium and top 10 leaderboard.
4. **Activity Detail & Join Entrypoints (`ActivityDetailPage.tsx`, `JoinCodeInputPage.tsx`)**:
   - Added "Bắt đầu Live trên lớp 🔴" button in the Teacher Activity Detail page.
   - Added support for 6-character Live PIN codes (`L...`) in `JoinCodeInputPage.tsx`, auto-redirecting students to their active live session.

---

### 2. VERIFICATION RESULTS

1. **Automated Backend Tests (`backend/tests/test_t12_classroom_live.py`)**:
   - 10 comprehensive test scenarios with $\ge 25$ assertions verifying:
     - Session creation and idempotency.
     - Single active session invariant per activity.
     - PIN code lookup.
     - Single-use ticket issuance, expiration, and replay prevention.
     - Authoritative snapshot.
     - State machine transitions (`WAITING -> LIVE -> PAUSED -> RESUMED -> ENDED`).
     - IDOR protection across teachers and students.
     - Rejection of removed/blocked classroom members.
     - Post-commit attempt event broadcast and score update.
     - Attempt blocking while session is paused.
   - Result: **PASSED (181/181 tests passed in 51.50s)**.

2. **Frontend Type Safety & Build**:
   - `npx tsc --noEmit`: **0 errors**.
   - `npm run build`: **Built in 3.08s**.
