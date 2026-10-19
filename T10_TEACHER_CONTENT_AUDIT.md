# BÁO CÁO KIỂM TOÁN TRẢI NGHIỆM TẠO NỘI DUNG & GIAO BÀI (PHASE T10 AUDIT)
# IQ KID MARKET — TEACHER CONTENT EXPERIENCE

## 1. MỤC TIÊU & PHẠM VI (SCOPE BOUNDARIES)

Mục tiêu cốt lõi của **Phase T10**:
> "Teacher có thể tạo một hoạt động học tập cho lớp nhanh, rõ ràng, ít thao tác (Golden Path ≤ 1 phút), không cần hiểu kỹ thuật (GameVersion, JSONB, snapshots, etc.), và có thể sử dụng ngay."

### Phạm vi loại trừ (Strict Boundaries):
- **KHÔNG** làm Classroom 2.0 (không tái thiết kế cấu trúc lớp học hay multi-teacher).
- **KHÔNG** làm Training Course / LMS phức tạp.
- **KHÔNG** làm migration Question Bank quy mô lớn.
- **KHÔNG** tích hợp AI trực tiếp bằng token/API nội bộ (Creator/Teacher chỉ dùng manual hoặc JSON sinh từ ChatGPT bên ngoài).
- **KHÔNG** làm Classroom Live (real-time websocket sync).
- **KHÔNG** làm Classroom Monetization / thu phí lớp học.
- **KHÔNG** đụng chạm phân hệ Coding và Scratch (`algorithm_maze`, `scratch_studio`).
- **GIỮ VỮNG** 10 Base Game Engines: `quiz`, `matching`, `sequence`, `memory`, `flashcard`, `language`, `observation`, `sorting`, `math`, `logic_grid`.

---

## 2. HIỆN TRẠNG & ĐÁNH GIÁ GAP ANALYSIS

| Tiêu chí | Trạng thái hiện tại | Vấn đề phát hiện (Defects / Gaps) | Giải pháp Phase T10 |
| :--- | :--- | :--- | :--- |
| **1. UX Discoverability** | Modal đơn giản 1 bước trong `CreateActivityModal.tsx` | Giáo viên phải cuộn qua danh sách `select` dài, không có tìm kiếm, không lọc theo game của mình / game hệ thống. Chưa có phân loại theo 10 engine. | Thêm Bộ lọc danh mục, Ô tìm kiếm theo tên game, Tab chuyển "Tất cả game" / "Game của tôi". |
| **2. Progressive Disclosure** | Tất cả trường dồn trong 1 form | Gây áp lực nhận thức cho giáo viên: chọn lớp, chọn game, nhập tiêu đề, hạn nộp, max attempts cùng lúc. | Thiết kế quy trình các bước trực quan với thanh tiến trình rõ ràng (1: Chọn Game → 2: Xem Trước → 3: Thiết Lập → 4: Xác Nhận & Chia Sẻ). |
| **3. In-Modal Game Preview** | Không có preview trong modal | Giáo viên không biết game chạy thế nào trước khi giao, phải mở tab khác để chơi thử. Dễ lộ đáp án nếu dùng view admin. | Tích hợp chế độ Preview trực tiếp trong modal sử dụng `QuestionRenderer` thật với câu hỏi đã sanitize đáp án. Giáo viên trải nghiệm tương tác như học sinh. |
| **4. Level / Content Selection** | Toàn bộ game được gán cứng | Không có tùy chọn xem thông tin màn chơi trước khi giao. | Hiển thị chi tiết số màn, độ khó và mô tả nội dung từng màn trực quan để giáo viên nắm rõ. |
| **5. Double-Submit Protection** | Chưa có kiểm tra idempotency ở backend | Nếu giáo viên click đúp nút submit nhanh hoặc mạng chậm, có thể sinh 2 activities giống hệt nhau với 2 mã khác nhau. | Bổ sung debounce frontend + Idempotency check 5 giây ở backend: nếu cùng `classroom_id`, `source_id`, `teacher_id`, `title` tạo trong 5 giây, trả về activity hiện có. |
| **6. Post-Creation Share UX** | Hiển thị link & code cơ bản | Chưa hỗ trợ chia sẻ tiện lợi, nút copy chưa có fallback an toàn khi trình duyệt chặn clipboard. | Hoàn thiện mã bài tập lớn, nút Sao chép URL + Sao chép mã với tooltip trạng thái và clipboard fallback an toàn. |
| **7. Snapshot Immutability** | Đã có `GameVersion` snapshot | Hoạt động tốt: backend tự động gán `snapshot_version_id` để bài tập độc lập với các sửa đổi sau này của game gốc. | Giữ nguyên kiến trúc snapshot và bổ sung unit test kiểm chứng tính bất biến. |
| **8. Mobile Responsiveness** | Modal dạng pop-up tiêu chuẩn | Trên màn hình nhỏ (< 640px) có thể bị tràn viền, touch target nút bấm nhỏ hơn 44x44px. | Chuẩn hóa max-w-2xl, touch-target $\ge 44\times 44$px, tối ưu thanh cuộn và layout responsive. |

---

## 3. THIẾT KẾ TRẢI NGHIỆM GOLDEN PATH (≤ 1 PHÚT)

```
[BƯỚC 1: CHỌN GAME]
    ├── Tab: Tất cả Game | Game của tôi
    ├── Ô tìm kiếm theo tên / từ khóa
    └── Thẻ game trực quan: Tên, Hình đại diện, Số màn, Engine tag
            ↓
[BƯỚC 2: XEM TRƯỚC (PREVIEW)]
    ├── Nạp dữ liệu màn chơi thực qua QuestionRenderer
    └── Chơi thử trực tiếp 1 màn mẫu (Đáp án được bảo mật)
            ↓
[BƯỚC 3: THIẾT LẬP BÀI TẬP]
    ├── Tự động gợi ý Tiêu đề: "Bài tập: {Tên Game}"
    ├── Chọn lớp học (Dropdown thông minh)
    ├── Hạn nộp bài (Tùy chọn)
    ├── Số lần làm tối đa (1 lần, 3 lần, 5 lần, Không giới hạn)
    └── Cho phép học sinh Khách làm bài (1-Click Onboarding)
            ↓
[BƯỚC 4: XÁC NHẬN & CHIA SẺ (SUCCESS)]
    ├── Mã bài tập lớn (ví dụ: ACT8K2M) với 1-click copy
    ├── Link trực tiếp (ví dụ: /join/activity/ACT8K2M)
    └── Nút chuyển nhanh: "Xem danh sách học sinh" hoặc "Tiếp tục tạo bài"
```
