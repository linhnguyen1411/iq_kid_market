# KẾ HOẠCH BẢO MẬT, TOÀN VẸN DỮ LIỆU & GIAO DỊCH R01 → R14 (REVISED PLAN)

**Dự án:** IQ Kid Market / IQ Market  
**Phiên bản kế hoạch:** 2.0 (Post-Review Gate)  
**Vai trò:** Senior Backend Security Engineer + Full-stack Architect + QA Lead  
**Nguyên tắc:** KHÔNG sửa source code, KHÔNG chạy migration, KHÔNG thay đổi CSDL trong bước này.

---

## 1. ĐIỀU CHỈNH 6 ĐIỂM CỐT LÕI THEO REVIEW GATE

### 1.1. R02 — Topup Intent & Payment Trust Boundary
- **Nguyên tắc:** `TopupIntent` **không** phải là bằng chứng thanh toán. Nó là ranh giới ủy thác (Trust Boundary) lưu trữ trạng thái có thể kiểm chứng trên server.
- **Chuỗi quy trình thanh toán an toàn:**
  $$\text{Client Request} \xrightarrow{1} \text{TopupIntent} \xrightarrow{2} \text{Payment Ref / TX ID} \xrightarrow{3} \text{Trusted Confirmation} \xrightarrow{4} \text{Atomic Wallet Credit}$$
- **Cấu trúc thực thể `TopupIntent`:**
  - `id`: String (Primary Key, ví dụ `topup_int_...`)
  - `user_id`: String (Foreign Key `users.id`)
  - `cash_amount`: Integer (VND thực tế, ví dụ `50000`)
  - `iq_star_amount`: Integer (Số Sao IQ cơ sở, ví dụ `50`)
  - `bonus_amount`: Integer (Số Sao IQ thưởng thêm, ví dụ `5`)
  - `status`: String (`PENDING` | `COMPLETED` | `EXPIRED` | `CANCELLED`)
  - `payment_reference`: String (Mã đối soát chuyển khoản `IQKID <username> <ref>`)
  - `created_at`: DateTime (UTC)
  - `completed_at`: DateTime (UTC, nullable)
  - `confirmed_by`: String (ID của Admin hoặc định danh Webhook Provider)
- **Quy tắc bảo vệ:**
  - Client **tuyệt đối không** được gửi/quyết định `amount`, `bonus_amount`, `iq_star_amount`, `user_id`, hoặc `status` trong lời gọi xác nhận.
  - Server lấy toàn bộ thông số cộng ví từ bản ghi `TopupIntent` đã lưu trữ trước đó.
  - Phân tách rõ ràng:
    - **DEMO TOPUP** (`POST /api/wallet/demo-topup`): Chỉ cho phép trên môi trường non-production (`ENV != "production"`), có nhãn cảnh báo rõ ràng.
    - **PRODUCTION-SAFE TOPUP** (`create-topup-intent` -> `confirm-topup`): Bắt buộc xác thực Admin hoặc chữ ký Webhook hợp lệ, đối soát khớp 100% với `TopupIntent`.

### 1.2. R05 — Ràng buộc Unique Purchase & Xử lý Transaction Concurrency
- **Ràng buộc:** `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")` trên bảng `purchases`.
- **Kiểm tra dữ liệu hiện tại:** Đã chạy truy vấn kiểm tra trên PostgreSQL `iqkids_db`: **0 duplicate purchases** (dữ liệu sạch 100%, an toàn áp dụng constraint).
- **Quy trình mua hàng chống Race Condition:**
  - Không dựa vào `SELECT exists -> INSERT`.
  - Khóa bi quan hàng ví người mua bằng `.with_for_update()` trong cùng transaction session.
  - Xử lý bắt ngoại lệ `IntegrityError` từ CSDL PostgreSQL nếu có 2 luồng đồng thời cố gắng insert `Purchase(user_id, game_id)`, rollback toàn bộ giao dịch ví và trả về `400 Bad Request ("Bạn đã mua và sở hữu trò chơi này trước đó!")`.
  - Thay thế chuỗi ID `tx_buy_{now_ts}` bằng `generate_unique_tx_id("TX_BUY")` (UUIDv4 entropy cao) chống đụng độ khóa chính.

