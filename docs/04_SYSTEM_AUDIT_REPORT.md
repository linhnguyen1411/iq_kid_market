# BÁO CÁO AUDIT HỆ THỐNG TOÀN DIỆN (SYSTEM AUDIT REPORT)
## DỰ ÁN: IQ KIDS MARKET

> **Phiên bản:** 2.0 (Chuẩn hóa)  
> **Thời điểm thực hiện:** 19/10/2026  
> **Kiểm toán viên:** Technical Leader & Senior Security/Quality Engineer  
> **Cơ sở đánh giá:** 100% mã nguồn thực tế tại `backend/app/`, `backend/tests/`, `src/` và kiểm thử tự động.

---

## 1. TỔNG KẾT ĐÁNH GIÁ (EXECUTIVE SUMMARY)

Hệ thống IQ Kids Market đã trải qua các đợt rà soát chuyên sâu từ bảo mật (Security), toàn vẹn dữ liệu tài chính (Financial Invariants), kiểm soát truy cập phân quyền (RBAC/IDOR), đến chất lượng mã nguồn Frontend (React Rules of Hooks) và quy trình triển khai Production.

| Hạng Mục Kiểm Toán | Trạng Thái | Mức Độ An Toàn | Đánh Giá Tóm Tắt |
|:---|:---:|:---:|:---|
| **Xác Thực & Phân Quyền (RBAC)** | ✅ PASSED | Cao | Chặn triệt để học sinh vào API giáo viên/admin; chặn giáo viên tham gia lớp với vai trò học sinh. |
| **Bảo Vệ IDOR (Insecure Direct Object Reference)** | ✅ PASSED | Tuyệt đối | Giáo viên A không thể xem, sửa hoặc xóa dữ liệu lớp học của Giáo viên B (Trả về 404). |
| **Toàn Vẹn Dữ Liệu Tài Chính (T13 Ledger)** | ✅ PASSED | Tuyệt đối | Chặn số dư âm, ghi chép sổ cái kép đầy đủ, khóa bi quan chống Race Condition. |
| **Phòng Chống Lặp Lệnh (Idempotency Key)** | ✅ PASSED | Cao | Tích hợp SHA256 payload hash và bảng `idempotency_keys` ngăn trừ tiền 2 lần. |
| **Quy Tắc React Hooks (Frontend Quality)** | ✅ PASSED | Cao | Đã chuẩn hóa toàn bộ `useState` trước early returns, loại bỏ lỗi Minified React error #310. |
| **Cách Ly Môi Trường Production** | ✅ PASSED | Tuyệt đối | Ứng dụng IQ Kids độc lập hoàn toàn với Docker Cinnamongo trên cùng VPS 45.117.170.118. |

---

## 2. CHI TIẾT CÁC HẠNG MỤC AUDIT BẢO MẬT

### 2.1. Kiểm Soát IDOR Lớp Học Giáo Viên (`Classrooms IDOR`)
- **Nguy cơ tiềm ẩn:** Giáo viên đăng nhập có thể sửa `classroom_id` trên URL để can thiệp vào lớp của đồng nghiệp khác.
- **Biện pháp đối phó trong code:**
  - Tại `backend/app/routers/classrooms.py`, mọi câu lệnh truy vấn chi tiết lớp, cập nhật thông tin, tạo bài tập hoặc xóa học sinh đều lọc kép:
    ```python
    classroom = db.query(models.Classroom).filter_by(id=class_id, teacher_id=current_user.id).first()
    if not classroom:
        raise HTTPException(status_code=404, detail="Lớp học không tồn tại hoặc bạn không có quyền truy cập!")
    ```
  - Trả về mã lỗi `404 Not Found` thay vì `403` để không làm lộ sự tồn tại của ID lớp học cho kẻ tấn công (Information Disclosure Prevention).
- **Kết quả kiểm thử:** Đạt 100% trong test case `test_teacher_isolation_idor`.

### 2.2. Bảo Vệ Thông Tin Học Sinh Công Khai (`Public Preview Data Leak`)
- **Nguy cơ tiềm ẩn:** Endpoint mở lớp học bằng mã (`/api/join/class/{code}`) cho phép người ngoài tra cứu thông tin lớp trước khi vào có thể làm rò rỉ danh sách học sinh và điểm số.
- **Biện pháp đối phó trong code:**
  - Endpoint `preview_classroom` tại `backend/app/routers/join.py` chỉ trả về:
    `{"name": classroom.name, "grade": classroom.grade, "teacher_name": classroom.teacher.name, "class_code": code}`.
  - Tuyệt đối không query hoặc serialize bảng `classroom_members` hoặc `activity_participants`.
