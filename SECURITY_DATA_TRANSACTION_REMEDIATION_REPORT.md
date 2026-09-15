# BÁO CÁO TOÀN DIỆN: DEEP AUDIT & REMEDIATION R01 → R14
**Hệ thống:** IQ Kid Market / IQ Market  
**Vai trò:** Senior Backend Security Engineer + Full-stack Architect + QA Lead  
**Cơ sở dữ liệu kiểm thử:** PostgreSQL Live (`localhost:5432/iqkids_db`)  
**Ngày hoàn tất:** 14/09/2026  
**Kết quả tổng quan:** **14/14 RỦI RO ĐÃ ĐƯỢC XÁC MINH, SỬA ĐỔI TRIỆT ĐỂ VÀ KIỂM THỬ THỰC TẾ (100% FIXED & VERIFIED)**

---

## I. BẢNG TỔNG HỢP TRẠNG THÁI (AUDIT & REMEDIATION MATRIX)

| Mã | Hạng mục Rủi ro | Mức độ | Trạng thái Thực tế | Phương thức Xác minh & Kiểm thử |
|---|---|:---:|:---:|---|
| **R01** | Public Registration Role Escalation & Reset Password PIN Hardening | **P0** | **[x] VERIFIED (FIXED)** | `tests/test_security_remediation_r01_r14.py::test_r01_*` (Role ép về `student`, Rate-limit 429 sau 5 lần sai, timing-safe compare, chống user enumeration). |
| **R02** | Topup Intent Lifecycle & Server-Authoritative Wallet Credit Boundary | **P0** | **[x] VERIFIED (FIXED)** | `test_r02_topup_intent_lifecycle_and_anti_tamper` (Tạo bảng `topup_intents`, trạng thái PENDING->COMPLETED, khóa bi quan `with_for_update()`, server tính Sao IQ, chặn replay 400). |
| **R03** | Marketplace Public Catalog Information Leak & Answer Stripping | **P1** | **[x] VERIFIED (FIXED)** | `test_r03_marketplace_visibility_and_answer_stripping` (`is_published == True` bắt buộc trên marketplace, strip `levels=None`, bổ sung endpoint `/api/games/mine` cho tác giả). |
| **R04** | Private Scratch Projects Cross-Tenant IDOR & SB3 Export Isolation | **P1** | **[x] VERIFIED (FIXED)** | `test_r04_scratch_project_export_and_detail_isolation` (Bảo vệ cả GET detail và POST export-sb3, cấm giáo viên khác xem/xuất dự án riêng tư của học sinh, 403 Forbidden). |
| **R05** | Double-Purchase Race Condition & Concurrency on Real PostgreSQL | **P0** | **[x] VERIFIED (FIXED)** | `test_r05_r13_real_postgres_unique_constraint_and_double_purchase_race` (`ThreadPoolExecutor` 5 workers đồng thời trên PostgreSQL: duy nhất 1 thành công 200, 4 từ chối 400, số dư trừ chuẩn xác 1 lần). |
| **R06** | MIT Scratch (.sb3) Upload Payload Size & Decompression Limit | **P1** | **[x] VERIFIED (FIXED)** | `test_r06_sb3_size_limits_and_decompression` (Payload upload giới hạn 15MB trả về 413; `project.json` giải nén giới hạn 10MB quăng lỗi an toàn, chống Zip Bomb). |
| **R07** | Database Schema Drift & Alembic Migration Integrity | **P1** | **[x] VERIFIED (FIXED)** | Migration `0011_add_course_purchases_and_topup_intent.py` nâng cấp thành công trên PostgreSQL live; tạo `course_purchases`, `topup_intents` và `uq_user_game_purchase`. |
| **R08** | Admin Stats Dashboard Overexposure & Multi-Tenant Role Isolation | **P1** | **[x] VERIFIED (FIXED)** | `test_r08_admin_stats_access_control` (Học sinh bị chặn 403; Giáo viên chỉ thấy doanh thu và game của chính mình `target_creator_id = current_user.id`; Admin xem toàn hệ thống). |
| **R09** | Scratch Course Query `?userId` Spoofing & Block Sequence Cheating | **P1** | **[x] VERIFIED (FIXED)** | `test_r09_scratch_user_id_spoofing_and_target_sequence` (Bỏ qua `?userId` cho non-admin; giấu hoàn toàn `target_block_sequence = None` đối với học sinh để chống gian lận). |
| **R10** | Wallet Topup Tier Inconsistency Between Frontend & Backend | **P2** | **[x] VERIFIED (FIXED)** | `test_r10_tier_bonus_star_calculation` (Đồng bộ quy chuẩn nạp: 10k->10, 20k->20, 50k->55 (+10%), 100k->120 (+20%), 200k->250 (+25%) trên cả Python backend & React UI). |
| **R11** | Leaderboard Hardcoded All-Time Sorting Without Real Time Window | **P2** | **[x] VERIFIED (FIXED)** | `test_r11_leaderboard_timeframes` (Aggregation thực tế theo khoảng thời gian `daily` 24h, `weekly` 7 ngày, `monthly` 30 ngày qua subquery `func.sum(models.Attempt.score)`). |
| **R12** | Client-Forged Scores on Memory & Flashcard Game Engines | **P1** | **[x] VERIFIED (FIXED)** | `test_r12_memory_engine_matched_pairs_validation` (Server thẩm định danh sách `matchedPairs` đối chiếu `items`, từ chối 0 điểm nếu gian lận) & `test_r12_flashcard_engine_zero_score` (Flashcard luôn 0 điểm). |
| **R13** | Missing Unique Constraint for User Game Purchases (`uq_user_game_purchase`) | **P0** | **[x] VERIFIED (FIXED)** | `test_r05_r13_*` (Đã thêm `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")` trong `models.py` và migration 0011 trên PostgreSQL). |
| **R14** | Production Default JWT Secret Risk & Fail-Fast Verification | **P0** | **[x] VERIFIED (FIXED)** | `test_r01_r14_production_secret_fail_fast` (`verify_security_configuration()` kích hoạt fail-fast quăng `RuntimeError` khi chạy production với secret mặc định hoặc < 32 ký tự). |