### 1.3. R12 — Thẩm định Chấm điểm Memory & Flashcard
- **Nguyên tắc:** Tiến trình client (Client Progress State) **không** phải là bằng chứng đánh giá năng lực học tập (Proof of Assessment).
- **MEMORY ENGINE:**
  - Client nộp bài phải gửi danh sách các cặp thẻ đã ghép `matchedPairs: [{"left": str, "right": str}]`.
  - Server thẩm định canonical:
    - Mọi ID/nội dung thẻ phải tồn tại trong tập `question_data["items"]`.
    - Mỗi thẻ chỉ xuất hiện đúng 1 lần trong danh sách ghép.
    - Mối quan hệ ghép nối phải khớp 100% với cấu trúc cặp chuẩn.
    - Không trùng lặp, không có ID lạ.
    - Từ chối chấm điểm tối đa nếu client chỉ gửi cờ `completed=True`.
- **FLASHCARD ENGINE:**
  - Flashcard là công cụ đọc/ôn tập kiến thức, bản chất **không có bài tập đánh giá đúng/sai**.
  - Client gửi `cardsViewed` không thể coi là "trả lời đúng".
  - Chốt ngữ nghĩa thưởng: `score = 0`, `is_correct = True` (ghi nhận hoàn thành xem thẻ), thưởng hoàn thành cố định theo cơ chế bài học hoặc không tính điểm đúng/sai thi đua. Không biến sự kiện bấm "Tiếp theo" thành đáp án đúng 25 điểm.

### 1.4. R03 — Phân tách Semantics Visibility Game & Xóa Answer Leakage
- **Tách bạch 3 ngữ cảnh truy vấn Game:**
  1. **PUBLIC MARKETPLACE (`GET /api/games`):**
     - Bắt buộc luôn lọc `is_published == True`.
     - Tham số `includePending=true` chỉ có hiệu lực nếu caller là `admin`. Mọi user khác gửi cờ này sẽ bị lờ đi.
     - Tham số `creatorId`: Chỉ lọc theo creatorId VÀ vẫn bắt buộc `is_published == True`.
  2. **CREATOR MY GAMES (`GET /api/games/mine`):**
     - Endpoint chuyên biệt dành cho Tác giả / Giáo viên (`current_user.id`).
     - Trả về toàn bộ game của chính tác giả đó (bao gồm nháp `draft`, chờ duyệt `pending_review`, đã duyệt `published`).
     - Tác giả A không bao giờ thấy game nháp của Tác giả B.
  3. **ADMIN ALL GAMES (`GET /api/admin/games`):**
     - Dành riêng cho Quản Trị Viên kiểm duyệt.
- **Xóa bỏ triệt để Answer Leakage ở List DTO:**
  - Trong `GameOut`: Gán `levels = None` khi trả về danh sách `list_games` trên Chợ Game.
  - Khách vãng lai và học sinh không thể soi Network Tab để lấy đáp án của toàn bộ trò chơi.
  - Chỉ endpoint chi tiết `GET /api/games/{id}` mới trả về `levels`, và bắt buộc chạy qua `sanitize_game_levels_for_learner` nếu không phải tác giả/admin.

### 1.5. R04 — Scratch Private Project: Thắt chặt quyền Teacher
- **Chính sách phân quyền mặc định:**
  - **Owner (Chủ dự án):** VIEW / EDIT / EXPORT / DELETE.
  - **Admin:** VIEW / EXPORT (phục vụ giám sát an toàn nội dung).
  - **Other Teachers / Creators:** **DENIED (403 Forbidden)** (Không mặc định cho phép giáo viên khác tải dự án riêng tư của học sinh khi chưa có cơ chế Classroom/Lớp học).
  - **Student / Anonymous:** Chỉ xem và xuất các dự án đã được đánh dấu công khai (`is_public == True`).
- Áp dụng kiểm tra phân quyền này đồng nhất cho cả `GET /api/projects/{id}` và `POST /api/projects/export-sb3?project_id=...`.

### 1.6. R01 — Password Reset & JWT Fail-Fast
- **Mã PIN khôi phục mật khẩu:**
  - Loại bỏ hoàn toàn chuỗi mặc định `"1234"` trên Production.
  - Khi `ENV == "production"` hoặc `ENVIRONMENT == "production"`:
    - Yêu cầu cấu hình bắt buộc `PARENT_RESET_PIN` có độ dài >= 6 ký tự hoặc vô hiệu hóa endpoint reset bằng PIN tĩnh, chuyển sang flow token an toàn.
    - Áp dụng Rate Limiting chặt chẽ: `check_rate_limit(body.username)`.
    - Thông báo lỗi đồng nhất: `"Thông tin xác thực hoặc tài khoản không hợp lệ."` (Loại bỏ mã lỗi 404 gây lộ danh tính người dùng — User Enumeration).
