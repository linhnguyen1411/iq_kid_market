# -*- coding: utf-8 -*-
"""
Build Comprehensive RAG Knowledge Base for IQ Kid Market.
Grounded 100% in codebase, models, routers, frontend paths, and workflows.
"""
import sys

OUTPUT_FILE = "IQ_KID_MARKET_RAG_KNOWLEDGE_BASE.md"

def build():
    with open(OUTPUT_FILE, "w", encoding="utf-8") as out:
        out.write("""# TÀI LIỆU RAG NỀN TẢNG TRI THỨC DỰ ÁN IQ KID MARKET
## TÀI LIỆU CHUẨN DÀNH CHO AI CHATBOX HỖ TRỢ KIẾN THỨC HỆ THỐNG & HƯỚNG DẪN SỬ DỤNG

> **Mã tài liệu:** `RAG-IQKID-KNOWLEDGE-BASE-2026`  
> **Phiên bản hệ thống:** IQ Kid Market 2.0 (Classroom 2.0, Classroom Live, Financial Foundation, Purchase Engine, Idempotency-Key)  
> **Cam kết độ chính xác:** 100% đối chiếu trực tiếp từ mã nguồn (`backend/app/`, `src/`), lược đồ cơ sở dữ liệu PostgreSQL (Alembic 0001 - 0014) và các quy chuẩn nghiệp vụ. Không suy diễn ngoài code.  
> **Mục tiêu:** Cung cấp cơ sở tri thức có cấu trúc ngữ nghĩa cao (Semantic Chunks & Tags) để AI Chatbox có thể truy xuất (Retrieval) và trả lời chính xác mọi câu hỏi về kiến trúc, mô hình dữ liệu, phân quyền, cơ chế tính toán tài chính và hướng dẫn sử dụng chi tiết cho từng nhóm người dùng.

---

## MỤC LỤC TỔNG QUAN (MASTER TABLE OF CONTENTS)
- [CHUNK 01: TỔNG QUAN HỆ THỐNG & 8 QUY TẮC KIẾN TRÚC BẤT BIẾN](#chunk-01-tong-quan-he-thong--8-quy-tac-kien-truc-bat-bien)
- [CHUNK 02: CÔNG NGHỆ & CẤU TRÚC THƯ MỤC DỰ ÁN](#chunk-02-cong-nghe--cau-truc-thu-muc-du-an)
- [CHUNK 03: ĐẶC TẢ 28 THỰC THỂ CƠ SỞ DỮ LIỆU (DATABASE SCHEMA & MODELS)](#chunk-03-dac-ta-28-thuc-the-co-so-du-lieu-database-schema--models)
- [CHUNK 04: XÁC THỰC, PHÂN QUYỀN RBAC & BẢO MẬT DỮ LIỆU](#chunk-04-xac-thuc-phan-quyen-rbac--bao-mat-du-lieu)
- [CHUNK 05: KINH TẾ SAO IQ, NẠP VIETQR, MUA BẢN QUYỀN & IDEMPOTENCY KEY](#chunk-05-kinh-te-sao-iq-nap-vietqr-mua-ban-quyen--idempotency-key)
- [CHUNK 06: BỘ 10 GAME ENGINES & CƠ CHẾ CHẤM ĐIỂM SERVER-SIDE](#chunk-06-bo-10-game-engines--co-che-cham-diem-server-side)
- [CHUNK 07: LẬP TRÌNH KHỐI LỆNH SCRATCH STUDIO & HỆ THỐNG KHÓA HỌC](#chunk-07-lap-trinh-khoi-lenh-scratch-studio--he-thong-khoa-hoc)
- [CHUNK 08: NGÂN HÀNG CÂU HỎI (QUESTION BANK) & GAME BLUEPRINTS](#chunk-08-ngan-hang-cau-hoi-question-bank--game-blueprints)
- [CHUNK 09: HỆ THỐNG LỚP HỌC (CLASSROOM 2.0) & PHÒNG CHƠI TRỰC TIẾP (CLASSROOM LIVE)](#chunk-09-he-thong-lop-hoc-classroom-20--phong-choi-truc-tiep-classroom-live)
- [CHUNK 10: GAMIFICATION, NHIỆM VỤ HÀNG NGÀY, VÒNG QUAY & BẢNG VÀNG](#chunk-10-gamification-nhiem-vu-hang-ngay-vong-quay--bang-vang)
- [CHUNK 11: HƯỚNG DẪN SỬ DỤNG CHO HỌC SINH / TRẺ EM (STUDENT MANUAL)](#chunk-11-huong-dan-su-dung-cho-hoc-sinh--tre-em-student-manual)
- [CHUNK 12: HƯỚNG DẪN SỬ DỤNG CHO GIÁO VIÊN / TÁC GIẢ (TEACHER/CREATOR MANUAL)](#chunk-12-huong-dan-su-dung-cho-giao-vien--tac-gia-teachercreator-manual)
- [CHUNK 13: HƯỚNG DẪN SỬ DỤNG CHO QUẢN TRỊ VIÊN (ADMIN MANUAL)](#chunk-13-huong-dan-su-dung-cho-quan-tri-vien-admin-manual)
- [CHUNK 14: BỘ CÂU HỎI & TRẢ LỜI MẪU (Q&A RETRIEVAL CHUNKS CHO AI CHATBOX)](#chunk-14-bo-cau-hoi--tra-loi-mau-qa-retrieval-chunks-cho-ai-chatbox)

---

<a name="chunk-01-tong-quan-he-thong--8-quy-tac-kien-truc-bat-bien"></a>
## CHUNK 01: TỔNG QUAN HỆ THỐNG & 8 QUY TẮC KIẾN TRÚC BẤT BIẾN
`TAGS: [tong-quan, quy-tac-vang, golden-rules, teacher-creator, snapshot-immutability, server-side-grading, guest-user]`

### 1. Giới thiệu tổng quan
IQ Kid Market là một nền tảng công nghệ giáo dục toàn diện (EdTech Ecosystem) được xây dựng dành cho trẻ em Việt Nam từ 4 đến 12 tuổi, kết hợp ba trụ cột:
1. **Chợ Game Trí Tuệ (Educational Game Marketplace):** Kho trò chơi rèn luyện tư duy logic, toán học, ngôn ngữ tiếng Việt, phản xạ và trí nhớ. Người dùng có thể chơi thử miễn phí các màn đầu và mở khóa toàn bộ trò chơi bằng Sao IQ.
2. **Học viện Lập trình Khối lệnh (Scratch Studio & Algorithms):** Môi trường giả lập khối lệnh trực quan tích hợp thư viện khối lệnh tương thích Scratch/Blockly, cung cấp khóa học theo lộ trình từ cơ bản (tuần tự, vòng lặp) đến nâng cao (biến số, điều kiện, tọa độ, mê cung thuật toán).
3. **Lớp học Tương tác Số (Classroom 2.0 & Classroom Live):** Môi trường kết nối giữa Giáo viên và Học sinh. Giáo viên tạo lớp học, gán hoạt động/bài tập từ kho game hoặc ngân hàng câu hỏi, và có thể mở phiên chơi thi đấu trực tiếp (Classroom Live) qua WebSocket thời gian thực.

### 2. Tám nguyên tắc kiến trúc bất biến (8 Golden Architectural Rules)
Toàn bộ mã nguồn và thiết kế của IQ Kid Market tuân thủ nghiêm ngặt 8 nguyên tắc sau:
1. **Teacher = Creator:** Vai trò Giáo viên và Tác giả sáng tạo được hợp nhất trong hệ thống (`role in ['teacher', 'creator']`), sử dụng chung giao diện Studio, Ngân hàng câu hỏi (Question Bank) và danh mục Game sáng tạo. Không tạo bảng riêng biệt gây dư thừa dữ liệu.
2. **Phân hệ độc lập Marketplace vs Training Course:** Marketplace Game (`models.Game`) và Khóa học Scratch (`models.ScratchCourse`) là hai thực thể độc lập, có quy trình sở hữu riêng (`Purchase` vs `CoursePurchase`).
3. **Question Bank là Canonical Reusable Layer:** Ngân hàng câu hỏi (`models.Question`) lưu trữ dữ liệu câu hỏi độc lập với cơ chế mã băm kép dual-hashing (ngăn trùng lặp cấu trúc và ngữ nghĩa) và phân quyền hiển thị (`private` của cá nhân vs `system` của hệ thống). Khi gắn vào Game, nội dung được sao chép thành snapshot độc lập, không tạo runtime foreign-key ràng buộc làm chậm tốc độ chơi game của học sinh.
4. **Game đã xuất bản là Snapshot bất biến (GameVersion):** Mọi game khi xuất bản lên Marketplace hoặc giao vào Lớp học (`ClassroomActivity`) đều được gắn cố định với `models.GameVersion` (`status='published'`). Mọi chỉnh sửa của tác giả sau đó chỉ lưu ở bản nháp (draft), hoàn toàn không làm thay đổi nội dung màn chơi của học sinh đang thực hiện bài tập.
5. **Chấm điểm & Trọng tài 100% Server-side:** Toàn bộ 10 Game Engines được chấm điểm tập trung tại máy chủ (`backend/app/game_evaluator.py`). Client frontend chỉ gửi bài làm (`submitted_answer`), máy chủ trực tiếp tính toán tính đúng sai, số sao đạt được, điểm kinh nghiệm (XP) và số xu thưởng. Client tuyệt đối không được tự gửi điểm số lên máy chủ.
6. **Làm sạch đáp án cho người học (Learner Sanitization):** Khi học sinh hoặc người dùng chưa mua game gọi API lấy chi tiết màn chơi, backend tự động lọc bỏ toàn bộ các trường đáp án nhạy cảm (`correct_answer`, `matched_pairs`, `solution_order`...) thông qua hàm `schemas.sanitize_game_levels_for_learner`.
7. **Bảo toàn giao dịch Ví xu & Khóa bi quan (Deterministic Wallet Locking & Idempotency):**
   - Mọi giao dịch tài chính (mua game, cộng doanh thu, nạp tiền) bắt buộc dùng khóa hàng bi quan `with_for_update()`.
   - Để ngăn chặn Deadlock khi hai người dùng mua chéo game của nhau cùng lúc, hệ thống sắp xếp danh sách User ID cần khóa theo thứ tự từ điển (`sorted(target_user_ids)`).
   - Tỷ lệ chia sẻ doanh thu (Creator vs Platform Treasury) được tính toán 100% bằng số nguyên (Integer arithmetic: `(price * share) // 100`), đảm bảo `creator_amount + platform_amount == price` tuyệt đối không suy hao.
   - Hỗ trợ header `Idempotency-Key` (Phase T13.5) chống trừ tiền trùng lặp khi mạng gián đoạn.
8. **Khách vãng lai (Guest) là User thật trong Cơ sở dữ liệu:** Khách tham gia nhanh (Fast Join bằng mã PIN 6 số) được hệ sinh thái tạo trực tiếp dưới dạng một bản ghi hoàn chỉnh trong bảng `users` (`role='student'`, `is_guest=True`). Mọi điểm số, kết quả bài tập, ví tiền và XP đều gắn chặt với ID này. Khi học sinh đăng ký chính thức, hệ thống chỉ cập nhật `username`, `password_hash` và đổi `is_guest=False`, không cần gộp (merge) dữ liệu.

---

<a name="chunk-02-cong-nghe--cau-truc-thu-muc-du-an"></a>
## CHUNK 02: CÔNG NGHỆ & CẤU TRÚC THƯ MỤC DỰ ÁN
`TAGS: [tech-stack, react, fastapi, postgresql, routes, vite, tailwind, blockly, paths]`

### 1. Thông số công nghệ chi tiết
- **Frontend Core:**
  - React 18.2+, TypeScript 5+, Vite 6 (Single Page Application).
  - Định kiểu: TailwindCSS 3.4+, Lucide React icons, Framer Motion (hiệu ứng tương tác UI).
  - Lập trình khối lệnh: Blockly core (`blockly/blocks_compressed.js`, `@ngochoinct/ui-builder`).
  - WebSockets: Chuẩn WebSocket gốc (`window.WebSocket`) tích hợp cơ chế tự động kết nối lại (Exponential Backoff Auto-reconnect) và nhịp tim giữ kết nối (Heartbeat Ping/Pong).
  - Định tuyến (Routing): `react-router-dom` v6 quản lý điều hướng với URL thân thiện SEO tiếng Việt (`/cho-game`, `/scratch`, `/bang-vang`, `/vi-xu`, `/ho-so`, `/studio`, `/teacher`, `/join`).
- **Backend Core:**
  - Python 3.13, FastAPI 0.115+.
  - Quản lý bất đồng bộ: `asyncio`, Uvicorn ASGI server.
  - ORM & Cơ sở dữ liệu: SQLAlchemy 2.0+, PostgreSQL 15+, Alembic (Quản lý 14 version migrations).
  - Kiểm thực dữ liệu: Pydantic v2 schemas.
  - Mã hóa & Bảo mật: Passlib (bcrypt hashing thuật toán an toàn), PyJWT (HS256 với secret key bắt buộc trên production).
  - AI Pipeline: Google Gemini API (`ai_content.py` phục vụ sinh tự động câu hỏi trắc nghiệm, ghép nối, mê cung thuật toán và kiểm duyệt nội dung an toàn cho trẻ em).
  - Event Broker: Khung `LiveEventBroker` (`live_broker.py`) hỗ trợ Pub/Sub sự kiện cho phòng chơi Classroom Live đa worker.

### 2. Danh mục các Router API Backend (`backend/app/routers/`)
1. `auth.py`: Đăng ký, đăng nhập, cấp refresh token, đăng xuất, lấy thông tin cá nhân `GET /api/auth/me`, đổi mật khẩu.
2. `games.py`: Khám phá kho game, chi tiết màn chơi, mua bản quyền game `POST /api/games/purchase` (hỗ trợ Idempotency-Key).
3. `wallet.py`: Lấy số dư ví, nạp tiền mô phỏng, tạo yêu cầu VietQR `POST /api/wallet/create-topup-intent`, xác nhận nạp tiền `POST /api/wallet/confirm-topup`, thống kê doanh thu tác giả `GET /api/wallet/creator-earnings`.
4. `classrooms.py`: CRUD Lớp học, tạo mã lớp 6 ký tự `class_code`, quản lý danh sách học sinh, CRUD hoạt động bài tập `ClassroomActivity`, gán bài tập từ GameVersion.
5. `live.py`: Quản lý phiên chơi trực tiếp `LiveSession`, tạo phiên `POST /api/teacher/activities/{id}/live`, cấp vé vào phòng WebSocket một lần `POST /api/live/sessions/{id}/ticket`, điều khiển phiên (start, pause, resume, end, kick, broadcast) và endpoint WebSocket thời gian thực `WS /api/live/ws/{session_id}`.
6. `join.py`: Xem trước lớp học công khai `GET /api/join/class/{code}`, tham gia lớp học dành cho học sinh đã đăng nhập `POST /api/join/class/{code}`, tham gia nhanh dành cho khách vãng lai `POST /api/join/fast-guest`, xem trước hoạt động `GET /api/join/activity/{code}`.
7. `scratch.py`: Lộ trình khóa học Scratch `models.ScratchCourse`, danh sách bài học `ScratchLesson`, nộp bài chấm điểm lập trình, mở khóa huy hiệu lập trình Scratch.
8. `projects.py`: Lưu và quản lý file dự án Scratch Project cá nhân của học sinh, tải file `.sb3`, chia sẻ dự án.
9. `attempts.py`: Nộp bài chấm điểm các Game Engines `POST /api/attempts/submit`, lưu vết lịch sử làm bài `Attempt`, tính toán số sao, điểm thưởng XP, kiểm tra mở khóa thành tựu `check_and_unlock_achievements`.
10. `questions.py`: CRUD Ngân hàng câu hỏi `models.Question`, lọc theo khối lớp, môn học, mức độ khó; tự động sinh mã băm kép dual-hash ngăn trùng.
11. `blueprints.py`: Quản lý công thức tạo game mẫu `models.GameBlueprint`, sinh game tự động 1 chạm từ Question Bank.
12. `quests.py`: Nhiệm vụ hàng ngày `DailyQuest`, nhận nhiệm vụ mỗi ngày, mở khóa lượt quay may mắn `unlock_daily_spin`, điểm danh nhận thưởng liên tiếp (Daily Login Streak).
13. `admin.py`: CMS quản trị tối cao, thống kê toàn hệ thống, hàng đợi duyệt game (Review Queue), quản lý người dùng, tạo game tự động bằng Gemini AI, chấm điểm chất lượng Quality Gate.
14. `misc.py`: Danh mục game `GameCategory`, Bảng vàng thành tích `LeaderboardItem`.
15. `session.py`: Quản lý và kiểm tra phiên làm việc người dùng.

---

<a name="chunk-03-dac-ta-28-thuc-the-co-so-du-lieu-database-schema--models"></a>
## CHUNK 03: ĐẶC TẢ 28 THỰC THỂ CƠ SỞ DỮ LIỆU (DATABASE SCHEMA & MODELS)
`TAGS: [database, schema, models, postgresql, sqlalchemy, relationships, constraints, foreign-keys]`

Toàn bộ hệ thống IQ Kid Market được xây dựng trên 28 thực thể cơ sở dữ liệu (`backend/app/models.py`), liên kết chặt chẽ qua khóa ngoại và các ràng buộc toàn vẹn dữ liệu:

### 1. Nhóm Người dùng & Tài chính
- **`User` (Bảng `users`):**
  - Khóa chính: `id` (String 50).
  - Thuộc tính: `username` (Unique), `email` (Nullable), `password_hash`, `name`, `role` (`student`, `teacher`, `creator`, `admin`, `system`), `avatar`, `grade` (Khối 1-5), `age`, `is_guest` (Boolean, True nếu tạo từ Fast Join), `created_at`.
  - Ràng buộc: `idx_users_role`, `idx_users_is_guest`.
- **`Wallet` (Bảng `wallets`):**
  - Khóa chính: `id` (Integer tự tăng).
  - Khóa ngoại: `user_id` -> `users.id` (Unique, 1-1 với User).
  - Thuộc tính: `balance` (Integer, số dư Sao IQ), `currency` (mặc định 'VND').
  - Ràng buộc DB Invariant: `chk_wallet_balance_non_negative` (`CHECK (balance >= 0)`). Số dư ví tuyệt đối không bao giờ âm ở tầng CSDL.
- **`WalletTransaction` (Bảng `wallet_transactions`):**
  - Khóa chính: `id` (String 50, dạng `tx_...` hoặc `TX_...`).
  - Khóa ngoại: `wallet_user_id` -> `wallets.user_id`.
  - Thuộc tính: `amount` (Integer), `balance_before` (Integer), `balance_after` (Integer), `type` ('mua game', 'nạp tiền', 'nhận doanh thu', 'doanh thu nền tảng'...), `detail` (String), `reference_type` ('purchase', 'topup_intent'...), `reference_id` (String), `created_at`.
  - Ràng buộc DB Invariant: `chk_wallet_tx_amount_non_zero` (`CHECK (amount <> 0)`).
- **`TopupIntent` (Bảng `topup_intents`):**
  - Khóa chính: `id` (String 50, mã giao dịch `TOPUP_QR...`).
  - Khóa ngoại: `user_id` -> `users.id`.
  - Thuộc tính: `cash_amount` (VND thực), `iq_star_amount` (Sao IQ cơ sở), `bonus_amount` (Sao IQ thưởng khuyến mãi), `status` ('PENDING', 'COMPLETED', 'EXPIRED'), `payment_reference`, `confirmed_by`, `created_at`, `completed_at`.
- **`IdempotencyKey` (Bảng `idempotency_keys` - Migration 0014):**
  - Khóa chính: `id` (String 150, format `"{user_id}:{key}"`).
  - Khóa ngoại: `user_id` -> `users.id`.
  - Thuộc tính: `key` (String 100), `endpoint` (String 100), `request_hash` (String 64, băm SHA-256 của endpoint + canonical payload), `response_code` (Integer, NULL nếu đang in-flight, có giá trị khi hoàn thành), `response_body` (JSONB), `created_at`, `expires_at` (TTL 24h).
  - Ràng buộc: `uq_user_idempotency_key` (Unique `user_id`, `key`), index `expires_at`.

### 2. Nhóm Nội dung Trò chơi & Bản quyền
- **`Game` (Bảng `games`):**
  - Khóa chính: `id` (String 50).
  - Khóa ngoại: `creator_id` -> `users.id`.
  - Thuộc tính: `title`, `description`, `category` ('iq', 'math', 'vietnamese', 'scratch'), `thumbnail`, `price` (Integer, Sao IQ), `is_published` (Boolean), `review_status` ('draft', 'pending_review', 'approved', 'rejected'), `published_version_id`, `draft_version_id`, `plays_count`, `rating_avg`, `rating_count`.
- **`GameVersion` (Bảng `game_versions`):**
  - Khóa chính: `id` (String 60).
  - Khóa ngoại: `game_id` -> `games.id`.
  - Thuộc tính: `version_number` (Integer), `status` ('draft', 'published', 'archived'), `levels` (JSONB, danh sách cấu hình màn chơi), `change_log`, `created_at`.
- **`GameCategory` (Bảng `game_categories`):**
  - Khóa chính: `id` (String 50).
  - Thuộc tính: `name`, `description`, `icon`, `is_active`, `sort_order`.
- **`Purchase` (Bảng `purchases`):**
  - Khóa chính: `id` (Integer tự tăng).
  - Khóa ngoại: `user_id` -> `users.id`, `game_id` -> `games.id`, `game_version_id` -> `game_versions.id`, `creator_id` -> `users.id`.
  - Thuộc tính: `purchased_price` (Integer), `creator_revenue_share_percent` (Integer), `creator_amount` (Integer), `platform_amount` (Integer), `currency`, `created_at`.
  - Ràng buộc Invariants:
    - `uq_user_game_purchase` (Unique `user_id`, `game_id`): Chống mua trùng 1 game ở cấp CSDL.
    - `chk_purchase_conservation`: `CHECK (creator_amount + platform_amount = purchased_price)`.
    - `chk_purchase_amounts_non_negative`: `CHECK (creator_amount >= 0 AND platform_amount >= 0)`.
- **`Attempt` (Bảng `attempts`):**
  - Khóa chính: `id` (String 50).
  - Khóa ngoại: `user_id` -> `users.id`, `game_id` -> `games.id`.
  - Thuộc tính: `level_num` (Integer), `score` (Integer, server-evaluated), `max_score`, `stars` (1-3 sao), `completed` (Boolean), `time_spent_seconds`, `xp_awarded`, `coin_reward`, `created_at`.

### 3. Nhóm Ngân hàng câu hỏi & Game Blueprints
- **`Question` (Bảng `questions`):**
  - Khóa chính: `id` (String 50).
  - Khóa ngoại: `creator_id` -> `users.id`.
  - Thuộc tính: `prompt` (Nội dung câu hỏi), `question_type` ('quiz', 'matching', 'sequence', 'memory', 'flashcard', 'language', 'math', 'observation', 'sorting', 'logic_grid', 'coding'), `grade` (1-5), `subject` ('math', 'vietnamese', 'logic', 'english'), `topic`, `difficulty` (1-5), `question_data` (JSONB), `structural_hash` (String 64), `semantic_hash` (String 64), `visibility` ('private', 'system'), `status` ('active', 'archived').
- **`GameBlueprint` (Bảng `game_blueprints`):**
  - Khóa chính: `id` (String 50).
  - Thuộc tính: `name`, `description`, `target_engine`, `grade`, `subject`, `topic_tags` (JSONB), `rules_config` (JSONB), `level_count`, `is_active`.

### 4. Nhóm Khóa học & Lập trình Scratch
- **`ScratchCourse` (Bảng `scratch_courses`):** Danh mục các khóa học lập trình Scratch (`slug`, `title`, `price_stars`, `is_published`).
- **`CoursePurchase` (Bảng `course_purchases`):** Bản ghi mua bản quyền khóa học Scratch (`user_id`, `course_id`, `price_paid`).
- **`ScratchLesson` (Bảng `scratch_lessons`):** Chi tiết bài học trong khóa Scratch (`course_id`, `lesson_number`, `initial_blocks_xml`, `target_solution_json`, `hints`).
- **`UserScratchProgress` (Bảng `user_scratch_progress`):** Lưu tiến độ học tập và nộp bài từng bài học Scratch của học sinh (`completed`, `stars`, `code_submission`).
- **`ScratchProject` (Bảng `scratch_projects`):** File dự án người dùng tự sáng tạo (`name`, `description`, `project_json`, `thumbnail`, `is_public`).

### 5. Nhóm Lớp học (Classroom 2.0) & Phiên chơi Live
- **`Classroom` (Bảng `classrooms`):**
  - Khóa chính: `id` (String 50, dạng `cls_...`).
  - Khóa ngoại: `teacher_id` -> `users.id`.
  - Thuộc tính: `name` (Tên lớp), `description`, `class_code` (Mã lớp 6 ký tự viết hoa duy nhất, không chứa O/0, I/1), `grade` (Khối lớp), `academic_year`, `status` ('active', 'archived'), `created_at`.
- **`ClassroomMember` (Bảng `classroom_members`):**
  - Khóa chính: `id` (String 50).
  - Khóa ngoại: `classroom_id` -> `classrooms.id`, `user_id` -> `users.id`.
  - Thuộc tính: `joined_at`, `nickname` (Biệt danh trong lớp), `status` ('active', 'removed').
  - Ràng buộc: Unique `(classroom_id, user_id)`.
- **`ClassroomActivity` (Bảng `classroom_activities`):**
  - Khóa chính: `id` (String 50, dạng `act_...`).
  - Khóa ngoại: `classroom_id` -> `classrooms.id`, `game_id` -> `games.id`, `game_version_id` -> `game_versions.id`.
  - Thuộc tính: `activity_code` (Mã hoạt động nhanh dạng `ACT...`), `title`, `description`, `activity_type` ('game_assignment', 'assessment', 'live_quiz'), `due_date`, `status` ('active', 'completed', 'closed'), `settings` (JSONB: giới hạn thời gian, số lần thử, xáo trộn câu hỏi).
- **`ActivityParticipant` (Bảng `activity_participants`):**
  - Khóa chính: `id` (String 50).
  - Khóa ngoại: `activity_id` -> `classroom_activities.id`, `user_id` -> `users.id`.
  - Thuộc tính: `status` ('assigned', 'in_progress', 'completed'), `score`, `stars`, `completion_time_seconds`, `completed_at`, `answers_payload` (JSONB).
  - Ràng buộc: Unique `(activity_id, user_id)`.
- **`LiveSession` (Bảng `live_sessions`):**
  - Khóa chính: `id` (String 50, dạng `live_...`).
  - Khóa ngoại: `activity_id` -> `classroom_activities.id`, `teacher_id` -> `users.id`.
  - Thuộc tính: `status` ('waiting', 'live', 'paused', 'ended'), `current_question_index`, `participants_state` (JSONB: điểm số, tiến độ thời gian thực của từng học sinh), `started_at`, `ended_at`.
- **`PlatformSetting` (Bảng `platform_settings`):**
  - Khóa chính: `key` (String 50).
  - Thuộc tính: `value` (String), `description`, `updated_at`.
  - Các key tiêu biểu: `creator_revenue_share_percent` (mặc định '80'), `classroom_price_stars` (phí tạo lớp, '0' là miễn phí), `system_maintenance` ('false').

### 6. Nhóm Gamification & Phần thưởng
- `Achievement` & `UserAchievement`: Huy hiệu thành tựu và danh hiệu đạt được.
- `DailyQuest` & `UserDailyQuest`: Nhiệm vụ hàng ngày (làm bài, đạt điểm tối đa, nạp sao) làm mới theo giờ Việt Nam.
- `UserDailySpin`: Vòng quay may mắn mỗi ngày (1 lượt miễn phí sau khi hoàn thành nhiệm vụ).
- `LoginRewardClaim`: Điểm danh 7 ngày liên tiếp nhận xu và phần thưởng bí mật.

---

<a name="chunk-04-xac-thuc-phan-quyen-rbac--bao-mat"></a>
## CHUNK 04: XÁC THỰC, PHÂN QUYỀN RBAC & BẢO MẬT DỮ LIỆU
`TAGS: [auth, jwt, rbac, security, bcrypt, rate-limiting, idor, sanitization, guest-flow]`

### 1. Cơ chế xác thực (Authentication)
- **Chuẩn giao tiếp:** JWT (JSON Web Token) ký bằng thuật toán đối xứng `HS256`.
- **Mã hóa mật khẩu:** Sử dụng thư viện `passlib[bcrypt]` với muối (salt) ngẫu nhiên, chống tấn công bảng băm cầu vồng (Rainbow Table).
- **Cơ chế Token Kép (Dual-Token Scheme):**
  - `access_token`: Thời gian sống ngắn (Short-lived, thường là 60 phút), lưu thông tin: `sub` (User ID), `role`, `name`, `exp`. Đính kèm qua header `Authorization: Bearer <access_token>`.
  - `refresh_token`: Thời gian sống dài (Long-lived, 7 ngày), dùng để làm mới access_token qua endpoint `POST /api/auth/refresh` mà không bắt buộc người dùng đăng nhập lại.
- **Fail-Fast Secret Key trên Production:** Nếu môi trường `ENV=production`, backend kiểm tra nghiêm ngặt `JWT_SECRET`. Nếu secret chứa chuỗi mặc định (như 'super-secret', 'changeme'), máy chủ sẽ từ chối khởi động (`sys.exit(1)`) để ngăn chặn việc rò rỉ khóa xác thực.

### 2. Phân quyền vai trò (Role-Based Access Control - RBAC)
Hệ thống định nghĩa 5 vai trò phân cấp thông qua dependency `require_roles`:
1. `student`: Học sinh / Trẻ em. Có quyền chơi game được mua hoặc miễn phí, lưu tiến trình bài học, tham gia Lớp học bằng mã PIN, tham gia phiên Live, quay vòng quay may mắn, nộp bài chấm điểm. Bị chặn truy cập Ngân hàng câu hỏi (`/api/questions`), Studio tạo game và CMS Admin.
2. `teacher` / `creator`: Giáo viên / Nhà sáng tạo nội dung. Có toàn quyền của học sinh, đồng thời có quyền tạo và chỉnh sửa game cá nhân trong Studio, quản lý Ngân hàng câu hỏi cá nhân, gửi game lên hàng đợi duyệt của Admin, xem thống kê doanh thu Sao IQ, tạo Lớp học, mời học sinh, giao hoạt động và mở phòng Classroom Live.
3. `admin`: Quản trị viên hệ thống. Có toàn quyền trên toàn bộ tài nguyên: duyệt/từ chối game trong Marketplace, quản lý danh mục, chỉnh sửa tỷ lệ chia sẻ doanh thu kho bạc, duyệt giao dịch nạp tiền, quản trị người dùng.
4. `system`: Tài khoản máy nội bộ (tiêu biểu là `system_treasury`), dùng để ghi nhận doanh thu nền tảng, không có mật khẩu đăng nhập thực tế và bị chặn khỏi mọi API nạp tiền công khai.

### 3. Quy chuẩn bảo mật phòng chống tấn công (Security Hardening)
- **Chống lộ đáp án (Learner Sanitization):** Khi học sinh gọi API lấy dữ liệu trò chơi hoặc bài tập, hàm `sanitize_game_levels_for_learner` sẽ duyệt qua JSON và xóa sạch các khóa: `answer`, `correct_answer`, `matched_pairs`, `solution_order`, `target_sequence`. Học sinh chỉ nhận được đề bài và các lựa chọn hiển thị.
- **Chống IDOR (Insecure Direct Object References):** Mọi hành động thao tác dữ liệu cá nhân (như nộp bài `POST /api/attempts/submit`, xem ví `GET /api/wallet/my-wallet`, tạo intent nạp tiền `POST /api/wallet/create-topup-intent`) đều trích xuất `user_id` trực tiếp từ JWT của người dùng đã xác thực (`current_user.id`). Nếu client gửi `userId` khác với token, server lập tức chặn với mã lỗi `403 Forbidden`.
- **Chống tự mua trò chơi của chính mình (Self-Purchase Guard):** Tại `POST /api/games/purchase`, nếu `game.creator_id == buyer_id`, máy chủ từ chối với lỗi `HTTP 400` ("Bạn là tác giả của trò chơi này nên có toàn quyền sử dụng miễn phí, không cần mua!").
- **Chống tấn công từ chối dịch vụ (Rate Limiting):** Áp dụng decorator giới hạn tần suất yêu cầu trên các endpoint nhạy cảm (như nạp tiền VietQR: tối đa 10 requests / 60 giây; quên mật khẩu: tối đa 5 requests / 60 giây).

---

<a name="chunk-05-kinh-te-sao-iq-nap-vietqr-mua-game--idempotency-key"></a>
## CHUNK 05: KINH TẾ SAO IQ, NẠP VIETQR, MUA GAME & IDEMPOTENCY KEY
`TAGS: [wallet, sao-iq, vietqr, topup-intent, purchase-engine, idempotency-key, treasury, revenue-split]`

### 1. Đơn vị tiền tệ: Sao IQ (IQ Star)
- **Đơn vị giao dịch:** Hệ thống sử dụng đồng tiền ảo nội bộ mang tên **Sao IQ**.
- **Tỷ lệ quy đổi tiêu chuẩn:** `1.000 VNĐ = 1 Sao IQ`.
- **Biểu phí nạp & Tỷ lệ tặng thưởng (Tier Bonus):**
  - Gói 10.000 VNĐ: Nhận 10 Sao IQ (Thưởng 0 Sao).
  - Gói 20.000 VNĐ: Nhận 20 Sao IQ (Thưởng 0 Sao).
  - Gói 50.000 VNĐ: Nhận 50 Sao IQ + Thưởng 5 Sao (+10%). Tổng: 55 Sao IQ.
  - Gói 100.000 VNĐ: Nhận 100 Sao IQ + Thưởng 20 Sao (+20%). Tổng: 120 Sao IQ.
  - Gói 200.000 VNĐ: Nhận 200 Sao IQ + Thưởng 50 Sao (+25%). Tổng: 250 Sao IQ.

### 2. Quy trình nạp tiền tự động qua VietQR (`TopupIntent`)
1. **Bước 1 (Client yêu cầu):** Người dùng chọn số tiền nạp trên giao diện `/vi-xu` và gửi `POST /api/wallet/create-topup-intent` kèm số tiền (`amount >= 10000`).
2. **Bước 2 (Server khởi tạo):** Máy chủ tính toán số Sao cơ sở và Sao thưởng, sinh mã giao dịch duy nhất dạng `TOPUP_QR_...` và nội dung chuyển khoản chuẩn hóa: `IQKID <username> <8_ký_tự_cuối_tx_id>`. Bản ghi `TopupIntent` được lưu vào CSDL ở trạng thái `PENDING`.
3. **Bước 3 (Hiển thị VietQR):** Máy chủ trả về URL VietQR chuẩn định dạng Napas 24/7 chứa sẵn số tài khoản ngân hàng thụ hưởng, tên chủ tài khoản, số tiền và nội dung chuyển khoản. Người dùng mở app ngân hàng quét mã thanh toán.
4. **Bước 4 (Xác nhận an toàn):** Khi tiền về tài khoản ngân hàng, Quản trị viên hoặc Webhook ngân hàng gọi `POST /api/wallet/confirm-topup` truyền `tx_id`. Máy chủ kiểm tra `status == 'PENDING'`, khóa ví người dùng (`with_for_update()`), cộng tổng số Sao vào ví, chuyển `status = 'COMPLETED'` và ghi nhật ký `WalletTransaction`. Phía client không thể tự can thiệp hay sửa đổi số tiền cộng vào ví.
5. **Bảo vệ tài khoản Kho Bạc (Treasury Defense):** Endpoint `create-topup-intent` chặn thẳng tay nếu `target_user_id == 'system_treasury'`, bảo đảm không ai có thể tạo lệnh nạp giả mạo vào kho bạc.

### 3. Động cơ Mua game an toàn (Hardened Purchase Engine - T13.4)
Khi học sinh bấm mua một trò chơi trí tuệ tại `POST /api/games/purchase`:
1. **Xác thực trạng thái xuất bản:** Kiểm tra trò chơi bắt buộc phải có `is_published == True` và `review_status == 'approved'`.
2. **Kiểm tra quyền sở hữu:** Nếu đã mua trước đó, trả về thông báo lỗi 400.
3. **Chống Deadlock bằng Deterministic Wallet Locking:** Máy chủ thu thập toàn bộ các User ID liên quan đến giao dịch (`buyer_id`, `creator_id`, `system_treasury`), sắp xếp theo thứ tự bảng chữ cái (`sorted(target_user_ids)`) và khóa hàng bi quan `with_for_update()` theo đúng thứ tự đó. Kỹ thuật này loại bỏ 100% rủi ro deadlock khi 2 người dùng mua chéo game của nhau cùng lúc.
4. **Kiểm tra số dư:** Đảm bảo `buyer_wallet.balance >= game.price`. Nếu thiếu tiền, ném lỗi 400 và không thực hiện trừ tiền.
5. **Khấu trừ nguyên tử:** Trừ số dư ví người mua bằng hàm `financial_service.atomic_wallet_debit`.
6. **Lưu vết bản quyền bất biến (Purchase Record):** Tạo bản ghi `Purchase` gắn chặt với `game_version_id` hiện tại, lưu snapshot giá mua `purchased_price`, tỷ lệ doanh thu `creator_revenue_share_percent`, số tiền tác giả nhận `creator_amount`, và số tiền nền tảng nhận `platform_amount`.
7. **Phân bổ doanh thu số nguyên (Integer Revenue Split):**
   - Đọc tỷ lệ chia sẻ doanh thu từ `PlatformSetting` (mặc định 80%).
   - Tính toán: `creator_amount = (price * share_percent) // 100`, `platform_amount = price - creator_amount`.
   - Cộng tiền ví Creator và ví Kho Bạc Nền Tảng (`system_treasury`).
   - Ràng buộc bảo toàn tuyệt đối: `creator_amount + platform_amount == price`.

### 4. Khung xử lý Idempotency-Key (Phase T13.5)
Để bảo vệ hệ thống khỏi lỗi rớt mạng, người dùng bấm double-click hoặc webhook retry storm:
- Hỗ trợ header HTTP: `Idempotency-Key: <unique_client_uuid>`.
- Header là tùy chọn để giữ tương thích ngược 100% với client cũ.
- Khi có key:
  - Máy chủ kiểm tra trong bảng `idempotency_keys` xem cặp `(user_id, key)` đã tồn tại chưa.
  - **Payload Hash Mismatch (422):** Nếu cùng key nhưng gửi payload khác, server lập tức trả `422 Unprocessable Entity`.
  - **In-flight Concurrent Lock (409):** Nếu yêu cầu trước đang được xử lý chưa xong (`response_code is None`), yêu cầu đến sau nhận `409 Conflict`.
  - **Replay Response (200):** Nếu yêu cầu đã hoàn tất thành công trong quá khứ, máy chủ lập tức trả lại `response_body` đã lưu mà không trừ tiền ví hay tạo bản ghi Purchase lần thứ hai.
  - **Rollback on Failure:** Nếu giao dịch thất bại nghiệp vụ (ví dụ ví không đủ tiền), session DB rollback sạch sẽ, không để lại bản ghi in-flight rác, cho phép người dùng nạp tiền xong có thể thử lại an toàn với cùng key đó.

---

<a name="chunk-06-bo-10-game-engines--co-che-cham-diem-server-side"></a>
## CHUNK 06: BỘ 10 GAME ENGINES & CƠ CHẾ CHẤM ĐIỂM SERVER-SIDE
`TAGS: [game-engines, game-evaluator, quiz, matching, sequence, memory, flashcard, language, math, observation, sorting, logic-grid, coding]`

### 1. Danh mục 10 Base Game Engines & Quy chuẩn câu hỏi
Mỗi engine là một dạng bài tập tương tác riêng biệt với cấu trúc dữ liệu `question_data` chuẩn hóa:
1. **`quiz` (Trắc nghiệm tương tác):**
   - Mục đích: Câu hỏi trắc nghiệm một hoặc nhiều lựa chọn, hỗ trợ ảnh minh họa và âm thanh.
   - Dữ liệu `question_data`: `{ "question": str, "options": list[str], "answer": str, "explanation": str }`.
   - Đáp án gửi lên: `{ "selectedOption": str }`.
2. **`matching` (Nối cặp tương ứng):**
   - Mục đích: Nối các cặp thẻ bài tương ứng (từ - nghĩa, phép tính - kết quả, hình ảnh - bóng).
   - Dữ liệu `question_data`: `{ "pairs": list[{"left": str, "right": str}] }`.
   - Khi sanitize cho học sinh: Danh sách bên phải được xáo trộn ngẫu nhiên, ẩn liên kết cặp.
   - Đáp án gửi lên: `{ "pairs": list[{"left": str, "right": str}] }`.
3. **`sequence` (Sắp xếp theo thứ tự):**
   - Mục đích: Sắp xếp các bước thực hiện, diễn biến câu chuyện, hoặc thứ tự số tăng/giảm dần.
   - Dữ liệu `question_data`: `{ "items": list[str], "correct_order": list[str] }`.
   - Đáp án gửi lên: `{ "ordered_items": list[str] }`.
4. **`memory` (Lật thẻ tìm cặp bài trùng):**
   - Mục đích: Rèn luyện trí nhớ ngắn hạn. Các thẻ bài úp xuống, học sinh lật 2 thẻ giống nhau.
   - Dữ liệu `question_data`: `{ "cards": list[{"id": str, "content": str, "match_id": str}] }`.
   - Đáp án gửi lên: `{ "matched_pairs": list[str], "moves": int }`.
5. **`flashcard` (Thẻ ghi nhớ & Khám phá):**
   - Mục đích: Học từ vựng, khái niệm mới qua mặt trước (hình ảnh/câu hỏi) và mặt sau (đáp án/giải nghĩa).
   - Dữ liệu `question_data`: `{ "cards": list[{"front": str, "back": str, "hint": str}] }`.
   - Đáp án gửi lên: `{ "viewed_cards": list[str], "self_evaluation": dict }`.
6. **`language` (Ngôn ngữ Tiếng Việt & Tiếng Anh):**
   - Mục đích: Điền từ vào chỗ trống (fill_blank), ghép chữ thành từ (unscramble), tìm lỗi chính tả.
   - Dữ liệu `question_data`: `{ "text_with_blanks": str, "options": list[str], "correct_answers": list[str] }`.
   - Đáp án gửi lên: `{ "answers": list[str] }`.
7. **`observation` (Tìm điểm khác biệt / Quan sát nhanh):**
   - Mục đích: Rèn luyện khả năng tập trung, tìm vật thể ẩn hoặc điểm khác biệt giữa hai bức tranh.
   - Dữ liệu `question_data`: `{ "image_url": str, "hotspots": list[{"x": int, "y": int, "radius": int}] }`.
   - Đáp án gửi lên: `{ "clicked_points": list[{"x": int, "y": int}] }`.
8. **`sorting` (Phân loại vào nhóm):**
   - Mục đích: Kéo thả các đối tượng vào các rổ/nhóm phân loại thích hợp (động vật ăn cỏ vs ăn thịt, số chẵn vs số lẻ).
   - Dữ liệu `question_data`: `{ "categories": list[str], "items": list[{"text": str, "category": str}] }`.
   - Đáp án gửi lên: `{ "buckets": dict[str, list[str]] }`.
9. **`math` (Đấu trường Toán học & Phép tính nhanh):**
   - Mục đích: Thực hiện các phép tính số học, so sánh lớn bé, điền dấu phép tính, đếm hình học.
   - Dữ liệu `question_data`: `{ "expression": str, "expected_result": int | float, "tolerance": float }`.
   - Đáp án gửi lên: `{ "result": str | int }`.
10. **`logic_grid` / `logic` (Lưới logic Sudoku / Ma trận suy luận):**
    - Mục đích: Giải đố ma trận logic, tìm quy luật hàng cột, xếp hình thông minh.
    - Dữ liệu `question_data`: `{ "grid_size": int, "clues": list[str], "solution_grid": list[list[str]] }`.
    - Đáp án gửi lên: `{ "user_grid": list[list[str]] }`.
11. **`coding` / `scratch` (Mê cung thuật toán & Khối lệnh tuần tự):**
    - Mục đích: Điều khiển nhân vật di chuyển qua mê cung đến đích bằng các lệnh (tiến, lùi, rẽ trái, rẽ phải, vòng lặp).
    - Dữ liệu `question_data`: `{ "grid": list[list[int]], "start": [x,y], "goal": [x,y], "max_steps": int }`.
    - Đáp án gửi lên: `{ "commands": list[str] }`.

### 2. Bộ máy chấm điểm Server-side (`backend/app/game_evaluator.py`)
- Khi học sinh kết thúc một màn chơi, client gọi `POST /api/attempts/submit`.
- Máy chủ nạp dữ liệu màn chơi nguyên gốc từ CSDL (từ `GameVersion` hoặc `Game`), gọi hàm trung tâm:
  `evaluate_game_answer(question_type, question_data, submitted_answer, max_points=25)`.
- **Cơ chế đánh giá điểm & Số sao:**
  - `is_correct == True`: Trả lời chính xác 100%. Đạt điểm tối đa (ví dụ 25/25 điểm), nhận 3 sao (`stars = 3`).
  - Trả lời đúng một phần (Partial Correct): Áp dụng cho các engine matching, sequence, sorting. Điểm số tính theo tỷ lệ phần trăm các cặp/mục đúng:
    - Nếu tỷ lệ >= 80%: 3 sao.
    - Nếu tỷ lệ >= 50%: 2 sao.
    - Nếu tỷ lệ > 0%: 1 sao.
    - Nếu tỷ lệ 0%: 0 sao, `is_correct = False`.
- **Phần thưởng tự động:**
  - Nếu hoàn thành màn chơi lần đầu: Cộng điểm kinh nghiệm XP (`xp_reward`) và cộng Sao IQ thưởng vào ví (`coin_reward`).
  - Ghi nhận vào bảng `attempts`.
  - Cập nhật tiến độ Nhiệm vụ hàng ngày (`DailyQuest`) và kích hoạt kiểm tra mở khóa danh hiệu thành tựu (`Achievement`).

---

<a name="chunk-07-lap-trinh-khoi-lenh-scratch-studio--khoa-hoc-thuat-toan"></a>
## CHUNK 07: LẬP TRÌNH KHỐI LỆNH SCRATCH STUDIO & HỆ THỐNG KHÓA HỌC
`TAGS: [scratch, blockly, algorithm, sb3, scratch-studio, scratch-course, coding-engine]`

### 1. Môi trường Scratch Studio (`/scratch`)
IQ Kid Market tích hợp một môi trường lập trình khối lệnh hoàn chỉnh mô phỏng Scratch:
- **Công nghệ nền tảng:** Tích hợp thư viện Google Blockly tùy biến giao diện sắc màu phù hợp với trẻ em.
- **Các nhóm khối lệnh hỗ trợ:**
  - *Chuyển động (Motion):* Đi X bước, quay phải/trái Y độ, lướt tới vị trí, bật lại nếu chạm cạnh.
  - *Sự kiện (Events):* Khi bấm vào cờ xanh, khi bấm vào nhân vật, khi nhận tin nhắn.
  - *Điều khiển (Control):* Đợi X giây, lặp lại N lần, liên tục (forever), nếu ... thì (if-then), nếu ... thì ... không thì (if-then-else).
  - *Cảm biến (Sensing):* Đang chạm đối tượng, khoảng cách tới chuột, hỏi và đợi.
  - *Phép toán (Operators):* Cộng, trừ, nhân, chia, lấy ngẫu nhiên, so sánh lớn bé bằng, nối chuỗi ký tự.
  - *Biến số (Variables):* Tạo biến mới, đặt giá trị, thay đổi lượng.
- **Quản lý file dự án Scratch (`models.ScratchProject`):**
  - Học sinh có thể lưu dự án của mình vào đám mây của hệ thống.
  - Hỗ trợ xuất file dự án chuẩn `.sb3` để mở trực tiếp trên phần mềm Scratch 3.0 chính thức của MIT.

### 2. Khóa học Lập trình Scratch theo Lộ trình (`models.ScratchCourse`)
Hệ thống thiết kế các khóa học lập trình từ cơ bản tới nâng cao:
- **Cấu trúc khóa học:** Một khóa học (`ScratchCourse`) gồm nhiều bài học (`ScratchLesson`) sắp xếp theo thứ tự độ khó tăng dần.
- **Cơ chế Chấm bài Lập trình tự động (`exercise_evaluator.py`):**
  - Học sinh ghép các khối lệnh theo yêu cầu đề bài và bấm "Chạy thử / Nộp bài".
  - Máy chủ phân tích cây cú pháp khối lệnh (AST XML/JSON) của học sinh và đối chiếu với giải thuật mục tiêu `target_solution_json`.
  - Đánh giá khả năng tối ưu (số lượng khối lệnh sử dụng, việc sử dụng vòng lặp thay vì lặp lệnh thủ công).
- **Huy hiệu Thành tựu Scratch chuyên biệt:**
  - `scratch_first_code` ("Bước Chân Đầu Tiên"): Hoàn thành bài học Scratch đầu tiên (+100 XP).
  - `scratch_loop_wizard` ("Phù Thủy Vòng Lặp"): Chinh phục bài học vòng lặp tối ưu (+150 XP).
  - `scratch_creator` ("Nhà Sáng Tạo Trẻ"): Tự tạo và lưu một dự án sáng tạo mới (+120 XP).
  - `scratch_master` ("Bậc Thầy Scratch"): Hoàn thành toàn bộ lộ trình khóa học (+300 XP).

---

<a name="chunk-08-ngan-hang-cau-hoi-question-bank--game-blueprints"></a>
## CHUNK 08: NGÂN HÀNG CÂU HỎI (QUESTION BANK) & GAME BLUEPRINTS
`TAGS: [question-bank, blueprints, dual-hashing, minhash, quality-gate, ai-gemini, deduplication]`

### 1. Ngân hàng câu hỏi tái sử dụng (Question Bank Layer)
- **Mục đích:** Là kho tri thức trung tâm chứa hàng ngàn câu hỏi phân loại theo Khối lớp (Lớp 1 đến Lớp 5), Môn học (Toán, Tiếng Việt, Logic, Tiếng Anh), Chủ đề và Độ khó (1 đến 5 sao).
- **Phân quyền truy cập:**
  - Học sinh: Bị chặn hoàn toàn khỏi Question Bank (`403 Forbidden`).
  - Giáo viên: Chỉ xem và quản lý câu hỏi do chính mình tạo ra (`creator_id == current_user.id`) và các câu hỏi mẫu dùng chung của hệ sinh thái (`visibility == 'system'`).
  - Admin: Toàn quyền xem, chỉnh sửa, gán nhãn toàn bộ ngân hàng câu hỏi.
- **Cơ chế băm kép chống trùng lặp (Dual Hashing - `content_hasher.py`):**
  - `structural_hash`: Băm SHA-256 cấu trúc dạng câu hỏi và số lượng đáp án.
  - `semantic_hash`: Băm nội dung câu chữ sau khi chuẩn hóa (xóa dấu cách thừa, chuyển chữ thường, loại bỏ từ dừng). Ngăn chặn việc tạo trùng lặp một câu hỏi nhiều lần.

### 2. Công thức Game mẫu (Game Blueprints)
- **Khái niệm:** `GameBlueprint` là "bản thiết kế sư phạm" định nghĩa cấu trúc của một trò chơi (ví dụ: Game gồm 10 màn chơi, mỗi màn 1 câu hỏi, độ khó tăng dần từ lớp 2, thời gian làm bài 60 giây).
- **Lắp ráp 1-chạm (1-Click Auto Assembly):**
  - Giáo viên hoặc Admin chỉ cần chọn 1 Blueprint và bấm "Tạo Game".
  - Hệ thống tự động truy vấn vào Question Bank, tìm các câu hỏi phù hợp với tiêu chí của Blueprint, sao chép nội dung thành snapshot bất biến và đóng gói thành một Game hoàn chỉnh chỉ trong 1 giây.

### 3. Cổng kiểm soát chất lượng nội dung (Content Quality Gate - `content_quality_gate.py`)
Mọi game trước khi được gửi lên hàng duyệt (Submit to Marketplace) đều phải đi qua bộ chấm điểm chất lượng tự động (thang điểm 100):
- Đủ số lượng màn chơi tiêu chuẩn (ít nhất 5-10 màn): +20 điểm.
- Có mô tả chi tiết và ảnh đại diện thumbnail hợp lệ: +15 điểm.
- Đầy đủ giải thích đáp án (explanation) cho từng câu: +25 điểm.
- Tỷ lệ trùng lặp nội dung (Duplicate Check qua MinHash/Jaccard) dưới 15%: +20 điểm.
- Không chứa từ ngữ vi phạm chuẩn mực an toàn trẻ em (Child Safety Guard): +20 điểm.
- Chỉ những game đạt từ 70 điểm trở lên mới được phép gửi duyệt lên Admin.

---

<a name="chunk-09-he-thong-lop-hoc-classroom-20--phong-choi-truc-tiep-classroom-live"></a>
## CHUNK 09: HỆ THỐNG LỚP HỌC (CLASSROOM 2.0) & PHÒNG CHƠI TRỰC TIẾP (CLASSROOM LIVE)
`TAGS: [classroom, classroom-live, websocket, fast-join, class-code, activity, live-session, live-broker]`

### 1. Quản lý Lớp học số (Classroom 2.0)
- **Tạo lớp học:** Giáo viên vào `/teacher` bấm "Tạo lớp học mới", nhập tên lớp, khối học và mô tả.
- **Mã lớp an toàn (`class_code`):** Hệ thống tự động sinh mã ngẫu nhiên 6 ký tự viết hoa từ bảng chữ cái an toàn `SAFE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"` (loại bỏ hoàn toàn các ký tự dễ gây nhầm lẫn: O/0, I/1, L).
- **Giao hoạt động / Bài tập (`ClassroomActivity`):**
  - Giáo viên chọn một Game trí tuệ từ kho và chọn "Giao vào lớp".
  - Hoạt động được tạo kèm mã `activity_code` (dạng `ACT...`).
  - Hệ thống snapshot cố định `game_version_id` của game tại thời điểm giao.

### 2. Quy trình Tham gia nhanh (Fast Join Flow)
Học sinh có thể tham gia vào lớp học hoặc bài tập một cách cực kỳ đơn giản:
1. **Truy cập đường dẫn:** Học sinh vào trang `/join` trên điện thoại, máy tính bảng hoặc máy tính.
2. **Nhập mã:** Nhập mã Lớp học (6 ký tự) hoặc mã Hoạt động.
3. **Phân nhánh thông minh:**
   - *Nếu học sinh đã đăng nhập:* Hệ thống lập tức ghi nhận vào lớp hoặc mở bài tập.
   - *Nếu học sinh chưa có tài khoản (Khách vãng lai):* Giao diện yêu cầu nhập "Tên của bé". Hệ thống tự động gọi `POST /api/join/fast-guest`, tạo một User thật có credential với `role='student'`, `is_guest=True`, cấp token và điều hướng thẳng vào lớp học mà không bắt buộc trải qua quy trình đăng ký rườm rà.

### 3. Phòng chơi Trực tiếp trong lớp (Classroom Live - Phase T12)
Tính năng cho phép Giáo viên biến một hoạt động thành một đấu trường chơi game trực tiếp ngay tại lớp học:
- **Kiến trúc Phòng Live:**
  - Giáo viên bấm "Bắt đầu Live" tại hoạt động: Hệ thống tạo bản ghi `LiveSession` ở trạng thái `waiting`.
  - Học sinh trong lớp mở phiên sẽ thấy trạng thái phòng Live đang mở và bấm "Tham gia Live".
- **Bảo mật WebSocket qua Vé dùng một lần (One-Time Ticket):**
  - Để ngăn chặn việc lộ token JWT dài hạn trên URL WebSocket, client trước khi kết nối phải gọi `POST /api/live/sessions/{session_id}/ticket` để nhận một mã vé `ticket` ngẫu nhiên có thời gian sống cực ngắn (TTL 60 giây).
  - Kết nối WebSocket qua URL: `ws://.../api/live/ws/{session_id}?ticket=<ticket>`.
  - Khi kết nối thành công, vé lập tức bị hủy để chống tấn công phát lại (Replay Attack).
- **Điều khiển phiên thi đấu thời gian thực:**
  - *Start (`/start`):* Giáo viên bấm bắt đầu, toàn bộ màn hình học sinh đồng loạt chuyển sang màn chơi game.
  - *Pause / Resume (`/pause`, `/resume`):* Tạm dừng hoặc tiếp tục phiên chơi khi cần nhắc nhở lớp.
  - *Broadcast (`/broadcast`):* Giáo viên gửi thông báo hiển thị nổi bật trên toàn bộ màn hình học sinh.
  - *Kick (`/kick`):* Mời một tài khoản có hành vi không phù hợp ra khỏi phòng.
  - *End (`/end`):* Kết thúc phiên, hệ thống tổng kết điểm số, vinh danh Top 3 học sinh xuất sắc nhất và tự động lưu kết quả vào tiến độ của học sinh.

---

<a name="chunk-10-gamification-nhiem-vu-hang-ngay-vong-quay--bang-vang"></a>
## CHUNK 10: GAMIFICATION, NHIỆM VỤ HÀNG NGÀY, VÒNG QUAY & BẢNG VÀNG
`TAGS: [gamification, daily-quests, daily-spin, leaderboard, streak, xp, leveling, achievements]`

### 1. Hệ thống Cấp độ (Level) & Điểm kinh nghiệm (XP)
- **Công thức tính cấp độ:** `XP_PER_LEVEL = 500`. Cấp độ của học sinh = `floor(total_xp / 500) + 1`.
- **Cách tích lũy XP:**
  - Chơi thắng một màn game: +50 đến +100 XP (tùy độ khó).
  - Hoàn thành bài học lập trình Scratch: +100 đến +300 XP.
  - Hoàn thành nhiệm vụ hàng ngày: +50 XP / nhiệm vụ.
  - Điểm danh liên tiếp (Login Streak): +30 đến +150 XP.

### 2. Nhiệm vụ hàng ngày (Daily Quests)
- Hệ thống tự động làm mới danh sách nhiệm vụ vào lúc `00:00` giờ Việt Nam (UTC+7).
- Ba nhóm nhiệm vụ cốt lõi:
  1. *Học chăm chỉ:* Vượt qua ít nhất 3 màn chơi trí tuệ trong ngày.
  2. *Thử thách hoàn hảo:* Đạt điểm tối đa (3 sao) tại ít nhất 1 màn chơi.
  3. *Lập trình viên nhí:* Chạy thành công ít nhất 1 dự án hoặc bài học Scratch.

### 3. Vòng quay may mắn (Daily Spin)
- Sau khi học sinh hoàn thành đủ số nhiệm vụ hàng ngày theo quy định, hệ thống tự động mở khóa 1 lượt quay miễn phí tại `POST /api/quests/daily-spin`.
- Danh mục phần thưởng ngẫu nhiên: +5 Sao IQ, +10 Sao IQ, +50 XP, +100 XP, hoặc Huy hiệu may mắn.

### 4. Bảng Vàng danh dự (Leaderboard)
- Tra cứu tại đường dẫn `/bang-vang`.
- Phân loại xếp hạng:
  - *Bảng vàng Toàn thời gian (All-time):* Xếp hạng theo tổng XP tích lũy.
  - *Bảng vàng Tuần (Weekly):* Đua top thành tích trong 7 ngày gần nhất.
  - *Bảng vàng Lớp học:* Thi đua nội bộ giữa các thành viên trong cùng một Lớp học.

---

<a name="chunk-11-huong-dan-su-dung-cho-hoc-sinh--tre-em-student-manual"></a>
## CHUNK 11: HƯỚNG DẪN SỬ DỤNG CHO HỌC SINH / TRẺ EM (STUDENT MANUAL)
`TAGS: [huong-dan-hoc-sinh, student-guide, cach-choi-game, vao-lop-hoc, nap-sao, doi-qua, hoc-scratch]`

### 1. Hướng dẫn Đăng ký & Đăng nhập
- **Tạo tài khoản mới:** Bấm nút "Đăng ký" ở góc trên bên phải màn hình -> Nhập Tên đăng nhập, Mật khẩu, Chọn Khối lớp (Lớp 1 đến Lớp 5) và bấm "Bắt đầu học ngay".
- **Chơi nhanh không cần đăng ký:** Nếu được thầy cô gửi mã tham gia, bé chỉ cần vào trang `/join`, nhập mã lớp/hoạt động và nhập Tên của mình để bắt đầu chơi ngay lập tức.

### 2. Hướng dẫn Khám phá & Chơi Game trên Chợ
- **Tìm game yêu thích:** Vào mục **Chợ Game** (`/cho-game`) trên thanh điều hướng. Bé có thể lọc theo thể loại: *Toán thông minh, Tiếng Việt, Logic - Trí tuệ, hoặc Lập trình Scratch*.
- **Chơi thử miễn phí:** Bấm vào game bất kỳ -> Bấm "Chơi ngay". Mọi game đều cho phép chơi thử miễn phí các màn đầu tiên mà không cần trả phí.
- **Mở khóa toàn bộ game:** Khi chơi hết các màn miễn phí, bảng thông báo mở khóa sẽ hiện ra. Nếu số dư ví đủ Sao IQ, bé chỉ cần bấm "Mở khóa bằng Sao IQ" để sở hữu vĩnh viễn toàn bộ các màn chơi của game đó.

### 3. Hướng dẫn Tham gia Lớp học của Thầy Cô
- **Bước 1:** Bấm vào biểu tượng **Vào Lớp** (`/join`) trên thanh điều hướng.
- **Bước 2:** Nhập mã 6 ký tự do thầy cô cung cấp (ví dụ: `ABC999`).
- **Bước 3:** Bấm "Xác nhận vào lớp". Bé sẽ nhìn thấy danh sách các bạn trong lớp và các bài tập được giao.
- **Tham gia phiên chơi trực tiếp (Classroom Live):** Khi thầy cô thông báo mở phòng thi đấu, bé vào mục Bài tập của lớp, bấm vào nút "Tham gia phòng Live". Khi thầy cô ấn Bắt đầu, trò chơi sẽ tự động xuất hiện trên màn hình để bé trả lời và đua điểm với các bạn.

### 4. Hướng dẫn Học Lập trình Scratch
- Vào mục **Lập trình** (`/scratch`).
- Chọn bài học trong danh sách lộ trình.
- Đọc thử thách của chú mèo mascot, kéo các khối lệnh từ danh mục bên trái thả vào khu vực lập trình ở giữa.
- Bấm nút "Chạy thử (Cờ xanh)" để xem nhân vật di chuyển và bấm "Nộp bài" để nhận sao và điểm kinh nghiệm.

---

<a name="chunk-12-huong-dan-su-dung-cho-giao-vien--tac-gia-teachercreator-manual"></a>
## CHUNK 12: HƯỚNG DẪN SỬ DỤNG CHO GIÁO VIÊN / TÁC GIẢ (TEACHER/CREATOR MANUAL)
`TAGS: [huong-dan-giao-vien, teacher-guide, creator-guide, tao-game, studio, tao-lop, giao-bai, live-session]`

### 1. Hướng dẫn Sáng tạo Trò chơi mới trong Studio (`/studio`)
1. **Khởi tạo Game:** Vào trang **Studio Sáng Tạo** -> Bấm "Tạo Game Mới".
2. **Thiết lập thông tin chung:**
   - Đặt tiêu đề trò chơi, chọn thể loại (Toán, Tiếng Việt, IQ, Scratch), chọn khối lớp áp dụng.
   - Tải lên ảnh đại diện thumbnail hoặc chọn ảnh mẫu có sẵn.
   - Đặt giá bán bằng Sao IQ (hoặc đặt `0` nếu muốn phát hành miễn phí cho cộng đồng).
3. **Thêm màn chơi (Levels):**
   - *Cách 1 (Thủ công):* Bấm "Thêm màn chơi" -> Chọn loại Game Engine mong muốn (Trắc nghiệm, Nối cặp, Sắp xếp, Lật thẻ...) -> Nhập câu hỏi và đáp án đúng.
   - *Cách 2 (Trích xuất từ Ngân hàng câu hỏi):* Bấm "Chọn từ Ngân hàng câu hỏi", lọc câu hỏi theo chủ đề và chọn chèn vào game.
   - *Cách 3 (Dùng Gemini AI):* Bấm nút "Tạo câu hỏi bằng AI", nhập chủ đề bài học (ví dụ: "Phép nhân bảng 7 cho học sinh lớp 3"), AI sẽ tự động sinh 10 câu hỏi hoàn chỉnh kèm đáp án và lời giải thích.
4. **Kiểm tra chất lượng & Xuất bản:**
   - Chạy bộ kiểm tra **Quality Gate** trong Studio để xem điểm chất lượng của game.
   - Khi đạt chuẩn, bấm "Gửi kiểm duyệt lên Marketplace". Sau khi Admin phê duyệt, trò chơi sẽ xuất hiện trên Chợ Game công khai.

### 2. Hướng dẫn Quản lý Lớp học & Giao bài tập (`/teacher`)
1. **Tạo lớp học:**
   - Vào **Quản lý Lớp học** (`/teacher`) -> Bấm "Tạo Lớp Học".
   - Nhập tên lớp (ví dụ: *Lớp 3A1 - Toán Cô Mai*), chọn khối lớp.
   - Hệ thống cấp cho giáo viên một mã lớp duy nhất gồm 6 ký tự (ví dụ: `XYZ888`).
2. **Mời học sinh:** Giáo viên chia sẻ mã lớp 6 ký tự hoặc gửi đường link `https://.../join/class/XYZ888` cho phụ huynh/học sinh.
3. **Giao bài tập (Activity):**
   - Trong giao diện chi tiết lớp học, bấm "Giao hoạt động mới".
   - Chọn game muốn giao, đặt hạn chót nộp bài (due date) và bấm "Xuất bản hoạt động".
   - Giáo viên theo dõi được thời gian thực danh sách học sinh đã nộp bài, điểm số và số lần thử của từng em.

### 3. Hướng dẫn Tổ chức Phiên chơi Trực tiếp (Classroom Live)
1. Trong chi tiết hoạt động đã giao, bấm nút **"Mở phiên Live"**.
2. Màn hình điều khiển phòng Live của giáo viên (`/teacher/live/{session_id}`) hiện ra với danh sách học sinh đang chờ.
3. Khi cả lớp đã vào phòng đầy đủ, giáo viên bấm **"Bắt đầu phiên chơi"**.
4. Màn hình của giáo viên sẽ hiển thị bảng xếp hạng trực tiếp (Realtime Leaderboard) cập nhật theo từng giây khi học sinh trả lời câu hỏi.
5. Giáo viên có các công cụ điều khiển: Tạm dừng phiên (`Pause`), Tiếp tục (`Resume`), Phát thông báo nhanh (`Broadcast`), hoặc Loại học sinh vi phạm (`Kick`).
6. Khi kết thúc phiên, bấm **"Kết thúc Live"** để xem vinh danh Top 3 và xuất báo cáo kết quả.

### 4. Quản lý Doanh thu Tác giả (Creator Earnings)
- Giáo viên có thể theo dõi doanh thu từ các game đã mở bán trên Chợ tại mục **Ví & Thu nhập**.
- Mỗi khi có học sinh mua game, giáo viên tự động nhận được 80% giá bán game (quy đổi thành Sao IQ) vào tài khoản ví của mình.
- Doanh thu được ghi nhận bất biến qua các bản ghi `Purchase` và nhật ký `WalletTransaction`.

---

<a name="chunk-13-huong-dan-su-dung-cho-quan-tri-vien-admin-manual"></a>
## CHUNK 13: HƯỚNG DẪN SỬ DỤNG CHO QUẢN TRỊ VIÊN (ADMIN MANUAL)
`TAGS: [huong-dan-admin, admin-manual, cms, review-queue, approve-game, system-config, topup-confirm]`

### 1. Bảng điều khiển Quản trị CMS (`/admin`)
- Truy cập vào `/admin` (yêu cầu tài khoản có quyền `role == 'admin'`).
- Thống kê toàn cảnh: Tổng số người dùng, tổng số game đã xuất bản, tổng số lượt chơi, tổng doanh thu Sao IQ toàn sàn.

### 2. Quy trình Kiểm duyệt Trò chơi (Game Review Queue)
1. Vào mục **Kho Game & Kiểm duyệt** (`/admin/kho-game`).
2. Chọn bộ lọc "Chờ duyệt" (`review_status == 'pending_review'`).
3. Bấm vào chi tiết game để xem trước nội dung:
   - Đọc các màn chơi, câu hỏi, đáp án.
   - Xem điểm đánh giá tự động từ Quality Gate và tỷ lệ trùng lặp nội dung.
4. Quyết định kiểm duyệt:
   - Bấm **Phê duyệt (Approve):** Game chuyển trạng thái sang `approved`, `is_published = True`, tự động kích hoạt phiên bản `published` và hiển thị trên Marketplace.
   - Bấm **Từ chối (Reject):** Nhập lý do từ chối (ví dụ: "Nội dung câu hỏi số 3 sai chính tả, cần bổ sung giải thích đáp án"). Game sẽ trả về trạng thái `rejected` để tác giả chỉnh sửa lại.

### 3. Duyệt Giao dịch Nạp tiền Thủ công / Khắc phục sự cố
- Khi có phụ huynh chuyển khoản ngân hàng nhưng hệ thống webhook gặp sự cố mạng:
  - Admin vào mục **Quản lý Nạp tiền**.
  - Tìm kiếm mã yêu cầu nạp tiền (`tx_id`) hoặc số tiền/nội dung chuyển khoản.
  - Bấm **"Xác nhận nạp tiền"**: Hệ thống tự động thực hiện hàm `confirm_topup`, cộng chính xác số Sao IQ và Sao thưởng khuyến mãi vào ví của phụ huynh/học sinh.

### 4. Cấu hình Tham số Nền tảng (Platform Settings)
Admin có thể điều chỉnh các tham số kinh tế trong bảng `platform_settings`:
- `creator_revenue_share_percent`: Tỷ lệ phần trăm doanh thu chia cho tác giả (mặc định '80').
- `classroom_price_stars`: Phí tạo lớp học bằng Sao IQ ('0' là miễn phí).

---

<a name="chunk-14-bo-cau-hoi--tra-loi-mau-qa-retrieval-chunks-cho-ai-chatbox"></a>
## CHUNK 14: BỘ CÂU HỎI & TRẢ LỜI MẪU (Q&A RETRIEVAL CHUNKS CHO AI CHATBOX)
`TAGS: [faq, troubleshooting, chatbot-answers, qna, tra-cuu-nhanh]`

### Q1: Học sinh chưa có tài khoản có tham gia lớp học hoặc làm bài tập được không?
**Trả lời:** Có. Học sinh hoàn toàn có thể tham gia ngay mà không cần tạo tài khoản trước. Học sinh chỉ cần truy cập đường dẫn `/join`, nhập mã lớp học (6 ký tự) hoặc mã bài tập, sau đó điền tên của mình. Hệ thống sẽ tự động tạo một tài khoản học sinh nhanh (Fast Guest) với đầy đủ chức năng và mở ngay bài học để bé tham gia cùng thầy cô và bạn bè.

### Q2: Tại sao học sinh xem được câu hỏi nhưng không thể xem được đáp án trước khi nộp bài?
**Trả lời:** Đây là nguyên tắc bảo mật cốt lõi của hệ thống mang tên *Learner Sanitization*. Khi học sinh gọi API lấy dữ liệu màn chơi, máy chủ tự động loại bỏ toàn bộ các trường chứa đáp án (như `correct_answer`, `matched_pairs`, `solution_order`). Khi học sinh hoàn thành bài làm và bấm nộp bài, toàn bộ dữ liệu trả lời sẽ được gửi về máy chủ (`game_evaluator.py`) để đối chiếu và chấm điểm tập trung, đảm bảo tính công bằng và chống gian lận tuyệt đối.

### Q3: Tỷ lệ quy đổi tiền nạp và chính sách thưởng Sao IQ là gì?
**Trả lời:** Tỷ lệ quy đổi tiêu chuẩn là `1.000 VNĐ = 1 Sao IQ`. Hệ thống có chính sách tặng thêm Sao thưởng theo các mốc nạp:
- Nạp 10.000đ nhận 10 Sao IQ.
- Nạp 20.000đ nhận 20 Sao IQ.
- Nạp 50.000đ nhận 55 Sao IQ (được tặng thêm 5 Sao, tương đương +10%).
- Nạp 100.000đ nhận 120 Sao IQ (được tặng thêm 20 Sao, tương đương +20%).
- Nạp 200.000đ nhận 250 Sao IQ (được tặng thêm 50 Sao, tương đương +25%).

### Q4: Giáo viên bán game trên Marketplace nhận được bao nhiêu doanh thu?
**Trả lời:** Mặc định theo cấu hình hệ thống, Giáo viên/Tác giả nhận được 80% giá trị trò chơi cho mỗi lượt mua bản quyền. Ví dụ: Nếu một game có giá 50 Sao IQ được học sinh mua, ví của tác giả sẽ tự động nhận được `(50 * 80) // 100 = 40 Sao IQ`, còn Kho Bạc Nền Tảng nhận 10 Sao IQ. Tỷ lệ này được tính toán hoàn toàn bằng số nguyên và bảo toàn 100%, không bị mất mát hay suy hao tiền tệ.

### Q5: Khi giáo viên chỉnh sửa một trò chơi đã xuất bản, bài tập của học sinh trong lớp có bị ảnh hưởng không?
**Trả lời:** Hoàn toàn không. Hệ thống áp dụng nguyên tắc *GameVersion Snapshot bất biến*. Khi một trò chơi được xuất bản hoặc giao vào lớp học, hệ thống sẽ cố định phiên bản tại bản ghi `GameVersion` (`status='published'`). Mọi thao tác chỉnh sửa sau đó của giáo viên chỉ được lưu dưới dạng bản nháp (draft version), giúp học sinh đang làm bài không bao giờ gặp lỗi xung đột dữ liệu hay thay đổi đề bài đột ngột.

### Q6: Nếu đang nạp tiền hoặc mua game mà mạng bị gián đoạn (timeout) thì có bị trừ tiền hai lần không?
**Trả lời:** Tuyệt đối không. Hệ thống được trang bị cơ chế bảo vệ *Idempotency-Key* (Phase T13.5). Khi thiết bị gửi yêu cầu kèm mã định danh giao dịch duy nhất, máy chủ sẽ ghi nhận và khóa trạng thái giao dịch. Nếu xảy ra rớt mạng và ứng dụng gửi lại yêu cầu cùng mã đó, máy chủ sẽ lập tức trả lại kết quả đã xử lý thành công trước đó mà không thực hiện trừ tiền ví lần thứ hai.

### Q7: Muốn tổ chức một phòng thi đấu chơi game trực tiếp trong lớp học thì làm như thế nào?
**Trả lời:** Giáo viên vào mục Lớp học (`/teacher`), chọn Lớp học và Hoạt động cần tổ chức, sau đó bấm nút "Mở phiên Live". Học sinh trong lớp truy cập vào phòng thi đấu. Khi cả lớp đã vào đông đủ, giáo viên bấm "Bắt đầu". Trò chơi sẽ xuất hiện trên màn hình học sinh và bảng điểm thi đua sẽ được cập nhật trực tiếp theo thời gian thực (realtime) qua WebSocket trên màn hình máy chiếu của giáo viên.
""")
    print("Successfully built", OUTPUT_FILE)

if __name__ == "__main__":
    build()
