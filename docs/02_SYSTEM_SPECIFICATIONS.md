# TÀI LIỆU ĐẶC TẢ KỸ THUẬT (SYSTEM SPECIFICATIONS)
## DỰ ÁN: IQ KIDS MARKET

> **Phiên bản:** 2.0 (Chuẩn hóa)  
> **Tác giả:** Technical Lead & Senior System Architect  
> **Nguồn đối chiếu:** Codebase thực tế tại `backend/app/models.py`, `backend/app/schemas.py`, `backend/app/routers/`

---

## 1. THỰC THỂ CƠ SỞ DỮ LIỆU & DATA MODELS

### 1.1. Thực Thể Người Dùng & Xác Thực (`users`, `wallets`)
- **`users`**:
  - `id` (String 50, PK): ID duy nhất (`u1`, `u2`, `usr_...`, `guest_...`).
  - `username` (String 50, Unique): Tên đăng nhập.
  - `email` (String 100, Nullable): Email tài khoản.
  - `password_hash` (String 255): Hash bcrypt mật khẩu.
  - `name` (String 100): Họ và tên hiển thị.
  - `role` (String 20): `student` | `teacher` | `parent` | `admin`.
  - `avatar` (String 50): Key avatar (`avatar_cat`, `avatar_bear`, ...).
  - `xp` (Integer, Default 0): Điểm kinh nghiệm tích lũy.
  - `level` (Integer, Default 1): Cấp độ học sinh.
  - `streak` (Integer, Default 0): Chuỗi ngày đăng nhập liên tục.
  - `is_guest` (Boolean, Default False): Đánh dấu tài khoản dùng thử 1-click.
  - `created_at` (DateTime): Thời gian tạo tài khoản.
- **`wallets`**:
  - `id` (Integer, PK): ID tự tăng.
  - `user_id` (String 50, FK -> `users.id`, Unique): Liên kết 1-1 với user.
  - `balance` (Integer, Default 0): Số dư Sao Xu (VND quy đổi tương đương). Ràng buộc `balance >= 0`.
  - `updated_at` (DateTime): Cập nhật lần cuối.
- **`wallet_transactions`** (Sổ cái biến động số dư):
  - `id` (String 60, PK): Mã giao dịch ledger (`tx_...`).
  - `wallet_user_id` (String 50, FK -> `users.id`): ID người sở hữu ví.
  - `amount` (Integer): Số tiền biến động (dương: nạp tiền, âm: mua hàng/trừ tiền).
  - `type` (String 30): `topup` | `purchase_game` | `purchase_course` | `reward` | `admin_adjust`.
  - `detail` (Text): Diễn giải nội dung giao dịch.
  - `reference_type` (String 50): `topup_intent` | `game_purchase` | `course_purchase` | `admin`.
  - `reference_id` (String 100): ID chứng từ gốc đối soát.
  - `balance_before` (Integer): Số dư trước giao dịch.
  - `balance_after` (Integer): Số dư sau giao dịch (`balance_before + amount`).

---

### 1.2. Thực Thể Lớp Học & Hoạt Động (`classrooms`, `classroom_members`, `classroom_activities`, `activity_participants`)
- **`classrooms`**:
  - `id` (String 50, PK): ID lớp (`cr_...`).
  - `teacher_id` (String 50, FK -> `users.id`): Giáo viên chủ nhiệm lớp.
  - `name` (String 150): Tên lớp học (ví dụ: "Lớp 3A Toán Trí Tuệ").
  - `description` (Text): Lời chào, mục tiêu học tập của lớp.
  - `grade` (Integer, Nullable): Khối lớp (1 - 5).
  - `class_code` (String 8, Unique): Mã vào lớp 6 ký tự viết hoa (ví dụ: `ABCXYZ`).
  - `status` (String 20, Default `active`): Trạng thái lớp (`active` | `archived`).
  - `created_at`, `updated_at` (DateTime).
- **`classroom_members`** (Bảng nối Học sinh tham gia lớp):
  - `id` (String 80, PK): `cm_{classroom_id}_{user_id}`.
  - `classroom_id` (String 50, FK -> `classrooms.id`, CASCADE).
  - `user_id` (String 50, FK -> `users.id`, CASCADE).
  - `display_name` (String 150): Tên học sinh hiển thị riêng trong sổ điểm lớp.
  - `joined_at` (DateTime): Thời điểm vào lớp.
  - `status` (String 20, Default `active`): `active` | `removed` | `blocked`.
  - `join_method` (String 20): `code` | `link` | `assigned`.
  - Unique Constraint: `(classroom_id, user_id)`.
- **`classroom_activities`** (Bài tập / Nhiệm vụ được giao):
  - `id` (String 50, PK): ID hoạt động (`act_...`).
  - `classroom_id` (String 50, FK -> `classrooms.id`, CASCADE).
  - `teacher_id` (String 50, FK -> `users.id`, CASCADE).
  - `source_type` (String 30): `game` | `course` | `quiz` | `custom`.
  - `source_id` (String 50): ID của game/khóa học được giao.
  - `snapshot_version_id` (String 50, Nullable, FK -> `game_versions.id`): Khóa phiên bản bất biến.
  - `title` (String 200): Tên bài tập giáo viên đặt.
  - `description` (Text): Lời dặn dò của giáo viên.
  - `activity_code` (String 12, Unique): Mã truy cập bài tập trực tiếp (`ACT...`).
  - `status` (String 20, Default `active`): `active` | `closed`.
  - `allow_guest` (Boolean, Default True): Cho phép học sinh dùng thử làm bài.
  - `leaderboard_enabled` (Boolean, Default True): Mở bảng xếp hạng lớp.
  - `max_attempts` (Integer, Default 0): Số lượt làm tối đa (0 = không giới hạn).
  - `start_at`, `end_at` (DateTime, Nullable): Hạn nộp bài.