- **Kết quả kiểm thử:** Đạt 100% trong test case `test_public_preview_does_not_leak_students`.

### 2.3. Khóa Snapshot Phiên Bản Bài Tập Bất Biến (`Immutable Game Snapshot`)
- **Nguy cơ tiềm ẩn:** Giáo viên giao 1 bài tập toán từ chợ game. Tác giả game cập nhật phiên bản mới làm thay đổi nội dung câu hỏi, dẫn đến bài tập học sinh đang làm bị sai lệch.
- **Biện pháp đối phó trong code:**
  - Khi tạo `ClassroomActivity`, hệ thống lấy `GameVersion` published mới nhất và lưu cứng ID vào `snapshot_version_id`.
  - Khi học sinh làm bài, đề thi được load trực tiếp từ snapshot này, hoàn toàn bất biến trước mọi sửa đổi sau đó của tác giả game.

---

## 3. AUDIT TOÀN VẸN TÀI CHÍNH & VÍ SAO XU (T13 MONETIZATION)

1. **Khóa Bi Quan (Pessimistic Locking)**:
   - Trong `backend/app/financial_service.py`, khi xử lý giao dịch trừ ví hoặc nạp tiền, hàm `get_wallet_for_update` thực thi:
     `db.query(models.Wallet).filter_by(user_id=user_id).with_for_update().first()`
   - Ngăn chặn triệt để lỗ hổng Race Condition khi người dùng mở 2 tab trình duyệt và bấm mua cùng 1 thời điểm.
2. **Nguyên Tắc Sổ Cái Kép (Double-Entry Balance Accounting)**:
   - Mỗi lần cập nhật số dư ví, hệ thống bắt buộc ghi 1 bản ghi vào bảng `wallet_transactions` ghi nhận:
     - `balance_before`: Số dư trước khi trừ.
     - `balance_after`: Số dư sau khi trừ (`balance_before + amount`).
     - `reference_type` & `reference_id`: Chứng từ gốc đi kèm (`game_purchase`, `topup_intent`).
3. **Cơ Chế Chống Lặp Lệnh (Idempotency Engine - T13.5)**:
   - Header `Idempotency-Key` (UUIDv4) được client gửi kèm các thao tác nhạy cảm (`POST /api/wallet/purchase-game`).
   - Bảng `idempotency_keys` lưu lại mã băm SHA256 của request payload và nội dung response trong 24 giờ. Request trùng lặp sẽ nhận lại response trước đó ngay lập tức mà không bị trừ tiền thêm.

---

## 4. AUDIT CHẤT LƯỢNG MÃ NGUỒN FRONTEND & BUG FIX HISTORY

### 4.1. Khắc Phục Lỗi Minified React Error #310
- **Hiện tượng:** Giáo viên bấm vào trang chi tiết lớp học (`/teacher/classes/:id`) bị văng màn hình trắng kèm lỗi:
  `Uncaught Error: Minified React error #310; visit https://react.dev/errors/310 for the full message`.
- **Nguyên nhân cốt lõi (Root Cause):**
  - Vi phạm quy tắc **Rules of Hooks** của React.
  - Trong `src/pages/teacher/ClassroomDetailPage.tsx`, 3 hook `useState` (`editingMember`, `newNameInput`, `actionLoading`) bị khai báo ở dòng 223, nằm **sau** các câu lệnh điều kiện `if (loading) return (...)` và `if (error || !classroom) return (...)`.
  - Trong lần render đầu tiên (khi đang nạp dữ liệu), component trả về sớm nên 3 hook này không được chạy. Trong lần render thứ 2 (khi dữ liệu nạp xong), component chạy tiếp qua điểm kiểm tra và gọi thêm 3 hook này. React phát hiện số lượng hook không đồng nhất giữa 2 lần render và throw fatal error.
- **Giải pháp:**
  - Đã di chuyển toàn bộ các khai báo `useState` lên đầu component trước mọi lệnh `if (...) return (...)`.
  - Bổ sung kiểm tra an toàn `if (!classroom) return;` trong các hàm xử lý hành động.

---

## 5. KẾT LUẬN & KHUYẾN NGHỊ VẬN HÀNH

Hệ thống hiện tại đạt tiêu chuẩn chất lượng cao, các module cốt lõi (Xác thực, Lớp học, Bài tập, Ví tiền, Chấm điểm) đều có test case tự động bao phủ và đã được kiểm chứng hoạt động ổn định trên môi trường Production VPS.
