# KẾ HOẠCH TRIỂN KHAI PHASE T11 — CLASSROOM 2.0
# IQ KID MARKET — COMPREHENSIVE CLASSROOM & STUDENT MANAGEMENT PLAN
# (PLANNING ONLY — DO NOT IMPLEMENT YET)

**Branch dự kiến:** `feature/teacher-experience-classroom-mvp`  
**Ngày lập kế hoạch:** 2026-10-03  
**Trạng thái:** DỰ THẢO THIẾT KẾ & KẾ HOẠCH HÀNH ĐỘNG (CHỜ PHÊ DUYỆT)

---

## 1. MỤC TIÊU VÀ PHẠM VI (OBJECTIVES & SCOPE)

### 1.1. Mục tiêu cốt lõi:
> "Sau khi giáo viên đã tạo lớp và giao bài tập dễ dàng (Phase T9/T10), Phase T11 cung cấp khả năng vận hành toàn diện: Quản lý học sinh, điều phối vòng đời bài tập, xem báo cáo tiến độ minh bạch chuẩn sư phạm, và quản trị an toàn lớp học."

### 1.2. Non-Goals (Ranh giới tuyệt đối không làm):
- **KHÔNG** làm Real-time WebSocket classroom / Live teaching.
- **KHÔNG** làm hệ thống điểm danh nâng cao (Face recognition / GPS / Check-in QR).
- **KHÔNG** làm thanh toán hoặc thu phí lớp học (Classroom Monetization / Subscriptions).
- **KHÔNG** làm Question Bank migration quy mô lớn hay AI Factory nội bộ.
- **KHÔNG** can thiệp vào phân hệ Coding và Scratch (`algorithm_maze`, `scratch_studio`).
- **GIỮ VỮNG** 10 Base Game Engines hiện hành.

---

## 2. KIẾN TRÚC VÀ MÔ HÌNH DỮ LIỆU ĐỀ XUẤT (DATABASE CHANGES)

### 2.1. Đánh giá tính cần thiết về Schema Database:
Sau khi đối chiếu sâu giữa thực tế vận hành và bảng `0012_add_classroom_and_activity_tables.py`, kiến trúc bảng hiện tại **đã được thiết kế rất tốt và đầy đủ các trường cốt lõi**.
Do đó, Phase T11 **HẠN CHẾ TỐI ĐA VIỆC TẠO THÊM BẢNG MỚI** để tránh overhead và rủi ro migration.

### 2.2. Các cải tiến trường dữ liệu (Minor Schema Refinements nếu cần):
1. **Bảng `classroom_activities`:**
   - Đảm bảo trường `status` hỗ trợ đầy đủ 4 trạng thái: `draft`, `active`, `closed`, `archived`. (Hiện tại DB đang dùng `String(20)` với default `'active'`, hoàn toàn tương thích ngược không cần migrate lại kiểu dữ liệu).
2. **Bảng `classroom_members`:**
   - Trường `status` hỗ trợ: `active`, `blocked`, `left`. (Đã có sẵn trong cột `status String(20)`).
3. **Bảng `activity_participants`:**
   - Bổ sung quy tắc lưu điểm: Thêm trường tùy chọn `best_score` (Integer) và `latest_score` (Integer) hoặc quy ước rõ ràng rằng `score` chính là `best_score` (Điểm cao nhất đạt được qua các lượt làm), không bao giờ cộng dồn bừa bãi.

---

## 3. THIẾT KẾ BACKEND APIS CHO PHASE T11

### 3.1. Quản trị thành viên lớp học (Student & Member Management):
1. **`DELETE /api/teacher/classes/{classroom_id}/members/{user_id}`** (P0):
   - **Mục đích:** Giáo viên xóa học sinh khỏi lớp học (Kick/Remove student).
   - **Xác thực:** Chỉ giáo viên sở hữu lớp (`teacher_id == current_user.id`) hoặc Admin.
   - **Xử lý:** Cập nhật `ClassroomMember.status = 'left'` (hoặc xóa cứng bản ghi để giải phóng ràng buộc unique).
2. **`PATCH /api/teacher/classes/{classroom_id}/members/{user_id}`** (P1):
   - **Mục đích:** Giáo viên đính chính tên hiển thị của học sinh trong lớp (ví dụ sửa "Bé Bi" thành "Nguyễn Văn An").
   - **Payload:** `{"display_name": "Nguyễn Văn An"}`.
3. **`POST /api/teacher/classes/{classroom_id}/regenerate-code`** (P2):
   - **Mục đích:** Tạo mã lớp mới khi mã cũ bị lộ cho người ngoài, bảo vệ lớp học an toàn.

