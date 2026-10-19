# -*- coding: utf-8 -*-
"""
Generate the ultimate, comprehensive RAG Knowledge Base for IQ Kid Market.
100% grounded in code, models, routers, migrations (0001-0015), and business rules.
"""
import os

OUTPUT_PATH = os.path.join("docs", "05_AI_CHATBOT_RAG_KNOWLEDGE.md")

content = """# CƠ SỞ TRI THỨC RAG CHUẨN HÓA CHO AI CHATBOT (AI CHATBOT KNOWLEDGE BASE)
## HỆ THỐNG GIÁO DỤC TRÍ TUỆ & CHỢ GAME TRẺ EM IQ KIDS MARKET

> **Mã tài liệu:** `RAG-IQKID-DOCS-V2.5`  
> **Phiên bản hệ thống:** IQ Kid Market 2.0 (Classroom 2.0 Left Menu, Student Hub `/lop-hoc`, Teacher Grading & Feedback, Financial Ledger, Idempotency-Key, LiveSession)  
> **Mục tiêu:** Cung cấp cơ sở tri thức phân mảnh ngữ nghĩa có cấu trúc (Semantic Chunking & Retrieval-Augmented Generation) dành cho AI Chatbot, trợ lý học tập thông minh và đội ngũ phát triển.  
> **Cam kết tính xác thực:** 100% nội dung được đối chiếu trực tiếp từ mã nguồn thực tế (`backend/app/`, `src/`), lược đồ cơ sở dữ liệu PostgreSQL (Alembic Migrations 0001 - 0015) và quy chuẩn giao diện người dùng. Tuyệt đối không giả định hoặc suy đoán tính năng ngoài code.

---

## MỤC LỤC TỔNG QUAN HỆ TRI THỨC (MASTER INDEX)

- [HƯỚNG DẪN INGESTION & CHUNKING VECTOR DATABASE](#huong-dan-ingestion--chunking-vector-database)
- [HƯỚNG DẪN SYSTEM PROMPT & GUARDRAILS DÀNH CHO AI CHATBOT](#huong-dan-system-prompt--guardrails-danh-cho-ai-chatbot)
- [CHUNK 01: TỔNG QUAN NỀN TẢNG & 8 NGUYÊN TẮC KIẾN TRÚC BẤT BIẾN](#chunk-01-tong-quan-nen-tang--8-nguyen-tac-kien-truc-bat-bien)
- [CHUNK 02: CÔNG NGHỆ & BẢN ĐỒ ĐỊNH TUYẾN TOÀN HỆ THỐNG (ROUTING MATRIX)](#chunk-02-cong-nghe--ban-do-dinh-tuyen-toan-he-thong-routing-matrix)
- [CHUNK 03: ĐẶC TẢ CHI TIẾT 28 THỰC THỂ CƠ SỞ DỮ LIỆU (DATABASE SCHEMAS)](#chunk-03-dac-ta-chi-tiet-28-thuc-the-co-so-du-lieu-database-schemas)
- [CHUNK 04: XÁC THỰC JWT KÉP, PHÂN QUYỀN RBAC & CƠ CHẾ BẢO MẬT](#chunk-04-xac-thuc-jwt-kep-phan-quyen-rbac--co-che-bao-mat)
- [CHUNK 05: KINH TẾ SAO IQ, NẠP VIETQR, MUA BẢN QUYỀN & IDEMPOTENCY KEY](#chunk-05-kinh-te-sao-iq-nap-vietqr-mua-ban-quyen--idempotency-key)
- [CHUNK 06: BỘ 10 GAME ENGINES & THUẬT TOÁN CHẤM ĐIỂM SERVER-SIDE](#chunk-06-bo-10-game-engines--thuat-toan-cham-diem-server-side)
- [CHUNK 07: LẬP TRÌNH KHỐI LỆNH SCRATCH STUDIO & KHÓA HỌC THUẬT TOÁN](#chunk-07-lap-trinh-khoi-lenh-scratch-studio--khoa-hoc-thuat-toan)
- [CHUNK 08: NGÂN HÀNG CÂU HỎI TÁI SỬ DỤNG & CÔNG THỨC BLUEPRINT](#chunk-08-ngan-hang-cau-hoi-tai-su-dung--cong-thuc-blueprint)
- [CHUNK 09: HỆ THỐNG LỚP HỌC (CLASSROOM 2.0), LEFT MENU & HUB HỌC SINH](#chunk-09-he-thong-lop-hoc-classroom-20-left-menu--hub-hoc-sinh)
- [CHUNK 10: PHÒNG THI ĐẤU TRỰC TIẾP CLASSROOM LIVE QUA WEBSOCKET](#chunk-10-phong-thi-dau-truc-tiep-classroom-live-qua-websocket)
- [CHUNK 11: GAMIFICATION, NHIỆM VỤ HÀNG NGÀY, VÒNG QUAY & BẢNG VÀNG](#chunk-11-gamification-nhiem-vu-hang-ngay-vong-quay--bang-vang)
- [CHUNK 12: CẨM NANG HƯỚNG DẪN SỬ DỤNG CHO HỌC SINH & PHỤ HUYNH](#chunk-12-cam-nang-huong-dan-su-dung-cho-hoc-sinh--phu-huynh)
- [CHUNK 13: CẨM NANG HƯỚNG DẪN SỬ DỤNG CHO GIÁO VIÊN & TÁC GIẢ](#chunk-13-cam-nang-huong-dan-su-dung-cho-giao-vien--tac-gia)
- [CHUNK 14: CẨM NANG HƯỚNG DẪN QUẢN TRỊ DÀNH CHO ADMIN](#chunk-14-cam-nang-huong-dan-quan-tri-danh-cho-admin)
- [CHUNK 15: BỘ CÂU HỎI & TRẢ LỜI MẪU CHO AI CHATBOT (30+ Q&A RETRIEVAL CHUNKS)](#chunk-15-bo-cau-hoi--tra-loi-mau-cho-ai-chatbot-30-qa-retrieval-chunks)

---

## HƯỚNG DẪN INGESTION & CHUNKING VECTOR DATABASE

Để đưa tài liệu này vào các hệ thống Vector DB (ChromaDB, Pinecone, Qdrant, Milvus, pgvector):
1. **Chiến lược phân đoạn (Chunking Strategy):**
   - Mỗi section đánh dấu `CHUNK XX` là một Semantic Boundary độc lập.
   - Khi cắt token, giữ nguyên phần `TAGS: [...]` ở đầu mỗi chunk làm Metadata Filters.
   - Khuyến nghị kích thước chunk: 500 - 800 tokens, overlap 10% (50 tokens) để giữ trọn vẹn ngữ cảnh giữa các bảng dữ liệu.
2. **Metadata đính kèm:**
   - `doc_id`: `RAG-IQKID-DOCS-V2.5`
   - `category`: `[architecture, database, security, financial, classroom, student_manual, teacher_manual, admin_manual, faq]`
   - `audience`: `[all, student, teacher, parent, admin, developer]`
3. **Mô hình Vector Embedding tương thích:**
   - OpenAI `text-embedding-3-small` / `text-embedding-3-large`.
   - Google Gemini `text-embedding-004`.
   - Cohere `embed-multilingual-v3.0`.

---

## HƯỚNG DẪN SYSTEM PROMPT & GUARDRAILS DÀNH CHO AI CHATBOT

```yaml
System Prompt Configuration:
  Role: "Trợ lý Trí Tuệ Nhân Tạo Thông Minh - Nền tảng Giáo dục IQ Kids Market"
  Tone: "Thân thiện, sư phạm, khích lệ trẻ em, chính xác và chuyên nghiệp với giáo viên và phụ huynh"
  Primary Domain: "https://iqkids.odxpo.com"
  
Guardrails & Invariants:
  1. Financial Information:
     - Luôn chỉ cung cấp duy nhất thông tin thanh toán:
       + Ngân hàng thụ hưởng: Techcombank (Kỹ Thương Việt Nam)
       + Số tài khoản: 5488886888
       + Chủ tài khoản: NGUYEN THE LINH
       + Cú pháp chuyển khoản: "IQKID <Tên_Đăng_Nhập> <Mã_Giao_Dịch>"
     - Nghiêm cấm bịa đặt số tài khoản hoặc ngân hàng khác.
  2. Classroom Joining Rules:
     - Học sinh tham gia lớp bằng mã 6 ký tự tại: /join hoặc /lop-hoc.
     - Giáo viên KHÔNG THỂ tham gia lớp bằng mã của học sinh (đã bị chặn ở backend).
  3. Scoring Rules:
     - Chấm điểm là 100% Server-side theo thang điểm 100.
     - Giáo viên có quyền nhập điểm nhận xét bổ sung và gửi lời khen trực tiếp.
  4. Child Safety:
     - Nghiêm cấm phản hồi các nội dung bạo lực, người lớn, cờ bạc hoặc ngôn từ độc hại.
```

---

<a name="chunk-01-tong-quan-nen-tang--8-nguyen-tac-kien-truc-bat-bien"></a>
## CHUNK 01: TỔNG QUAN NỀN TẢNG & 8 NGUYÊN TẮC KIẾN TRÚC BẤT BIẾN
`TAGS: [tong-quan, quy-tac-vang, golden-rules, teacher-creator, snapshot-immutability, server-side-grading, guest-user, financial-invariants]`

### 1. Giới thiệu tổng quan IQ Kid Market
IQ Kid Market (`https://iqkids.odxpo.com`) là một hệ sinh thái EdTech toàn diện được thiết kế chuyên biệt cho trẻ em mầm non và tiểu học Việt Nam (từ 4 đến 11 tuổi, từ Mẫu giáo lớn đến Lớp 5), kết hợp ba trụ cột:
1. **Chợ Game Trí Tuệ (Educational Game Marketplace):** Kho trò chơi rèn luyện tư duy logic, toán học tương tác, tiếng Việt, tiếng Anh và phản xạ trí nhớ. Học sinh chơi thử miễn phí các màn mở đầu và có thể mở khóa toàn bộ trò chơi bằng Sao IQ.
2. **Lớp Học Tương Tác Số (Classroom 2.0 & Classroom Live):** Môi trường sư phạm kết nối trực tiếp Giáo viên và Học sinh. Giáo viên tạo lớp học, gán hoạt động/bài tập từ kho game hoặc ngân hàng câu hỏi, chấm bài, gửi nhận xét, theo dõi ma trận tiến độ và tổ chức thi đấu trực tiếp theo thời gian thực qua WebSocket.
3. **Học Viện Lập Trình Khối Lệnh (Scratch Studio & Algorithms):** Môi trường lập trình khối lệnh đồ họa dựa trên Google Blockly mô phỏng chuẩn Scratch 3.0, hỗ trợ khóa học thuật toán từ tuần tự, rẽ nhánh, vòng lặp đến ma trận mê cung, cho phép xuất file `.sb3`.

### 2. Tám nguyên tắc kiến trúc bất biến (8 Golden Architectural Rules)
Toàn bộ mã nguồn backend, frontend và cơ sở dữ liệu tuân thủ nghiêm ngặt 8 nguyên tắc kiến trúc sau:
1. **Teacher = Creator:** Vai trò Giáo viên và Tác giả sáng tạo được hợp nhất trong hệ thống (`role in ['teacher', 'creator']`), sử dụng chung giao diện Studio sáng tạo, Ngân hàng câu hỏi (Question Bank) và danh mục Game. Không tạo bảng riêng biệt gây phân mảnh dữ liệu.
2. **Phân hệ độc lập Marketplace Game vs Khóa học Scratch:** Marketplace Game (`models.Game`) và Khóa học Scratch (`models.ScratchCourse`) là hai thực thể kinh doanh riêng biệt, sở hữu cơ chế mua và theo dõi tiến độ độc lập (`Purchase` vs `CoursePurchase`).
3. **Question Bank là Canonical Reusable Layer:** Ngân hàng câu hỏi (`models.Question`) lưu trữ độc lập với cơ chế mã băm kép dual-hashing (ngăn trùng lặp cấu trúc và ngữ nghĩa) và phân quyền hiển thị (`private` cá nhân vs `system` dùng chung). Khi đưa câu hỏi vào Game, nội dung được sao chép thành snapshot độc lập, loại bỏ foreign-key lúc runtime để tối ưu tốc độ đọc của học sinh.
4. **Game đã xuất bản là Snapshot bất biến (GameVersion):** Mọi game khi xuất bản lên Marketplace hoặc giao vào Lớp học (`ClassroomActivity`) đều được gắn cố định với `models.GameVersion` (`status='published'`). Mọi chỉnh sửa sau đó của tác giả chỉ lưu ở bản nháp (`draft`), tuyệt đối không làm thay đổi nội dung màn chơi của học sinh đang làm bài.
5. **Chấm điểm & Trọng tài 100% Server-side:** Toàn bộ 10 Game Engines được chấm điểm tập trung tại máy chủ (`backend/app/game_evaluator.py`). Client frontend chỉ gửi bài làm (`submitted_answer`), máy chủ trực tiếp tính toán tính đúng sai, số sao đạt được, điểm kinh nghiệm (XP) và số xu thưởng. Client tuyệt đối không được tự gửi điểm số lên máy chủ.
6. **Làm sạch đáp án cho người học (Learner Sanitization):** Khi học sinh hoặc người dùng chưa mua game gọi API lấy chi tiết màn chơi, backend tự động lọc bỏ toàn bộ các trường đáp án nhạy cảm (`correct_answer`, `matched_pairs`, `solution_order`...) thông qua hàm `schemas.sanitize_game_levels_for_learner`.
7. **Bảo toàn giao dịch Ví xu & Khóa bi quan (Deterministic Wallet Locking & Idempotency):**
   - Mọi giao dịch tài chính (mua game, cộng doanh thu, nạp tiền) bắt buộc dùng khóa hàng bi quan `with_for_update()`.
   - Để ngăn chặn Deadlock khi hai người dùng mua chéo game của nhau cùng lúc, hệ thống sắp xếp danh sách User ID cần khóa theo thứ tự từ điển (`sorted(target_user_ids)`).
   - Tỷ lệ chia sẻ doanh thu (Creator 80% vs Platform Treasury 20%) được tính toán 100% bằng số nguyên (Integer arithmetic: `(price * share) // 100`), đảm bảo `creator_amount + platform_amount == price` tuyệt đối không suy hao.
   - Hỗ trợ header `Idempotency-Key` chống trừ tiền trùng lặp khi mạng gián đoạn hoặc retry request.
8. **Khách vãng lai (Guest) là User thật trong Cơ sở dữ liệu:** Khách tham gia nhanh (Fast Join bằng mã PIN 6 số) được tạo trực tiếp dưới dạng một bản ghi hoàn chỉnh trong bảng `users` (`role='student'`, `is_guest=True`). Mọi điểm số, kết quả bài tập, ví tiền và XP đều gắn chặt với ID này. Khi học sinh đăng ký chính thức, hệ thống chỉ cập nhật `username`, `password_hash` và đổi `is_guest=False`, không cần thao tác gộp (merge) dữ liệu phức tạp.

---

<a name="chunk-02-cong-nghe--ban-do-dinh-tuyen-toan-he-thong-routing-matrix"></a>
## CHUNK 02: CÔNG NGHỆ & BẢN ĐỒ ĐỊNH TUYẾN TOÀN HỆ THỐNG (ROUTING MATRIX)
`TAGS: [tech-stack, react, fastapi, postgresql, routing, endpoints, websockets, directory-structure]`

### 1. Thông số công nghệ chi tiết
- **Frontend Core:**
  - React 18.2+, TypeScript 5+, Vite 6 (Single Page Application).
  - Styling: TailwindCSS 3.4+, Lucide React icons, Framer Motion.
  - Lập trình khối lệnh: Google Blockly core (`blockly/blocks_compressed.js`, `@ngochoinct/ui-builder`).
  - WebSockets: Native WebSocket (`window.WebSocket`) tích hợp cơ chế tự động kết nối lại (Exponential Backoff Auto-reconnect) và nhịp tim giữ kết nối (Heartbeat Ping/Pong).
  - Phân vùng Port phát triển cục bộ: Local Backend: `http://127.0.0.1:8005`, Local Frontend: `http://localhost:5175`. **Lưu ý:** Tuyệt đối không dùng Port 3000 (dành cho hệ thống khác).
- **Backend Core:**
  - Python 3.12 / 3.13, FastAPI 0.115+.
  - Quản lý bất đồng bộ: `asyncio`, Uvicorn ASGI server.
  - ORM & Cơ sở dữ liệu: SQLAlchemy 2.0+, PostgreSQL 15+, Alembic (Quản lý 15 versions migration).
  - Kiểm thực dữ liệu: Pydantic v2 schemas.
  - Mã hóa & Bảo mật: Passlib (bcrypt hashing), PyJWT (HS256).
  - AI Pipeline: Google Gemini API (`ai_content.py` phục vụ sinh tự động câu hỏi trắc nghiệm, ghép cặp, mê cung thuật toán và kiểm duyệt nội dung an toàn trẻ em).
  - Event Broker: `LiveEventBroker` (`live_broker.py`) hỗ trợ Pub/Sub sự kiện cho phòng chơi Classroom Live.

### 2. Bản đồ định tuyến Frontend (`src/App.tsx`)
| Đường dẫn Frontend | Thành phần (Component) | Quyền truy cập | Mô tả chức năng |
| :--- | :--- | :--- | :--- |
| `/` | `LandingPage` | Công khai | Trang chủ giới thiệu nền tảng, banner, danh mục nổi bật |
| `/cho-game` | `MarketplacePage` | Công khai | Khám phá kho game trí tuệ, lọc theo khối lớp và môn học |
| `/game/:id` | `GameDetailPage` | Công khai / User | Xem thông tin game, chơi thử miễn phí, mở khóa bằng Sao IQ |
| `/game/:id/play` | `GamePlayPage` | Đăng nhập | Màn hình tương tác chơi game trí tuệ và nộp bài chấm điểm |
| `/lop-hoc` | `StudentClassroomHubPage` | Học sinh / User | Hub học sinh: 2 tab "Lớp Học Của Em" và "Bài Tập Từ Thầy Cô" kèm nhận xét |
| `/teacher` | `TeacherDashboardPage` | Giáo viên / Creator | Quản lý danh sách lớp học, tạo lớp học mới, thống kê tổng quan |
| `/teacher/classes/:id` | `ClassroomDetailPage` | Giáo viên / Creator | Bố cục Left Menu 5 tab: Giao bài, Học sinh, Sổ điểm, Chấm bài, Thống kê |
| `/teacher/live/:sessionId`| `TeacherLiveSessionPage`| Giáo viên / Creator | Màn hình điều khiển phòng chơi Live thời gian thực qua WebSocket |
| `/join` | `JoinPage` | Công khai | Tham gia lớp học hoặc làm bài tập nhanh bằng mã 6 ký tự |
| `/join/class/:code` | `JoinClassPage` | Công khai / Học sinh| Xem trước thông tin lớp học và xác nhận tham gia |
| `/scratch` | `ScratchStudioPage` | Công khai / Học sinh| Môi trường lập trình khối lệnh Scratch Studio & thư viện dự án |
| `/scratch/courses` | `ScratchCoursesPage` | Công khai / Học sinh| Lộ trình học lập trình Scratch theo bài học từ cơ bản đến nâng cao |
| `/scratch/lesson/:id` | `ScratchLessonPage` | Đăng nhập | Làm bài tập lập trình khối lệnh và nộp bài chấm tự động |
| `/studio` | `StudioPage` | Giáo viên / Creator | Không gian sáng tạo game, soạn thảo câu hỏi, kiểm tra Quality Gate |
| `/vi-xu` hoặc `/wallet` | `WalletPage` | Đăng nhập | Quản lý ví Sao IQ, nạp tiền VietQR, lịch sử biến động số dư |
| `/bang-vang` | `LeaderboardPage` | Công khai | Bảng vinh danh thành tích học sinh toàn thời gian, tuần, lớp |
| `/nhiem-vu` | `QuestsPage` | Đăng nhập | Nhiệm vụ hàng ngày, điểm danh chuỗi (streak), vòng quay may mắn |
| `/admin` | `AdminDashboardPage` | Quản trị viên (Admin)| CMS quản trị hệ thống, thống kê doanh thu, người dùng, cấu hình |
| `/admin/kho-game` | `AdminReviewQueuePage`| Admin | Hàng đợi kiểm duyệt trò chơi trước khi xuất bản lên Marketplace |

### 3. Danh mục API Endpoints Backend (`backend/app/routers/`)
1. **`auth.py`:**
   - `POST /api/auth/register`: Đăng ký tài khoản mới (mặc định role `student`).
   - `POST /api/auth/login`: Đăng nhập, cấp cặp JWT `access_token` và `refresh_token`.
   - `POST /api/auth/refresh`: Cấp access token mới từ refresh token hợp lệ.
   - `GET /api/auth/me`: Lấy thông tin tài khoản hiện tại kèm quyền và số dư.
   - `POST /api/auth/change-password`: Đổi mật khẩu tài khoản.
2. **`games.py`:**
   - `GET /api/games`: Danh sách game đã xuất bản trên Marketplace.
   - `GET /api/games/{id}`: Chi tiết game (tự động làm sạch đáp án cho học sinh).
   - `POST /api/games/purchase`: Mua bản quyền game bằng Sao IQ (hỗ trợ `Idempotency-Key`).
3. **`wallet.py`:**
   - `GET /api/wallet/my-wallet`: Lấy số dư ví Sao IQ và lịch sử giao dịch.
   - `POST /api/wallet/create-topup-intent`: Tạo yêu cầu nạp tiền VietQR Napas 24/7.
   - `POST /api/wallet/confirm-topup`: Xác nhận nạp tiền tự động/thủ công (Admin/Webhook).
   - `GET /api/wallet/creator-earnings`: Báo cáo doanh thu bán game của tác giả.
4. **`classrooms.py`:**
   - `GET /api/teacher/classrooms`: Lấy danh sách lớp học của giáo viên hiện tại.
   - `POST /api/teacher/classrooms`: Tạo lớp học mới, cấp mã lớp 6 ký tự `class_code`.
   - `GET /api/teacher/classrooms/{id}`: Xem chi tiết lớp học (chỉ giáo viên sở hữu).
   - `GET /api/teacher/classrooms/{id}/students`: Danh sách học sinh trong lớp.
   - `GET /api/teacher/classrooms/{id}/progress-matrix`: Ma trận tiến độ, điểm số, xuất CSV.
   - `POST /api/teacher/classrooms/{id}/activities`: Giao hoạt động / bài tập mới vào lớp.
   - `POST /api/teacher/activities/{id}/feedback`: Giáo viên chấm điểm và nhập nhận xét (`teacher_feedback`).
   - `GET /api/student/classrooms`: Lấy danh sách lớp học sinh đã tham gia (cho `/lop-hoc`).
   - `GET /api/student/assignments`: Lấy danh sách bài tập được giao kèm điểm và nhận xét.
5. **`join.py`:**
   - `GET /api/join/class/{code}`: Xem trước thông tin lớp học công khai bằng mã 6 ký tự.
   - `POST /api/join/class/{code}`: Học sinh đã đăng nhập xác nhận tham gia lớp (chặn giáo viên).
   - `POST /api/join/fast-guest`: Khách vãng lai nhập tên, tự tạo tài khoản `is_guest=True` và vào lớp.
   - `GET /api/join/activity/{code}`: Xem trước hoạt động bài tập bằng mã hoạt động.
6. **`live.py`:**
   - `POST /api/teacher/activities/{id}/live`: Giáo viên mở phiên chơi trực tiếp `LiveSession`.
   - `POST /api/live/sessions/{id}/ticket`: Cấp vé một lần vào phòng WebSocket (TTL 60s).
   - `POST /api/live/sessions/{id}/start`: Bắt đầu phiên thi đấu.
   - `POST /api/live/sessions/{id}/pause` / `resume`: Tạm dừng / Tiếp tục phiên chơi.
   - `POST /api/live/sessions/{id}/broadcast`: Gửi thông báo nổi bật cho toàn bộ học sinh.
   - `POST /api/live/sessions/{id}/kick`: Đuổi học sinh vi phạm ra khỏi phòng.
   - `POST /api/live/sessions/{id}/end`: Kết thúc phiên, tổng kết xếp hạng Top 3.
   - `WS /api/live/ws/{session_id}`: Kênh kết nối WebSocket thời gian thực hai chiều.
7. **`attempts.py`:**
   - `POST /api/attempts/submit`: Nộp bài làm game, chấm điểm 100% server-side, cộng XP, Sao.
   - `GET /api/attempts/history`: Lịch sử các lần chơi của người dùng.
8. **`questions.py` & `blueprints.py`:**
   - `GET /api/questions`: Danh sách câu hỏi trong Ngân hàng câu hỏi (chỉ giáo viên/admin).
   - `POST /api/questions`: Tạo câu hỏi mới (tự động tính băm kép `structural_hash`, `semantic_hash`).
   - `POST /api/blueprints/assemble`: Tạo game 1-chạm từ Blueprint và Question Bank.
9. **`scratch.py` & `projects.py`:**
   - `GET /api/scratch/courses`: Danh sách khóa học Scratch.
   - `POST /api/scratch/submit-lesson`: Nộp bài chấm tự động thuật toán khối lệnh.
   - `POST /api/scratch/projects`: Lưu dự án Scratch cá nhân lên đám mây.
10. **`quests.py` & `misc.py`:**
    - `GET /api/quests/daily`: Lấy danh sách nhiệm vụ hàng ngày (làm mới 00:00 UTC+7).
    - `POST /api/quests/daily-spin`: Thực hiện quay vòng quay may mắn khi đủ điều kiện.
    - `GET /api/leaderboard`: Bảng vàng vinh danh (All-time, tuần, lớp).

---

<a name="chunk-03-dac-ta-chi-tiet-28-thuc-the-co-so-du-lieu-database-schemas"></a>
## CHUNK 03: ĐẶC TẢ CHI TIẾT 28 THỰC THỂ CƠ SỞ DỮ LIỆU (DATABASE SCHEMAS)
`TAGS: [database, schema, models, postgresql, sqlalchemy, relationships, constraints, foreign-keys, alembic-migrations]`

Hệ thống IQ Kid Market được xây dựng trên 28 thực thể cơ sở dữ liệu (`backend/app/models.py`), quản lý qua 15 phiên bản migration của Alembic:

### 1. Nhóm Người dùng, Tài chính & Sổ cái Ví
- **`User` (Bảng `users`):**
  - Khóa chính: `id` (VARCHAR 50, format `usr_...` hoặc UUID).
  - Thuộc tính: `username` (VARCHAR 50, Unique), `email` (VARCHAR 100, Nullable), `password_hash` (VARCHAR 255), `name` (VARCHAR 100), `role` (VARCHAR 20, enum: `student`, `teacher`, `creator`, `admin`, `system`), `avatar` (VARCHAR 255), `grade` (INTEGER, 1-5), `age` (INTEGER), `is_guest` (BOOLEAN, True nếu tạo từ Fast Join), `created_at` (TIMESTAMP).
  - Indexes: `idx_users_role`, `idx_users_is_guest`.
- **`Wallet` (Bảng `wallets`):**
  - Khóa chính: `id` (SERIAL).
  - Khóa ngoại: `user_id` -> `users.id` (VARCHAR 50, Unique, quan hệ 1-1 với User).
  - Thuộc tính: `balance` (INTEGER, số dư Sao IQ hiện tại), `currency` (VARCHAR 10, mặc định 'VND').
  - Ràng buộc CSDL (DB Invariant): `chk_wallet_balance_non_negative` (`CHECK (balance >= 0)`). Không bao giờ cho phép số dư âm ở tầng vật lý.
- **`WalletTransaction` (Bảng `wallet_transactions`):**
  - Khóa chính: `id` (VARCHAR 50, format `tx_...`).
  - Khóa ngoại: `wallet_user_id` -> `wallets.user_id`.
  - Thuộc tính: `amount` (INTEGER, giá trị dương là cộng, âm là trừ), `balance_before` (INTEGER), `balance_after` (INTEGER), `type` (VARCHAR 50: `topup`, `purchase`, `creator_revenue`, `platform_revenue`), `detail` (VARCHAR 255), `reference_type` (VARCHAR 50), `reference_id` (VARCHAR 50), `created_at` (TIMESTAMP).
  - Ràng buộc CSDL: `chk_wallet_tx_amount_non_zero` (`CHECK (amount <> 0)`).
- **`TopupIntent` (Bảng `topup_intents`):**
  - Khóa chính: `id` (VARCHAR 50, mã nạp dạng `TOPUP_QR_...`).
  - Khóa ngoại: `user_id` -> `users.id`.
  - Thuộc tính: `cash_amount` (INTEGER, số tiền VNĐ thực), `iq_star_amount` (INTEGER, Sao cơ sở), `bonus_amount` (INTEGER, Sao thưởng khuyến mãi), `status` (VARCHAR 20: `PENDING`, `COMPLETED`, `EXPIRED`), `payment_reference` (VARCHAR 100), `confirmed_by` (VARCHAR 50), `created_at`, `completed_at`.
- **`IdempotencyKey` (Bảng `idempotency_keys` - Migration 0014):**
  - Khóa chính: `id` (VARCHAR 150, format `"{user_id}:{key}"`).
  - Khóa ngoại: `user_id` -> `users.id`.
  - Thuộc tính: `key` (VARCHAR 100), `endpoint` (VARCHAR 100), `request_hash` (VARCHAR 64, SHA-256 payload canonical), `response_code` (INTEGER, NULL khi đang xử lý in-flight, lưu mã HTTP khi hoàn tất), `response_body` (JSONB), `created_at`, `expires_at` (TIMESTAMP, TTL 24h).
  - Ràng buộc: Unique `(user_id, key)`, Index `expires_at`.

### 2. Nhóm Trò chơi & Bản quyền Marketplace
- **`Game` (Bảng `games`):**
  - Khóa chính: `id` (VARCHAR 50).
  - Khóa ngoại: `creator_id` -> `users.id`.
  - Thuộc tính: `title` (VARCHAR 150), `description` (TEXT), `category` (VARCHAR 50: `iq`, `math`, `vietnamese`, `scratch`), `thumbnail` (VARCHAR 255), `price` (INTEGER, Sao IQ), `is_published` (BOOLEAN), `review_status` (VARCHAR 20: `draft`, `pending_review`, `approved`, `rejected`), `published_version_id` (VARCHAR 60), `draft_version_id` (VARCHAR 60), `plays_count` (INTEGER), `rating_avg` (FLOAT), `rating_count` (INTEGER).
- **`GameVersion` (Bảng `game_versions`):**
  - Khóa chính: `id` (VARCHAR 60).
  - Khóa ngoại: `game_id` -> `games.id`.
  - Thuộc tính: `version_number` (INTEGER), `status` (VARCHAR 20: `draft`, `published`, `archived`), `levels` (JSONB, danh sách chi tiết các màn chơi), `change_log` (TEXT), `created_at`.
- **`GameCategory` (Bảng `game_categories`):** Quản lý danh mục game (`id`, `name`, `description`, `icon`, `is_active`, `sort_order`).
- **`Purchase` (Bảng `purchases`):**
  - Khóa chính: `id` (SERIAL).
  - Khóa ngoại: `user_id` -> `users.id`, `game_id` -> `games.id`, `game_version_id` -> `game_versions.id`, `creator_id` -> `users.id`.
  - Thuộc tính: `purchased_price` (INTEGER), `creator_revenue_share_percent` (INTEGER, mặc định 80), `creator_amount` (INTEGER), `platform_amount` (INTEGER), `currency` (VARCHAR 10), `created_at`.
  - Ràng buộc CSDL (DB Invariants):
    - `uq_user_game_purchase` (Unique `user_id`, `game_id`): Chặn mua trùng 1 game.
    - `chk_purchase_conservation`: `CHECK (creator_amount + platform_amount = purchased_price)`.
    - `chk_purchase_amounts_non_negative`: `CHECK (creator_amount >= 0 AND platform_amount >= 0)`.
- **`Attempt` (Bảng `attempts`):** Lưu vết các lần chơi game (`id`, `user_id`, `game_id`, `level_num`, `score`, `max_score`, `stars`, `completed`, `time_spent_seconds`, `xp_awarded`, `coin_reward`, `created_at`).

### 3. Nhóm Ngân hàng câu hỏi & Game Blueprints
- **`Question` (Bảng `questions`):**
  - Khóa chính: `id` (VARCHAR 50).
  - Khóa ngoại: `creator_id` -> `users.id`.
  - Thuộc tính: `prompt` (TEXT), `question_type` (VARCHAR 30: `quiz`, `matching`, `sequence`, `memory`, `flashcard`, `language`, `math`, `observation`, `sorting`, `logic_grid`, `coding`), `grade` (INTEGER, 1-5), `subject` (VARCHAR 30: `math`, `vietnamese`, `logic`, `english`), `topic` (VARCHAR 100), `difficulty` (INTEGER, 1-5), `question_data` (JSONB), `structural_hash` (VARCHAR 64), `semantic_hash` (VARCHAR 64), `visibility` (VARCHAR 20: `private`, `system`), `status` (VARCHAR 20).
- **`GameBlueprint` (Bảng `game_blueprints`):** Bản thiết kế trò chơi mẫu (`id`, `name`, `description`, `target_engine`, `grade`, `subject`, `topic_tags`, `rules_config`, `level_count`, `is_active`).

### 4. Nhóm Khóa học & Lập trình Scratch Studio
- **`ScratchCourse` (Bảng `scratch_courses`):** Khóa học Scratch (`id`, `slug`, `title`, `description`, `thumbnail`, `price_stars`, `is_published`).
- **`CoursePurchase` (Bảng `course_purchases`):** Bản quyền khóa học (`id`, `user_id`, `course_id`, `price_paid`, `created_at`).
- **`ScratchLesson` (Bảng `scratch_lessons`):** Bài học trong khóa (`id`, `course_id`, `lesson_number`, `title`, `description`, `initial_blocks_xml`, `target_solution_json`, `hints`).
- **`UserScratchProgress` (Bảng `user_scratch_progress`):** Tiến độ học tập (`user_id`, `lesson_id`, `completed`, `stars`, `code_submission`, `completed_at`).
- **`ScratchProject` (Bảng `scratch_projects`):** File dự án người dùng tự tạo (`id`, `user_id`, `name`, `description`, `project_json`, `thumbnail`, `is_public`, `created_at`).

### 5. Nhóm Lớp học (Classroom 2.0) & Phiên chơi Live
- **`Classroom` (Bảng `classrooms`):**
  - Khóa chính: `id` (VARCHAR 50, format `cls_...`).
  - Khóa ngoại: `teacher_id` -> `users.id`.
  - Thuộc tính: `name` (VARCHAR 100), `description` (TEXT), `class_code` (VARCHAR 6, Unique, chữ hoa an toàn loại bỏ O/0, I/1, L), `grade` (INTEGER), `academic_year` (VARCHAR 20), `status` (VARCHAR 20: `active`, `archived`), `created_at`.
- **`ClassroomMember` (Bảng `classroom_members`):**
  - Khóa chính: `id` (VARCHAR 50).
  - Khóa ngoại: `classroom_id` -> `classrooms.id`, `user_id` -> `users.id`.
  - Thuộc tính: `joined_at` (TIMESTAMP), `nickname` (VARCHAR 100), `status` (VARCHAR 20: `active`, `removed`).
  - Ràng buộc: Unique `(classroom_id, user_id)`.
- **`ClassroomActivity` (Bảng `classroom_activities`):**
  - Khóa chính: `id` (VARCHAR 50, format `act_...`).
  - Khóa ngoại: `classroom_id` -> `classrooms.id`, `game_id` -> `games.id`, `game_version_id` -> `game_versions.id`.
  - Thuộc tính: `activity_code` (VARCHAR 20, Unique, format `ACT...`), `title` (VARCHAR 150), `description` (TEXT), `activity_type` (VARCHAR 30: `game_assignment`, `assessment`, `live_quiz`), `due_date` (TIMESTAMP), `status` (VARCHAR 20: `active`, `completed`, `closed`), `settings` (JSONB).
- **`ActivityParticipant` (Bảng `activity_participants` - Cập nhật Migration 0015):**
  - Khóa chính: `id` (VARCHAR 50).
  - Khóa ngoại: `activity_id` -> `classroom_activities.id`, `user_id` -> `users.id`.
  - Thuộc tính: `status` (VARCHAR 20: `assigned`, `in_progress`, `completed`), `score` (INTEGER, thang điểm 100), `stars` (INTEGER, 1-3), `completion_time_seconds` (INTEGER), `completed_at` (TIMESTAMP), `answers_payload` (JSONB), `teacher_feedback` (TEXT - Lời nhận xét sư phạm của giáo viên), `teacher_graded_at` (TIMESTAMP - Thời điểm giáo viên chấm điểm).
  - Ràng buộc: Unique `(activity_id, user_id)`.
- **`LiveSession` (Bảng `live_sessions`):**
  - Khóa chính: `id` (VARCHAR 50, format `live_...`).
  - Khóa ngoại: `activity_id` -> `classroom_activities.id`, `teacher_id` -> `users.id`.
  - Thuộc tính: `status` (VARCHAR 20: `waiting`, `live`, `paused`, `ended`), `current_question_index` (INTEGER), `participants_state` (JSONB), `started_at`, `ended_at`.
- **`PlatformSetting` (Bảng `platform_settings`):** Cấu hình toàn hệ thống (`key`, `value`, `description`, `updated_at`). Các key chính: `creator_revenue_share_percent` ('80'), `classroom_price_stars` ('0').

### 6. Nhóm Gamification & Phần thưởng
- `Achievement` & `UserAchievement`: Huy hiệu danh dự (`id`, `title`, `description`, `icon`, `xp_reward`).
- `DailyQuest` & `UserDailyQuest`: Nhiệm vụ mỗi ngày làm mới theo 00:00 UTC+7.
- `UserDailySpin`: Vòng quay may mắn nhận Sao IQ / XP.
- `LoginRewardClaim`: Điểm danh 7 ngày liên tục.

---

<a name="chunk-04-xac-thuc-jwt-kep-phan-quyen-rbac--co-che-bao-mat"></a>
## CHUNK 04: XÁC THỰC JWT KÉP, PHÂN QUYỀN RBAC & CƠ CHẾ BẢO MẬT
`TAGS: [auth, jwt, rbac, security, bcrypt, rate-limiting, idor, sanitization, guest-flow]`

### 1. Cơ chế xác thực (Authentication)
- **Chuẩn mã hóa mật khẩu:** Sử dụng thư viện `passlib[bcrypt]` với muối ngẫu nhiên (salt 12 rounds), chống tấn công từ điển và bảng băm cầu vồng.
- **Mô hình Token Kép (Dual-Token Scheme):**
  - `access_token`: Thời gian sống 60 phút, chứa `sub` (User ID), `role`, `name`, `exp`. Đính kèm qua header `Authorization: Bearer <access_token>`.
  - `refresh_token`: Thời gian sống 7 ngày, dùng để cấp lại access token qua `POST /api/auth/refresh`.
- **Kiểm tra nghiêm ngặt Production Secret:** Tại môi trường `ENV=production`, nếu `JWT_SECRET` chứa các giá trị mặc định thiếu an toàn, backend lập tức từ chối khởi động (`sys.exit(1)`).

### 2. Phân quyền vai trò (Role-Based Access Control - RBAC)
| Vai trò (`role`) | Quyền hạn Chợ Game | Quyền Lớp học | Quyền Sáng tạo | Quyền Quản trị Admin |
| :--- | :--- | :--- | :--- | :--- |
| `student` | Chơi game mua/free, nạp ví, quay thưởng | Vào lớp qua mã 6 số, làm bài, nhận điểm & feedback | Không có quyền | Không có quyền |
| `teacher` / `creator`| Toàn quyền của học sinh, mua game | Tạo lớp học, quản lý học sinh, giao bài, chấm điểm, Live | Tạo game Studio, Ngân hàng câu hỏi, chia sẻ doanh thu | Không có quyền |
| `admin` | Xem toàn bộ kho game | Quản trị mọi lớp học | Toàn quyền kiểm duyệt nội dung | Phê duyệt game, xác nhận nạp tiền, đổi cấu hình |
| `system` | Tài khoản máy nội bộ (`system_treasury`) | Không tham gia | Không tạo game | Nhận doanh thu 20% kho bạc nền tảng |

*Lưu ý bảo mật quan trọng:* Router `classrooms.py` kiểm tra nghiêm ngặt: Nếu tài khoản có `role in ['teacher', 'creator', 'admin']` cố tình gọi API vào lớp của học sinh `POST /api/join/class/{code}`, hệ thống lập tức trả về mã lỗi `HTTP 400` với thông báo: *"Giáo viên không thể tham gia lớp học bằng mã của học sinh. Vui lòng sử dụng trang quản lý lớp học!"*. Trên giao diện Header và Dropdown Menu của giáo viên, nút "Vào lớp" hoàn toàn bị ẩn để tránh nhầm lẫn.

### 3. Cơ chế phòng thủ bảo mật (Security Hardening)
- **Learner Sanitization (Chống lộ đề & đáp án):** Trước khi trả dữ liệu màn chơi cho học sinh, hàm `schemas.sanitize_game_levels_for_learner` loại bỏ toàn bộ các trường: `answer`, `correct_answer`, `matched_pairs`, `solution_order`, `target_sequence`.
- **IDOR Protection:** Mọi thao tác tài chính, xem ví, nộp bài đều lấy `current_user.id` trực tiếp từ JWT payload đã xác thực. Tuyệt đối không cho phép client truyền `userId` tùy ý trong request body.
- **Anti Self-Purchase Guard:** Chặn tác giả tự mua game của chính mình tại `POST /api/games/purchase`.
- **Rate Limiting:** Giới hạn tần suất gọi API (10 req/phút với nạp tiền VietQR; 5 req/phút với đổi mật khẩu) chống brute-force và DDoS.

---

<a name="chunk-05-kinh-te-sao-iq-nap-vietqr-mua-ban-quyen--idempotency-key"></a>
## CHUNK 05: KINH TẾ SAO IQ, NẠP VIETQR, MUA BẢN QUYỀN & IDEMPOTENCY KEY
`TAGS: [wallet, sao-iq, vietqr, techcombank, purchase-engine, idempotency-key, treasury, revenue-split]`

### 1. Đơn vị tiền tệ & Biểu phí quy đổi
- **Đơn vị giao dịch nội bộ:** **Sao IQ** (hoặc Sao Xu).
- **Tỷ lệ quy đổi chuẩn:** `1.000 VNĐ = 1 Sao IQ`.
- **Chính sách thưởng khuyến mãi theo mốc nạp (Tier Bonus):**
  - Gói 10.000 VNĐ: Nhận 10 Sao IQ (Thưởng 0 Sao).
  - Gói 20.000 VNĐ: Nhận 20 Sao IQ (Thưởng 0 Sao).
  - Gói 50.000 VNĐ: Nhận 50 Sao IQ + Thưởng 5 Sao (+10%). Tổng nhận: **55 Sao IQ**.
  - Gói 100.000 VNĐ: Nhận 100 Sao IQ + Thưởng 20 Sao (+20%). Tổng nhận: **120 Sao IQ**.
  - Gói 200.000 VNĐ: Nhận 200 Sao IQ + Thưởng 50 Sao (+25%). Tổng nhận: **250 Sao IQ**.

### 2. Thông tin tài khoản thụ hưởng & Cấu hình nạp VietQR
- **Ngân hàng thụ hưởng:** Ngân hàng TMCP Kỹ Thương Việt Nam (**Techcombank**).
- **Số tài khoản:** `5488886888`
- **Tên chủ tài khoản:** `NGUYEN THE LINH`
- **Cú pháp chuyển khoản định danh:** `IQKID <username> <8_ký_tự_cuối_tx_id>`
- **Quy trình nạp tự động qua VietQR:**
  1. Người dùng chọn gói nạp trên giao diện `/vi-xu` -> Gọi `POST /api/wallet/create-topup-intent`.
  2. Máy chủ sinh mã `TOPUP_QR_...` lưu vào bảng `topup_intents` (`status='PENDING'`), trả về URL VietQR Napas 24/7 chuẩn mã hóa.
  3. Người dùng mở ứng dụng ngân hàng quét mã thanh toán.
  4. Khi tiền về, Admin/Webhook gọi `POST /api/wallet/confirm-topup` với `tx_id`. Máy chủ khóa ví người dùng `with_for_update()`, cộng tổng số Sao vào ví, cập nhật trạng thái `COMPLETED` và ghi sổ cái `WalletTransaction`. Chặn nạp tiền giả mạo vào tài khoản `system_treasury`.

### 3. Động cơ Mua bản quyền (Hardened Purchase Engine)
Khi người dùng mua một game trên Chợ:
1. Xác thực game có `is_published == True` và `review_status == 'approved'`.
2. Kiểm tra nếu đã mua trước đó -> Trả về lỗi 400.
3. **Deterministic Wallet Locking:** Thu thập danh sách `[buyer_id, creator_id, 'system_treasury']`, sắp xếp theo thứ tự bảng chữ cái (`sorted()`) và khóa hàng bi quan `with_for_update()`. Loại bỏ 100% nguy cơ Deadlock khi có nhiều giao dịch mua chéo diễn ra cùng lúc.
4. Đảm bảo số dư ví người mua đủ chi trả. Trừ tiền bằng hàm nguyên tử `atomic_wallet_debit`.
5. **Integer Revenue Split (Chia sẻ doanh thu số nguyên):**
   - Đọc tỷ lệ chia sẻ doanh thu từ `PlatformSetting` (mặc định 80%).
   - `creator_amount = (price * 80) // 100`.
   - `platform_amount = price - creator_amount`.
   - Cộng tiền ví Creator và ví Kho Bạc Nền Tảng (`system_treasury`).
   - Ràng buộc bảo toàn tuyệt đối: `creator_amount + platform_amount == price`.
6. Lưu bản ghi `Purchase` gắn cố định với `game_version_id` hiện tại.

### 4. Cơ chế Idempotency-Key
- Header HTTP tùy chọn: `Idempotency-Key: <unique_uuid>`.
- **422 Unprocessable Entity:** Nếu gửi lại cùng key nhưng payload bị thay đổi (`request_hash` không khớp).
- **409 Conflict:** Nếu yêu cầu trước đang được xử lý dở dang (`response_code is None`).
- **200 OK (Replay):** Nếu giao dịch trước đã hoàn tất thành công, trả lại ngay `response_body` đã lưu mà không trừ tiền ví lần hai.
- **Rollback on Failure:** Nếu lỗi nghiệp vụ xảy ra (ví dụ thiếu tiền), session DB rollback sạch sẽ, cho phép người dùng nạp tiền và thử lại an toàn với cùng key đó.

---

<a name="chunk-06-bo-10-game-engines--thuat-toan-cham-diem-server-side"></a>
## CHUNK 06: BỘ 10 GAME ENGINES & THUẬT TOÁN CHẤM ĐIỂM SERVER-SIDE
`TAGS: [game-engines, game-evaluator, quiz, matching, sequence, memory, flashcard, language, math, observation, sorting, logic-grid, coding]`

### 1. Danh mục 10 Base Game Engines & Cấu trúc dữ liệu
1. **`quiz` (Trắc nghiệm tương tác):**
   - Dữ liệu `question_data`: `{ "question": str, "options": list[str], "answer": str, "explanation": str }`.
   - Payload gửi lên: `{ "selectedOption": str }`.
2. **`matching` (Nối cặp tương ứng):**
   - Dữ liệu `question_data`: `{ "pairs": list[{"left": str, "right": str}] }`.
   - Payload gửi lên: `{ "pairs": list[{"left": str, "right": str}] }`.
3. **`sequence` (Sắp xếp theo thứ tự):**
   - Dữ liệu `question_data`: `{ "items": list[str], "correct_order": list[str] }`.
   - Payload gửi lên: `{ "ordered_items": list[str] }`.
4. **`memory` (Lật thẻ tìm cặp bài trùng):**
   - Dữ liệu `question_data`: `{ "cards": list[{"id": str, "content": str, "match_id": str}] }`.
   - Payload gửi lên: `{ "matched_pairs": list[str], "moves": int }`.
5. **`flashcard` (Thẻ ghi nhớ & Khám phá):**
   - Dữ liệu `question_data`: `{ "cards": list[{"front": str, "back": str, "hint": str}] }`.
   - Payload gửi lên: `{ "viewed_cards": list[str], "self_evaluation": dict }`.
6. **`language` (Ngôn ngữ Tiếng Việt & Tiếng Anh):**
   - Dữ liệu `question_data`: `{ "text_with_blanks": str, "options": list[str], "correct_answers": list[str] }`.
   - Payload gửi lên: `{ "answers": list[str] }`.
7. **`observation` (Quan sát tìm điểm khác biệt):**
   - Dữ liệu `question_data`: `{ "image_url": str, "hotspots": list[{"x": int, "y": int, "radius": int}] }`.
   - Payload gửi lên: `{ "clicked_points": list[{"x": int, "y": int}] }`.
8. **`sorting` (Phân loại vào nhóm):**
   - Dữ liệu `question_data`: `{ "categories": list[str], "items": list[{"text": str, "category": str}] }`.
   - Payload gửi lên: `{ "buckets": dict[str, list[str]] }`.
9. **`math` (Đấu trường Toán học & Phép tính nhanh):**
   - Dữ liệu `question_data`: `{ "expression": str, "expected_result": int | float, "tolerance": float }`.
   - Payload gửi lên: `{ "result": str | int }`.
10. **`logic_grid` / `logic` (Ma trận suy luận & Sudoku hình ảnh):**
    - Dữ liệu `question_data`: `{ "grid_size": int, "clues": list[str], "solution_grid": list[list[str]] }`.
    - Payload gửi lên: `{ "user_grid": list[list[str]] }`.
11. **`coding` / `scratch` (Mê cung thuật toán & Khối lệnh tuần tự):**
    - Dữ liệu `question_data`: `{ "grid": list[list[int]], "start": [x,y], "goal": [x,y], "max_steps": int }`.
    - Payload gửi lên: `{ "commands": list[str] }`.

### 2. Thuật toán chấm điểm Server-side (`backend/app/game_evaluator.py`)
- Khi học sinh nộp bài `POST /api/attempts/submit`, máy chủ nạp bản gốc câu hỏi từ database và gọi hàm:
  `evaluate_game_answer(question_type, question_data, submitted_answer, max_points=25)`.
- **Cơ chế đánh giá & Xếp hạng Sao:**
  - `is_correct == True`: Trả lời chính xác 100%, nhận trọn vẹn điểm màn chơi, đạt 3 sao (`stars = 3`).
  - Điểm một phần (Partial Credit): Áp dụng cho các engine matching, sequence, sorting. Điểm số tính theo tỷ lệ các cặp/mục đúng:
    - Tỷ lệ >= 80%: Đạt 3 sao.
    - Tỷ lệ >= 50%: Đạt 2 sao.
    - Tỷ lệ > 0%: Đạt 1 sao.
    - Tỷ lệ = 0%: 0 sao, `is_correct = False`.
- **Thưởng thành tích:**
  - Hoàn thành lần đầu: Cộng điểm kinh nghiệm XP (`xp_awarded`) và Sao IQ thưởng (`coin_reward`).
  - Tự động kiểm tra hoàn thành Nhiệm vụ hàng ngày (`DailyQuest`) và mở khóa Huy hiệu (`Achievement`).

---

<a name="chunk-07-lap-trinh-khoi-lenh-scratch-studio--khoa-hoc-thuat-toan"></a>
## CHUNK 07: LẬP TRÌNH KHỐI LỆNH SCRATCH STUDIO & KHÓA HỌC THUẬT TOÁN
`TAGS: [scratch, blockly, algorithm, sb3, scratch-studio, scratch-course, coding-engine]`

### 1. Môi trường Scratch Studio (`/scratch`)
- Tích hợp thư viện Google Blockly tùy biến giao diện thân thiện cho trẻ em.
- Các nhóm khối lệnh:
  - *Chuyển động (Motion):* Đi X bước, xoay, lướt, tọa độ X/Y, bật lại khi chạm cạnh.
  - *Sự kiện (Events):* Khi bấm cờ xanh, khi bấm vào nhân vật, khi nhận thông điệp.
  - *Điều khiển (Control):* Đợi, lặp lại N lần, liên tục (forever), nếu ... thì (if-then), nếu ... thì ... không thì (if-then-else).
  - *Cảm biến (Sensing):* Chạm đối tượng, khoảng cách chuột, hỏi và đợi câu trả lời.
  - *Phép toán (Operators):* Cộng, trừ, nhân, chia, lấy số ngẫu nhiên, nối chuỗi ký tự.
  - *Biến số (Variables):* Tạo biến mới, gán giá trị, tăng/giảm lượng.
- Quản lý file dự án Scratch (`models.ScratchProject`): Lưu trữ đám mây và hỗ trợ xuất file chuẩn `.sb3` mở trực tiếp trên Scratch 3.0 Desktop.

### 2. Khóa học thuật toán Scratch theo lộ trình (`models.ScratchCourse`)
- Lộ trình bài học từ cơ bản đến nâng cao:
  - Mức 1: Tuần tự và điều khiển chuyển động đơn giản.
  - Mức 2: Vòng lặp cố định và vòng lặp có điều kiện.
  - Mức 3: Biến số, điểm số và điều kiện rẽ nhánh.
  - Mức 4: Tọa độ Descartes và giải mê cung thông minh.
- **Bộ máy chấm bài lập trình tự động (`exercise_evaluator.py`):** Phân tích cây cú pháp khối lệnh (AST XML/JSON) của học sinh đối chiếu với giải thuật mục tiêu `target_solution_json`.
- **Hệ thống 4 Huy hiệu Scratch đặc thù:**
  1. `scratch_first_code`: Hoàn thành bài học Scratch đầu tiên (+100 XP).
  2. `scratch_loop_wizard`: Chinh phục bài học vòng lặp tối ưu (+150 XP).
  3. `scratch_creator`: Tự tạo và lưu một dự án sáng tạo mới (+120 XP).
  4. `scratch_master`: Hoàn thành toàn bộ lộ trình khóa học (+300 XP).

---

<a name="chunk-08-ngan-hang-cau-hoi-tai-su-dung--cong-thuc-blueprint"></a>
## CHUNK 08: NGÂN HÀNG CÂU HỎI TÁI SỬ DỤNG & CÔNG THỨC BLUEPRINT
`TAGS: [question-bank, blueprints, dual-hashing, minhash, quality-gate, ai-gemini, deduplication]`

### 1. Ngân hàng câu hỏi tái sử dụng (Question Bank Layer)
- Phân loại theo: Khối lớp (1-5), Môn học (Toán, Tiếng Việt, Logic, Tiếng Anh), Chủ đề và Độ khó (1-5 sao).
- Phân quyền: Học sinh bị chặn (`403 Forbidden`). Giáo viên chỉ xem câu hỏi của mình (`creator_id == current_user.id`) và câu hỏi hệ thống (`visibility == 'system'`). Admin xem toàn bộ.
- **Thuật toán băm kép chống trùng lặp (Dual Hashing):**
  - `structural_hash`: Băm SHA-256 cấu trúc dạng câu hỏi và số lượng đáp án.
  - `semantic_hash`: Băm nội dung câu chữ sau khi chuẩn hóa (xóa khoảng trắng thừa, chuyển chữ thường, loại bỏ từ dừng).

### 2. Công thức Game mẫu (Game Blueprints)
- Định nghĩa cấu trúc trò chơi sư phạm chuẩn (số màn, độ khó tăng tiến, thời gian).
- **Lắp ráp 1-chạm (1-Click Auto Assembly):** Giáo viên chọn Blueprint, hệ thống tự động lọc Question Bank, sao chép snapshot câu hỏi và đóng gói thành Game hoàn chỉnh trong 1 giây.

### 3. Cổng kiểm soát chất lượng nội dung (Content Quality Gate - Thang điểm 100)
Mọi game trước khi gửi duyệt Marketplace bắt buộc phải đạt từ 70/100 điểm:
- Đủ số lượng màn chơi tiêu chuẩn (tối thiểu 5 màn): +20 điểm.
- Có mô tả rõ ràng và ảnh đại diện thumbnail hợp lệ: +15 điểm.
- Có đầy đủ giải thích đáp án (`explanation`) cho từng câu: +25 điểm.
- Tỷ lệ trùng lặp nội dung (MinHash/Jaccard Similarity) dưới 15%: +20 điểm.
- Không chứa từ ngữ vi phạm an toàn trẻ em (Child Safety Guard): +20 điểm.

---

<a name="chunk-09-he-thong-lop-hoc-classroom-20-left-menu--hub-hoc-sinh"></a>
## CHUNK 09: HỆ THỐNG LỚP HỌC (CLASSROOM 2.0), LEFT MENU & HUB HỌC SINH
`TAGS: [classroom, classroom-2.0, left-menu, student-hub, teacher-feedback, progress-matrix, fast-join, class-code]`

### 1. Kiến trúc Lớp học số (Classroom 2.0)
- **Tạo lớp học:** Giáo viên tạo lớp tại `/teacher`, hệ thống cấp mã 6 ký tự `class_code` duy nhất từ bảng chữ cái an toàn `SAFE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"` (loại bỏ hoàn toàn các ký tự dễ gây nhầm lẫn: O/0, I/1, L).
- **Bố cục Left Menu Sidebar chuyên nghiệp trong `ClassroomDetailPage.tsx`:**
  Trang quản lý chi tiết lớp học (`/teacher/classes/:id`) được tổ chức thành 5 tab chức năng ở thanh điều hướng bên trái (Left Sidebar):
  1. 📋 **Giao bài tập & Hoạt động (`tasks`):** Xem danh sách bài tập đã giao, quản lý trạng thái đóng/mở bài tập, tạo hoạt động mới từ kho game hoặc ngân hàng câu hỏi.
  2. 👥 **Danh sách Học sinh (`students`):** Theo dõi sĩ số lớp, ngày tham gia của từng học sinh, chỉnh sửa biệt danh (`nickname`) và loại bỏ học sinh vi phạm khỏi lớp học.
  3. 📊 **Ma trận tiến độ (`progress`):** Sổ điểm tổng hợp ma trận (Học sinh x Bài tập), hiển thị điểm số (thang 100), số sao đạt được, thời gian hoàn thành. Tích hợp nút **"Xuất Sổ Điểm CSV"** hỗ trợ UTF-8 BOM hiển thị chuẩn tiếng Việt trên Microsoft Excel.
  4. ✍️ **Chấm bài & Nhận xét (`grading`):** Giao diện chấm bài tập trung. Giáo viên có thể nhập điểm nhanh, viết lời nhận xét sư phạm (`teacher_feedback`) và lưu thời điểm chấm (`teacher_graded_at`).
  5. 📈 **Thống kê & Báo cáo (`analytics`):** Biểu đồ tỷ lệ hoàn thành bài tập, phân loại học lực (Xuất sắc >= 90, Giỏi >= 80, Khá >= 65, Cần cố gắng < 65) và vinh danh Top học sinh dẫn đầu lớp.

### 2. Hub Học sinh dành cho Lớp học (`StudentClassroomHubPage.tsx` - `/lop-hoc`)
Học sinh truy cập mục **"Lớp Của Em"** trên thanh điều hướng đầu trang (`/lop-hoc`), giao diện gồm 2 tab rõ ràng:
- **Tab 1: "Lớp Học Của Em" (`classes`):**
  - Hiển thị danh thiếp (cards) các lớp học sinh đã tham gia: Tên lớp, Tên thầy cô giáo phụ trách, Khối lớp, Mã lớp, Số bài tập đang mở.
  - Có nút **"Tham gia lớp mới"** mở popup nhập mã lớp 6 ký tự.
- **Tab 2: "Bài Tập Từ Thầy Cô" (`assignments`):**
  - Hiển thị danh sách tất cả các bài tập được giao từ mọi lớp học mà học sinh tham gia.
  - Bộ lọc thông minh: "Tất cả", "Chưa làm / Cần làm", "Đã nộp bài".
  - Hiển thị đầy đủ: Điểm số đạt được (thang 100), số sao, số lần làm bài, hạn nộp.
  - **Khu vực Nhận xét của Thầy Cô:** Nếu giáo viên đã chấm và ghi nhận xét, giao diện hiển thị khung nổi bật chứa `teacher_feedback` kèm icon lời khen ngợi.
  - Nút **"Làm bài ngay"** hoặc **"Làm lại để cải thiện điểm"** dẫn thẳng vào màn hình tương tác.

### 3. Quy trình Tham gia nhanh (Fast Join Flow)
1. Học sinh truy cập `/join` hoặc `/join/class/:code`.
2. Nhập mã lớp gồm 6 ký tự.
3. Nếu chưa có tài khoản: Học sinh chỉ cần nhập Tên của mình. Hệ thống gọi `POST /api/join/fast-guest`, tự động tạo tài khoản thật với `role='student'`, `is_guest=True`, cấp token đăng nhập và thêm thẳng vào danh sách lớp mà không cần qua quy trình đăng ký phức tạp.

---

<a name="chunk-10-phong-thi-dau-truc-tiep-classroom-live-qua-websocket"></a>
## CHUNK 10: PHÒNG THI ĐẤU TRỰC TIẾP CLASSROOM LIVE QUA WEBSOCKET
`TAGS: [classroom-live, websocket, ticket-ttl, live-session, real-time, live-broker, leaderboard-live]`

### 1. Kiến trúc Đấu trường Live thời gian thực
- Cho phép Giáo viên biến một bài tập bất kỳ thành một đấu trường thi đấu tương tác trực tiếp ngay tại lớp học.
- Giáo viên bấm "Bắt đầu Live" tại hoạt động -> Bản ghi `LiveSession` được tạo ở trạng thái `waiting`.
- Màn hình của giáo viên: `/teacher/live/:sessionId`.

### 2. Bảo mật WebSocket qua Vé một lần (One-Time Ticket)
- Để ngăn lộ token JWT trên URL WebSocket hoặc trong nhật ký web server:
  1. Client gọi `POST /api/live/sessions/{sessionId}/ticket` kèm JWT qua Header.
  2. Máy chủ sinh một mã vé ngẫu nhiên `ticket` có thời gian sống siêu ngắn (TTL 60 giây).
  3. Client mở WebSocket: `wss://iqkids.odxpo.com/api/live/ws/{sessionId}?ticket=<ticket>`.
  4. Máy chủ xác thực vé và lập tức hủy vé để chống tấn công phát lại (Replay Attack).

### 3. Lệnh điều khiển phiên thi đấu thời gian thực
- **`start`:** Giáo viên bấm Bắt đầu, toàn bộ màn hình học sinh đồng loạt chuyển sang câu hỏi số 1.
- **`pause` / `resume`:** Tạm dừng / Tiếp tục màn hình làm bài của học sinh để giáo viên giảng bài hoặc nhắc nhở.
- **`broadcast`:** Gửi thông điệp khẩn cấp hiển thị toàn màn hình học sinh.
- **`kick`:** Loại học sinh vi phạm ra khỏi phòng thi đấu.
- **`end`:** Kết thúc phiên, hiển thị bảng vinh danh Top 3 học sinh xuất sắc nhất và tự động đồng bộ điểm số vào kết quả của lớp.

---

<a name="chunk-11-gamification-nhiem-vu-hang-ngay-vong-quay--bang-vang"></a>
## CHUNK 11: GAMIFICATION, NHIỆM VỤ HÀNG NGÀY, VÒNG QUAY & BẢNG VÀNG
`TAGS: [gamification, daily-quests, daily-spin, leaderboard, streak, xp, leveling, achievements]`

### 1. Hệ thống Cấp độ (Level) & Điểm kinh nghiệm (XP)
- Công thức cấp độ: `XP_PER_LEVEL = 500`. Cấp độ của bé = `floor(total_xp / 500) + 1`.
- Cơ chế tích lũy XP:
  - Thắng một màn game: +50 đến +100 XP.
  - Hoàn thành bài học lập trình Scratch: +100 đến +300 XP.
  - Hoàn thành nhiệm vụ hàng ngày: +50 XP / nhiệm vụ.
  - Điểm danh chuỗi liên tiếp (Login Streak): +30 đến +150 XP.

### 2. Nhiệm vụ hàng ngày (Daily Quests)
- Tự động làm mới vào lúc 00:00 giờ Việt Nam (UTC+7).
- Ba nhóm nhiệm vụ tiêu biểu:
  1. *Chăm chỉ:* Vượt qua ít nhất 3 màn chơi trí tuệ trong ngày.
  2. *Thử thách hoàn hảo:* Đạt điểm tối đa (3 sao) tại ít nhất 1 màn chơi.
  3. *Lập trình viên nhí:* Chạy thành công ít nhất 1 dự án hoặc bài học Scratch.

### 3. Vòng quay may mắn (Daily Spin)
- Mở khóa 1 lượt quay miễn phí mỗi ngày sau khi hoàn thành nhiệm vụ tại `POST /api/quests/daily-spin`.
- Phần thưởng ngẫu nhiên: +5 Sao IQ, +10 Sao IQ, +50 XP, +100 XP, hoặc Huy hiệu may mắn.

### 4. Bảng Vàng danh dự (Leaderboard - `/bang-vang`)
- *Bảng vàng Toàn thời gian (All-time):* Xếp hạng theo tổng XP tích lũy.
- *Bảng vàng Tuần (Weekly):* Đua top thành tích 7 ngày gần nhất.
- *Bảng vàng Lớp học:* Thi đua nội bộ giữa các bạn trong cùng một lớp.

---

<a name="chunk-12-cam-nang-huong-dan-su-dung-cho-hoc-sinh--phu-huynh"></a>
## CHUNK 12: CẨM NANG HƯỚNG DẪN SỬ DỤNG CHO HỌC SINH & PHỤ HUYNH
`TAGS: [huong-dan-hoc-sinh, student-guide, parent-guide, cach-vao-lop, cach-choi-game, nap-sao-huong-dan]`

### 1. Hướng dẫn Đăng ký & Đăng nhập
- **Tạo tài khoản:** Bấm "Đăng ký" ở góc trên bên phải -> Nhập Tên đăng nhập, Mật khẩu, Chọn Khối lớp (Lớp 1 đến Lớp 5) -> Bấm "Bắt đầu học ngay".
- **Chơi nhanh không cần tạo tài khoản:** Truy cập `/join`, nhập mã lớp/hoạt động do thầy cô gửi và nhập Tên của bé để vào lớp tức thì.

### 2. Hướng dẫn Vào Lớp học & Xem Bài tập
- **Vào lớp học:**
  - Cách 1: Bấm vào **"Vào Lớp"** trên menu hoặc vào `/join`, nhập mã 6 ký tự (ví dụ: `ABC999`).
  - Cách 2: Vào **"Lớp Của Em"** (`/lop-hoc`), bấm nút "Tham gia lớp mới" và nhập mã.
- **Xem bài tập và nhận xét của thầy cô:**
  - Truy cập `/lop-hoc`, chuyển sang tab **"Bài Tập Từ Thầy Cô"**.
  - Bé sẽ nhìn thấy tất cả các bài tập được giao, điểm số đạt được và **lời nhận xét khen ngợi của thầy cô**.
  - Bấm nút **"Làm bài ngay"** để bắt đầu chơi trò chơi hoặc làm bài tập.

### 3. Hướng dẫn Chơi & Mở khóa Game trên Chợ
- Truy cập **Chợ Game** (`/cho-game`), lọc theo môn học hoặc khối lớp.
- Mọi game đều cho phép **chơi thử miễn phí các màn đầu tiên**.
- Khi chơi hết màn thử thách miễn phí, nếu muốn mở khóa toàn bộ trò chơi, phụ huynh có thể dùng Sao IQ để mở khóa vĩnh viễn cho bé.

### 4. Hướng dẫn Nạp Sao IQ qua Chuyển khoản VietQR
1. Vào mục **"Ví Sao Xu"** (`/vi-xu` hoặc `/wallet`).
2. Chọn gói nạp (từ 10.000đ trở lên, nạp từ 50.000đ được tặng thêm Sao thưởng khuyến mãi).
3. Bấm **"Tạo mã nạp VietQR"**.
4. Mở ứng dụng ngân hàng bất kỳ, quét mã QR hiển thị trên màn hình.
5. Thông tin tài khoản chính thức:
   - Ngân hàng: **Techcombank**
   - Số tài khoản: **`5488886888`**
   - Tên chủ tài khoản: **`NGUYEN THE LINH`**
   - Nội dung chuyển khoản: Hệ thống tự động điền theo cú pháp `IQKID <tên_tài_khoản> <mã_giao_dịch>`.
6. Sau khi chuyển khoản thành công, số Sao IQ sẽ tự động cộng vào ví trong vòng vài giây.

---

<a name="chunk-13-cam-nang-huong-dan-su-dung-cho-giao-vien--tac-gia"></a>
## CHUNK 13: CẨM NANG HƯỚNG DẪN SỬ DỤNG CHO GIÁO VIÊN & TÁC GIẢ
`TAGS: [huong-dan-giao-vien, teacher-guide, creator-guide, tao-lop-hoc, giao-bai, cham-bai, left-menu-guide, tao-game-studio]`

### 1. Hướng dẫn Quản lý Lớp học với Bố cục Left Menu Sidebar
1. **Tạo lớp học mới:**
   - Vào mục **"Quản Lý Lớp"** (`/teacher`) -> Bấm nút **"+ Tạo Lớp Học Mới"**.
   - Nhập tên lớp (ví dụ: *Lớp 3A Toán Trí Tuệ*), chọn khối lớp và mô tả ngắn gọn.
   - Hệ thống cấp cho giáo viên một **Mã lớp gồm 6 ký tự** (ví dụ: `XYZ888`). Giáo viên bấm nút "Sao chép link mời" để gửi vào nhóm lớp cho phụ huynh.
2. **Sử dụng 5 module quản lý lớp tại Left Menu (`/teacher/classes/:id`):**
   - **Tab Giao bài tập & Hoạt động:** Bấm "+ Giao bài tập mới", chọn game trí tuệ từ kho, đặt hạn nộp bài.
   - **Tab Danh sách Học sinh:** Theo dõi sĩ số, cập nhật biệt danh hoặc loại học sinh vi phạm.
   - **Tab Ma trận tiến độ:** Xem sổ điểm tổng quan của cả lớp theo từng bài tập, bấm **"Xuất Sổ Điểm CSV"** để tải file Excel tiếng Việt.
   - **Tab Chấm bài & Nhận xét:** Chọn bài tập của học sinh, nhập điểm số (thang 100), viết nhận xét sư phạm và bấm "Lưu nhận xét". Nhận xét này sẽ hiển thị trực tiếp trên Hub của học sinh (`/lop-hoc`).
   - **Tab Thống kê & Báo cáo:** Theo dõi biểu đồ học lực và top học sinh dẫn đầu.
3. **Quy tắc quan trọng:** Giáo viên không sử dụng tính năng "Vào lớp bằng mã" (hệ thống đã chặn ở backend để tránh lỗi xung đột dữ liệu).

### 2. Hướng dẫn Tổ chức Phiên Live Thi Đấu (Classroom Live)
1. Tại tab Giao bài tập của lớp, bấm nút **"Mở phiên Live"**.
2. Màn hình quản trị phòng Live của giáo viên hiện ra.
3. Học sinh trong lớp vào mục bài tập sẽ thấy phòng Live mở và bấm tham gia.
4. Khi cả lớp đã vào phòng, giáo viên bấm **"Bắt đầu"**.
5. Màn hình máy chiếu của giáo viên sẽ cập nhật bảng xếp hạng thi đua trực tiếp theo thời gian thực (Realtime Leaderboard). Giáo viên có thể bấm tạm dừng (`Pause`), gửi thông báo (`Broadcast`) hoặc bấm `End` để tổng kết vinh danh Top 3.

### 3. Hướng dẫn Sáng tạo Game mới trong Studio (`/studio`)
1. Vào **Studio Sáng Tạo** -> Bấm "Tạo Game Mới".
2. Điền thông tin game, tải thumbnail, đặt giá bán bằng Sao IQ (hoặc 0 để chia sẻ miễn phí).
3. Thêm các màn chơi bằng một trong 3 cách:
   - Tự soạn thảo thủ công các câu hỏi trắc nghiệm, nối cặp, sắp xếp...
   - Trích xuất nhanh từ Ngân hàng câu hỏi (Question Bank).
   - Sử dụng **Gemini AI Generator** để tự động sinh 10 câu hỏi theo chủ đề chỉ trong vài giây.
4. Chạy bộ kiểm tra **Quality Gate** (yêu cầu đạt từ 70/100 điểm) và bấm "Gửi kiểm duyệt lên Marketplace".
5. Theo dõi doanh thu tác giả (nhận 80% giá bán mỗi lượt mua) tại mục **Ví & Thu nhập**.

---

<a name="chunk-14-cam-nang-huong-dan-quan-tri-danh-cho-admin"></a>
## CHUNK 14: CẨM NANG HƯỚNG DẪN QUẢN TRỊ DÀNH CHO ADMIN
`TAGS: [huong-dan-admin, admin-manual, cms, review-queue, approve-game, confirm-topup, platform-settings]`

### 1. Bảng điều khiển Quản trị CMS (`/admin`)
- Đăng nhập với tài khoản `role == 'admin'`.
- Theo dõi các chỉ số cốt lõi: Tổng người dùng, tổng lớp học, tổng game đã xuất bản, tổng doanh thu Sao IQ toàn sàn và số dư Kho bạc nền tảng (`system_treasury`).

### 2. Quy trình Kiểm duyệt Trò chơi (Game Review Queue)
1. Truy cập `/admin/kho-game`, chọn tab "Chờ duyệt" (`review_status == 'pending_review'`).
2. Xem trước nội dung các màn chơi, câu hỏi, đáp án, lời giải thích và điểm số Quality Gate.
3. Phê duyệt (Approve): Trò chơi chuyển sang trạng thái `approved`, `is_published = True` và xuất hiện công khai trên Marketplace.
4. Từ chối (Reject): Nhập lý do từ chối cụ thể để tác giả chỉnh sửa và gửi lại.

### 3. Xử lý Giao dịch Nạp tiền Thủ công / Khiếu nại
- Khi phụ huynh chuyển khoản nhưng hệ thống mạng ngân hàng bị trễ webhook:
  - Admin vào mục **Quản lý Nạp tiền**.
  - Tra cứu theo mã `tx_id` hoặc tên người dùng / số tiền.
  - Bấm **"Xác nhận nạp tiền"**: Hệ thống tự động thực hiện hàm `confirm_topup`, khóa ví an toàn và cộng chính xác số Sao IQ kèm khuyến mãi vào ví người dùng.

### 4. Cấu hình Tham số Nền tảng (Platform Settings)
- Điều chỉnh tỷ lệ chia sẻ doanh thu cho tác giả (`creator_revenue_share_percent`, mặc định 80).
- Cấu hình phí tạo lớp học (`classroom_price_stars`, mặc định 0 - miễn phí).
- Kích hoạt chế độ bảo trì hệ thống (`system_maintenance`).

---

<a name="chunk-15-bo-cau-hoi--tra-loi-mau-cho-ai-chatbot-30-qa-retrieval-chunks"></a>
## CHUNK 15: BỘ CÂU HỎI & TRẢ LỜI MẪU CHO AI CHATBOT (30+ Q&A RETRIEVAL CHUNKS)
`TAGS: [faq, troubleshooting, chatbot-answers, qna, tra-cuu-nhanh, retrieval-chunks]`

### Q01: Em là học sinh, làm thế nào để tham gia vào lớp học của thầy cô?
**Trả lời:** Em có thể tham gia vào lớp học của thầy cô theo 2 cách rất đơn giản:
1. **Cách 1:** Bấm vào nút **"Vào Lớp"** trên menu đầu trang hoặc truy cập đường dẫn `https://iqkids.odxpo.com/join`, sau đó nhập mã lớp gồm 6 ký tự (ví dụ: `ABCXYZ`) do thầy cô cung cấp và bấm "Xác nhận vào lớp".
2. **Cách 2:** Bấm vào mục **"Lớp Của Em"** trên thanh menu (`https://iqkids.odxpo.com/lop-hoc`), chọn tab "Lớp Học Của Em", bấm nút **"Tham gia lớp mới"** và điền mã lớp 6 ký tự.

### Q02: Học sinh chưa có tài khoản có tham gia lớp học hoặc làm bài tập được không?
**Trả lời:** Có. Hệ thống IQ Kids Market hỗ trợ tính năng **Tham gia nhanh (Fast Join)**. Học sinh chưa có tài khoản chỉ cần truy cập vào `https://iqkids.odxpo.com/join`, nhập mã lớp hoặc mã bài tập và nhập Tên của mình. Hệ thống sẽ tự động tạo một tài khoản học sinh nhanh với đầy đủ chức năng để bé tham gia học và làm bài cùng các bạn ngay lập tức mà không cần tạo tài khoản rườm rà.

### Q03: Em muốn xem danh sách các bài tập thầy cô đã giao và lời nhận xét thì xem ở đâu?
**Trả lời:** Em hãy bấm vào mục **"Lớp Của Em"** trên thanh menu hoặc truy cập đường dẫn `https://iqkids.odxpo.com/lop-hoc`, sau đó chuyển sang tab **"Bài Tập Từ Thầy Cô"**. Tại đây, em sẽ xem được toàn bộ các bài tập được giao, điểm số đạt được, số lần đã làm và đặc biệt là **lời nhận xét, lời khen ngợi của thầy cô**. Em chỉ cần bấm nút **"Làm bài ngay"** để bắt đầu làm bài.

### Q04: Học sinh có bị giới hạn số lần làm bài tập không?
**Trả lời:** Điều này phụ thuộc vào cài đặt của thầy cô khi giao bài tập:
- Nếu thầy cô giới hạn số lượt (ví dụ 3 lần), em sẽ được làm tối đa số lần đó.
- Nếu thầy cô không giới hạn, em có thể bấm **"Làm lại để cải thiện điểm"** nhiều lần. Hệ thống sẽ tự động lưu điểm số cao nhất của em vào sổ điểm của lớp.

### Q05: Tại sao học sinh xem được câu hỏi nhưng không xem được đáp án trước khi nộp bài?
**Trả lời:** Đây là nguyên tắc bảo mật cốt lõi của hệ thống mang tên **Learner Sanitization**. Khi học sinh mở bài làm, máy chủ sẽ tự động xóa sạch toàn bộ các trường đáp án đúng để chống gian lận. Khi học sinh làm xong và bấm nộp bài, máy chủ mới trực tiếp chấm điểm bài làm và trả về kết quả chính xác, công bằng cho tất cả các bạn.

### Q06: Giáo viên tạo lớp học mới như thế nào?
**Trả lời:** 
1. Thầy cô đăng nhập tài khoản Giáo viên, bấm vào mục **"Quản Lý Lớp"** trên thanh menu (`https://iqkids.odxpo.com/teacher`).
2. Bấm nút **"+ Tạo Lớp Học Mới"**, nhập Tên lớp (ví dụ: *Lớp 3A Toán Trí Tuệ*), chọn Khối lớp và nhập mô tả, sau đó bấm "Tạo lớp học".
3. Hệ thống sẽ tự động cấp một **Mã lớp gồm 6 ký tự** duy nhất (ví dụ: `THHUNG`). Thầy cô bấm nút "Sao chép link mời" để gửi cho phụ huynh và học sinh.

### Q07: Giáo viên vào xem chi tiết lớp học thì quản lý những nội dung gì?
**Trả lời:** Trang chi tiết lớp học của giáo viên (`/teacher/classes/:id`) có thanh **Left Menu (Sidebar bên trái)** với 5 mục quản lý chuyên nghiệp:
1. 📋 **Giao bài tập & Hoạt động:** Xem danh sách bài tập đã giao, đóng/mở bài tập, giao bài mới từ kho game.
2. 👥 **Danh sách Học sinh:** Theo dõi sĩ số lớp, ngày vào lớp, sửa tên hiển thị hoặc xóa học sinh vi phạm.
3. 📊 **Ma trận tiến độ (Sổ điểm):** Xem bảng điểm tổng hợp của cả lớp, xuất file Sổ Điểm Excel (CSV) tiếng Việt.
4. ✍️ **Chấm bài & Nhận xét:** Nhập điểm số (thang 100), viết lời nhận xét sư phạm gửi trực tiếp cho từng học sinh.
5. 📈 **Thống kê & Báo cáo:** Xem biểu đồ tỷ lệ hoàn thành bài tập và phân loại học lực của lớp.

### Q08: Tại sao giáo viên không có nút "Vào lớp bằng mã"?
**Trả lời:** Trong hệ thống IQ Kids Market, vai trò Giáo viên là người quản lý và chủ sở hữu lớp học. Để đảm bảo tính toàn vẹn dữ liệu sư phạm, backend của hệ thống đã chặn không cho phép tài khoản giáo viên tham gia vào lớp học bằng mã của học sinh. Vì vậy, các nút "Vào lớp" đã được ẩn đi đối với giáo viên. Thầy cô quản lý lớp học của mình tại mục **"Quản Lý Lớp"** (`/teacher`).

### Q09: Giáo viên xuất sổ điểm của lớp ra file Excel như thế nào?
**Trả lời:** Thầy cô vào trang chi tiết lớp học (`/teacher/classes/:id`), bấm vào tab **"Ma trận tiến độ"** ở menu bên trái, sau đó bấm nút **"Xuất Sổ Điểm CSV"**. File tải về được mã hóa chuẩn UTF-8 BOM, đảm bảo hiển thị đầy đủ dấu tiếng Việt khi mở trực tiếp bằng Microsoft Excel.

### Q10: Giáo viên chấm bài và viết lời nhận xét cho học sinh như thế nào?
**Trả lời:** Thầy cô vào tab **"Chấm bài & Nhận xét"** ở menu bên trái của lớp học, chọn bài tập của học sinh cần chấm, nhập điểm số (thang điểm 100), viết nhận xét hoặc lời khen ngợi và bấm **"Lưu nhận xét"**. Học sinh khi vào mục `/lop-hoc` sẽ nhìn thấy ngay lời nhận xét này từ thầy cô.

### Q11: Muốn tổ chức phòng chơi thi đấu trực tiếp (Classroom Live) thì làm thế nào?
**Trả lời:**
1. Giáo viên vào lớp học, tại bài tập cần tổ chức thi đấu, bấm nút **"Mở phiên Live"**.
2. Hệ thống chuyển sang màn hình điều khiển Live của giáo viên (`/teacher/live/:sessionId`).
3. Học sinh trong lớp vào bài tập đó sẽ nhìn thấy trạng thái Live đang mở và bấm tham gia.
4. Khi cả lớp đã vào đông đủ, giáo viên bấm **"Bắt đầu"**. Câu hỏi sẽ tự động xuất hiện trên màn hình học sinh và bảng điểm thi đua sẽ cập nhật trực tiếp theo từng giây trên máy chiếu của giáo viên.
5. Khi kết thúc, giáo viên bấm **"Kết thúc Live"** để hệ thống vinh danh Top 3 học sinh xuất sắc nhất.

### Q12: Tỷ lệ quy đổi tiền nạp và chính sách thưởng Sao IQ là gì?
**Trả lời:** Tỷ lệ quy đổi tiêu chuẩn là `1.000 VNĐ = 1 Sao IQ`. Hệ thống có chính sách tặng thêm Sao thưởng khuyến mãi theo các mốc nạp:
- Nạp 10.000đ nhận 10 Sao IQ.
- Nạp 20.000đ nhận 20 Sao IQ.
- Nạp 50.000đ nhận 55 Sao IQ (được tặng thêm 5 Sao, tương đương +10%).
- Nạp 100.000đ nhận 120 Sao IQ (được tặng thêm 20 Sao, tương đương +20%).
- Nạp 200.000đ nhận 250 Sao IQ (được tặng thêm 50 Sao, tương đương +25%).

### Q13: Thông tin chuyển khoản nạp Sao IQ chính thức của hệ thống là gì?
**Trả lời:** Khi nạp tiền qua mã VietQR, quý phụ huynh và thầy cô vui lòng kiểm tra chính xác thông tin thụ hưởng chính thức:
- **Ngân hàng:** Ngân hàng TMCP Kỹ Thương Việt Nam (**Techcombank**).
- **Số tài khoản:** `5488886888`
- **Tên chủ tài khoản:** `NGUYEN THE LINH`
- **Nội dung chuyển khoản:** Ghi đúng cú pháp hiển thị trên màn hình nạp (ví dụ: `IQKID <tên_đăng_nhập> <mã_giao_dịch>`).

### Q14: Nếu đang nạp tiền hoặc mua game mà mạng bị rớt thì có bị trừ tiền hai lần không?
**Trả lời:** Tuyệt đối không. Hệ thống được trang bị cơ chế bảo vệ **Idempotency-Key** và khóa giao dịch bi quan (`SELECT FOR UPDATE`). Nếu mạng bị gián đoạn và thiết bị gửi lại yêu cầu, máy chủ sẽ nhận diện mã giao dịch trùng khớp và trả lại kết quả đã xử lý thành công trước đó mà không trừ tiền ví lần thứ hai.

### Q15: Tác giả / Giáo viên bán game trên Marketplace nhận được bao nhiêu doanh thu?
**Trả lời:** Mặc định theo cấu hình hệ thống, Giáo viên/Tác giả nhận được **80% giá trị trò chơi** cho mỗi lượt học sinh mua bản quyền game. 20% còn lại được chuyển vào Kho Bạc Nền Tảng (`system_treasury`). Doanh thu được tính toán hoàn toàn bằng số nguyên và cộng trực tiếp vào ví Sao IQ của tác giả.

### Q16: Khi giáo viên chỉnh sửa một trò chơi đã xuất bản, bài tập của học sinh trong lớp có bị ảnh hưởng không?
**Trả lời:** Hoàn toàn không. Hệ thống áp dụng nguyên tắc **GameVersion Snapshot bất biến**. Khi một trò chơi được xuất bản hoặc giao vào lớp học, hệ thống sẽ cố định phiên bản tại bản ghi `GameVersion` (`status='published'`). Mọi thao tác chỉnh sửa sau đó của giáo viên chỉ được lưu dưới dạng bản nháp (draft version), giúp học sinh đang làm bài không bao giờ gặp lỗi xung đột dữ liệu hay thay đổi đề bài đột ngột.

### Q17: Hệ thống có những môn học và dạng trò chơi nào?
**Trả lời:** IQ Kid Market cung cấp các trò chơi thuộc 4 môn học: **Toán thông minh, Tiếng Việt, Tiếng Anh và Logic suy luận**, với 10 dạng game engine tương tác:
1. Trắc nghiệm (Quiz).
2. Nối cặp tương ứng (Matching).
3. Sắp xếp thứ tự (Sequence).
4. Lật thẻ tìm cặp bài trùng (Memory).
5. Thẻ ghi nhớ flashcard (Flashcard).
6. Điền từ và ghép câu (Language).
7. Quan sát tìm điểm khác biệt (Observation).
8. Phân loại đối tượng vào nhóm (Sorting).
9. Đấu trường tính nhanh (Math).
10. Ma trận suy luận logic & Sudoku hình ảnh (Logic Grid).

### Q18: Học sinh học lập trình Scratch trên hệ thống như thế nào?
**Trả lời:** Học sinh bấm vào mục **"Lập trình"** (`https://iqkids.odxpo.com/scratch`). Hệ thống tích hợp thư viện khối lệnh Google Blockly chuẩn màu sắc Scratch 3.0. Học sinh có thể học theo khóa học từ cơ bản đến nâng cao (vòng lặp, điều kiện, tọa độ, biến số) hoặc tự do sáng tạo dự án trong Scratch Studio và xuất file `.sb3` để mở trên phần mềm Scratch Desktop.

### Q19: Bài tập lập trình Scratch có được chấm tự động không?
**Trả lời:** Có. Hệ thống tích hợp bộ máy chấm bài lập trình tự động (`exercise_evaluator.py`). Khi học sinh bấm nộp bài, máy chủ sẽ phân tích cây cú pháp khối lệnh của bé đối chiếu với giải thuật mẫu để chấm điểm, nhận xét tính tối ưu và tặng huy hiệu thành tựu Scratch.

### Q20: Làm thế nào để bé đạt được cấp độ (Level) cao và nhận thưởng?
**Trả lời:** Mỗi 500 điểm kinh nghiệm (XP), bé sẽ được thăng lên 1 Cấp độ mới. Bé có thể tích lũy XP bằng cách:
- Vượt qua các màn chơi game trí tuệ (+50 đến +100 XP).
- Hoàn thành bài học lập trình Scratch (+100 đến +300 XP).
- Làm nhiệm vụ hàng ngày (+50 XP mỗi nhiệm vụ).
- Điểm danh mỗi ngày để duy trì chuỗi đăng nhập (Streak).

### Q21: Vòng quay may mắn (Daily Spin) hoạt động như thế nào?
**Trả lời:** Khi học sinh hoàn thành các nhiệm vụ hàng ngày theo quy định, hệ thống sẽ tự động mở khóa 1 lượt quay may mắn miễn phí tại trang **"Nhiệm vụ"** (`/nhiem-vu`). Phần thưởng gồm có Sao IQ nạp ví, điểm kinh nghiệm XP hoặc huy hiệu đặc biệt.

### Q22: Bảng Vàng danh dự hiển thị những thông tin gì?
**Trả lời:** Bảng Vàng (`/bang-vang`) vinh danh các bạn học sinh chăm chỉ và đạt thành tích cao:
- Bảng vàng Toàn thời gian: Vinh danh các bạn có tổng điểm XP cao nhất từ trước đến nay.
- Bảng vàng Tuần: Đua top thành tích trong 7 ngày gần nhất.
- Bảng vàng Lớp học: Bảng thi đua riêng giữa các bạn trong cùng một lớp học.

### Q23: Phụ huynh có thể theo dõi tiến độ học tập của con bằng cách nào?
**Trả lời:** Phụ huynh có thể cùng con đăng nhập vào hệ thống, truy cập mục **"Lớp Của Em"** (`/lop-hoc`) để xem các bài tập con đã làm, điểm số đạt được, lời nhận xét khen ngợi của thầy cô, hoặc vào mục **"Hồ sơ cá nhân"** để xem tổng số sao, cấp độ và bộ sưu tập huy hiệu của con.

### Q24: Tác giả muốn đưa game lên bán trên Marketplace cần điều kiện gì?
**Trả lời:** Trò chơi của tác giả phải trải qua bộ kiểm duyệt chất lượng tự động **Quality Gate** và đạt từ 70/100 điểm:
- Đủ ít nhất 5 màn chơi trở lên.
- Có đầy đủ mô tả, hình ảnh đại diện thumbnail.
- Có giải thích đáp án rõ ràng cho từng câu hỏi.
- Tỷ lệ trùng lặp nội dung dưới 15%.
- Đảm bảo chuẩn mực an toàn cho trẻ em.
Sau khi đạt điểm, game sẽ được gửi lên Hàng đợi kiểm duyệt để Quản trị viên (Admin) phê duyệt trước khi mở bán chính thức.

### Q25: Tác giả có thể tạo nhanh 1 game bằng AI không?
**Trả lời:** Có. Trong trang Studio (`/studio`), tác giả có thể bấm nút **"Tạo câu hỏi bằng AI"**, nhập chủ đề mong muốn (ví dụ: *"Phép nhân bảng 8 cho học sinh lớp 3"*). Hệ thống tích hợp Google Gemini AI sẽ tự động sinh trọn bộ câu hỏi kèm đáp án đúng, phương án nhiễu và lời giải thích chi tiết chỉ trong vài giây.

### Q26: Quản trị viên (Admin) duyệt game của tác giả ở đâu?
**Trả lời:** Quản trị viên đăng nhập tài khoản Admin, vào mục **"Kho Game & Kiểm duyệt"** (`/admin/kho-game`). Tại đây có danh sách các game ở trạng thái "Chờ duyệt". Admin có thể chơi thử, xem điểm Quality Gate và bấm "Phê duyệt" để game xuất hiện trên Marketplace, hoặc bấm "Từ chối" kèm lý do phản hồi cho tác giả.

### Q27: Nếu phụ huynh chuyển khoản nạp tiền nhưng mạng ngân hàng bị chậm thì xử lý thế nào?
**Trả lời:** Quản trị viên có thể hỗ trợ ngay lập tức bằng cách vào mục **Quản lý Nạp tiền** trong trang Admin, tìm kiếm mã giao dịch `tx_id` hoặc tên phụ huynh, và bấm nút **"Xác nhận nạp tiền"**. Hệ thống sẽ tự động khóa ví an toàn và cộng đúng số Sao IQ kèm khuyến mãi vào tài khoản của phụ huynh.

### Q28: Mật khẩu tài khoản có được bảo mật an toàn không?
**Trả lời:** Toàn bộ mật khẩu của người dùng đều được mã hóa một chiều bằng thuật toán an toàn `bcrypt` với muối ngẫu nhiên trước khi lưu vào cơ sở dữ liệu. Ngay cả đội ngũ kỹ thuật hay quản trị viên hệ thống cũng không thể đọc được mật khẩu gốc của người dùng.

### Q29: Nền tảng có hỗ trợ trên điện thoại và máy tính bảng không?
**Trả lời:** Có. IQ Kids Market được thiết kế theo chuẩn giao diện phản hồi (Responsive Web Design), hoạt động mượt mà trên mọi thiết bị: máy tính để bàn, laptop, máy tính bảng (iPad, Android Tablet) và điện thoại thông minh qua trình duyệt web mà không cần cài đặt ứng dụng phức tạp.

### Q30: Khi gặp lỗi kỹ thuật hoặc cần hỗ trợ thì liên hệ với ai?
**Trả lời:** Quý phụ huynh và thầy cô có thể liên hệ trực tiếp với đội ngũ hỗ trợ kỹ thuật của IQ Kids Market qua trang chủ `https://iqkids.odxpo.com`, gửi email hỗ trợ hoặc liên hệ trực tiếp qua số tài khoản hỗ trợ chính thức của quản trị viên hệ thống: `NGUYEN THE LINH` (Techcombank `5488886888`).
"""

with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
    f.write(content)

print(f"Generated successfully: {OUTPUT_PATH} ({len(content)} characters, {len(content.splitlines())} lines)")
