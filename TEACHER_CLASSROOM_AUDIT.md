# BÁO CÁO AUDIT KIẾN TRÚC & HỆ THỐNG: TEACHER EXPERIENCE + CLASSROOM
**Dự án:** IQ Kid Market  
**Giai đoạn:** Phase T1 — Read-Only Architectural Audit & Planning  
**Thời điểm thực hiện:** 26/09/2026  
**Trạng thái codebase:** 165 backend tests passed (100%), `npx tsc --noEmit` 0 errors, `npm run build` production thành công.

---

## 0. ĐỐI CHIẾU CÁC TÀI LIỆU NỀN TẢNG (CONTEXT & SECURITY REPOSITORIES)

Toàn bộ phân tích dưới đây đã được đối chiếu chặt chẽ với các văn kiện kiến trúc và bảo mật trước đó:
- `CONTENT_ARCHITECTURE_AUDIT.md` (Phân định Question Bank, Game Draft, và Immutable Snapshot `GameVersion`).
- `CONTENT_IMPLEMENTATION_PLAN.md` (Dual-hash chống trùng, sanitization phía học sinh, server-side grading).
- `VERIFICATION_AUDIT.md` (Quy trình kiểm thử hồi quy 10 base engines).
- `PHASE_0_SECURITY_PLAN.md` & `PHASE_0_SECURITY_REPORT.md` (Kiểm toán quyền hạn JWT, HttpOnly cookies, RBAC).
- `SECURITY_DATA_TRANSACTION_AUDIT.md` (Giao dịch ví với `with_for_update()`, chống race-condition).
- Hồ sơ Remediation R01 → R14 (Chống IDOR, chống can thiệp client-side grading, bảo mật dữ liệu trẻ em).
- Các models: `User`, `Wallet`, `Game`, `GameVersion`, `Attempt`, `Purchase`, `Question`, `ScratchCourse` (Scratch/Coding giữ nguyên boundary).
- Các routers: `auth`, `games`, `attempts`, `admin`, `wallet`, `scratch`.
- Các frontend pages: `/` (`HomeRoute`), `/cho-game` (`MarketplaceRoute`), `/choi/:gameId` (`PlayGameRoute`), `/ho-so` (`ProfileRoute`), `/admin/*` (`AdminCmsPage`), `/studio` (`AdminPage`).

---

## 1. TỔNG QUAN HIỆN TRẠNG HỆ THỐNG (CURRENT ARCHITECTURE)

Sau các đợt củng cố bảo mật R01-R14 và chuẩn hóa nội dung, IQ Kid Market đang vận hành trên các trụ cột kiến trúc vững chắc:
1. **10 Base Game Engines & Trọng tài Server-side:**
   - 10 Game Engines cốt lõi: `quiz`, `matching`, `sequence`, `memory`, `flashcard`, `language`, `observation`, `sorting`, `math`, `logic_grid`.
   - Toàn bộ việc chấm điểm được thực thi tập trung trên máy chủ tại `backend/app/game_evaluator.py`. Client không thể tự quyết định điểm số (`score`), trạng thái hoàn thành (`completed`), hay phần thưởng (`xpAwarded`, `coinReward`).
   - Phân hệ `coding` và `scratch` hoàn toàn độc lập, không thuộc 10 Base Game Engines và không bị xáo trộn bởi phân hệ Classroom.
2. **Làm sạch dữ liệu hiển thị (Learner Sanitization):**
   - API `GET /api/games/{game_id}` và danh sách Marketplace tự động tước bỏ toàn bộ trường đáp án (`correct_answer`, `matched_pairs`, `solution_order`...) đối với học sinh và khách vãng lai qua `schemas.sanitize_game_levels_for_learner`.
3. **Phân định rõ ràng Marketplace vs Training Course:**
   - Marketplace Game (`models.Game`) và Scratch Training Course (`models.ScratchCourse`) là hai sản phẩm khác nhau với bảng lưu quyền sở hữu riêng biệt (`purchases` vs `course_purchases`).
4. **Question Bank là Canonical Reusable Content Layer:**
   - `models.Question` lưu trữ câu hỏi dùng chung, hỗ trợ dual-hash (`content_hash`, `normalized_hash`) chống trùng lặp, phân quyền tác giả (`creator_id`) và phạm vi (`private` vs `system`).
5. **Game Đã Xuất Bản Là Snapshot Bất Biến (Immutable Content Snapshot):**
   - Bảng `models.GameVersion` lưu trữ các phiên bản game (`draft`, `pending_review`, `published`, `archived`).
   - Khi game được Admin duyệt, bản ghi `GameVersion` chuyển thành `published` với snapshot `levels` đóng băng.