### 3.2. Điều phối vòng đời hoạt động bài tập (Activity Lifecycle Management):
1. **`POST /api/teacher/activities/{activity_id}/reopen`** (P1):
   - **Mục đích:** Mở lại bài tập đã đóng (`status = 'active'`).
2. **`POST /api/teacher/activities/{activity_id}/archive`** (P1):
   - **Mục đích:** Lưu trữ hoạt động cũ (`status = 'archived'`), ẩn khỏi màn hình chính nhưng vẫn bảo lưu lịch sử điểm số.
3. **`POST /api/teacher/activities/{activity_id}/duplicate`** (P2):
   - **Mục đích:** Nhân bản hoạt động sang một lớp học khác hoặc tạo đợt luyện tập mới mà không cần chọn lại từ đầu.

### 3.3. Báo cáo tiến độ đầy đủ (Full Class Progress Matrix API):
1. **`GET /api/teacher/activities/{activity_id}/progress-matrix`** (P0/P1):
   - **Mục đích:** Trả về danh sách **TOÀN BỘ** học sinh trong lớp, ghép nối giữa `ClassroomMember` và `ActivityParticipant`.
   - **Phân loại trạng thái chuẩn:**
     - `completed`: Đã hoàn thành bài.
     - `in_progress`: Đang làm dở dang hoặc chưa đạt điểm trần.
     - `not_started`: Thuộc lớp nhưng chưa từng click vào làm bài.
   - **Thông tin chi tiết:** Họ tên, Loại tài khoản (Khách/Chính thức), Điểm cao nhất, Điểm lần gần nhất, Số lượt làm bài, Thời gian hoàn thành.

### 3.4. Tối ưu hóa truy vấn (Performance N+1 Optimization):
- Tái cấu trúc hàm `list_my_classrooms` và `get_classroom_detail` bằng cách sử dụng `func.count` kèm `GROUP BY` trong SQLAlchemy thay vì gọi `.count()` lặp trong vòng for.

---

## 4. QUY TẮC TÍNH ĐIỂM VÀ LƯỢT THỬ (RESULT & SCORE SEMANTICS)

### Quy tắc chuẩn hóa logic chấm điểm:
Khi học sinh gửi lượt làm bài qua `POST /api/attempts/submit`:
1. **Số lượt làm bài (`attempt_count`):** Tăng thêm 1 (`attempt_count = attempt_count + 1`).
2. **Điểm số (`score`):**
   - **Best Score Policy (Khuyên dùng):** `participant.score = max(participant.score, new_attempt_score)`.
   - Tuyệt đối không dùng phép cộng tích lũy (`score = score + attempt_score`).
3. **Trạng thái hoàn thành (`status`):**
   - Nếu lượt làm bài đúng toàn bộ các câu hỏi: `status = 'completed'`, ghi nhận `completed_at = now`.
   - Nếu lượt làm bài chưa đúng hết nhưng đã bắt đầu: `status = 'in_progress'`.

---

## 5. THIẾT KẾ GIAO DIỆN NGƯỜI DÙNG (FRONTEND UX FOR T11)

### 5.1. Trang Chi Tiết Lớp Học (`ClassroomDetailPage.tsx`):
- **Thẻ học sinh (Members Roster):**
  - Bổ sung nút hành động "Đổi tên hiển thị" và nút "Xóa khỏi lớp" (kèm popup xác nhận an toàn).
  - Phân loại rõ huy hiệu `Tài khoản Khách` và `Chính thức`.
- **Thẻ hoạt động (Activities Tab):**
  - Bộ lọc nhanh theo trạng thái: *Đang mở*, *Đã đóng*, *Đã lưu trữ*.
  - Bổ sung nút "Mở lại bài" (Reopen) cho bài tập đang đóng.

### 5.2. Trang Chi Tiết Hoạt Động & Bảng Điểm (`ActivityDetailPage.tsx`):
- **Bảng tổng quan 3 cột trực quan:**
  - 🟢 **Đã nộp bài (Completed):** X em (Chiếm Y%).
  - 🟡 **Đang làm dở (In Progress):** X em.
  - ⚪ **Chưa làm bài (Not Started):** X em (Giáo viên có nút bấm "Sao chép danh sách nhắc nhở").
- **Bảng điểm học sinh cải tiến:**
  - Cột điểm số hiển thị rõ: `Điểm cao nhất (Best)` và `Điểm gần nhất (Latest)`.
  - Cột số lần làm bài: `Lượt thử: 2 / 3` (Hiển thị rõ ràng so với `max_attempts`).
