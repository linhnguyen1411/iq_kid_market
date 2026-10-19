# TÀI LIỆU PHÂN TÍCH NGHIỆP VỤ (BUSINESS ANALYSIS - BA)
## DỰ ÁN: IQ KIDS MARKET

> **Phiên bản:** 2.0 (Chuẩn hóa)  
> **Tác giả:** Senior Business Analyst (BA) & Product Owner  
> **Nguồn đối chiếu:** Toàn bộ nghiệp vụ triển khai trong code `backend/app/` và `src/pages/`

---

## 1. CHÂN DUNG NGƯỜI DÙNG (USER PERSONAS)

### 1.1. Học Sinh (Student / Kid)
- **Độ tuổi:** 5 - 11 tuổi (Mầm non đến Lớp 5).
- **Mục tiêu:** Vừa học vừa chơi, rèn luyện tư duy toán học, tiếng Việt, tiếng Anh và logic; thi đua thứ hạng với bạn bè cùng lớp.
- **Tính năng trọng tâm:**
  - Nhập mã 6 ký tự để vào lớp của thầy cô hoặc vào làm bài tập được giao.
  - Chơi game giáo dục, làm bài tập tương tác (Trắc nghiệm, Ghép cặp, Dãy quy luật, Kéo thả).
  - Xem danh sách lớp và bài tập của mình tại trung tâm `/lop-hoc` ("Lớp Của Em").
  - Tham gia phòng đấu trí trực tiếp (Live Room) khi giáo viên phát sóng.
  - Tích lũy XP, tăng cấp độ (Level), duy trì chuỗi chuyên cần (Streak), mở khóa linh thú avatar.

### 1.2. Giáo Viên (Teacher)
- **Vai trò:** Giáo viên tiểu học, mầm non hoặc giáo viên trung tâm kỹ năng.
- **Mục tiêu:** Quản lý lớp học linh hoạt, giao bài tập về nhà không cần giấy tờ, chấm điểm tự động và theo dõi sát sao sự tiến bộ của từng học sinh.
- **Tính năng trọng tâm:**
  - Tạo lớp học với tên lớp và khối lớp (Khối 1 - 5), nhận mã lớp 6 ký tự bảo mật.
  - Soạn bài tập trực tiếp ngay trong lớp học (Chọn môn học: Toán, Tiếng Việt, Logic, Tiếng Anh; chọn dạng bài: Trắc nghiệm, Ghép cặp, Quy luật).
  - Theo dõi ma trận tiến độ (Sổ điểm lớp học tổng thể) xem học sinh nào đã làm, học sinh nào chưa nộp bài.
  - Chấm bài, điều chỉnh điểm số và gửi lời phê/nhận xét khen ngợi đến từng học sinh.
  - Xuất bảng điểm sổ điểm ra file Excel (CSV) chuẩn tiếng Việt UTF-8 BOM để lưu hồ sơ nhà trường.
  - Tổ chức tiết học trực tiếp (Live Classroom) với mã phòng thi đua thời gian thực.
  - Quản lý học sinh: Đổi tên hiển thị cho học sinh trong lớp (theo đúng danh sách lớp học) và xóa học sinh vi phạm.

### 1.3. Phụ Huynh (Parent)
- **Mục tiêu:** Nạp tiền mở khóa game rèn luyện tư duy cho con, kiểm soát chi tiêu và theo dõi thời gian học.
- **Tính năng trọng tâm:**
  - Nạp ví Sao Xu qua mã VietQR Techcombank (STK: `5488886888`, Tên: `NGUYEN THE LINH`).
  - Mua game/khóa học bản quyền trên Chợ học liệu.
  - Xem lịch sử biến động số dư và hóa đơn chi tiết.

### 1.4. Quản Trị Viên (Admin)
- **Mục tiêu:** Duyệt nội dung học liệu, quản trị người dùng và vận hành hệ thống ổn định.
- **Tính năng trọng tâm:**
  - Duyệt xuất bản các phiên bản game học tập.
  - Sử dụng AI Factory (Google Gemini) để sinh câu hỏi trắc nghiệm/ghép cặp tự động kèm cơ chế thẩm định toán học logic 100%.

### 1.5. Khách Trải Nghiệm (Guest User)
- **Mục tiêu:** Trải nghiệm ngay bài tập của lớp hoặc game học tập với 1-click mà không bị rào cản form đăng ký.
- **Cơ chế chuyển đổi (Conversion):** Khi phụ huynh/học sinh muốn lưu trữ vĩnh viễn tiến trình, hệ thống cung cấp nút "Hoàn tất đăng ký tài khoản" (`/api/auth/guest/complete-account`) để nhập mật khẩu và username chính thức, bảo toàn 100% dữ liệu lớp học và số điểm đã tích lũy.

---