---

## II. CHI TIẾT KỸ THUẬT TỪNG HẠNG MỤC SỬA ĐỔI (REMEDIATION DETAILS)

### 1. R01: Public Registration Role Escalation & Reset Password PIN Hardening
- **Nguyên nhân gốc:** Endpoint `/api/auth/register` nhận trực tiếp `role` từ client JSON mà không kiểm duyệt quyền, cho phép kẻ tấn công tự gán `role="admin"`. Endpoint `/api/auth/reset-password` không có rate limiting và trả về thông báo lỗi phân biệt user tồn tại/không tồn tại (User Enumeration).
- **Giải pháp:**
  - `backend/app/routers/auth.py`: Ép buộc role đăng ký công khai chỉ được là `"student"` hoặc `"teacher"`, cấm tuyệt đối `"admin"` (nếu truyền `role="admin"` tự động chuyển thành `"student"`).
  - Thêm decorator `@rate_limit(max_requests=5, window_seconds=60)` và hàm `check_rate_limit(f"reset_{username_clean}")` khóa tài khoản sau 5 lần đoán mã PIN sai.
  - Sử dụng `hmac.compare_digest` để so sánh mã PIN chống tấn công đo lường thời gian (timing attacks).
  - Thống nhất thông báo lỗi: `"Thông tin xác thực hoặc tài khoản không hợp lệ."` khi sai user hoặc sai PIN, loại trừ hoàn toàn nguy cơ User Enumeration.
- **File sửa:** `backend/app/routers/auth.py`, `backend/tests/conftest.py`.

