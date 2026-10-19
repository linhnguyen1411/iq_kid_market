# IQ KID MARKET — PHASE T13.5 VERIFICATION REPORT
## IDEMPOTENCY KEY FRAMEWORK FOR FINANCIAL MUTATIONS

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Phase:** T13.5 Client Idempotency-Key Framework  
**Trạng thái:** Hoàn thành & Nghiệm thu (100% Pass)

---

### 1. Mục tiêu kiến trúc Phase T13.5
Trong các hệ thống thanh toán và thương mại điện tử, các sự cố mạng chập chờn (network timeouts, mobile disconnects, user double-click, webhook retry storm) có thể dẫn tới việc gửi trùng lặp yêu cầu đột biến tài chính (financial mutation).

Giai đoạn T13.5 thiết lập khung xử lý Idempotency chuẩn công nghiệp (tương tự chuẩn IETF draft-ietf-httpapi-idempotency-key-header và mô hình Stripe/Square):
1. **Header chuẩn:** Hỗ trợ `Idempotency-Key` (tùy chọn, backwards-compatible 100% với các client cũ không gửi header).
2. **Khóa chống trùng cấp cơ sở dữ liệu:** Bảng `idempotency_keys` lưu cặp `(user_id, key)` với ràng buộc `UniqueConstraint("user_id", "key")` trên PostgreSQL.
3. **Payload fingerprinting:** Tính hash SHA-256 của `endpoint + canonical_json(request_payload)`. Nếu cùng `Idempotency-Key` nhưng gửi payload khác, server trả lỗi `422 Unprocessable Entity` ("Idempotency key reused with different request payload").
4. **Replay Response nguyên vẹn:** Khi nhận lại cùng `(user_id, key, payload_hash)` đã thực thi thành công, endpoint lập tức trả về `cached["body"]` mà không thực hiện trừ/cộng tiền ví hay tạo purchase/intent lần thứ hai.
5. **In-flight concurrent lock:** Nếu một request đang trong trạng thái xử lý (`response_code is None`), các request song song cùng key sẽ nhận `409 Conflict` ("Request with this idempotency key is currently in-progress").
6. **Clean Rollback on Failure:** Nếu mutation thất bại nghiệp vụ (ví dụ: số dư ví không đủ, hoặc vi phạm quyền), phiên DB rollback ngay lập tức để không lưu bản ghi rác `in-flight`, cho phép client sau khi nạp tiền có thể retry lại an toàn với cùng key.

---

### 2. Các thành phần đã triển khai

#### 2.1. Cơ sở dữ liệu (Migration 0014)
- **File:** `backend/alembic/versions/0014_add_idempotency_keys_table.py`
- **Bảng:** `idempotency_keys`
  - `id`: VARCHAR(150), PK (`"{user_id}:{key}"`)
  - `user_id`: VARCHAR(50), FK -> `users.id` (ON DELETE CASCADE), INDEX
  - `key`: VARCHAR(100), NOT NULL
  - `endpoint`: VARCHAR(100), NOT NULL
  - `request_hash`: VARCHAR(64), NOT NULL
  - `response_code`: INTEGER, NULL (NULL = in-flight)
  - `response_body`: JSONB/JSON, NOT NULL, DEFAULT `{}`
  - `created_at`: TIMESTAMP, NOT NULL
  - `expires_at`: TIMESTAMP, NOT NULL (TTL mặc định 24h)
  - **Constraints & Indexes:**
    - `uq_user_idempotency_key` UNIQUE (`user_id`, `key`)
    - `ix_idempotency_keys_expires_at` INDEX (`expires_at`)
- Đã chạy `alembic upgrade head` áp dụng thành công lên cơ sở dữ liệu PostgreSQL.

#### 2.2. Dịch vụ lõi Idempotency
- **File:** `backend/app/idempotency_service.py`
- Các hàm tiện ích chuẩn:
  - `compute_request_hash(endpoint, payload)`: Chuẩn hóa payload sang canonical JSON và băm SHA-256.
  - `check_and_acquire_idempotency(db, user_id, key, endpoint, payload)`:
    - Nếu không truyền key -> pass-through an toàn (`None, None`).
    - Tìm kiếm key trong DB: Nếu đã có response hoàn tất -> trả về `(existing, cached)`.
    - Nếu request hash không khớp -> quăng lỗi HTTP 422.
    - Nếu đang in-flight -> quăng lỗi HTTP 409.
    - Nếu là key mới -> tạo bản ghi `IdempotencyKey(response_code=None)` và `db.flush()`.
  - `attach_idempotency_response(idem_rec, status_code, body)`: Lưu `status_code` và `body` vào bản ghi trước khi `db.commit()`.

#### 2.3. Các Endpoint tài chính được bảo vệ
1. **Mua Game:** `POST /api/games/purchase` (`backend/app/routers/games.py`)
   - Bảo vệ toàn bộ chu trình kiểm tra số dư, snapshot `Purchase`, phân chia doanh thu `creator_amount` / `platform_amount`.
2. **Tạo Yêu Cầu Nạp Tiền:** `POST /api/wallet/create-topup-intent` (`backend/app/routers/wallet.py`)
   - Ngăn tạo lặp nhiều mã VietQR / TopupIntent trùng lặp khi người dùng bấm liên tục.
3. **Xác Nhận Nạp Tiền:** `POST /api/wallet/confirm-topup` (`backend/app/routers/wallet.py`)
   - Ngăn chặn lặp xử lý webhook hoặc thao tác duyệt của Admin, bảo đảm không cộng thừa số dư vào ví.

---

### 3. Kết quả kiểm thử & Nghiệm thu (Verification)

#### 3.1. Idempotency Test Suite (`test_t13_5_idempotency.py`)
- `test_1_unkeyed_purchase_succeeds_without_idempotency_record`: **PASS**
- `test_2_keyed_purchase_records_idempotency_entry`: **PASS**
- `test_3_identical_retry_replays_cached_response_without_second_debit`: **PASS**
- `test_4_payload_mismatch_with_same_key_returns_422`: **PASS**
- `test_5_topup_intent_idempotency_replay`: **PASS**
- `test_6_confirm_topup_idempotency_replay`: **PASS**
- `test_7_cross_user_same_key_isolation`: **PASS**
- `test_8_failed_purchase_does_not_poison_key_for_retry`: **PASS**

#### 3.2. Regression Tests Toàn Diện
- **Financial & Core Tests:** 52/52 PASSED
- **Security Remediation Suite (`test_security_remediation_r01_r14.py`):** 15/15 PASSED
- **Frontend TypeScript Check:** `npx tsc --noEmit` -> 0 errors.
- **Frontend Production Build:** `npm run build` -> 100% SUCCESS.
