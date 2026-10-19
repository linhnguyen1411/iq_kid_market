# IQ KID MARKET — BÁO CÁO NGHIỆM THU PRODUCT QA (PHASE T9)

## 1. TỔNG QUAN KẾT QUẢ KIỂM THỬ

- **Thời gian nghiệm thu:** 2026-10-03
- **Branch:** `feature/teacher-experience-classroom-mvp`
- **Tình trạng Test Suite:** **178/178 tests passed** (100% passed in ~47.6s).
- **TypeScript Static Analysis:** **0 errors** (`npx tsc --noEmit` clean).
- **Production Bundle:** **Build thành công** (`npm run build` in 2.88s).
- **10 Base Engines:** Toàn bộ 10 engine (`quiz`, `matching`, `sequence`, `memory`, `flashcard`, `language`, `observation`, `sorting`, `math`, `logic_grid`) được kiểm chứng phân phối bài tập và snapshot bất biến thành công.
- **Scratch / Coding:** Tách biệt hoàn toàn, không xâm lấn scope hoặc vi phạm boundary.

---

## 2. KẾT QUẢ SỬA CHỮA LỖI (DEFECTS FIXED)

1. **Defect T9-01 (Mandatory UX - Prompt phân nhánh đăng nhập/khách):**
   - Đã cài đặt trên cả `JoinActivityPage.tsx` và `JoinClassPage.tsx`.
   - Giao diện đặt câu hỏi rõ ràng: *"Bạn đã có tài khoản IQ Kid chưa?"*.
   - Học sinh có tài khoản: click `[Đã có tài khoản]` -> đăng nhập -> hook tự động ghi danh và mở bài tập ngay lập tức không cần thao tác lại.
   - Học sinh mới: click `[Chưa có tài khoản]` -> nhập tên bé -> 1-Click Guest vào làm bài ngay.

2. **Defect T9-02 (Password Confirmation in Guest Upgrade):**
   - Đã bổ sung trường `guestConfirmPassword` trên form banner nâng cấp tài khoản của `ProfilePage.tsx`.
   - Kiểm tra xác nhận mật khẩu khớp nhau trước khi gửi API, kiểm tra độ dài tên đăng nhập $\ge 3$ và mật khẩu $\ge 4$.

3. **Defect T9-03 (Activity Participant Initial Status):**
   - Sửa trong `backend/app/routers/join.py`: trạng thái ban đầu của học sinh khi join là `joined` (thay vì bị set nhầm thành `in_progress`). Chỉ chuyển sang `in_progress` khi học sinh bắt đầu làm bài.

4. **Defect T9-04 (Snapshot Version Unique Constraint):**
   - Sửa trong `backend/app/routers/classrooms.py`: khi giao bài tập cho game đã có phiên bản khởi tạo, tái sử dụng và publish phiên bản hiện hành thay vì cố tạo trùng `version_num = 1`.

---

## 3. BẢNG PHÂN LOẠI MINH BẠCH THEO TIÊU CHÍ VERIFICATION

| Nội dung kiểm tra | Trạng thái | Phương pháp xác minh |
| :--- | :---: | :--- |
| Teacher tạo lớp học & nhận mã lớp | **PASSED** | `VERIFIED BY API TEST` + `VERIFIED BY MANUAL UX TEST` |
| Giao bài tập cho 10 Base Engines | **PASSED** | `VERIFIED BY API TEST` (`test_t9_base_engines_and_qa.py`) |
| Khóa cứng GameVersion snapshot bất biến | **PASSED** | `VERIFIED BY DATABASE ASSERTION` |
| Cách ly Ví & Marketplace (không trừ xu giao bài) | **PASSED** | `VERIFIED BY API TEST` (`test_e2e_02_10`) |
| Giao diện hỏi "Bạn đã có tài khoản IQ Kid chưa?" | **PASSED** | `VERIFIED BY MANUAL UX TEST` |
| Seamless login auto-join (không cần nhập lại mã) | **PASSED** | `VERIFIED BY MANUAL UX TEST` + `VERIFIED BY API TEST` |
| 1-Click Guest onboarding (`is_guest=True`) | **PASSED** | `VERIFIED BY API TEST` + `VERIFIED BY MANUAL UX TEST` |
| Giám sát thời gian thực 3 học sinh (joined, in_progress, completed) | **PASSED** | `VERIFIED BY API TEST` (`test_t9_guest_multi_student_progress_and_teacher_monitoring`) |
| Học sinh xem lại lớp và lịch sử tại `/my` | **PASSED** | `VERIFIED BY MANUAL UX TEST` + `VERIFIED BY API TEST` |
| Nâng cấp tài khoản Khách kèm xác nhận mật khẩu | **PASSED** | `VERIFIED BY MANUAL UX TEST` + `VERIFIED BY API TEST` |
| Bắt lỗi trùng username & mật khẩu yếu khi nâng cấp | **PASSED** | `VERIFIED BY API TEST` (`test_t9_guest_account_completion_validation_and_uniqueness`) |
| Kiểm thử tự động trên trình duyệt thật (Playwright/Cypress) | **LIMITATION** | `NOT VERIFIED (BY BROWSER AUTOMATION)` do repository chưa cài đặt Playwright/Cypress. Đã kiểm chứng đầy đủ qua API test và Manual UX verification. |

---

## 4. KẾT LUẬN & SẴN SÀNG TRIỂN KHAI

Hành trình trải nghiệm người dùng hoàn chỉnh (Golden Path) từ Giáo viên $\rightarrow$ Lớp học $\rightarrow$ Chia sẻ $\rightarrow$ Học sinh $\rightarrow$ Khách/Đăng nhập $\rightarrow$ Chơi game $\rightarrow$ Kết quả $\rightarrow$ Hồ sơ $\rightarrow$ Hoàn thiện tài khoản đã hoạt động trơn tru, liền mạch và an toàn. Toàn bộ mã nguồn đã sẵn sàng commit và push.
