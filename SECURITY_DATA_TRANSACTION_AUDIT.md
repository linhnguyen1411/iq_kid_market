# MA TRẬN XÁC MINH BẢO MẬT, DỮ LIỆU & GIAO DỊCH (SECURITY_DATA_TRANSACTION_AUDIT.md)

**Dự án:** IQ Kid Market / IQ Market  
**Thời điểm thực hiện:** 14/09/2026  
**Vai trò:** Senior Backend Security Engineer + Full-stack Architect + QA Lead  
**Phương pháp:** Static & Dynamic Code Tracing trực tiếp trên toàn bộ mã nguồn thực tế tại `f:\workspace\iq_kid_market`.  
**Mục tiêu:** Xác minh bằng chứng cụ thể cho toàn bộ 14 rủi ro R01 → R14 trước khi tiến hành vá lỗi (Remediation).

---

## 1. BẢNG TỔNG HỢP MA TRẬN XÁC MINH R01 → R14

| ID | Finding | File/Route | Expected Behavior | Actual Behavior | Severity | Status | Evidence |
|----|---------|------------|-------------------|-----------------|----------|--------|----------|
| **R01.A** | Public registration cho phép tự nâng quyền thành `admin` | `backend/app/routers/auth.py`<br>`POST /api/auth/register` | Đăng ký công khai không được phép tự cấp quyền `admin`. Role mặc định là `student`. | Dòng 79 chấp nhận trực tiếp `role="admin"` từ request body và tạo tài khoản Admin ngay lập tức. | **P0 (Critical)** | **VERIFIED** | `auth.py:79`: `role = body.role if body.role in ["student", "teacher", "creator", "admin"] else "student"` |
| **R01.B** | Reset password dùng mã PIN phụ huynh "1234" gắn cứng trong code | `backend/app/routers/auth.py`<br>`POST /api/auth/reset-password` | Mã PIN phải cấu hình qua biến môi trường, có rate-limiting, không user enumeration. | Dòng 243 gắn cứng `body.parent_pin != "1234"`. Không có rate-limiting; trả về 404 làm lộ danh tính tài khoản (User Enumeration). | **P0 (Critical)** | **VERIFIED** | `auth.py:243`: `if body.parent_pin != "1234": raise HTTPException(...)` |
| **R01.C** | JWT Secret dùng giá trị mặc định, không fail-fast trên Production | `backend/app/auth_utils.py` | Nếu chạy môi trường Production mà thiếu `JWT_SECRET_KEY` mạnh thì phải fail-fast (dừng khởi động). | Dòng 18-19 dùng chuỗi mặc định `iqkids_super_secret_jwt_key...` mà không kiểm tra môi trường production. | **P1 (High)** | **VERIFIED** | `auth_utils.py:18`: `SECRET_KEY = os.getenv("JWT_SECRET_KEY", "iqkids_super_secret_jwt_key_for_edtech_platform_2026")` |
| **R02** | Nạp tiền không lưu Intent trên server; `confirm-topup` nhận số tiền và userId tùy ý từ client | `backend/app/routers/wallet.py`<br>`POST /api/wallet/create-topup-intent`<br>`POST /api/wallet/confirm-topup` | Server phải lưu Intent (tx_id, user_id, amount, status). Khi xác nhận phải kiểm tra khớp intent đã lưu, ngăn duplicate replay. | `create-topup-intent` không lưu DB. `confirm-topup` nhận `amount` và `userId` trực tiếp từ client body mà không đối chiếu intent. | **P0 (Critical)** | **VERIFIED** | `wallet.py:107-126`: chỉ sinh URL QR không lưu intent.<br>`wallet.py:165-175`: cộng `body.amount` trực tiếp vào ví `body.userId`. |
| **R03.A** | Khách vãng lai và học sinh có thể xem toàn bộ game draft/pending qua `includePending=true` | `backend/app/routers/games.py`<br>`GET /api/games` | Chỉ Admin mới được xem game chưa xuất bản (`includePending=true`). Người khác bắt buộc lọc `is_published == True`. | Dòng 77: `elif includePending != "true": q = q.filter(models.Game.is_published == True)`. Bất kỳ ai gửi `includePending=true` đều xem được toàn bộ game nháp. | **P0 (Critical)** | **VERIFIED** | `games.py:77-79`: không có auth dependency, bypass kiểm tra `is_published`. |
| **R03.B** | Bất kỳ ai cũng có thể xem game private/draft của tác giả khác bằng tham số `creatorId` | `backend/app/routers/games.py`<br>`GET /api/games` | Truy vấn theo `creatorId` chỉ được trả về game đã xuất bản trừ khi chính tác giả đó hoặc admin đang gọi API. | Dòng 75-76: `if creatorId: q = q.filter(models.Game.creator_id == creatorId)` — hoàn toàn không lọc `is_published == True`. | **P1 (High)** | **VERIFIED** | `games.py:75-76`: rò rỉ game nháp của mọi creator khi truyền `creatorId`. |
| **R03.C** | `GameOut` DTO trả về cột `levels` nguyên bản không qua làm sạch, làm lộ toàn bộ đáp án ở danh sách game | `backend/app/schemas.py`<br>`backend/app/routers/games.py` | Danh sách game (`GET /api/games`) không được trả về đáp án các câu hỏi; DTO phải là Learner-safe. | `GameOut` định nghĩa `levels: Any`. `list_games` đổ trực tiếp `g.levels` từ database ra JSON, lộ toàn bộ đáp án trắc nghiệm, cặp nối, mã giải. | **P0 (Critical)** | **VERIFIED** | `schemas.py:202`: `levels: Any`<br>`games.py:109`: `return [schemas.GameOut.model_validate(g).model_dump() for g in games]` |
| **R04** | Endpoint xuất file `.sb3` bỏ qua phân quyền, cho phép tải trộm dự án Scratch riêng tư của người khác | `backend/app/routers/projects.py`<br>`POST /api/projects/export-sb3` | Xuất dự án theo `project_id` phải kiểm tra quyền sở hữu (`user_id == current_user.id`) hoặc dự án công khai (`is_public == True`) hoặc admin/teacher. | Dòng 247-255: Nếu truyền `project_id`, truy vấn DB và xuất dữ liệu mà hoàn toàn KHÔNG kiểm tra quyền sở hữu hay trạng thái công khai. | **P0 (Critical)** | **VERIFIED** | `projects.py:247-255`: truy vấn `db.query(models.ScratchProject)` và xuất file ngay lập tức không có if phân quyền. |
| **R05.A** | Bảng `purchases` thiếu ràng buộc Unique `(user_id, game_id)`, gây lỗi mua trùng lặp khi có race condition | `backend/app/models.py`<br>`backend/app/routers/games.py` | Mỗi người dùng chỉ được sở hữu 1 bản quyền game; giao dịch đồng thời phải rollback và không trừ tiền 2 lần. | `Purchase` model không có UniqueConstraint trên `(user_id, game_id)`. Hai request đồng thời đều vượt qua kiểm tra `already` và cùng trừ tiền. | **P1 (High)** | **VERIFIED** | `models.py:144-157`: `Purchase` không có `UniqueConstraint("user_id", "game_id")`. |
| **R05.B** | Giao dịch ví dùng ID dạng timestamp `tx_buy_{now_ts}`, có nguy cơ trùng khóa chính khi thực thi song song | `backend/app/routers/games.py` | Mã giao dịch phải duy nhất tuyệt đối (UUID / entropy cao). | Dòng 202-204 dùng `f"tx_buy_{int(time.time() * 1000)}"`. Nếu 2 giao dịch cùng millisecond sẽ xung đột Primary Key. | **P2 (Medium)** | **VERIFIED** | `games.py:202-204`: sinh ID phụ thuộc timestamp millisecond. |
| **R06.A** | Bất đồng bộ giới hạn dung lượng tải lên `.sb3` giữa API Route (25MB) và Serializer (15MB) | `backend/app/routers/projects.py`<br>`backend/app/sb3_serializer.py` | Giới hạn dung lượng phải thống nhất và trả về mã lỗi `413 Payload Too Large`. | `projects.py:289` chặn ở 25MB, nhưng `sb3_serializer.py:416` chặn ở 15MB. File 20MB bị bắt thành `400 Bad Request` thay vì `413`. | **P2 (Medium)** | **VERIFIED** | `projects.py:289` (25MB) vs `sb3_serializer.py:416` (15MB). |
| **R06.B** | Đọc toàn bộ `project.json` vào bộ nhớ mà không kiểm tra dung lượng giải nén trước của tệp này | `backend/app/sb3_serializer.py` | Phải kiểm tra `info.file_size` của `project.json` (tối đa 10MB) trước khi đọc để phòng chống Zip Bomb. | Dòng 481 đọc trực tiếp `zip_file.read("project.json")` vào RAM mà không kiểm tra kích thước uncompressed của riêng file này. | **P1 (High)** | **VERIFIED** | `sb3_serializer.py:481`: `raw_json = zip_file.read("project.json").decode("utf-8")` |
| **R07** | Thiếu migration bảng `course_purchases` trong Alembic; tests dựa vào `create_all` trên SQLite | `backend/alembic/versions`<br>`backend/tests/conftest.py` | Toàn bộ schema DB phải được sinh đầy đủ từ `alembic upgrade head` trên PostgreSQL mà không cần `create_all`. | Không có file migration nào tạo bảng `course_purchases`. Bảng chỉ tồn tại khi gọi `Base.metadata.create_all()`. | **P1 (High)** | **VERIFIED** | Kiểm tra toàn bộ 8 file trong `alembic/versions`: 0 kết quả tìm thấy cho `course_purchases`. |
| **R08** | Endpoint thống kê quản trị `/api/admin/stats` cho phép khách vãng lai và học sinh đọc toàn bộ dữ liệu hệ thống | `backend/app/routers/admin.py`<br>`GET /api/admin/stats` | Endpoint phải yêu cầu quyền Quản Trị Viên (`admin`). Học sinh và khách vãng lai phải bị từ chối với mã 401/403. | Dòng 193 dùng `get_current_user_optional`. Khi không đăng nhập hoặc là học sinh, code tự động nhảy vào nhánh Admin scope và trả về toàn bộ danh sách users, doanh thu, số lượt chơi. | **P0 (Critical)** | **VERIFIED** | `admin.py:190-330`: rò rỉ 100% người dùng và doanh thu cho bất kỳ ai gọi API không cần token. |
| **R09.A** | Cho phép mạo danh `userId` trong truy vấn tiến độ khóa học Scratch (`GET /api/scratch/courses`) | `backend/app/routers/scratch.py` | Tiến độ học tập và khóa học đã mua phải lấy từ JWT token của người dùng hiện tại; không tin tham số query `userId`. | Dòng 141: `target_user_id = userId or current_user.id`. Bất kỳ ai cũng có thể truyền `?userId=...` để xem toàn bộ lịch sử học tập của người khác. | **P1 (High)** | **VERIFIED** | `scratch.py:141`: `target_user_id = userId or (current_user.id if current_user else None)` |
| **R09.B** | Rò rỉ chuỗi khối lệnh giải thuật mẫu (`target_block_sequence`) trong chi tiết bài học cho học sinh | `backend/app/routers/scratch.py` | Học sinh chỉ nhận kịch bản khởi tạo (`start_scene_json`). Chuỗi lệnh đáp án (`target_block_sequence`) chỉ trả về cho Admin/Teacher. | Dòng 197 và 378 trả về `target_block_sequence` trực tiếp trong DTO cho học sinh, lộ toàn bộ lời giải bài toán thuật toán. | **P1 (High)** | **VERIFIED** | `scratch.py:197`: `"target_block_sequence": l.target_block_sequence`<br>`scratch.py:378`: `"target_block_sequence": lesson.target_block_sequence` |
| **R10** | Giao diện nạp ví cam kết thưởng khuyến mãi (+10%, +20%, +25%), nhưng Backend hoàn toàn không cộng thưởng | `src/pages/WalletPage.tsx`<br>`backend/app/routers/wallet.py` | Số Sao IQ thực nhận phải khớp với thông tin hiển thị trên giao diện hoặc backend phải áp dụng đúng tỷ lệ thưởng đã cam kết. | `WalletPage.tsx:63-65` hiển thị `+10% bonus`, `+20% bonus`. Trong khi `wallet.py:167` chỉ lấy `raw_amount // 1000` (không có xu bonus nào). | **P1 (High)** | **VERIFIED** | `WalletPage.tsx:63`: `bonus: '+10% bonus'`<br>`wallet.py:167`: `amount = raw_amount // 1000 if raw_amount >= 1000 else raw_amount` |
| **R11** | Bộ lọc khung thời gian (Timeframe) trên Bảng xếp hạng bị bỏ qua hoàn toàn ở cấp độ toàn trường | `backend/app/routers/misc.py`<br>`GET /api/scores/leaderboard` | Khi lọc `daily`, `weekly`, `monthly`, máy chủ phải tổng hợp điểm số từ các lượt làm bài trong khung thời gian đó. | Dòng 66-70: Khi `gameId` không truyền (mặc định), backend truy vấn thẳng `models.User.xp` (tổng điểm trọn đời), bỏ qua hoàn toàn tham số `timeframe`. | **P1 (High)** | **VERIFIED** | `misc.py:66-70`: `user_q.order_by(models.User.xp.desc(), models.User.streak.desc())` không áp dụng bộ lọc ngày tháng. |
| **R12.A** | Bộ chấm điểm Memory Engine chấp nhận trạng thái do client tự khai báo mà không kiểm tra các cặp thẻ lật | `backend/app/game_evaluator.py`<br>`backend/app/routers/attempts.py` | Máy chủ phải kiểm tra tính hợp lệ của các cặp thẻ đã ghép nối, không tin `completed=True` từ client. | Dòng 204-218: Chỉ cần client gửi `completed=True` kèm `flipsCount` đủ lớn là được chấm điểm tối đa và nhận thưởng. | **P1 (High)** | **VERIFIED** | `game_evaluator.py:218`: `if completed and matches >= total_unique and ...` |
| **R12.B** | Flashcard Engine tự động trao thưởng điểm số tối đa mà không có cơ chế thẩm định kiến thức | `backend/app/game_evaluator.py` | Thẻ ghi nhớ thuần túy không có câu hỏi kiểm tra thì không được tính điểm thi đua như một bài kiểm tra trắc nghiệm. | Dòng 243-248: Bất kỳ client nào gửi `completed=True` đều được chấm 25 điểm tối đa và 3 sao. | **P2 (Medium)** | **VERIFIED** | `game_evaluator.py:243`: `if completed and cards_viewed >= total_cards: return EvaluationResult(is_correct=True, score=max_points, ...)` |
| **R13** | Schema model `CoursePurchase` thiếu migration Alembic tương ứng trên môi trường PostgreSQL sạch | `backend/app/models.py`<br>`backend/alembic/versions` | Khởi chạy CSDL từ zero bằng `alembic upgrade head` phải sinh ra bảng `course_purchases` có đủ ràng buộc khóa ngoại và unique. | Bảng `course_purchases` vắng bóng trong tất cả các migration của Alembic. | **P1 (High)** | **VERIFIED** | Đối chiếu `alembic/versions/0001` đến `0010`: không có câu lệnh `op.create_table('course_purchases', ...)`. |
| **R14.A** | Test fixture `admin_auth` dùng đường dẫn đăng ký công khai để tạo quyền Admin | `backend/tests/conftest.py` | Bộ kiểm thử phải phản ánh đúng chính sách an ninh: Không thể đăng ký Admin qua `/api/auth/register`. | Dòng 95-100: `admin_auth` gọi `POST /api/auth/register` với `role="admin"`. Khi sửa R01.A, fixture này sẽ thất bại nếu không được sửa. | **P1 (High)** | **VERIFIED** | `conftest.py:95-100`: `client.post("/api/auth/register", json={"role": "admin", ...})` |
| **R14.B** | Thiếu khai báo phụ thuộc bắt buộc `httpx` trong `requirements.txt` | `backend/requirements.txt` | `requirements.txt` phải khai báo tường minh tất cả các thư viện cần thiết để chạy ứng dụng và test suite (`TestClient`). | File `requirements.txt` có 15 packages nhưng không có `httpx`, phụ thuộc vào việc `httpx` tình cờ được cài đặt trong môi trường. | **P2 (Medium)** | **VERIFIED** | `requirements.txt`: thiếu dòng `httpx`. |

