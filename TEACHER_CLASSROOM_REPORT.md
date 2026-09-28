# BÁO CÁO TỔNG KẾT TRIỂN KHAI: TEACHER EXPERIENCE + CLASSROOM MVP
**IQ Kid Market — Nền tảng Giáo dục Trí tuệ & Game Sáng tạo**
*Ngày hoàn thành:* 26/09/2026 | *Branch:* `feature/teacher-experience-classroom-mvp`

---

## 1. TỔNG QUAN DỰ ÁN & MỤC TIÊU ĐẠT ĐƯỢC

Phase **"Teacher Experience + Classroom MVP"** đã được triển khai hoàn chỉnh từ Cơ sở dữ liệu, Backend APIs, Bảo mật phân quyền, Gamification kết nối Snapshot, đến Giao diện Frontend theo các nguyên lý cốt lõi đã chốt:

1. **Teacher = Creator**: Giáo viên và Người sáng tạo nội dung chia sẻ cùng một bản thể vai trò, không nhân bản thực thể User, sử dụng ví Sao IQ và hồ sơ thống nhất.
2. **Quy tắc 3-Click (≤ 1 phút) cho Thầy Cô**:
   - Bước 1: Chọn lớp học.
   - Bước 2: Chọn trò chơi trí tuệ.
   - Bước 3: Bấm giao bài và nhận ngay link chia sẻ / mã 6 ký tự.
3. **Immutable Snapshot Lock**:
   - Khi giao bài tập, hệ thống khóa cứng `snapshot_version_id` của bản Game đã xuất bản (`GameVersion`).
   - Mọi chỉnh sửa draft sau đó của Creator hoàn toàn **không làm lệch** đề bài hay tiêu chuẩn chấm điểm của học sinh.
4. **Fast Join Mobile-First cho Học sinh**:
   - Không rò rỉ danh sách học sinh ở màn hình chờ (Safe Public Preview).
   - Tham gia cực nhanh bằng **Tài khoản Khách (Guest) 1-Click** (không cần nhập email hay mật khẩu).
   - Tự động nhận JWT và HttpOnly refresh cookie, lưu phiên an toàn.
   - Học sinh làm bài tập qua lớp học được **bỏ qua Paywall** các màn vượt quá `FREE_LEVEL_COUNT`.
5. **Hoàn thiện tài khoản không mất dữ liệu**:
   - Khách có thể nâng cấp thành tài khoản chính thức bất kỳ lúc nào tại `/ho-so` hoặc `/my`.
   - Giữ nguyên `user.id`, điểm kinh nghiệm (XP), cấp độ (Level), chuỗi học (Streak), số dư ví, danh hiệu cúp và lịch sử lớp học.

---

## 2. KIẾN TRÚC HỆ THỐNG & CƠ SỞ DỮ LIỆU

### 2.1. Migration CSDL (`backend/alembic/versions/0012_add_classroom_and_activity_tables.py`)
Đã áp dụng thành công lên PostgreSQL:
- Bảng `classrooms`: `id`, `teacher_id` (FK users.id), `name`, `description`, `grade`, `class_code` (Unique 6 ký tự), `status`, `created_at`.
- Bảng `classroom_members`: `id`, `classroom_id`, `user_id`, `display_name`, `role`, `status`, `joined_at` với ràng buộc `uq_classroom_member (classroom_id, user_id)` đảm bảo tính lũy đẳng (Idempotency).
- Bảng `classroom_activities`: `id`, `classroom_id`, `creator_id`, `source_type`, `source_id`, `snapshot_version_id` (FK game_versions.id), `title`, `description`, `activity_code` (Unique, tiền tố ACT), `status`, `due_date`, `allow_guest`, `max_attempts`, `created_at`.
- Bảng `activity_participants`: `id`, `activity_id`, `user_id`, `display_name`, `status`, `score`, `stars`, `attempt_count`, `first_joined_at`, `last_attempt_at`, `completed_at` với ràng buộc `uq_activity_participant (activity_id, user_id)`.
- Bảng `platform_settings`: lưu cấu hình hệ thống (giá mở lớp `classroom_creation_price_stars = 0` mặc định).
- Cột bổ sung:
  - `users.is_guest`: Boolean, mặc định `False`.
  - `attempts.activity_id`: FK `classroom_activities.id`, cho phép liên kết kết quả nộp bài trực tiếp vào báo cáo tiến độ của giáo viên.