- **`activity_participants`** (Tiến độ bài nộp của từng học sinh):
  - `id` (String 80, PK): `ap_{activity_id}_{user_id}`.
  - `activity_id` (String 50, FK -> `classroom_activities.id`, CASCADE).
  - `classroom_id` (String 50, FK -> `classrooms.id`, CASCADE).
  - `user_id` (String 50, FK -> `users.id`, CASCADE).
  - `display_name` (String 150): Tên học sinh.
  - `status` (String 20, Default `joined`): `joined` | `in_progress` | `completed`.
  - `score` (Integer, Default 0): Điểm cao nhất đạt được (thang điểm 100).
  - `attempt_count` (Integer, Default 0): Số lượt đã làm bài.
  - `first_attempt_at`, `last_attempt_at`, `completed_at` (DateTime, Nullable).
  - `teacher_feedback` (Text, Nullable): Lời nhận xét, phê duyệt hoặc khen ngợi của giáo viên.
  - `teacher_graded_at` (DateTime, Nullable): Thời gian giáo viên chấm bài.
  - Unique Constraint: `(activity_id, user_id)`.

---

### 1.3. Thực Thể Tài Chính & Giao Dịch (`topup_intents`, `game_purchases`, `idempotency_keys`)
- **`topup_intents`**:
  - `id` (String 60, PK): Mã ý định nạp (`topup_...`).
  - `user_id` (String 50, FK -> `users.id`): Người nạp tiền.
  - `amount` (Integer): Số tiền nạp (VND).
  - `order_code` (String 30, Unique): Mã chuyển khoản (ví dụ: `IQKIDS5488...`).
  - `status` (String 20): `pending` | `success` | `expired` | `failed`.
  - `bank_account` (String 50): STK Techcombank thụ hưởng: `5488886888`.
  - `account_holder` (String 100): Tên thụ hưởng: `NGUYEN THE LINH`.
  - `expires_at` (DateTime): Thời hạn nạp (thường 30 phút).
- **`game_purchases`**:
  - `id` (String 60, PK): Mã chứng từ mua game (`gp_...`).
  - `user_id` (String 50, FK -> `users.id`): Người mua.
  - `game_id` (String 50, FK -> `games.id`): Game được mở khóa.
  - `price_paid` (Integer): Số Sao Xu thực trả.
  - `created_at` (DateTime): Thời điểm mua.
  - Unique Constraint: `(user_id, game_id)`.
- **`idempotency_keys`**:
  - `id` (String 150, PK): ID bản ghi.
  - `user_id` (String 50, FK -> `users.id`): User thực hiện request.
  - `key` (String 100): Giá trị Header `Idempotency-Key` từ client gửi lên.
  - `endpoint` (String 100): Đường dẫn API (ví dụ: `/api/wallet/purchase-game`).
  - `request_hash` (String 64): SHA256 payload body kiểm tra tính toàn vẹn.
  - `response_code` (Integer): Mã HTTP response đã xử lý (ví dụ: 200).
  - `response_body` (JSON/JSONB): Payload trả về để replay ngay lập tức khi gặp request trùng lặp.
  - `expires_at` (DateTime): Thời hạn lưu cache khóa (thường 24 giờ).

---

## 2. ĐẶC TẢ CÁC GAME ENGINES & SOẠN BÀI TẬP

Hệ thống hỗ trợ 4 dạng khuôn mẫu (`template_code`) chính trong giáo dục tiểu học Việt Nam:

| Template Code | Tên Khuôn Mẫu | Mô Tả & Cơ Chế Hoạt Động |
|:---|:---|:---|
| `quiz` | **Trắc Nghiệm 4 Lựa Chọn** | Câu hỏi có 1 đáp án đúng duy nhất trong 4 phương án A, B, C, D. Hỗ trợ hiển thị giải thích chi tiết khi trả lời. |
| `matching` | **Ghép Cặp Tương Ứng** | Học sinh ghép đôi các cặp từ vựng - hình ảnh, phép tính - kết quả, hoặc từ tiếng Anh - tiếng Việt. |
| `sequence` | **Dãy Quy Luật / Sắp Xếp** | Tìm số/hình còn thiếu trong dãy số có quy luật (cộng, nhân, logic) hoặc sắp xếp trật tự tăng/giảm dần. |
| `drag_drop` | **Kéo Thả Ô Trống / Điền Khuyết** | Kéo thẻ số, chữ hoặc hình ảnh vào đúng vị trí ô trống trong bài toán hoặc câu văn. |

---

## 3. THANG ĐIỂM & ĐÁNH GIÁ HỌC LỰC TIỂU HỌC

Hệ thống tính điểm và xếp loại học sinh theo chuẩn quy định thông tư giáo dục tiểu học:
- **Thang điểm**: 0 đến 100 điểm.
- **Tiêu chuẩn xếp loại**:
  - `90 - 100 điểm`: **Xuất sắc 🌟**
  - `75 - 89 điểm`: **Giỏi**
  - `50 - 74 điểm`: **Khá / Đạt**
  - `< 50 điểm`: **Cần cố gắng / Bồi dưỡng thêm**
- **Sổ điểm ma trận**:
  - Tính điểm trung bình cộng trên tất cả bài tập đã nộp của từng học sinh.
  - Tính tỷ lệ nộp bài = `(Số bài đã hoàn thành / Tổng số bài tập được giao) * 100%`.
  - Hỗ trợ xuất file Excel/CSV tiếng Việt kèm cờ UTF-8 BOM (`\xef\xbb\xbf`) để Excel mở không bị lỗi font chữ tiếng Việt có dấu.