---

## 2. KẾ HOẠCH REMEDIATION CHI TIẾT (TỪNG BƯỚC THỰC HIỆN)

### Bước 1: Khắc phục R01 — Auth & Escalation
- `backend/app/routers/auth.py`:
  - Trong `register`: Nếu `body.role == "admin"`, cưỡng chế hạ xuống `role = "student"`. Chỉ cho phép `student`, `teacher`, `creator`.
  - Trong `reset_password`: Thêm rate-limiting `check_rate_limit(body.username)`. Đọc PIN từ `os.getenv("PARENT_RESET_PIN", "1234")`, kiểm tra nếu môi trường production và dùng PIN mặc định thì chặn hoặc yêu cầu đổi. Thông báo lỗi đồng nhất tránh User Enumeration.
- `backend/app/auth_utils.py`:
  - Thêm kiểm tra fail-fast: Nếu `os.getenv("ENV") in ("production", "prod")` hoặc `os.getenv("ENVIRONMENT") == "production"`, và `SECRET_KEY` bằng giá trị mặc định, ném `RuntimeError`.
- `backend/tests/conftest.py` (R14.A):
  - Cập nhật `admin_auth` tạo admin trực tiếp qua database session thay vì qua public API.
- `backend/requirements.txt` (R14.B):
  - Bổ sung `httpx>=0.28.0`.

