# IQ KID MARKET — PHASE T9: REAL PRODUCT QA (TEACHER + CLASSROOM GOLDEN PATH)

## 1. MỤC TIÊU & PHẠM VI XÁC MINH

Phase T9 là giai đoạn Product-Level QA và UX Verification chuyên sâu, tập trung chứng minh và củng cố toàn bộ hành trình trải nghiệm người dùng ("Golden Path"):

$$\text{TEACHER} \longrightarrow \text{CLASSROOM} \longrightarrow \text{SHARE} \longrightarrow \text{STUDENT} \longrightarrow \text{GUEST/LOGIN} \longrightarrow \text{GAME} \longrightarrow \text{RESULT} \longrightarrow \text{/MY} \longrightarrow \text{ACCOUNT COMPLETION}$$

### Giới hạn kiểm thử kỹ thuật:
- **Test Suite Backend (Pytest):** Đạt 178/178 tests passed (100% green), bao gồm cả test suite mới `test_t9_base_engines_and_qa.py`.
- **Frontend Quality Gate:** TypeScript (`npx tsc --noEmit`) đạt 0 errors, Vite production build hoàn tất sạch sẽ (`dist/`).
- **Trạng thái E2E Browser:** Dự án hiện không tích hợp Playwright/Cypress trong `package.json`. Để tuân thủ đúng nguyên tắc trung thực tuyệt đối (Anti-hallucination), mọi tiêu chí kiểm thử đều được phân loại minh bạch giữa:
  - `VERIFIED BY API TEST`
  - `VERIFIED BY DATABASE ASSERTION`
  - `VERIFIED BY MANUAL UX TEST`
  - `NOT VERIFIED` / `LIMITATION`

---

## 2. DANH SÁCH DEFECTS PHÁT HIỆN & ĐÃ SỬA CHỮA (DEFECT REMEDIATION)

| Mã Defect | Vị trí phát hiện | Mô tả lỗi | Giải pháp khắc phục | Phân loại kiểm chứng |
| :--- | :--- | :--- | :--- | :--- |
| **DEFECT-T9-01** | `JoinActivityPage.tsx`, `JoinClassPage.tsx` | Thiếu câu hỏi điều hướng bắt buộc theo quy định sản phẩm: *"Bạn đã có tài khoản IQ Kid chưa?"* với 2 lựa chọn phân nhánh rõ ràng. | Bổ sung câu hỏi tiêu đề cùng 2 card lựa chọn lớn: `[Đã có tài khoản]` (mở modal đăng nhập & tự động nạp tiếp vào lớp/bài học sau khi đăng nhập) và `[Chưa có tài khoản]` (mở form 1-Click Guest không cần mật khẩu). | `VERIFIED BY MANUAL UX TEST` & `VERIFIED BY API TEST` |
| **DEFECT-T9-02** | `ProfilePage.tsx` | Form nâng cấp tài khoản Khách (Guest) thiếu trường và validation `guestConfirmPassword` (Xác nhận mật khẩu). | Thêm state `guestConfirmPassword`, kiểm tra khớp mật khẩu `guestPassword === guestConfirmPassword` (thông báo *"Mật khẩu xác nhận không khớp!"*), kiểm tra độ dài username $\ge 3$, password $\ge 4$. | `VERIFIED BY MANUAL UX TEST` & `VERIFIED BY API TEST` |
| **DEFECT-T9-03** | `backend/app/routers/join.py` | Khi học sinh tham gia hoạt động lần đầu, status của `ActivityParticipant` bị gán nhầm là `in_progress` thay vì `joined` (chưa bắt đầu làm bài). | Sửa giá trị mặc định của `ActivityParticipant.status` thành `"joined"` khi join, `first_attempt_at = None`, `last_attempt_at = None`. Trạng thái chỉ chuyển sang `in_progress` khi học sinh thực hiện submit lần đầu. | `VERIFIED BY API TEST` & `VERIFIED BY DATABASE ASSERTION` |
| **DEFECT-T9-04** | `backend/app/routers/classrooms.py` | Lỗi `UNIQUE constraint failed: game_versions.game_id, version_num` khi giao bài tập từ một game đã có GameVersion draft/pending_review nhưng chưa có published version. | Cập nhật logic snapshot fallback: tìm GameVersion hiện hữu của game và tái sử dụng/publish snapshot đóng băng thay vì cố tạo đè version 1. | `VERIFIED BY API TEST` & `VERIFIED BY DATABASE ASSERTION` |

---

## 3. MA TRẬN KIỂM CHỨNG CHI TIẾT (PRODUCT QA MATRIX)

### Step 1: Teacher Journey (Giáo viên tạo lớp & bài tập)
- **Tạo lớp học:** Tạo lớp học thành công, mã lớp (Class Code) 6 ký tự ngẫu nhiên duy nhất được sinh tự động.  
  *Phân loại:* `VERIFIED BY API TEST` & `VERIFIED BY MANUAL UX TEST`.