6. **Teacher = Creator Được Thống Nhất:**
   - Người dùng có `role in ['teacher', 'creator']` có cùng quyền hạn tạo game, import JSON từ ChatGPT/Gemini bên ngoài, tự chơi miễn phí game của mình, submit lên Marketplace để Admin duyệt.
   - Creator không sử dụng AI nội bộ (AI Generation chỉ dành cho Admin).

---

## 2. AUDIT CÁC MODEL HIỆN CÓ (EXISTING MODELS)

| Model | File | Mục đích & Trường dữ liệu quan trọng | Đánh giá tái sử dụng cho Classroom |
| :--- | :--- | :--- | :--- |
| `User` | `models.py:11` | `id`, `username`, `password_hash`, `name`, `role` (`student`/`teacher`/`creator`/`admin`), `grade`, `avatar`, `xp`, `level`, `streak`, `wallet` | Tái sử dụng 100%. Bổ sung `is_guest: bool = False` để hỗ trợ Guest Account onboarding. |
| `Wallet` & `WalletTransaction` | `models.py:35, 49` | `balance`, `currency`, `amount`, `type`, `detail`, `created_at` (hỗ trợ `with_for_update()`) | Tái sử dụng cho tính năng trả phí Classroom Entitlement (trừ Sao IQ khi mở/gia hạn lớp). |
| `Game` | `models.py:79` | `id`, `title`, `description`, `price`, `template_code`, `creator_id`, `review_status`, `is_published`, `levels` (JSONB) | Tái sử dụng làm Content Source. |
| `GameVersion` | `models.py:117` | `id` (`gv_<hash>`), `game_id`, `version_num`, `status`, `levels` (JSONB snapshot), `quality_score`, `published_at` | **Tái sử dụng làm Content Snapshot bất biến** cho hoạt động lớp học. |
| `Attempt` | `models.py:181` | `id`, `user_id`, `game_id`, `game_version_id`, `level_num`, `score`, `completed`, `duration_secs`, `created_at` | Tái sử dụng làm log chi tiết từng màn chơi. Bổ sung `activity_id` làm khóa ngoại tùy chọn. |
| `Purchase` | `models.py:162` | `user_id`, `game_id`, `game_version_id`, `purchased_price` | Kiểm tra quyền Teacher dùng game Marketplace đã mua để giao bài. |
| `Question` | `models.py:373` | `id`, `engine_code`, `prompt`, `data` (JSONB), `creator_id`, `visibility` (`private`/`system`) | Tái sử dụng làm nguồn chọn câu hỏi để tạo bài học. |
| `ScratchCourse` | `models.py:223` | `id`, `title`, `lessons` | Sẵn sàng mở rộng làm `source_type='training_course'` trong tương lai. |

> **Kết luận:** Hiện tại hệ thống **chưa có** các bảng `classrooms`, `classroom_members`, `classroom_activities`, `activity_participants`. Cần thiết kế bổ sung theo mô hình additive migration.

---

## 3. AUDIT API HIỆN CÓ (EXISTING APIS)

1. **Auth & Identity (`routers/auth.py` & `session.py`):**
   - `POST /api/auth/register`: Đăng ký tài khoản (hỗ trợ student, teacher, creator).
   - `POST /api/auth/login`: Đăng nhập bằng JWT (Access Token 24h + HttpOnly Cookie Refresh Token 7 ngày) kèm rate-limit chống brute-force.
   - `POST /api/auth/refresh`: Cấp lại token.
   - `GET /api/auth/me`: Lấy thông tin user hiện tại từ JWT.
   - `POST /api/auth/change-password`: Đổi mật khẩu.
   - `PUT /api/auth/profile`: Cập nhật tên, avatar, khối lớp.
2. **Game & Content (`routers/games.py` & `admin.py`):**
   - `GET /api/games`: Danh sách Marketplace (lọc theo grade, category, search, sanitized).
   - `GET /api/games/mine`: Lấy game do chính tác giả tạo.
   - `GET /api/games/{id}`: Chi tiết game (sanitized nếu là học sinh).
   - `POST /api/admin/games`: Tạo game mới (manual builder, dành cho admin/teacher/creator).
   - `POST /api/admin/games/upload`: Import JSON bên ngoài không dùng AI token.
   - `POST /api/admin/games/{id}/update`: Cập nhật game (tự tạo bản nháp GameVersion).
3. **Gameplay & Attempts (`routers/attempts.py`):**
   - `POST /api/attempts/submit`: Nộp bài chơi game, chấm điểm server-side, idempotency key qua `clientAttemptId`.
   - `GET /api/attempts/history`: Lịch sử chơi game cá nhân (bảo vệ chống IDOR).