### Bước 2: Khắc phục R08 — Admin Stats Authorization
- `backend/app/routers/admin.py`:
  - Chuyển `current_user: models.User = Depends(get_current_user_required)` cho `@router.get("/stats")`.
  - Nếu `current_user.role == "student"`: ném `403 Forbidden`.
  - Nếu `current_user.role in ("teacher", "creator")`: bắt buộc chỉ xem thống kê của chính mình (`target_creator_id = current_user.id`), bỏ qua `creatorId` do client gửi lên.
  - Nếu `current_user.role == "admin"`: xem toàn hệ thống hoặc theo `creatorId` chỉ định.

### Bước 3: Khắc phục R03 — Game List & DTO Answer Leakage
- `backend/app/routers/games.py`:
  - Bổ sung `current_user: Optional[models.User] = Depends(get_current_user_optional)` vào `list_games`.
  - `includePending`: Chỉ cho phép khi `current_user and current_user.role == "admin"`. Người khác gửi `includePending` sẽ bị bỏ qua và chỉ lấy `is_published == True`.
  - `creatorId`: Nếu `creatorId` khác `current_user.id` (hoặc caller không phải admin), bắt buộc lọc `is_published == True`.
  - Làm sạch DTO: Trong `list_games`, loại bỏ trường `levels` (gán `None` hoặc lọc bỏ) để danh sách game ngoài Chợ Game không bao giờ làm lộ nội dung màn chơi hay đáp án.