- **Giao diện di động (Mobile Card View):**
  - Tự động chuyển đổi bảng dữ liệu thành các thẻ học sinh dạng Card khi màn hình < 640px, giúp giáo viên dễ dàng xem điểm trên điện thoại mà không phải cuộn ngang.

---

## 6. PHÂN CHIA CÁC GIAI ĐOẠN TRIỂN KHAI (PHASED EXECUTION)

```
[GIAI ĐOẠN T11.1 — BẢO VỆ DỮ LIỆU & QUẢN TRỊ THÀNH VIÊN] (P0)
    ├── Sửa bug cộng dồn điểm số trong attempts.py (Chuyển sang Best Score)
    ├── Thêm API xóa học sinh khỏi lớp (Remove Member)
    └── Bổ sung Unit Test xác thực tính toàn vẹn điểm số
            ↓
[GIAI ĐOẠN T11.2 — BÁO CÁO TIẾN ĐỘ TOÀN LỚP (PROGRESS MATRIX)] (P1)
    ├── Xây dựng API progress-matrix (Hiển thị cả học sinh Not Started)
    ├── Nâng cấp giao diện ActivityDetailPage hiển thị 3 nhóm trạng thái
    └── Tối ưu hóa N+1 query tại dashboard và detail
            ↓
[GIAI ĐOẠN T11.3 — HOÀN THIỆN VÒNG ĐỜI BÀI TẬP] (P1)
    ├── Bổ sung API và nút Mở lại bài tập (Reopen Activity)
    ├── Bổ sung tính năng Lưu trữ hoạt động (Archive Activity)
    └── Bổ sung tính năng Gia hạn thời hạn nộp bài (Extend Deadline)
            ↓
[GIAI ĐOẠN T11.4 — TIỆN ÍCH LỚP HỌC & MOBILE/A11Y POLISH] (P2)
    ├── Thêm chức năng Đổi mã lớp học (Regenerate Class Code)
    ├── Hỗ trợ đổi tên hiển thị học sinh trong lớp (Edit Display Name)
    └── Tối ưu Mobile Card Layout cho bảng điểm trên điện thoại
```

---

## 7. KẾ HOẠCH KIỂM THỬ VÀ XÁC MINH (TESTING & VERIFICATION STRATEGY)

### 7.1. Backend Automated Tests:
- Tạo file kiểm thử mới: `backend/tests/test_t11_classroom_management.py`.
  1. `test_score_semantics_not_accumulated`: Xác nhận học sinh làm bài nhiều lần lưu Best Score, không bị cộng dồn điểm.
  2. `test_remove_student_from_classroom`: Giáo viên xóa học sinh thành công; học sinh bị xóa không thể xem lớp hay nộp bài tập tiếp theo.
  3. `test_idor_student_removal`: Giáo viên khác không thể xóa học sinh của lớp không thuộc quyền sở hữu.
  4. `test_activity_reopen_and_archive`: Kiểm tra chuyển đổi trạng thái activity giữa active -> closed -> reopen -> archived.
  5. `test_progress_matrix_includes_not_started_students`: Xác nhận học sinh chưa làm bài vẫn xuất hiện trong ma trận tiến độ với trạng thái `not_started`.

### 7.2. Regression & Build Tests:
- Chạy toàn bộ test suites hiện có: Đảm bảo 100% 179/179 test backend tiếp tục passed.
- Kiểm tra tính tương thích TypeScript: `npx tsc --noEmit` đạt 0 lỗi.
- Kiểm tra build production: `npm run build` thành công trơn tru.

---

## 8. QUẢN TRỊ RỦI RO VÀ CHIẾN LƯỢC ROLLBACK (RISKS & ROLLBACK)

1. **Rủi ro ảnh hưởng điểm số cũ:**
   - Việc chuyển từ cộng dồn sang Best Score có thể làm thay đổi cách hiển thị điểm của các attempt cũ nếu tính lại từ đầu.
   - *Biện pháp giảm thiểu:* Chỉ áp dụng logic Best Score cho các attempt mới và giữ nguyên dữ liệu lịch sử nếu không có yêu cầu recalculate.
2. **Chiến lược Rollback:**
   - Do không thêm bảng mới và không thay đổi cấu trúc bảng cũ, việc rollback (nếu cần) chỉ đơn thuần là revert commit git mà không cần chạy migration downgrade phức tạp.

---

*Kế hoạch triển khai kết thúc. Toàn bộ nội dung mang tính định hướng thiết kế cho Phase T11. Chưa có bất kỳ thay đổi mã nguồn nào được thực hiện.*