4. **Question Bank (`routers/questions.py`):**
   - `GET /api/questions`: Lấy danh sách câu hỏi (Creator chỉ xem được của mình + system, học sinh bị chặn 403).

---

## 4. AUDIT FRONTEND ROUTING HIỆN CÓ (EXISTING FRONTEND ROUTES)

- `/`: Trang chủ (`LandingPage`)
- `/cho-game`: Marketplace (`MarketplacePage`)
- `/scratch`: Học viện Scratch (`ScratchPage`)
- `/bang-vang`: Bảng xếp hạng (`LeaderboardPage`)
- `/vi-xu`: Ví tiền Sao IQ (`WalletPage`)
- `/ho-so`: Hồ sơ người dùng (`ProfilePage`)
- `/studio`: Studio sáng tạo tác giả (`AdminPage`)
- `/choi/:gameId`: Màn chơi thực tế (`PlayGameRoute` / `QuestionRenderer`)
- `/admin/*`: Quản trị CMS (`AdminCmsPage`)

---

## 5. THÀNH PHẦN TÁI SỬ DỤNG CAO (REUSABLE COMPONENTS)

1. **QuestionRenderer & 10 Base Engines (`src/components/QuestionRenderer.tsx`):**
   - Tái sử dụng 100% cho gameplay của học sinh khi làm bài tập trên lớp (`PlayGameRoute`). Không cần viết lại giao diện chơi game.
2. **Hệ thống âm thanh & SoundContext (`src/context/SoundContext.tsx`):**
   - Sẵn sàng cung cấp SFX tương tác cho phòng học (đúng/sai, hoàn thành bài, nộp bài).
3. **AuthContext & HttpOnly Token Lifecycle (`src/context/AuthContext.tsx`):**
   - Sẵn sàng hỗ trợ auto-login ngay sau khi tạo Guest Account và đồng bộ session.
4. **Giao diện Hồ sơ Cá nhân (`ProfilePage.tsx`):**
   - Tái sử dụng cho trang `/my`, bổ sung block "Hoàn thiện tài khoản" khi `user.is_guest == true`.

---

## 6. KHOẢNG TRỐNG KIẾN TRÚC & PHÁT HIỆN RỦI RO (GAPS & SECURITY AUDIT)

### 6.1. Khoảng trống về Classroom & Activity
- **Chưa có bảng dữ liệu lớp học và hoạt động:** Cần thêm `Classroom`, `ClassroomMember`, `ClassroomActivity`, `ClassroomActivityParticipant`.
- **Cơ chế Snapshot:** Khi Teacher chọn game để giao bài, nếu chỉ lưu `game_id`, khi Teacher sửa game trong Studio thì học sinh đang làm bài sẽ bị thay đổi câu hỏi giữa chừng.
  - **Khắc phục:** `ClassroomActivity` **bắt buộc** lưu cả `source_type`, `source_id` (`game_id`) và `snapshot_version_id` (`game_version_id`). Khi khởi tạo hoạt động, hệ thống resolve phiên bản `published` hiện hành và khóa cứng `snapshot_version_id`.
- **Đa dạng hóa nguồn học liệu (`source_type`):**
  - Hỗ trợ `source_type in ['game', 'training_course', 'question_set']`. Ở Phase MVP, tập trung ưu tiên tối đa `game`, nhưng schema phải mở sẵn cho `training_course` và `question_set`.

### 6.2. Khoảng trống về Guest Account & Fast Join UX
- Hiện tại `POST /api/auth/register` yêu cầu `username` và `password`. Nếu bắt học sinh tiểu học điền form dài trước khi vào lớp thì sẽ làm gãy trải nghiệm "vào học trong 1 phút".
- **Khắc phục:** Thêm endpoint `POST /api/auth/guest` tối giản:
  - Chỉ cần `display_name` (ví dụ "Nguyễn An").
  - Server tự tạo `username = guest_<ts>_<hex>`, mật khẩu ngẫu nhiên an toàn, `name = display_name`, `role = student`, `is_guest = True`.
  - Server tự cấp ví 0 Sao IQ, cấp JWT Access + Refresh token, trả về session hoàn chỉnh để học sinh vào học ngay lập tức.
  - Khi học sinh vào `/my`: Hiển thị "Hoàn thiện tài khoản để sử dụng lâu dài" cho phép đặt tên đăng nhập và mật khẩu cá nhân, đổi cờ `is_guest = False` mà không thay đổi `user.id`.