### 2.2. Backend Routers & Bảo Mật

| Endpoint | Quyền hạn | Mô tả |
| :--- | :--- | :--- |
| `POST /api/auth/guest` | Public | Đăng ký Khách 1-click: tạo `User(role='student', is_guest=True)` + ví rỗng + trả JWT |
| `POST /api/auth/complete-account` | Authenticated (Guest) | Đặt username & password, nâng cấp thành tài khoản chính thức mà không đổi `user.id` |
| `GET /api/teacher/classes` | Teacher / Creator / Admin | Danh sách lớp học thuộc quyền sở hữu của Giáo viên (Bảo vệ IDOR) |
| `POST /api/teacher/classes` | Teacher / Creator / Admin | Tạo lớp học mới, sinh mã an toàn không nhầm lẫn (loại trừ `0, O, 1, I, L`) |
| `GET /api/teacher/classes/{id}` | Teacher / Creator / Admin | Chi tiết lớp: danh sách học sinh và danh sách bài tập (Chặn IDOR) |
| `POST /api/teacher/classes/{id}/activities` | Teacher / Creator / Admin | Tạo hoạt động: **Khóa cứng `snapshot_version_id`** của game đã duyệt |
| `GET /api/teacher/activities/{id}` | Teacher / Creator / Admin | Bảng điểm & tiến độ nộp bài của học sinh theo thời gian thực |
| `POST /api/teacher/activities/{id}/close` | Teacher / Creator / Admin | Đóng bài tập khi hết hạn |
| `GET /api/join/class/{code}` | Public | Xem trước lớp học (Không lộ thông tin cá nhân học sinh) |
| `GET /api/join/activity/{code}` | Public | Xem trước bài tập (Tên game, thumbnail, lớp, giáo viên) |
| `POST /api/join/class/{code}` | Authenticated / Guest | Tham gia lớp học (Lũy đẳng, không sinh bản ghi trùng) |
| `POST /api/join/activity/{code}` | Authenticated / Guest | Tham gia bài tập, tự động ghi danh vào lớp và trả về cấu trúc snapshot |
| `POST /api/attempts/submit` | Authenticated / Guest | Chấm điểm máy chủ: nhận `activityId`, bỏ qua paywall, cập nhật `ActivityParticipant` |

---

## 3. GIAO DIỆN NGƯỜI DÙNG (FRONTEND IMPLEMENTATION)

### 3.1. Phân hệ Giáo viên (`/teacher`, `/teacher/classes/:id`, `/teacher/activities/:id`)
- **Teacher Dashboard** (`TeacherDashboardPage.tsx`):
  - Thẻ thống kê: Số lớp học, Học sinh tham gia, Bài đang giao.
  - Thẻ danh sách lớp: Mã lớp nổi bật, nút sao chép mã 1 chạm, đếm số thành viên và bài tập.
  - Modal tạo lớp học mới đơn giản, trực quan.
- **Modal Giao bài tập 3-Click** (`CreateActivityModal.tsx`):
  - Bước 1: Chọn Lớp → Bước 2: Chọn Game → Bước 3: Giao bài ngay.
  - Màn hình kết quả cung cấp **Mã bài tập** và **Link trực tiếp** (`/join/activity/ACT...`) với nút sao chép tiện lợi.
- **Chi tiết lớp học** (`ClassroomDetailPage.tsx`):
  - Tab 1: Hoạt động & Bài tập đã giao, trạng thái mở/đóng, nút xem kết quả.
  - Tab 2: Danh sách học sinh trong lớp (Tên, Tên tài khoản, Phân loại Khách/Chính thức, Ngày tham gia).
- **Kết quả bài tập** (`ActivityDetailPage.tsx`):
  - Bảng tiến độ và điểm số từng học sinh: Tên, Phân loại tài khoản, Trạng thái (Đã hoàn thành / Đang làm / Chưa nộp), Điểm Sao IQ, Số lần thử, Thời gian nộp.
  - Nút "Làm mới kết quả" phục vụ theo dõi trực tiếp tại lớp học.
  - Nút "Đóng bài tập" an toàn.

### 3.2. Phân hệ Học sinh Fast Join (`/join`, `/join/class/:code`, `/join/activity/:code`)
- **Màn hình nhập mã** (`JoinCodeInputPage.tsx`):
  - Tự động nhận diện mã lớp (6 ký tự) hoặc mã bài tập (`ACT...`) để điều hướng chính xác.