### Bước 4: Khắc phục R04 — Scratch Project Private Export
- `backend/app/routers/projects.py`:
  - Trong `export_project_sb3`: Khi truyền `project_id`, áp dụng cùng điều kiện phân quyền như `get_project_detail`:
    `if not (proj.is_public or (current_user and current_user.id == proj.user_id) or (current_user and current_user.role in ("admin", "teacher"))): raise HTTPException(403, "Dự án này ở chế độ riêng tư của tác giả.")`

### Bước 5: Khắc phục R09 — Scratch Progress IDOR & Answer Leakage
- `backend/app/routers/scratch.py`:
  - Trong `get_scratch_courses`: Không tin `userId` từ query nếu caller không phải admin. Gán `target_user_id = current_user.id if current_user else None` (hoặc chỉ dùng `userId` khi `current_user.role == "admin"`).
  - Làm sạch `target_block_sequence`: Trong `get_scratch_courses` và `get_scratch_lesson_detail`, chỉ trả về `target_block_sequence` nếu `current_user and current_user.role in ("admin", "teacher")`. Học sinh và khách vãng lai nhận `target_block_sequence = None`.

### Bước 6: Khắc phục R06 — SB3 Import Size & Zip Bomb
- `backend/app/routers/projects.py`:
  - Đổi giới hạn `len(content) > 15 * 1024 * 1024` (15MB) đồng bộ với serializer, trả về `413 Payload Too Large`.