- **JWT Secret Fail-Fast:**
  - Tại `auth_utils.py`: Khi khởi động, nếu `ENV in ("production", "prod")` mà `SECRET_KEY` bằng `iqkids_super_secret_jwt_key_...`, ném `RuntimeError("FATAL: Production environment cannot use default JWT_SECRET_KEY!")` làm sập tiến trình ngay lập tức (Fail-Fast).

---

## 2. AUTHORIZATION MATRIX (MA TRẬN PHÂN QUYỀN TRUY CẬP)

| Tài nguyên / Hành động | Khách vãng lai (Anonymous) | Học sinh (Student) | Giáo viên / Creator (Khác) | Chủ sở hữu (Owner) | Quản Trị Viên (Admin) |
|---|---|---|---|---|---|
| **Xem Game Published** | ✅ Cho phép (Chợ Game) | ✅ Cho phép (Chợ Game) | ✅ Cho phép (Chợ Game) | ✅ Cho phép | ✅ Cho phép |
| **Xem Game Draft / Pending** | ❌ 403 / Bị lọc ẩn | ❌ 403 / Bị lọc ẩn | ❌ 403 / Bị lọc ẩn | ✅ Cho phép (`/games/mine`) | ✅ Cho phép (`includePending`) |
| **Sửa / Xóa Game** | ❌ 401 Unauthorized | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Cho phép (nếu chưa khóa) | ✅ Cho phép |
| **Dự án Scratch Public** | ✅ Xem / Xuất SB3 | ✅ Xem / Xuất SB3 | ✅ Xem / Xuất SB3 | ✅ Toàn quyền | ✅ Toàn quyền |
| **Dự án Scratch Private** | ❌ 403 Forbidden | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Xem / Sửa / Xuất SB3 | ✅ Xem / Xuất (Audit) |
| **Chi tiết Bài học Scratch** | ✅ Xem đề (đã che đáp án) | ✅ Xem đề (đã che đáp án) | ✅ Xem đề | ✅ Xem đề | ✅ Xem đề + Chuỗi đáp án mẫu |
| **Xem Thống kê Quản trị (Stats)** | ❌ 401 Unauthorized | ❌ 403 Forbidden | ⚠️ Chỉ xem thống kê của mình | ⚠️ Chỉ xem thống kê của mình | ✅ Xem toàn bộ hệ thống |
| **Tạo Topup Intent** | ❌ 401 Unauthorized | ✅ Cho chính mình | ✅ Cho chính mình | ✅ Cho chính mình | ✅ Cho bất kỳ ai |
| **Xác nhận nạp tiền (Confirm)** | ❌ 401 Unauthorized | ❌ 403 Forbidden | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Cho phép (khớp Intent) |
| **Mua Game / Khóa học** | ❌ 401 Unauthorized | ✅ Bằng ví của mình | ✅ Bằng ví của mình | ⚠️ Đã sở hữu miễn phí | ✅ Cho phép |
| **Nộp bài màn chơi (Attempt)** | ❌ 401 Unauthorized | ✅ Cho chính mình | ✅ Cho chính mình | ✅ Mở toàn bộ 20 màn | ✅ Chế độ Admin preview |
| **Xem Tiến độ học Scratch** | ❌ 401 Unauthorized | ✅ Chỉ xem của mình | ❌ 403 Forbidden | ✅ Xem của mình | ✅ Cho phép xem học sinh |

---

## 3. DATA EXPOSURE MATRIX (MA TRẬN KIỂM SOÁT LỘ DỮ LIỆU)

| API Endpoint | Anonymous | Student | Creator (Khác) | Admin / Owner | Trường nhạy cảm bắt buộc loại bỏ |
|---|---|---|---|---|---|
| `GET /api/games` (Danh sách) | DTO tóm tắt | DTO tóm tắt | DTO tóm tắt | DTO đầy đủ | `levels`, `answer`, `pairs`, `correct_order`, `target_sequence` |
| `GET /api/games/{id}` (Chi tiết) | DTO Learner | DTO Learner | DTO Learner | DTO Editor (Owner/Admin) | `answer`, `solution`, `pairs` (băm thành `match_hashes`), `explanation` |
| `GET /api/scratch/courses` | Lộ trình bài | Lộ trình bài | Lộ trình bài | Toàn bộ lộ trình | `target_block_sequence`, tiến độ học của user khác |
| `GET /api/scratch/lessons/{id}` | Nội dung bài | Nội dung bài | Nội dung bài | Lời giải thuật toán | `target_block_sequence` (chỉ trả về cho Admin/Teacher) |
| `GET /api/admin/stats` | ❌ Bị chặn 401 | ❌ Bị chặn 403 | Thống kê cá nhân | Toàn bộ hệ thống | `usersList` (danh sách học sinh), tổng doanh thu sàn |
| `GET /api/scores/leaderboard` | Top điểm công khai | Top điểm công khai | Top điểm công khai | Top điểm công khai | Email, số dư ví, thông tin định danh cá nhân |
| `POST /api/projects/export-sb3` | ❌ Bị chặn nếu private | ❌ Bị chặn nếu private | ❌ Bị chặn nếu private | Tải file `.sb3` | Toàn bộ mã nguồn dự án riêng tư của học sinh khác |