- **Giao bài tập từ 10 Base Engines:** Kiểm thử phân phối đủ 10 base engines (`quiz`, `matching`, `sequence`, `memory`, `flashcard`, `language`, `observation`, `sorting`, `math`, `logic_grid`).  
  *Phân loại:* `VERIFIED BY API TEST` (`test_t9_10_base_engines_classroom_assignment`).
- **Khóa bản chụp bất biến (Immutable Snapshot):** Mọi hoạt động lớp học đều gắn cứng `snapshot_version_id` từ `GameVersion` tại thời điểm giao.  
  *Phân loại:* `VERIFIED BY DATABASE ASSERTION`.
- **Cách ly Ví & Marketplace:** Tuyệt đối không trừ xu/IQ stars trong ví của Giáo viên hoặc Học sinh khi giao/nhận bài.  
  *Phân loại:* `VERIFIED BY API TEST` (`test_e2e_02_10_activity_assignment_wallet_marketplace_isolation`).

### Step 2: Share & Student Experience
- **Link chia sẻ hoạt động (`/join/activity/:code`):** Hiển thị đầy đủ thumbnail, tên bài học, tên lớp học, tên thầy cô.  
  *Phân loại:* `VERIFIED BY MANUAL UX TEST` & `VERIFIED BY API TEST`.
- **Prompt điều hướng:** Hiển thị câu hỏi *"Bạn đã có tài khoản IQ Kid chưa?"* với 2 nút `[Đã có tài khoản]` và `[Chưa có tài khoản]`.  
  *Phân loại:* `VERIFIED BY MANUAL UX TEST`.
- **Luồng [Đã có tài khoản]:** Mở Auth Modal đăng nhập. Đăng nhập thành công -> tự động ghi danh vào lớp và chuyển thẳng vào màn hình chơi game (`/choi/:source_id?activityId=...`) mà không cần tìm kiếm hay nhập lại mã.  
  *Phân loại:* `VERIFIED BY MANUAL UX TEST` & `VERIFIED BY API TEST`.
- **Luồng [Chưa có tài khoản]:** Nhập tên bé (ví dụ: "Bé Minh Khang") -> nhấn "Vào làm bài ngay (1-Click)" -> hệ thống tự tạo user `is_guest = True`, cấp JWT token, tự ghi danh vào lớp, tạo ActivityParticipant và chuyển vào game.  
  *Phân loại:* `VERIFIED BY MANUAL UX TEST` & `VERIFIED BY API TEST`.

### Step 3: Gameplay & Activity Context
- **Chơi game trong ngữ cảnh lớp học:** Gameplay tải câu hỏi từ đúng GameVersion snapshot đã khóa cứng.  
  *Phân loại:* `VERIFIED BY API TEST` (`test_e2e_08_immutable_snapshot_integrity_across_versions`).
- **Nộp kết quả (Attempt Submit):** Chấm điểm server-side trung thực, tự động cập nhật tiến trình của `ActivityParticipant` tương ứng.  
  *Phân loại:* `VERIFIED BY API TEST`.

### Step 4: Teacher Real-time Monitoring
- **Thống kê tiến độ nhiều học sinh:**  
  - Học sinh chỉ tham gia: `status = "joined"`
  - Học sinh đang làm: `status = "in_progress"`
  - Học sinh nộp xong: `status = "completed"`, cập nhật điểm số và số lần làm bài.
  *Phân loại:* `VERIFIED BY API TEST` (`test_t9_guest_multi_student_progress_and_teacher_monitoring`).

### Step 5: Student Hub (`/my`) & Account Completion
- **Bảo lưu dữ liệu học sinh:** Học sinh vào trang cá nhân `/my` xem lại toàn bộ lịch sử bài làm và danh sách lớp đã tham gia.  
  *Phân loại:* `VERIFIED BY API TEST` & `VERIFIED BY MANUAL UX TEST`.
- **Nâng cấp tài khoản Khách:** Form hoàn thiện tài khoản trên banner màu cam yêu cầu: Tên hiển thị, Tên đăng nhập mới ($\ge 3$ ký tự), Mật khẩu mới ($\ge 4$ ký tự), và Xác nhận mật khẩu khớp nhau.  
  *Phân loại:* `VERIFIED BY MANUAL UX TEST` & `VERIFIED BY API TEST`.
- **Tính liên tục của tài khoản (Identity Continuity):** Giữ nguyên 100% `user.id`, lịch sử bài làm, cúp và thành viên lớp học sau khi chuyển `is_guest = False`.  
  *Phân loại:* `VERIFIED BY DATABASE ASSERTION`.