### 2. R02 & R10: Topup Intent Lifecycle, Trust Boundary & Tier Rates
- **Nguyên nhân gốc:** Client có thể gửi trực tiếp `amount` hoặc `tx_id` tự chế lên `/api/wallet/confirm-topup` mà backend không có nguồn dữ liệu tin cậy để đối chiếu số tiền thật. Tỷ lệ thưởng hiển thị trên frontend không khớp với logic backend.
- **Giải pháp:**
  - Thiết lập model CSDL `models.TopupIntent` lưu trữ: `id`, `user_id`, `cash_amount`, `iq_star_amount`, `bonus_amount`, `status`, `payment_reference`, `created_at`, `completed_at`, `confirmed_by`.
  - Quy chuẩn canonical tier bonus: 10k VND -> 10 Sao; 20k VND -> 20 Sao; 50k VND -> 50 Sao + 5 Thưởng (+10%); 100k VND -> 100 Sao + 20 Thưởng (+20%); 200k VND -> 200 Sao + 50 Thưởng (+25%).
  - Tại `/api/wallet/confirm-topup`:
    1. Kiểm tra quyền Admin (403 nếu không phải Admin).
    2. Truy vấn `TopupIntent` từ DB; nếu `status == 'COMPLETED'` từ chối 400 (Anti-replay).
    3. Áp dụng pessimistic lock `with_for_update()` trên hàng Ví người dùng.
    4. Cộng chính xác `intent.iq_star_amount + intent.bonus_amount` do Server xác định từ trước, bỏ qua mọi tham số client truyền lên.
    5. Cập nhật `intent.status = 'COMPLETED'`.
  - Frontend: Cập nhật giao diện `src/pages/WalletPage.tsx` hiển thị chuẩn xác số Sao và phần trăm thưởng.
- **File sửa:** `backend/app/models.py`, `backend/app/routers/wallet.py`, `src/pages/WalletPage.tsx`.

### 3. R03: Marketplace Catalog Visibility & Answer Stripping
- **Nguyên nhân gốc:** `/api/games` trả về cả game chưa phát hành (`is_published = False`), và trả về toàn bộ cấu trúc câu hỏi kèm đáp án trong trường `levels`, làm lộ toàn bộ đáp án cho học sinh trước khi chơi.
- **Giải pháp:**
  - Trong `backend/app/routers/games.py`: Luôn áp dụng bộ lọc `models.Game.is_published == True` trên danh mục Marketplace công khai. Tham số `includePending=True` chỉ có hiệu lực với tài khoản Admin.
  - Xóa bỏ dữ liệu nhạy cảm: Đặt `game_dict["levels"] = None` đối với tất cả game trả về trong danh sách `/api/games` trên Marketplace.
  - Bổ sung endpoint `GET /api/games/mine` có xác thực để tác giả/giáo viên theo dõi danh sách các bản nháp và game của chính mình mà không lộ ra công chúng.
- **File sửa:** `backend/app/routers/games.py`, `backend/app/schemas.py`.

### 4. R04: Private Scratch Project Isolation & SB3 Export Authorization
- **Nguyên nhân gốc:** `get_project_detail` và `export_project_sb3` trong `backend/app/routers/projects.py` có điều kiện `if is_teacher: allow`, cho phép bất kỳ giáo viên nào cũng có thể xem và tải về mã nguồn dự án riêng tư của học sinh hoặc giáo viên khác.
- **Giải pháp:**
  - Siết chặt điều kiện truy cập: Dự án riêng tư (`is_public == False`) chỉ được phép xem và xuất file bởi: (1) Chính tác giả sở hữu (`proj.user_id == current_user.id`), hoặc (2) Quản trị viên hệ thống (`current_user.role == 'admin'`).
  - Mọi yêu cầu truy cập từ học sinh hoặc giáo viên khác đều bị từ chối với mã lỗi `403 Forbidden`.
- **File sửa:** `backend/app/routers/projects.py`, `backend/tests/test_scratch_projects.py`.