---

## 4. ĐÁNH GIÁ RỦI RO & AN TOÀN MIGRATION CSDL

### 4.1. Bảng `purchases` Unique Constraint
- **Thực trạng CSDL PostgreSQL `iqkids_db`:**
  - Đã chạy kiểm tra nhóm `GROUP BY user_id, game_id HAVING COUNT(*) > 1`.
  - Kết quả: **0 bản ghi trùng lặp**.
  - **Mức độ rủi ro:** THẤP (Không gây xung đột dữ liệu cũ).
  - **Chiến lược:** Tạo file migration Alembic `0011` bổ sung `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")`.

### 4.2. Bảng `topup_intents` (Additive)
- **Thực trạng:** Bảng hoàn toàn mới, không tác động đến bảng `wallets` hay `wallet_transactions` hiện hành.
- **Mức độ rủi ro:** KHÔNG CÓ (Non-breaking additive change).
- **Chiến lược:** Tạo bảng trong migration `0011` có đầy đủ index trên `(user_id, status)` và `payment_reference`.

### 4.3. Bảng `course_purchases` (Alembic Baseline)
- **Thực trạng:** Model đã có trong `models.py` nhưng chưa có trong migration Alembic.
- **Chiến lược:** Định nghĩa câu lệnh `op.create_table('course_purchases', ...)` trong migration `0011` với mệnh đề `if_not_exists=True` (hoặc kiểm tra tồn tại bảng) để vừa tương thích với DB hiện tại, vừa đảm bảo môi trường PostgreSQL mới tinh chạy từ zero sinh ra 100% đầy đủ bảng.

---

## 5. CHIẾN LƯỢC KIỂM THỬ TẬP TRUNG (TEST STRATEGY)

### 5.1. Kiểm thử Concurrency trên PostgreSQL thực tế (Port 5432)
- Viết kịch bản kiểm thử đa luồng bằng `concurrent.futures.ThreadPoolExecutor` kết nối trực tiếp đến PostgreSQL `iqkids_db`:
  - **Case 1 (Race Condition Mua Game):** 10 worker đồng thời mua cùng 1 game với cùng tài khoản học sinh có số dư đủ cho 1 lần mua.
    - *Kỳ vọng:* Đúng 1 request thành công (200), 9 request còn lại nhận 400, số dư ví trừ đúng giá 1 game, đúng 1 bản ghi `Purchase` và 1 bản ghi `WalletTransaction`.
  - **Case 2 (Race Condition Thưởng Hoàn Thành Game):** 10 worker đồng thời nộp màn 20 để trigger `first_full_clear`.
    - *Kỳ vọng:* Đúng 1 lần thưởng XP và Sao IQ được cộng vào ví; 9 lần còn lại nhận cờ `alreadyRewarded=True`.
  - **Case 3 (Rollback khi Transaction lỗi):** Giả lập lỗi giữa chừng sau khi trừ ví nhưng trước khi lưu purchase.
    - *Kỳ vọng:* Số dư ví được khôi phục nguyên vẹn (ACID Rollback).

### 5.2. Bộ Kiểm thử Hồi quy Toàn diện (Pytest Suite)
- Tạo file kiểm thử mới: `backend/tests/test_security_remediation_r01_r14.py` bao gồm ít nhất 25 test cases:
  - `test_r01_register_cannot_escalate_admin`
  - `test_r01_password_reset_rate_limit_and_no_enumeration`
  - `test_r01_jwt_production_fail_fast`
  - `test_r02_topup_intent_persisted_and_server_authoritative`
  - `test_r02_confirm_topup_replay_rejected`
  - `test_r03_list_games_does_not_leak_answers`
  - `test_r03_include_pending_rejected_for_non_admin`
  - `test_r03_creator_cannot_view_other_drafts`
  - `test_r04_private_scratch_export_denied`
  - `test_r05_concurrent_purchases_on_postgres`
  - `test_r06_sb3_size_limit_15mb_enforced_413`
  - `test_r06_sb3_zip_bomb_project_json_limit`
  - `test_r07_alembic_head_matches_schema`
  - `test_r08_admin_stats_forbidden_for_students_and_anonymous`
  - `test_r09_scratch_courses_cannot_spoof_userid`
  - `test_r09_scratch_lesson_target_block_sequence_stripped`
  - `test_r10_wallet_bonus_calculated_correctly`
  - `test_r11_leaderboard_timeframe_daily_weekly_alltime`
  - `test_r12_memory_engine_validates_pairs`
  - `test_r12_flashcard_engine_server_authoritative`
  - `test_r14_admin_fixture_does_not_use_public_register`

