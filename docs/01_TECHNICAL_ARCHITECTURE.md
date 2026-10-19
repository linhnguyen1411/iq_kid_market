# TÀI LIỆU KIẾN TRÚC KỸ THUẬT (TECHNICAL ARCHITECTURE)
## DỰ ÁN: IQ KIDS MARKET (NỀN TẢNG GIÁO DỤC TRÍ TUỆ & CHỢ GAME HỌC TẬP)

> **Phiên bản:** 2.0 (Chuẩn hóa)  
> **Tác giả:** Technical Leader & Senior Solutions Architect  
> **Cập nhật lần cuối:** 19/10/2026  
> **Nguồn đối chiếu:** Codebase thực tế tại `backend/app/`, `src/`, `scripts/`, `backend/alembic/`

---

## 1. TỔNG QUAN HỆ THỐNG (SYSTEM OVERVIEW)

IQ Kids Market là nền tảng EdTech kết hợp Game-based Learning dành cho học sinh từ Mầm non đến Tiểu học (Lớp 1 - 5), tích hợp Chợ học liệu số, Không gian Giáo viên (Lớp học trực tuyến & sổ điểm thông minh), Lập trình Scratch và Phòng thi đấu trực tiếp (Live Classroom).

### 1.1. Sơ Đồ Kiến Trúc Tổng Thể (High-Level Architecture)

```
                       [ Trình duyệt Web / Tablet / PWA Mobile ]
                                         │
                                         ▼ HTTPS / WSS
                                 [ Cloudflare CDN & WAF ]
                                         │
                                         ▼ Port 443 / 80
                          [ Nginx Reverse Proxy (VPS) ]
                                         │
            ┌────────────────────────────┴────────────────────────────┐
            ▼ Static Files (/dist)                                    ▼ API / WebSocket Reverse Proxy
   [ React 18 + Vite SPA ]                                     [ Uvicorn ASGI Server ]
   - React Router DOM v7                                       - Python 3.12 + FastAPI
   - Tailwind CSS                                              - Port 8005 (Local) / 8000 (VPS)
   - Lucide Icons + Blockly                                    - PID Managed / SIGHUP Zero-Downtime
                                                                      │
            ┌─────────────────────────────────────────────────────────┼─────────────────────────────────────────┐
            ▼                                                         ▼                                         ▼
   [ PostgreSQL Native ]                                     [ LiveBroker Memory ]                     [ External Services ]
   - Database: iqkids_db                                     - In-Memory WebSockets                    - Gemini GenAI 1.5/2.0
   - Alembic Migrations (0001 - 0015)                        - Pub/Sub Room Manager                    - VietQR / Techcombank
   - Strict FKs & Financial Invariants                       - Realtime Student Leaderboard            - Cloudflare CDN
```

---

## 2. KIẾN TRÚC BACKEND (FASTAPI & PYTHON)

### 2.1. Cấu Trúc Mã Nguồn Backend (`backend/app/`)
- `main.py`: Khởi tạo FastAPI Application, cấu hình CORS, middleware ghi log, đăng ký các Routers và lifecycle sự kiện startup (kiểm tra kết nối DB, kiểm tra Currency Migration).
- `models.py`: Khai báo 20+ SQLAlchemy Data Models phản ánh trực tiếp schema PostgreSQL.
- `schemas.py`: Khai báo Pydantic Schemas (v2) phục vụ Request Validation và Response Serialization.
- `database.py`: Quản lý SQLAlchemy Engine, `SessionLocal`, Context Manager `get_db`. Hỗ trợ PostgreSQL (Production) và SQLite (Local/Pytest).
- `auth.py`: Tiện ích mã hóa mật khẩu (`passlib.context.CryptContext` với bcrypt), sinh JWT Access Token (hạn 7 ngày) và Refresh Token (hạn 30 ngày).
- `financial_service.py`: Engine xử lý biến động số dư ví (Double-entry ledger), đảm bảo các bất biến tài chính (`Financial Invariants`), khóa bi quan (`with_for_update`).
- `idempotency_service.py`: Middleware/Service kiểm soát chống lặp lệnh thanh toán và mua hàng thông qua `Idempotency-Key`.
- `live_broker.py`: Quản lý kết nối WebSocket cho phòng học trực tiếp (`LiveSession`), theo dõi nhịp tim (Heartbeat) và broadcast tiến độ học sinh thời gian thực.
- `deterministic_verifier.py`: Trình thẩm định tính toán và logic bất biến cho ngân hàng câu hỏi tự động.
- `ai_content.py`: Tích hợp Google Gemini API sinh học liệu câu hỏi trắc nghiệm / ghép cặp hàng loạt theo khung chuẩn bộ GD&ĐT.