- `backend/app/sb3_serializer.py`:
  - Trước khi đọc `project.json`, kiểm tra `info.file_size <= 10 * 1024 * 1024` (10MB). Nếu vượt quá ném `ValueError` ("Kích thước project.json vượt quá giới hạn an toàn!").

### Bước 7: Khắc phục R02 & R10 — Wallet Intent, Trust Boundary & Bonus Alignment
- `backend/app/models.py`:
  - Tạo model `TopupIntent(id, user_id, amount, bonus_amount, status, created_at, completed_at)`.
- `backend/app/routers/wallet.py`:
  - `create_topup_intent`: Lưu bản ghi vào bảng `TopupIntent` với `status="PENDING"`. Tính toán `bonus_amount` chuẩn mực (50k -> +5 Sao, 100k -> +20 Sao, 200k -> +50 Sao).
  - `confirm_topup`: Tìm `TopupIntent` theo `body.tx_id`. Kiểm tra:
    - Intent tồn tại, `status == "PENDING"`.
    - User ID khớp với intent.
    - Cộng đúng số tiền và bonus từ Intent được lưu trữ trên server (không tin body client).
    - Cập nhật `status = "COMPLETED"`.
- `src/pages/WalletPage.tsx`:
  - Đồng bộ hiển thị số Sao IQ và bonus chính xác.