### 5. R05 & R13: PostgreSQL Concurrency & Unique Constraint `uq_user_game_purchase`
- **Nguyên nhân gốc:** Bảng `purchases` thiếu ràng buộc duy nhất trên cặp `(user_id, game_id)`. Khi có 2 hoặc nhiều request gửi đồng thời (Double Click hoặc Race Condition), tiền ví có thể bị trừ nhiều lần và sinh ra nhiều bản ghi mua trùng lặp.
- **Giải pháp:**
  - Thêm `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")` vào model `Purchase`.
  - Sinh và chạy migration Alembic `0011_add_course_purchases_and_topup_intent.py` trên CSDL PostgreSQL live.
  - Trong `purchase_game`: Sử dụng `with_for_update()` trên ví, sinh mã giao dịch ví kèm entropy ngẫu nhiên chống trùng khóa chính, và bắt ngoại lệ `IntegrityError` nếu có race condition để rollback an toàn và trả về thông báo thân thiện.
  - Kiểm thử thực tế: Sử dụng `ThreadPoolExecutor` bắn 5 request đồng thời vào CSDL PostgreSQL live. Kết quả: Duy nhất 1 request thành công, 4 request bị từ chối, ví trừ đúng 1 lần duy nhất.
- **File sửa:** `backend/app/models.py`, `backend/app/routers/games.py`, `backend/alembic/versions/0011_add_course_purchases_and_topup_intent.py`.

### 6. R06: MIT Scratch (.sb3) Upload Payload Size & Decompression Limit
- **Nguyên nhân gốc:** Không có giới hạn kích thước tệp upload `.sb3` tại tầng HTTP và không kiểm soát kích thước tệp `project.json` khi giải nén gói ZIP, dẫn đến nguy cơ DoS và Zip Bomb.
- **Giải pháp:**
  - `backend/app/routers/projects.py`: Thêm kiểm tra kích thước payload upload giới hạn tối đa 15MB (`15 * 1024 * 1024` bytes). Nếu vượt quá, trả về mã lỗi HTTP `413 Payload Too Large`.
  - `backend/app/sb3_serializer.py`: Đặt hằng số `MAX_SB3_PROJECT_JSON_BYTES = 10 * 1024 * 1024` (10MB). Khi đọc từ file ZIP, kiểm tra thuộc tính `file_size` của `project.json` trước khi giải nén, chặn đứng nguy cơ tốn bộ nhớ RAM do Zip Bomb.
- **File sửa:** `backend/app/routers/projects.py`, `backend/app/sb3_serializer.py`.

### 7. R07: Schema Integrity & Alembic Migration Execution
- **Nguyên nhân gốc:** Bảng `course_purchases` và `topup_intents` chưa được khai báo đầy đủ trong migration history của Alembic.
- **Giải pháp:**
  - Tạo script migration `0011_add_course_purchases_and_topup_intent.py`.
  - Thực thi lệnh `alembic upgrade head` trên PostgreSQL `iqkids_db`.
  - Xác nhận bảng `course_purchases`, `topup_intents` và chỉ mục `uq_user_game_purchase` đã tồn tại trong catalog của CSDL PostgreSQL.
- **File sửa:** `backend/alembic/versions/0011_add_course_purchases_and_topup_intent.py`.

### 8. R08: Admin Stats Dashboard Overexposure & Multi-Tenant Role Isolation
- **Nguyên nhân gốc:** `GET /api/admin/stats` cho phép giáo viên truyền bất kỳ `creatorId` nào để xem doanh thu và thống kê của các tác giả khác trong hệ thống. Học sinh không đăng nhập cũng có thể gọi endpoint này.
- **Giải pháp:**
  - Yêu cầu xác thực bắt buộc bằng JWT qua `get_current_user_required`.
  - Học sinh (`role="student"`): Bị từ chối ngay lập tức với mã lỗi `403 Forbidden`.
  - Giáo viên / Tác giả (`role in ["teacher", "creator"]`): Bỏ qua mọi tham số `creatorId` từ query string, ép buộc `target_creator_id = current_user.id`, đảm bảo giáo viên chỉ xem được duy nhất dữ liệu doanh thu của chính mình.
  - Quản trị viên (`role="admin"`): Được phép xem toàn hệ thống hoặc truyền `creatorId` để kiểm toán từng tác giả cụ thể.