### 2.2. Phân Hệ Routers (`backend/app/routers/`)
1. **`auth.py`**:
   - `POST /api/auth/register`: Đăng ký tài khoản (`student`, `teacher`, `parent`).
   - `POST /api/auth/login`: Xác thực và cấp Access Token + Refresh Token.
   - `POST /api/auth/guest`: Đăng ký tài khoản 1-click cho học sinh trải nghiệm nhanh, tự động cấp ví và role student.
   - `POST /api/auth/guest/complete-account`: Nâng cấp tài khoản Guest thành chính thức, bảo toàn 100% dữ liệu lớp học, điểm số, lịch sử chơi.
   - `GET /api/auth/me`: Lấy thông tin phiên đăng nhập người dùng hiện tại.
2. **`classrooms.py`**:
   - Quản trị lớp học phía giáo viên: `GET /api/teacher/classes`, `POST /api/teacher/classes`, `GET /api/teacher/classes/{id}`.
   - Quản lý hoạt động/bài tập: `POST /api/teacher/classes/{id}/activities`, `POST /api/teacher/activities/{id}/close`, `POST /api/teacher/activities/{id}/reopen`.
   - Quản lý học sinh: `DELETE /api/teacher/classes/{id}/members/{user_id}`, `PATCH /api/teacher/classes/{id}/members/{user_id}/display-name`.
   - Sổ điểm & Ma trận tiến độ: `GET /api/teacher/classes/{id}/matrix`, `POST /api/teacher/activities/{act_id}/grade/{user_id}`, `GET /api/teacher/classes/{id}/export-matrix` (Xuất file CSV UTF-8 BOM).
3. **`join.py`**:
   - Học sinh vào lớp: `GET /api/join/class/{code}` (Preview không lộ danh sách học sinh), `POST /api/join/class/{code}` (Chặn Role Giáo viên, HTTP 400).
   - Học sinh vào bài tập: `GET /api/join/activity/{code}`, `POST /api/join/activity/{code}`.
   - Tra cứu danh sách lớp & bài tập của học sinh: `GET /api/student/classrooms`, `GET /api/student/activities`.
4. **`live.py`**:
   - Khởi tạo phòng học trực tiếp: `POST /api/teacher/live/start`.
   - WebSocket Realtime: `/ws/live/{code}` phục vụ đồng bộ câu hỏi, tính điểm tức thời, xếp hạng và phát sóng tin nhắn của giáo viên.
5. **`attempts.py`**:
   - Nộp bài tập & lưu kết quả: `POST /api/attempts/submit`.
   - Xác thực điểm số, cộng XP, thưởng sao xu (Currency) và ghi nhận nhiệm vụ hàng ngày (`DailyQuest`).
6. **`wallet.py`**:
   - Nạp tiền VietQR: `POST /api/wallet/create-topup-intent`.
   - Mua học liệu / game: `POST /api/wallet/purchase-game` (Hỗ trợ Idempotency-Key).
   - Lịch sử ví: `GET /api/wallet/transactions`.
7. **`admin.py`**:
   - Quản trị hệ thống, duyệt game, cấu hình nền tảng (`platform_settings`), AI Batch Question Generator.

---

## 3. KIẾN TRÚC FRONTEND (REACT & VITE)

### 3.1. Cấu Trúc Mã Nguồn Frontend (`src/`)
- `src/main.tsx`: Entry point React 18, khai báo Router Provider với Lazy Loading các phân hệ lớn nhằm tối ưu bundle size.
- `src/layouts/`:
  - `AppShell.tsx`: Bọc context toàn cục, quản lý nạp dữ liệu game và giỏ hàng.
  - `Header.tsx`: Thanh điều hướng đầu trang, tích hợp phân quyền hiển thị (Ẩn nút "Vào lớp" với Giáo viên, hiển thị nút "Không gian Giáo viên").
  - `NavigationTabs.tsx`: Thanh tab phân hệ chính ("Lớp Của Em" cho Học sinh, "Quản Lý Lớp" cho Giáo viên).
  - `MobileBottomNav.tsx`: Điều hướng chuẩn mobile cho màn hình cảm ứng / PWA.
- `src/pages/`:
  - `teacher/`: `TeacherDashboardPage.tsx`, `ClassroomDetailPage.tsx` (Bố cục Left Menu Sidebar), `CreateActivityModal.tsx`, `ActivityDetailPage.tsx`, `LiveTeacherRoomPage.tsx`.
  - `student/`: `StudentClassesPage.tsx` (Trung tâm Lớp học của em: Tab Lớp học & Tab Bài tập từ thầy cô).
  - `join/`: `JoinCodeInputPage.tsx`, `JoinClassPage.tsx`, `JoinActivityPage.tsx`.
  - `live/`: `LiveStudentRoomPage.tsx`.
  - `admin/` & `admin-cms/`: `AdminPage.tsx`, `AdminCmsPage.tsx`.
  - `scratch/`: `ScratchPage.tsx` tích hợp bộ mô phỏng khối lệnh Blockly & Canvas.