## 2. MA TRẬN PHÂN QUYỀN HỆ THỐNG (ROLE-BASED ACCESS CONTROL - RBAC)

| Chức Năng / Endpoint | Khách (Guest) | Học Sinh (Student) | Giáo Viên (Teacher) | Phụ Huynh (Parent) | Quản Trị (Admin) |
|:---|:---:|:---:|:---:|:---:|:---:|
| Chơi Game Miễn Phí Trên Chợ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Xem Danh Sách Lớp & Bài Tập Của Mình (`/lop-hoc`) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Nhập Mã Học Sinh Vào Lớp (`/join`) | ✅ | ✅ | ❌ (Chặn 400) | ❌ | ❌ |
| Nộp Bài Tập Học Sinh (`POST /api/attempts/submit`) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Quản Lý Lớp Học (`/teacher/*`, `/api/teacher/*`) | ❌ (403) | ❌ (403) | ✅ | ❌ (403) | ✅ |
| Soạn Bài & Giao Bài Cho Lớp | ❌ | ❌ | ✅ | ❌ | ✅ |
| Xem Sổ Điểm Ma Trận & Xuất File Excel | ❌ | ❌ | ✅ | ❌ | ✅ |
| Chấm Điểm & Gửi Nhận Xét Học Sinh | ❌ | ❌ | ✅ | ❌ | ✅ |
| Nạp Ví VietQR / Chuyển Khoản | ❌ | ✅ | ✅ | ✅ | ✅ |
| Mua Game Có Phí Bằng Sao Xu | ❌ | ✅ | ✅ | ✅ | ✅ |
| Quản Trị Hệ Thống (`/admin`, `/api/admin/*`) | ❌ (403) | ❌ (403) | ❌ (403) | ❌ (403) | ✅ |

---

## 3. CÁC QUY TẮC NGHIỆP VỤ CỐT LÕI (CORE BUSINESS RULES)

### 3.1. Quy Tắc Lớp Học & Bài Tập
1. **Mã lớp độc lập**: Mã lớp là chuỗi 6 ký tự viết hoa (không phân biệt hoa thường khi nhập). Mỗi mã lớp là duy nhất trên toàn hệ thống.
2. **Khóa phiên bản bài tập (Immutable Snapshot)**: Đề bài giao cho học sinh phải gắn liền với snapshot của phiên bản game lúc giao. Người tạo game sửa đổi trên chợ sau đó không được làm thay đổi đề thi/bài tập của lớp học.
3. **Chống trùng lặp thành viên**: Học sinh nhập lại mã lớp đã tham gia sẽ được hệ thống chuyển thẳng vào lớp (`already_joined: True`), không tạo bản ghi trùng lặp.
4. **Quyền riêng tư học sinh**: API xem trước lớp học công khai (`GET /api/join/class/{code}`) chỉ trả về tên lớp, tên giáo viên và khối lớp; tuyệt đối không tiết lộ danh sách học sinh và điểm số của lớp.
5. **Xóa thành viên khỏi lớp**: Khi giáo viên xóa một học sinh khỏi lớp (`status = 'removed'`), học sinh đó không thể dùng mã lớp để tự ý tham gia lại lớp học này (Bị từ chối với mã lỗi `HTTP 403 Forbidden`).

### 3.2. Quy Tắc Chấm Bài & Sổ Điểm
1. **Thang điểm**: Bài tập quy đổi chuẩn về thang điểm 100.
2. **Điểm cao nhất**: Khi học sinh làm bài nhiều lần (nếu bài tập cho phép), hệ thống ghi nhận điểm cao nhất và cập nhật số lượt làm bài `attempt_count`.
3. **Nhận xét của giáo viên**: Lời phê của giáo viên được lưu trữ tại `teacher_feedback`, hiển thị ngay lập tức trên trang "Lớp Của Em" của học sinh.
4. **Xuất bảng điểm**: File CSV xuất ra phải chèn ký tự UTF-8 Byte Order Mark (`\xef\xbb\xbf`) để Microsoft Excel và Google Sheets hiển thị tiếng Việt có dấu chuẩn 100% không bị lỗi mã hóa.

### 3.3. Quy Tắc Tài Chính & Ví Sao Xu
1. **Bất biến số dư không âm**: Số dư ví không bao giờ được phép nhỏ hơn 0 (`balance >= 0`).
2. **Giao dịch đối soát kép**: Mọi khoản trừ/cộng tiền đều phải sinh ra bản ghi `wallet_transactions` tương ứng với `balance_before` và `balance_after` chính xác từng xu.
3. **Chống lặp thanh toán (Idempotency)**: Khi người dùng gửi request mua hàng kèm `Idempotency-Key`, nếu request bị lặp lại trong vòng 24 giờ, hệ thống trả về kết quả đã xử lý trước đó mà không trừ tiền lần 2.