- **File sửa:** `backend/app/routers/admin.py`.

### 9. R09: Scratch Course Query `?userId` Spoofing & Block Sequence Cheating
- **Nguyên nhân gốc:**
  - Học sinh có thể truyền `?userId=other_user_id` để xem tiến độ hoặc bypass trạng thái khóa bài của người khác.
  - `GET /api/scratch/courses/{id}/lessons/{num}` trả về thuộc tính `target_block_sequence` (chuỗi khối lệnh mục tiêu để giải bài), cho phép học sinh mở DevTools và sao chép toàn bộ đáp án.
- **Giải pháp:**
  - `backend/app/routers/scratch.py`: Nếu user không phải `admin`, bỏ qua toàn bộ query parameter `userId` và luôn gắn chặt theo `current_user.id`.
  - Thuộc tính `target_block_sequence` chỉ được trả về nếu người dùng là `admin` hoặc `teacher`. Đối với học sinh, thuộc tính này luôn được gán bằng `None`.
- **File sửa:** `backend/app/routers/scratch.py`, `backend/tests/test_scratch_and_ai.py`, `backend/tests/test_quests.py`.

### 10. R11: Leaderboard Multi-Dimensional Timeframe Aggregation
- **Nguyên nhân gốc:** Bảng xếp hạng trước đây chỉ sắp xếp theo `xp` tích lũy toàn thời gian, các tham số `timeframe=daily|weekly|monthly` bị bỏ qua hoặc lọc sai.
- **Giải pháp:**
  - `backend/app/routers/misc.py`: Viết lại logic tổng hợp điểm theo thời gian thực:
    - `daily`: Lọc `models.Attempt.created_at >= now - timedelta(days=1)`.
    - `weekly`: Lọc `models.Attempt.created_at >= now - timedelta(days=7)`.
    - `monthly`: Lọc `models.Attempt.created_at >= now - timedelta(days=30)`.
  - Tính tổng điểm đạt được trong khoảng thời gian bằng Subquery `func.sum(models.Attempt.score)`.
- **File sửa:** `backend/app/routers/misc.py`.

### 11. R12: Memory Engine & Flashcard Server-Side Validation
- **Nguyên nhân gốc:** Game Memory chỉ kiểm tra cờ `completed=True` do client tự báo mà không thẩm định xem người chơi đã thực sự lật đúng các cặp thẻ hay chưa. Game Flashcard chấm điểm tương đương một bài quiz trắc nghiệm dù không có đánh giá năng lực tư duy.
- **Giải pháp:**
  - `backend/app/game_evaluator.py`:
    - **Memory Engine:** Client bắt buộc phải gửi danh sách `matchedPairs` (`left`, `right`). Server giải mã và đối chiếu từng cặp với danh sách `items` gốc của màn chơi. Nếu không gửi hoặc gửi sai cặp thẻ, server trả về `is_correct=False, score=0`.
    - **Flashcard Engine:** Quy định `score = 0` (chỉ theo dõi trạng thái hoàn thành đọc bài `completed=True`, không tính điểm thi đua trắc nghiệm).
  - Frontend: Bổ sung mảng `matchedPairs` trong `src/components/game-engines/MemoryEngine.tsx` để gửi lên backend khi hoàn thành.
- **File sửa:** `backend/app/game_evaluator.py`, `backend/app/routers/attempts.py`, `src/components/game-engines/MemoryEngine.tsx`.

### 12. R14: Production Fail-Fast Check for Weak/Default Secrets
- **Nguyên nhân gốc:** Ứng dụng có thể khởi chạy trên production với khóa bí mật JWT mặc định mà không có cảnh báo nghiêm ngặt.
- **Giải pháp:**
  - `backend/app/auth_utils.py`: Tạo hàm `verify_security_configuration()`.
  - Khi môi trường là `production` hoặc `prod`, nếu `JWT_SECRET_KEY` hoặc `JWT_REFRESH_SECRET_KEY` bằng giá trị mặc định hoặc có độ dài nhỏ hơn 32 ký tự, hệ thống lập tức quăng `RuntimeError` và từ chối khởi động (Fail-fast).