- `src/services/api.ts`: HTTP Client Axios cấu hình interceptor tự động đính kèm `Authorization: Bearer <token>`, quản lý đồng bộ API namespace (`api.auth`, `api.teacher`, `api.student`, `api.wallet`, ...).
- `src/context/AuthContext.tsx`: Quản lý trạng thái xác thực (`user`, `token`, `role`, `isGuest`), lưu trữ localStorage và tự động phục hồi phiên.

---

## 4. KIẾN TRÚC CƠ SỞ DỮ LIỆU (DATABASE ARCHITECTURE)

Hệ thống sử dụng **PostgreSQL 14+** (với Alembic quản lý version migrations).

### 4.1. Danh Sách Migrations (`backend/alembic/versions/`)
1. `0001_initial_schema_and_indexes.py`: Khởi tạo các bảng `users`, `wallets`, `wallet_transactions`, `games`, `levels`, `attempts`.
2. `0004_add_daily_quests_and_spins.py`: Bổ sung bảng `daily_quests` và `lucky_wheel_spins`.
3. `0005_add_course_and_exercise_type.py`: Hỗ trợ kiểu bài tập khóa học.
4. `0006_add_scratch_projects_table.py`: Bổ sung bảng `scratch_projects`.
5. `0007_add_game_versions_table.py`: Quản lý version bất biến của game (`game_versions`).
6. `0008_add_questions_table.py`: Bảng câu hỏi chi tiết `questions` phục vụ ngân hàng câu hỏi.
7. `0009_add_game_blueprints_table.py`: Bản thiết kế game mẫu `game_blueprints`.
8. `0010_add_quality_score_to_game_versions.py`: Đánh giá chất lượng version.
9. `0011_add_course_purchases_and_topup_intent.py`: Mua khóa học và bảng ý định nạp tiền `topup_intents`.
10. `0012_add_classroom_and_activity_tables.py`: Bổ sung hệ thực thể lớp học: `classrooms`, `classroom_members`, `classroom_activities`, `activity_participants`, `platform_settings`.
11. `0013_financial_invariants_and_ledger.py`: Thắt chặt toàn vẹn tài chính, ràng buộc khóa ngoại, trường `reference_type`, `reference_id` cho ledger.
12. `0014_add_idempotency_keys_table.py`: Bổ sung bảng `idempotency_keys` lưu vết request hash và response payload.
13. `0015_add_teacher_feedback_to_activity_participants.py`: Bổ sung cột `teacher_feedback` và `teacher_graded_at` vào bảng `activity_participants`.

---

## 5. CƠ CHẾ BẢO MẬT & BẤT BIẾN TÀI CHÍNH (SECURITY & INVARIANTS)

1. **Kiểm Soát Phân Quyền (RBAC)**:
   - Giáo viên (`role == "teacher"`): Toàn quyền trên lớp học do mình tạo ra (`teacher_id == current_user.id`), bị cấm tham gia lớp với vai trò học sinh (`HTTP 400`).
   - Học sinh (`role == "student"`): Chỉ xem được lớp và bài tập đã tham gia, không thể truy cập router `/api/teacher/*` (`HTTP 403`).
   - Ngăn chặn IDOR: Giáo viên A không thể xem, sửa hoặc xóa dữ liệu lớp học của Giáo viên B (Trả về `404 Not Found`).
2. **Khóa Phiên Bản Bất Biến (Immutable Snapshot)**:
   - Khi bài tập được giao cho lớp, hệ thống tự động khóa phiên bản `GameVersion` tại thời điểm đó (`snapshot_version_id`). Dù game trên chợ có cập nhật hay sửa đổi, đề bài của học sinh trong lớp vẫn giữ nguyên vẹn 100%.
3. **Bất Biến Tài Chính (Financial Invariants - T13)**:
   - Không số dư âm (`balance >= 0`).
   - Mọi giao dịch thay đổi số dư đều có bản ghi `wallet_transactions` ghi rõ `balance_before` và `balance_after`.
   - Khóa hàng (`SELECT FOR UPDATE`) khi thực hiện giao dịch nạp/trừ tiền để ngăn ngừa Race Condition.
   - Idempotency-Key: Ngăn chặn trừ tiền 2 lần khi người dùng bấm mua liên tiếp hoặc mạng chập chờn.