### Bước 8: Khắc phục R11 — Leaderboard Timeframe
- `backend/app/routers/misc.py`:
  - Trong `get_leaderboard`, khi `gameId` không truyền hoặc `gameId == "all"`:
    - Nếu `timeframe == "all_time"`: xếp hạng theo `User.xp.desc(), User.streak.desc(), User.id.asc()`.
    - Nếu `timeframe in ("daily", "weekly", "monthly")`: tính mốc thời gian (1 ngày, 7 ngày, 30 ngày) và nhóm `Attempt` theo `user_id`, tính tổng `score` trong khoảng thời gian đó, sắp xếp theo `total_score.desc(), user.streak.desc(), user.id.asc()`.

### Bước 9: Khắc phục R12 — Attempt Idempotency & Engine Grading
- `backend/app/game_evaluator.py`:
  - `memory`: Kiểm tra số lượng cặp thẻ đã mở, xác thực danh sách `matchedPairs` hợp lệ thay vì chỉ nhận `completed=True`.
  - `flashcard`: Yêu cầu danh sách `viewedCards` chứa đầy đủ các ID của thẻ bài học, hoặc cấp điểm hoàn thành bài học hợp lý.
- `backend/app/routers/attempts.py`:
  - Đảm bảo tính lũy đẳng: nếu cùng `clientAttemptId`, trả về kết quả cũ mà không cộng thêm điểm/tiến trình.
  - Sử dụng khóa bi quan trên Ví khi xét duyệt thưởng game completion để chống race condition.

### Bước 10: Khắc phục R13 & R05 — Alembic Migration & Database Integrity
- `backend/app/models.py`:
  - Thêm `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")` vào `Purchase`.
  - Thêm `TopupIntent` vào `models.py`.
- `backend/alembic/versions/0011_add_course_purchases_and_topup_intent.py`:
  - Viết migration tạo bảng `course_purchases`, `topup_intents`, và thêm unique constraint cho `purchases`.
- Kiểm thử chạy migration trên PostgreSQL thực tế.