- **Màn hình vào lớp** (`JoinClassPage.tsx`):
  - Giao diện thân thiện với trẻ em.
  - Nếu đã đăng nhập: 1 nút "Vào lớp ngay".
  - Nếu chưa đăng nhập: Nhập họ tên bé → 1 click "Vào lớp ngay (Tài khoản Khách)".
- **Màn hình làm bài** (`JoinActivityPage.tsx`):
  - Hiển thị thumbnail game, tên bài tập của thầy cô.
  - Nhập tên bé → 1 click vào làm bài ngay → Chuyển thẳng vào game (`/choi/:gameId?activityId=:activityId`).
- **Game Engine & Paywall Bypass**:
  - `PlayGameRoute.tsx` và `GamePlayPage.tsx` đọc `activityId` từ URL.
  - Tự động mở khóa toàn bộ màn chơi cho bài tập được giao mà không đòi hỏi mua game bằng ví.
  - Kết quả nộp bài tự động ghi nhận vào bảng điểm của giáo viên.

### 3.3. Quản lý Tài khoản Khách & Nâng cấp (`/ho-so`, `/my`)
- Banner cảnh báo nổi bật tại đầu trang Hồ sơ khi người dùng là Guest.
- Form hoàn thiện tài khoản tiện lợi: Nhập username và password mới.
- Gọi API `/api/auth/complete-account`, cập nhật phiên đăng nhập tức thì, xóa cờ `is_guest`.
- Alias `/my` tự động chuyển hướng về `/ho-so`.

---

## 4. KẾT QUẢ KIỂM THỬ & XÁC MINH TOÀN DIỆN

### 4.1. Backend Test Suite (Pytest)
Đã chạy toàn bộ test suite trên local PostgreSQL và SQLite memory:
```bash
./venv/bin/pytest -q
============================= 165 passed in 40.78s =============================
```
- **165/165 tests PASS (100%)**.
- Bộ test chuyên biệt `test_teacher_classroom.py` đạt **9/9 tests PASS**:
  - `test_teacher_create_classroom_and_class_code`: Tạo lớp thành công, mã 6 ký tự an toàn.
  - `test_teacher_isolation_idor`: Chặn IDOR giáo viên khác hoặc học sinh xem/sửa lớp.
  - `test_create_activity_locks_immutable_snapshot`: Khóa cứng phiên bản game đã xuất bản.
  - `test_guest_registration_and_auto_login`: Tạo tài khoản Khách 1-click với JWT hợp lệ.
  - `test_public_preview_does_not_leak_students`: Endpoint preview công khai không rò rỉ học sinh.
  - `test_student_join_classroom_and_idempotency`: Tham gia nhiều lần vẫn chỉ có 1 bản ghi duy nhất.
  - `test_student_join_activity_and_submit`: Guest vào làm bài, nộp bài cập nhật điểm giáo viên.
  - `test_guest_complete_account_preserves_data`: Nâng cấp Guest giữ nguyên `user.id`, XP, ví.
  - `test_guest_cannot_access_teacher_or_admin`: Chặn 403 khi Guest cố truy cập quản trị.

### 4.2. Frontend Build & Static Analysis
- **TypeScript Typecheck**:
  ```bash
  npx tsc --noEmit
  # Exit code 0 (Zero errors)
  ```
- **Vite Production Build**:
  ```bash
  npm run build
  # ✓ built in 2.94s (Zero errors, code-split chunks generated)
  ```
- **Linter**:
  ```bash
  npm run lint
  # Exit code 0
  ```

---

## 5. CAM KẾT BẢO TOÀN HỆ THỐNG

1. **Không can thiệp AI nội bộ**: Tài khoản Teacher/Creator không chứa các tính năng sinh game tự động từ AI nội bộ (chỉ Admin mới có quyền AI Factory).
2. **Bảo toàn các phân hệ hiện có**:
   - `/admin`: CMS quản trị người dùng, kho game, kiểm duyệt, thể loại giữ nguyên vẹn.
   - `/scratch`: Toàn bộ các bài học, khoá học, và Blockly Studio giữ nguyên cấu trúc độc lập.
   - `/cho-game`, `/bang-vang`, `/vi-xu`: Hoạt động ổn định, không bị ảnh hưởng.
3. **Cơ sở dữ liệu tương thích ngược**: Các migration được đánh số thứ tự chuẩn xác (`0012`), hỗ trợ nâng cấp và hạ cấp an toàn.