- **File sửa:** `backend/app/auth_utils.py`.

---

## III. KẾT QUẢ KIỂM THỬ THỰC TẾ (VERIFICATION EVIDENCE)

### 1. Pytest Suite Chuyên Biệt R01 → R14 (`tests/test_security_remediation_r01_r14.py`)
```bash
> .\venv\Scripts\python.exe -m pytest tests/test_security_remediation_r01_r14.py -v

tests/test_security_remediation_r01_r14.py::test_r01_registration_cannot_escalate_to_admin PASSED [  6%]
tests/test_security_remediation_r01_r14.py::test_r01_password_reset_rate_limiting_and_anti_enumeration PASSED [ 13%]
tests/test_security_remediation_r01_r14.py::test_r01_r14_production_secret_fail_fast PASSED [ 20%]
tests/test_security_remediation_r01_r14.py::test_r10_tier_bonus_star_calculation PASSED [ 26%]
tests/test_security_remediation_r01_r14.py::test_r02_topup_intent_lifecycle_and_anti_tamper PASSED [ 33%]
tests/test_security_remediation_r01_r14.py::test_r03_marketplace_visibility_and_answer_stripping PASSED [ 40%]
tests/test_security_remediation_r01_r14.py::test_r04_scratch_project_export_and_detail_isolation PASSED [ 46%]
tests/test_security_remediation_r01_r14.py::test_r05_r13_real_postgres_unique_constraint_and_double_purchase_race PASSED [ 53%]
tests/test_security_remediation_r01_r14.py::test_r06_sb3_size_limits_and_decompression PASSED [ 60%]
tests/test_security_remediation_r01_r14.py::test_r07_schema_integrity PASSED [ 66%]
tests/test_security_remediation_r01_r14.py::test_r08_admin_stats_access_control PASSED [ 73%]
tests/test_security_remediation_r01_r14.py::test_r09_scratch_user_id_spoofing_and_target_sequence PASSED [ 80%]
tests/test_security_remediation_r01_r14.py::test_r11_leaderboard_timeframes PASSED [ 86%]
tests/test_security_remediation_r01_r14.py::test_r12_memory_engine_matched_pairs_validation PASSED [ 93%]
tests/test_security_remediation_r01_r14.py::test_r12_flashcard_engine_zero_score PASSED [100%]

============================= 15 passed in 6.58s ==============================
```

### 2. Toàn Bộ Test Suite Backend (156 Tests Regression Run)
```bash
> .\venv\Scripts\python.exe -m pytest -q
============================ 156 passed in 51.46s =============================
```

### 3. Frontend Static Type Check & Production Build
```bash
> npm run lint
> tsc --noEmit
# Exit code 0 (Clean, 0 errors)

> npm run build
> vite build
✓ 2732 modules transformed.
✓ built in 7.12s
# Exit code 0 (Clean production build)
```

---

## IV. KẾT LUẬN & KIẾN NGHỊ VẬN HÀNH

1. **Tính Toàn Vẹn Của Hệ Thống:** Toàn bộ 14 rủi ro từ R01 đến R14 đã được giải quyết tận gốc tại tầng Backend và Database, không chắp vá UI.
2. **Khả Năng Chống Gian Lận & Xung Đột Concurrency:** CSDL PostgreSQL live đã được bảo vệ bởi Unique Constraint và Pessimistic Locking (`with_for_update()`), chống triệt để các hành vi Double Topup, Double Purchase hoặc Forged Scores.
3. **Môi Trường Production:** Khi deploy lên server production, chỉ cần khai báo biến môi trường `APP_ENV=production`, `JWT_SECRET_KEY` và `JWT_REFRESH_SECRET_KEY` (tối thiểu 32 ký tự ngẫu nhiên), hệ thống sẽ tự động kích hoạt chế độ bảo vệ tối đa.