---

## 6. DANH SÁCH FILE DỰ KIẾN SỬA ĐỔI KHI IMPLEMENTATION

### Backend:
1. `backend/app/routers/auth.py` (R01.A, R01.B)
2. `backend/app/auth_utils.py` (R01.C)
3. `backend/app/routers/wallet.py` (R02, R10)
4. `backend/app/routers/games.py` (R03, R05)
5. `backend/app/routers/projects.py` (R04, R06.A)
6. `backend/app/sb3_serializer.py` (R06.B)
7. `backend/app/routers/admin.py` (R08)
8. `backend/app/routers/scratch.py` (R09)
9. `backend/app/routers/misc.py` (R11)
10. `backend/app/game_evaluator.py` (R12)
11. `backend/app/routers/attempts.py` (R05, R12)
12. `backend/app/models.py` (R02, R05)
13. `backend/app/schemas.py` (R02, R03)
14. `backend/alembic/versions/0011_add_course_purchases_and_topup_intent.py` (NEW - R07, R13, R05)
15. `backend/tests/conftest.py` (R14.A)
16. `backend/requirements.txt` (R14.B)
17. `backend/tests/test_security_remediation_r01_r14.py` (NEW - Test Suite R01-R14)

### Frontend:
1. `src/pages/WalletPage.tsx` (R10: Cập nhật đồng bộ tỷ lệ thưởng và nạp intent)
2. `src/pages/admin-cms/AdminLevelBuilderTab.tsx` (Sửa 3 lỗi typechecking TypeScript tồn đọng)
3. `src/pages/admin-cms/AdminScratchTab.tsx` (Sửa 1 lỗi typechecking TypeScript tồn đọng)

---

## 7. TIÊU CHÍ NGHIỆM THU (ACCEPTANCE CRITERIA STATUS)

- [ ] PLANNED — R01 public registration cannot self-promote admin
- [ ] PLANNED — R01 production JWT does not silently use insecure default secret
- [ ] PLANNED — R01 password reset policy explicitly defined and rate-limited
- [ ] PLANNED — R02 arbitrary topup cannot credit wallet
- [ ] PLANNED — R02 confirm-topup cannot be replayed
- [ ] PLANNED — R02 topup amount/user are server-bound from intent
- [ ] PLANNED — R03 list/detail authorization consistent
- [ ] PLANNED — R03 pending/private games protected
- [ ] PLANNED — R03 creatorId cannot bypass authorization
- [ ] PLANNED — R03 learner DTO does not leak authoritative answers
- [ ] PLANNED — R04 private Scratch project protected consistently (teachers denied without policy)
- [ ] PLANNED — R05 concurrency verified on PostgreSQL
- [ ] PLANNED — R05 duplicate rewards impossible
- [ ] PLANNED — R05 rollback verified
- [ ] PLANNED — R06 SB3 compressed/uncompressed limits enforced
- [ ] PLANNED — R06 zip bomb/path traversal protections verified
- [ ] PLANNED — R07 PostgreSQL migration path verified
- [ ] PLANNED — R07 create_all does not silently hide migration defects
- [ ] PLANNED — R08 admin stats admin-only
- [ ] PLANNED — R09 Scratch userId cannot be spoofed
- [ ] PLANNED — R09 protected lesson/progress authorization correct
- [ ] PLANNED — R10 wallet balance server-authoritative and bonus aligned
- [ ] PLANNED — R11 leaderboard timeframe actually changes query result
- [ ] PLANNED — R12 retry does not duplicate reward
- [ ] PLANNED — R12 client cannot declare completion for reward
- [ ] PLANNED — R12 memory/flashcard grading is server-authoritative
- [ ] PLANNED — R13 CoursePurchase schema exists after clean Alembic migration
- [ ] PLANNED — R14 fixtures reflect production security policy
- [ ] PLANNED — R14 test dependencies explicitly declared
- [ ] PLANNED — Phase 0 security regressions still pass
- [ ] PLANNED — 10 Base Game Engines still pass grading tests
- [ ] PLANNED — existing games remain playable
- [ ] PLANNED — no unrelated architecture was changed.
