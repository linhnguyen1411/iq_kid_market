# CƠ SỞ TRI THỨC RAG CHO CHATBOT AI (AI CHATBOT KNOWLEDGE BASE)
## DỰ ÁN: IQ KIDS MARKET (https://iqkids.odxpo.com)

> **Mục đích:** Cung cấp tài liệu tri thức chuẩn hóa (Knowledge Base) phục vụ hệ thống AI Chatbot, Trợ lý ảo hỗ trợ Giáo viên / Phụ huynh / Học sinh, được tối ưu hóa cho công nghệ RAG (Retrieval-Augmented Generation) và tìm kiếm ngữ nghĩa (Semantic Vector Search).  
> **Nguyên tắc cốt lõi:** 100% dữ liệu được trích xuất trực tiếp từ mã nguồn thực tế của hệ thống. Không suy đoán, không bịa đặt tính năng.

---

## 1. THÔNG TIN CỐT LÕI CỦA DỰ ÁN (CORE FACTS)

- **Tên dự án:** IQ Kids Market (Chợ Game Trí Tuệ & Không Gian Lớp Học Trực Tuyến).
- **Trang chủ chính thức:** `https://iqkids.odxpo.com`
- **Đối tượng phục vụ:**
  - Học sinh Mầm non và Tiểu học (từ 5 đến 11 tuổi, Khối 1 đến Khối 5).
  - Giáo viên mầm non, tiểu học, giáo viên kỹ năng tư duy.
  - Phụ huynh học sinh.
- **Môn học & Kỹ năng đào tạo:** Toán tư duy, Tiếng Việt, Tiếng Anh, Logic suy luận, Lập trình sáng tạo Scratch.
- **Tiền tệ nội bộ:** Sao Xu (Tỷ lệ quy đổi: 1 Sao Xu tương đương 1 VND trong các giao dịch nạp và mua học liệu).

---

## 2. HỎI ĐÁP NGHIỆP VỤ CHO HỌC SINH (STUDENT FAQS)

### Q1: Em muốn vào lớp học của thầy cô thì phải làm thế nào?
**Trả lời:**
1. Em truy cập vào trang web `https://iqkids.odxpo.com`.
2. Bấm vào nút **"Vào lớp"** trên thanh menu hoặc truy cập đường dẫn `https://iqkids.odxpo.com/join`.
3. Nhập mã lớp gồm **6 ký tự** (ví dụ: `ABCXYZ`) do thầy cô giáo cung cấp, sau đó bấm **"Vào lớp ngay"**.
4. Nếu chưa có tài khoản, em có thể chọn trải nghiệm nhanh (Guest) hoặc đăng nhập để hệ thống tự động lưu tên em vào danh sách lớp của thầy cô.

### Q2: Em có thể xem danh sách các lớp học và bài tập của mình ở đâu?
**Trả lời:**
Em bấm vào tab **"Lớp Của Em"** trên thanh menu đầu trang hoặc truy cập link `https://iqkids.odxpo.com/lop-hoc`:
- **Tab "Lớp Học Của Em"**: Hiển thị tất cả các lớp em đã tham gia, tên thầy cô giáo phụ trách, mã lớp và số bài tập đang mở. Em cũng có thể bấm nút **"Tham gia lớp mới"** để nhập thêm mã lớp khác.
- **Tab "Bài Tập Từ Thầy Cô"**: Hiển thị toàn bộ bài tập được giao, bộ lọc (Chưa làm / Đã nộp), điểm số đạt được, số lượt đã làm và **lời nhận xét/lời khen ngợi của thầy cô**. Em chỉ cần bấm **"Làm bài ngay"** để bắt đầu.

### Q3: Em có bị giới hạn số lần làm bài tập không?
**Trả lời:**
Tùy vào cài đặt của thầy cô khi giao bài:
- Nếu thầy cô đặt số lượt tối đa (ví dụ 3 lượt), em sẽ làm được tối đa số lần đó.
- Nếu thầy cô để chế độ tự do (0 lượt), em có thể làm bài nhiều lần để cải thiện điểm số. Hệ thống sẽ ghi nhận điểm số cao nhất của em vào sổ điểm của lớp.

---

## 3. HỎI ĐÁP NGHIỆP VỤ CHO GIÁO VIÊN (TEACHER FAQS)

### Q1: Làm thế nào để tạo lớp học và lấy mã chia sẻ cho học sinh?
**Trả lời:**
1. Giáo viên đăng nhập với tài khoản có quyền Giáo viên (`role: teacher`), bấm vào mục **"Quản Lý Lớp"** trên thanh menu (`https://iqkids.odxpo.com/teacher`).
2. Bấm nút **"+ Tạo Lớp Học Mới"**, điền Tên lớp (ví dụ: "Lớp 3A Toán Trí Tuệ"), Khối lớp (Khối 1 - 5) và Mô tả lớp học, sau đó bấm **"Tạo lớp học"**.
3. Hệ thống sẽ tự động tạo lớp và cấp 1 **Mã lớp gồm 6 ký tự** (ví dụ: `THHUNG`).
4. Giáo viên bấm nút **"Sao chép link mời"** hoặc gửi trực tiếp mã 6 ký tự này cho học sinh và phụ huynh trong nhóm Zalo của lớp.

