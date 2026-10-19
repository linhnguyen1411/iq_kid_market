# T13.4 — PURCHASE ENGINE VERIFICATION REPORT
# HARDENED GAME PURCHASE ENGINE & MONETIZATION CHECKPOINT

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Date:** 2026-10-10  
**Phase:** T13.4 — Game Purchase Engine Hardening  
**Status:** COMPLETED & VERIFIED  

---

## 1. IMPLEMENTATION SUMMARY

Phase **T13.4** hardened the backend Game Purchase Engine (`POST /api/games/purchase`) across security, concurrency, catalog integrity, and database transaction atomicity.

### Key Changes Implemented:

1. **Deterministic Wallet Locking (Elimination of Deadlocks):**
   - File: [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L252-L290)
   - Collected all wallet user IDs involved in the purchase (`buyer_id`, `game.creator_id` if eligible, `SYSTEM_TREASURY_USER_ID` if platform revenue $> 0$).
   - Sorted target IDs alphabetically (`sorted(list(target_user_ids))`) before acquiring pessimistic row locks via `.order_by(models.Wallet.user_id.asc()).with_for_update()`.
   - Result: Guaranteed deadlock-free transactions across concurrent mutual purchases by creators.

2. **Catalog Publication & Approval Enforcement:**
   - File: [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L222-L229)
   - Verified both `game.is_published is True` and `game.review_status == "approved"`.
   - Rejects unapproved, pending review, draft, or unpublished games with HTTP 400 (`"Trò chơi này hiện chưa được mở bán trên Chợ Game!"`).

3. **Self-Purchase Prevention:**
   - File: [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L231-L238)
   - Checked `game.creator_id and game.creator_id == buyer_id`.
   - Rejects creators attempting to purchase their own game with HTTP 400 (`"Bạn là tác giả của trò chơi này nên có toàn quyền sử dụng miễn phí, không cần mua!"`).

4. **Trust Boundary & Schema Sanitization:**
   - File: [`backend/app/schemas.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/schemas.py#L262-L265)
   - Updated `PurchaseIn` schema to make `userId: Optional[str] = None`.
   - Server strictly enforces `buyer_id = current_user.id` from JWT authentication, maintaining backward compatibility while eliminating IDOR spoofing surfaces.

5. **Differentiated Database Invariant Error Handling:**
   - File: [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L320-L375)
   - Extracted helper `_handle_integrity_error(exc: IntegrityError)` handling both `db.flush()` and `db.commit()`.
   - Specifically distinguishes:
     - `uq_user_game_purchase` $\to$ HTTP 400 `"Bạn đã mua và sở hữu trò chơi này trước đó!"`.
     - `chk_wallet_balance_non_negative` $\to$ HTTP 400 `"Số dư ví không đủ để thực hiện giao dịch!"`.
     - `chk_purchase_*` $\to$ HTTP 500 `"Lỗi vi phạm ràng buộc tài chính của hệ thống!"`.
     - Fallback $\to$ HTTP 400 `"Giao dịch không hợp lệ hoặc đã tồn tại!"`.

---

## 2. TEST VERIFICATION MATRIX

### Dedicated Test Suite: `backend/tests/test_t13_4_purchase_engine.py` (13/13 PASSED)

| # | Test Name | Description | Status |
|---|---|---|---|
| 1 | `test_1_unauthenticated_purchase_rejected` | Unauthenticated request without JWT returns HTTP 401 | **PASSED** |
| 2 | `test_2_user_id_spoofing_rejected` | Non-admin user passing another user's ID in body returns HTTP 403 | **PASSED** |
| 3 | `test_3_unpublished_game_purchase_rejected` | Game with `is_published=False` returns HTTP 400 | **PASSED** |
| 4 | `test_4_pending_review_game_purchase_rejected` | Game with `review_status='pending_review'` returns HTTP 400 | **PASSED** |
| 5 | `test_5_rejected_game_purchase_rejected` | Game with `review_status='rejected'` returns HTTP 400 | **PASSED** |
| 6 | `test_6_creator_self_purchase_rejected` | Creator purchasing own game rejected with HTTP 400 | **PASSED** |
| 7 | `test_7_client_price_override_ignored` | Client sending arbitrary price payload is ignored; authoritative server price charged | **PASSED** |
| 8 | `test_8_insufficient_balance_rejected` | Wallet balance < game price rejected with HTTP 400 without wallet mutation | **PASSED** |
| 9 | `test_9_zero_price_game_purchase_succeeds` | Free game (`price=0`) purchase succeeds without wallet debit, creates valid 0-amount snapshot | **PASSED** |
| 10 | `test_10_duplicate_purchase_rejected` | Purchasing already owned game returns HTTP 400 | **PASSED** |
| 11 | `test_11_cross_purchase_deadlock_elimination` | Concurrent mutual purchases between Creator A and B complete without PostgreSQL 40P01 deadlock | **PASSED** |
| 12 | `test_12_revenue_split_mathematical_conservation` | Creator credit + platform credit == buyer debit across purchases | **PASSED** |
| 13 | `test_13_purchase_snapshot_immutability` | Subsequent changes to game price or platform revenue share percentage do not alter historical purchase snapshot | **PASSED** |

### Regression Suite Results:
- **Financial & Wallet Suites:** `tests/test_t13_4_purchase_engine.py` + `tests/test_t13_financial_foundation.py` + `tests/test_wallet.py` + `tests/test_security_remediation_r01_r14.py` $\to$ **51/51 PASSED** in 14.77s.
- **TypeScript:** `npx tsc --noEmit` $\to$ **0 errors**.
- **Production Build:** `npm run build` $\to$ **Success** in 2.88s.

---

## 3. CHECKLIST OF REMAINING SCOPE (T13 ROADMAP)

- [x] **T13.1:** DB Financial Invariants (`wallets.balance >= 0`, `wallet_transactions.amount != 0`, `purchases.split_sum`).
- [x] **T13.2:** Platform Treasury & Ledger Foundation (`system_treasury`, atomic debits/credits).
- [x] **T13.3:** Configurable Revenue Share & Immutable Sale Snapshots (`platform_settings`, admin endpoint).
- [x] **T13.4:** Game Purchase Engine Hardening (deterministic locking, catalog guards, self-purchase blocking, differentiated constraint handling).
- [ ] **T13.5 (Future):** Client `Idempotency-Key` Header & Replay Cache.
- [ ] **T13.6+ (Future):** Refunds / Withdrawals / Classroom Monetization.