### 6.3. Rủi ro bảo mật IDOR & Cách ly dữ liệu (Security Gaps)
- **Teacher Isolation:** Giáo viên A tuyệt đối không được xem danh sách lớp, sửa bài, hoặc xem điểm số của học sinh trong lớp của Giáo viên B (`403 Forbidden`).
- **Student Isolation:** Học sinh chỉ xem được bài tập của lớp mình đã tham gia, không bao giờ xem được danh sách đầy đủ bạn học khác hay điểm số của bạn khác (trừ trường hợp giáo viên bật `leaderboard_enabled = True` thì chỉ hiển thị bảng xếp hạng tổng kết ẩn danh/nickname).
- **Class Code Enumeration:** Mã lớp (`class_code`) và mã hoạt động (`activity_code`) phải có entropy cao (6-8 ký tự ngẫu nhiên base32 an toàn loại trừ `0/O`, `1/I/l`), có rate-limiting ở endpoint resolve để ngăn chặn dò quét.
- **Race Condition / Concurrency:** Học sinh nhấn "Tham gia" 2 lần liên tiếp không được tạo 2 bản ghi `ClassroomMember` (ràng buộc `UniqueConstraint("classroom_id", "user_id")`).

### 6.4. Khoảng trống về Quản lý Gói / Trả phí Classroom (Wallet Entitlement)
- Theo kiến trúc đã chốt: Classroom là tính năng giá trị gia tăng (trả phí bằng Sao IQ).
- Cần có cấu hình quản trị `platform_settings`:
  - `classroom_enabled`: Bật/tắt tính năng lớp học.
  - `classroom_creation_price`: Số Sao IQ cần để mở lớp (mặc định có thể là 0 cho đợt thử nghiệm ban đầu hoặc mức giá định cấu hình).
  - `classroom_max_students`: Giới hạn số học sinh tối đa mỗi lớp.

---

## 7. ĐÁNH GIÁ TÁC ĐỘNG MIGRATION (MIGRATION IMPACT)

1. **Tính chất Additive (Không phá vỡ dữ liệu cũ):**
   - Bảng `users`: Bổ sung cột `is_guest: Boolean = False` (nullable=False, server_default='false').
   - Bảng `attempts`: Bổ sung cột `activity_id: String(50) = None` (nullable=True, index=True).
   - Thêm mới các bảng:
     - `classrooms`
     - `classroom_members`
     - `classroom_activities`
     - `activity_participants`
     - `platform_settings` (hoặc cấu hình Classroom entitlement)
2. **Khả năng đảo ngược (Reversibility):**
   - Migration viết bằng Alembic (phiên bản `0012`), có hàm `upgrade()` và `downgrade()` hoàn chỉnh, an toàn trên PostgreSQL.
   - Tuyệt đối không dùng `Base.metadata.create_all()` thay thế cho Alembic.

---

## 8. LỘ TRÌNH TRIỂN KHAI ĐỀ XUẤT (RECOMMENDED IMPLEMENTATION ORDER)

1. **Phase 1 — Audit (Hiện tại):** Hoàn thành và chốt tài liệu kiểm toán.
2. **Phase 2 — Data Foundation & Implementation Plan:** Lập kế hoạch kỹ thuật chi tiết (`TEACHER_CLASSROOM_IMPLEMENTATION_PLAN.md`), định nghĩa model SQLAlchemy và Alembic migration.
3. **Phase 3 — Backend Foundation:** Xây dựng Router Classroom, Activities, Join logic, Guest Onboarding, và kiểm thử RBAC/IDOR.
4. **Phase 4 — Teacher Dashboard & Flow "3 Click":** Xây dựng màn hình `/teacher`, danh sách lớp, wizard tạo bài tập tối giản (Chọn Game → Chọn Lớp → Cấu hình & Share URL/Code).
5. **Phase 5 — Student Fast Join Experience:** Xây dựng màn hình `/join/class/:code` và `/join/activity/:code`, luồng chọn "Có tài khoản / Chưa có tài khoản", tạo Guest và tự động đưa vào game.
6. **Phase 6 — Guest Profile & Account Completion (`/my`):** Hoàn thiện hồ sơ, đặt mật khẩu, chuyển đổi Guest → Registered user trên cùng 1 identity.
7. **Phase 7 — Teacher Results & Monitoring:** Bảng theo dõi tiến độ học sinh thời gian thực (polling/refresh), điểm số, tỷ lệ hoàn thành.
8. **Phase 8 — Content Creation Integration:** Kết nối Manual Builder và JSON Import với phân hệ giao bài.
9. **Phase 9 — Paid Classroom Entitlement (Wallet):** Quản lý chi phí Sao IQ mở lớp thông qua cấu hình platform settings.
10. **Phase 10 — Security Hardening & Concurrency Verification:** Kiểm thử Pytest chống tấn công IDOR, race condition, và kiểm tra build frontend production.