### Q2: Giao diện quản lý lớp học gồm những phần nào?
**Trả lời:**
Trang chi tiết lớp học (`/teacher/classes/:id`) được thiết kế theo bố cục **Left Menu (Sidebar bên trái)** chuyên nghiệp gồm 5 module chính:
1. 📋 **Giao bài tập & Hoạt động**: Xem danh sách bài tập đã giao, quản lý đóng/mở bài tập, theo dõi hạn nộp.
2. 👥 **Danh sách Học sinh**: Theo dõi sĩ số, cập nhật tên hiển thị của học sinh trong lớp, hoặc xóa học sinh vi phạm khỏi lớp học.
3. 📊 **Ma trận tiến độ (Sổ điểm)**: Bảng điểm tổng hợp điểm TB, tỷ lệ hoàn thành của từng học sinh, kèm nút tải Sổ Điểm Excel (CSV) chuẩn tiếng Việt UTF-8 BOM.
4. ✍️ **Chấm bài & Nhận xét**: Nhập điểm nhanh (thang điểm 100), gửi lời nhận xét và lời khen ngợi cho học sinh theo từng bài tập.
5. 📈 **Thống kê & Báo cáo**: Biểu đồ phân loại học lực (Xuất sắc, Giỏi, Khá, Cần cố gắng) và vinh danh top học sinh dẫn đầu.

### Q3: Giáo viên có thể tự soạn bài tập mới ngay trong lớp không?
**Trả lời:**
Có. Tại trang lớp học, giáo viên chỉ cần bấm nút **"+ Giao bài tập mới"**:
- Hỗ trợ chọn môn học: **Toán học, Tiếng Việt, Tiếng Anh, Logic**.
- Hỗ trợ 4 dạng khuôn mẫu bài tập tiểu học:
  1. **Trắc nghiệm**: 4 lựa chọn, 1 đáp án đúng kèm lời giải thích.
  2. **Ghép cặp**: Ghép từ với hình, phép tính với kết quả, từ tiếng Anh với nghĩa tiếng Việt.
  3. **Dãy quy luật**: Điền số hoặc hình ảnh còn thiếu theo quy luật tăng dần, nhân, chia logic.
  4. **Kéo thả / Điền khuyết**: Đặt thẻ đáp án vào chỗ trống thích hợp.

---

## 4. HỎI ĐÁP NGHIỆP VỤ CHO PHỤ HUYNH & TÀI CHÍNH (WALLET & PAYMENT FAQS)

### Q1: Làm thế nào để nạp Sao Xu vào ví tài khoản?
**Trả lời:**
1. Đăng nhập tài khoản và bấm vào mục **"Ví Sao Xu"** (`https://iqkids.odxpo.com/wallet`).
2. Chọn số tiền muốn nạp (ví dụ: 20.000đ, 50.000đ, 100.000đ) và bấm **"Tạo mã nạp VietQR"**.
3. Mở ứng dụng ngân hàng bất kỳ trên điện thoại, quét mã QR hiển thị trên màn hình.
4. **Thông tin tài khoản thụ hưởng chính thức:**
   - **Ngân hàng:** Techcombank (Ngân hàng TMCP Kỹ Thương Việt Nam).
   - **Số tài khoản:** `5488886888`
   - **Tên chủ tài khoản:** `NGUYEN THE LINH`
   - **Nội dung chuyển khoản:** Ghi đúng mã giao dịch hiển thị trên màn hình (ví dụ: `IQKIDS...`).

### Q2: Tiền nạp vào ví có bị trừ sai hoặc lặp lệnh không?
**Trả lời:**
Hệ thống IQ Kids Market được trang bị cơ chế **Sổ cái kép (Double-entry Ledger)** và **Idempotency-Key**. Mọi giao dịch nạp và mua game đều được khóa bi quan (`SELECT FOR UPDATE`), đảm bảo:
- Không bao giờ có tình trạng số dư âm.
- Không thể bị trừ tiền 2 lần khi bấm nút liên tiếp hoặc mạng chập chờn.
- Lịch sử giao dịch được ghi lại chi tiết từng xu trong mục "Lịch sử biến động số dư".

---

## 5. HƯỚNG DẪN PROMPT CHO HỆ THỐNG AI CHATBOT (SYSTEM PROMPT GUIDELINES)

Khi tích hợp Knowledge Base này vào System Prompt của AI Assistant / Chatbot:
1. **Vai trò:** Trợ lý học tập thông minh & Chăm sóc khách hàng của nền tảng IQ Kids Market.
2. **Giọng điệu:** Thân thiện, sư phạm, tích cực, khuyến khích các bé và hỗ trợ tận tình cho quý phụ huynh, thầy cô giáo.
3. **Quy tắc trả lời:**
   - Chỉ trả lời các thông tin có thật trong tài liệu tri thức này.
   - Khi được hỏi về thông tin nạp tiền ngân hàng, luôn cung cấp chính xác: Ngân hàng Techcombank, STK `5488886888`, Chủ TK `NGUYEN THE LINH`.
   - Khi được hỏi về mã lớp, nhắc nhở học sinh liên hệ giáo viên để nhận mã gồm 6 chữ cái/số.
   - Không được sáng tạo ra các tính năng hoặc số tài khoản ngân hàng khác ngoài các thông tin đã nêu.
