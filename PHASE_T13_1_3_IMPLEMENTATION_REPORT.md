# PHASE T13.1 → T13.3 IMPLEMENTATION REPORT
# FINANCIAL FOUNDATION + TREASURY/LEDGER + REVENUE SHARE SNAPSHOT

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Execution Date:** 2026-10-03  
**Status:** COMPLETE & VERIFIED  

---

## 1. SCOPE

Phases T13.1, T13.2, and T13.3 have been strictly implemented. No purchase engine redesign (T13.4), idempotency framework (T13.5), or subsequent monetization features (T13.6–T13.12) have been developed.

- **T13.1 — Financial DB / Wallet Invariants:**
  - Added PostgreSQL & SQLite database `CheckConstraint("balance >= 0", name="chk_wallet_balance_non_negative")` to `wallets`.
  - Added database `CheckConstraint("amount != 0", name="chk_wallet_transaction_amount_non_zero")` to `wallet_transactions`.
  - Preserved integer representation for all IQ Star values (`balance`, `amount`, `purchased_price`).
- **T13.2 — Financial Ledger + Platform Treasury:**
  - Established canonical Platform Treasury (`system_treasury`) user and wallet account.
  - Extended `wallet_transactions` with `reference_type`, `reference_id`, `balance_before`, and `balance_after`.
  - Enforced unambiguous direction semantics:
    - Buyer wallet debit: $-P$
    - Creator wallet credit: $+C$
    - Platform treasury credit: $+T$
    - Mathematical conservation: $(-P) + C + T = 0$
  - Created `backend/app/financial_service.py` to handle atomic wallet debit/credit mutations and row-level locking.
  - Hardened system treasury from being targeted or mutated by regular user or admin deletion APIs.
- **T13.3 — Configurable Revenue Share + Immutable Purchase Financial Snapshot:**
  - Removed all hard-coded `0.8` multipliers from financial purchase and statistics paths.
  - Added configurable `creator_revenue_share_percent` in `platform_settings` (integer `80`, bounded $0 \le S \le 100$).
  - Added Admin endpoints `GET /api/admin/settings` and `PUT /api/admin/settings/revenue-share`.
  - Implemented deterministic integer rounding:
    $$\text{creator\_amount} = \lfloor \text{price} \times \text{share\_percent} / 100 \rfloor = (\text{price} \times \text{share\_percent}) // 100$$
    $$\text{platform\_amount} = \text{price} - \text{creator\_amount}$$
  - Extended `purchases` table with immutable snapshot fields:
    - `creator_id`
    - `creator_revenue_share_percent`
    - `creator_amount`
    - `platform_amount`
    - `currency`
  - Added check constraints on `purchases`:
    - `chk_purchase_price_non_negative`
    - `chk_purchase_creator_amount_non_negative`
    - `chk_purchase_platform_amount_non_negative`
    - `chk_purchase_split_sum` ($\text{creator\_amount} + \text{platform\_amount} = \text{purchased\_price}$)
  - Updated `routers/games.py` to record immutable snapshot atomically at sale time.

---

## 2. FILES CHANGED

### New Files
1. `backend/alembic/versions/0013_financial_invariants_and_ledger.py` (Alembic migration)
2. `backend/app/financial_service.py` (Centralized financial arithmetic and atomic wallet services)
3. `backend/tests/test_t13_financial_foundation.py` (17 focused tests for T13.1–T13.3)

### Modified Files
1. `backend/app/models.py`
   - Added check constraints to `Wallet` (`balance >= 0`)
   - Added `reference_type`, `reference_id`, `balance_before`, `balance_after`, and check constraint (`amount != 0`) to `WalletTransaction`
   - Added `creator_id`, `creator_revenue_share_percent`, `creator_amount`, `platform_amount`, `currency`, and check constraints to `Purchase`
   - Added foreign key relationships to prevent ambiguity
2. `backend/app/schemas.py`
   - Added `RevenueShareSettingIn` schema with validation (`ge=0, le=100`)
3. `backend/app/routers/games.py`
   - Refactored `purchase_game` to utilize `financial_service`
   - Applied integer split formula, atomic debits, creator credits, and platform treasury credits
   - Persisted immutable purchase snapshot
4. `backend/app/routers/wallet.py`
   - Blocked regular users and admins from targeting `system_treasury` in top-up
   - Updated `/api/wallet/creator-earnings` to aggregate actual `Purchase.creator_amount` snapshots instead of recalculating dynamically from current game prices
5. `backend/app/routers/admin.py`
   - Updated `/api/admin/stats` game breakdown to sum immutable `Purchase.creator_amount` snapshots
   - Protected `system_treasury` user from admin edits (`admin_update_user`) and deletion (`admin_delete_user`)
   - Added `GET /api/admin/settings` and `PUT /api/admin/settings/revenue-share`
6. `backend/app/seed.py`
   - Seeded `system_treasury` user and wallet
   - Seeded default `PlatformSetting` records (`classroom_enabled`, `classroom_price_stars`, `classroom_max_students`, `creator_revenue_share_percent`)

---

## 3. MIGRATION

**Migration File:** `backend/alembic/versions/0013_financial_invariants_and_ledger.py`  
**Revision:** `0013_financial_invariants`  
**Revises:** `0012_classroom_and_activities`  
**Execution Command:** `alembic upgrade head` (Applied successfully with exit code 0)

### Migration Steps Executed:
1. Checked for existing negative wallet balances (0 found).
2. Added `chk_wallet_balance_non_negative` (`CHECK (balance >= 0)`) to `wallets`.
3. Checked for existing zero-amount transactions (0 found).
4. Added columns `reference_type`, `reference_id`, `balance_before`, `balance_after` to `wallet_transactions`.
5. Added `chk_wallet_transaction_amount_non_zero` (`CHECK (amount != 0)`) to `wallet_transactions`.
6. Inserted `system_treasury` account into `users` and `wallets`.
7. Added columns `creator_id`, `creator_revenue_share_percent`, `creator_amount`, `platform_amount`, `currency` to `purchases`.
8. Safely backfilled historical data on all 17 existing purchases:
   - Preserved exact historical reality: 7 paid games received `creator_amount = 12, platform_amount = 3` (matching existing 12 Star transaction credits).
   - Free games received `creator_amount = 0, platform_amount = 0`.
   - Games with no creator received `creator_amount = 0, platform_amount = 15`.
9. Added constraints `chk_purchase_price_non_negative`, `chk_purchase_creator_amount_non_negative`, `chk_purchase_platform_amount_non_negative`, and `chk_purchase_split_sum` to `purchases`.
10. Seeded `creator_revenue_share_percent` = `80` in `platform_settings`.

---

## 4. FINANCIAL MODEL & REVENUE SPLIT FORMULA

### Integer Arithmetic Guarantee
- Unit of Account: `IQ Star` (integer).
- No floating-point multiplication or division is used for monetary values.
- For game price $P$ and creator share percentage $S$:
  $$\text{creator\_amount} = (P \times S) // 100$$
  $$\text{platform\_amount} = P - \text{creator\_amount}$$
- **Invariant:** $\text{creator\_amount} + \text{platform\_amount} = P$ for all integer values of $P \ge 0$ and $0 \le S \le 100$.

### Verified Test Cases:
| Price ($P$) | Share ($S$) | Creator Amount | Platform Amount | Check ($\Sigma = P$) |
| :---: | :---: | :---: | :---: | :---: |
| 5 | 80% | 4 | 1 | $4 + 1 = 5$ |
| 3 | 80% | 2 | 1 | $2 + 1 = 3$ |
| 1 | 80% | 0 | 1 | $0 + 1 = 1$ |
| 10 | 100% | 10 | 0 | $10 + 0 = 10$ |
| 10 | 0% | 0 | 10 | $0 + 10 = 10$ |

---

## 5. TRANSACTION BOUNDARIES & PLATFORM TREASURY

All financial movements execute inside a single ACID database transaction:

```
BEGIN TRANSACTION
  1. Lock Buyer Wallet (with_for_update)
  2. Verify Wallet Balance >= Game Price
  3. Load Server-Authoritative Revenue Share Setting (S)
  4. Compute Integer Split: Creator (C) and Platform (T)
  5. Debit Buyer Wallet (-P), Record Tx with balance_before / balance_after
  6. Insert Immutable Purchase Snapshot (P, S, C, T)
  7. Lock & Credit Creator Wallet (+C), Record Tx linked to Purchase ID
  8. Lock & Credit Treasury Wallet (+T), Record Tx linked to Purchase ID
  9. Increment Game Plays Count
COMMIT
```
If any step fails, the entire transaction rolls back cleanly, leaving zero partial balances.

---

## 6. HISTORICAL DATA HANDLING

- No historical data was destroyed or fabricated.
- All 167 historical `wallet_transactions` remain intact.
- All 17 historical `purchases` were backfilled with exact values matching existing creator transaction ledger rows:
  - Purchases with price 15 where creator received 12 stars: snapshot holds `price=15, creator_share=80, creator_amount=12, platform_amount=3`.
  - Purchases with price 0: snapshot holds `price=0, creator_share=80, creator_amount=0, platform_amount=0`.
  - Purchases of un-authored games: snapshot holds `price=15, creator_share=80, creator_amount=0, platform_amount=15`.
- Historical earnings calculations in `routers/wallet.py` and `routers/admin.py` now aggregate immutable `Purchase.creator_amount` records rather than recalculating from current game prices.

---

## 7. SECURITY & ACCESS CONTROL

1. **Server Authority:** Price, revenue share, and star calculations are strictly computed server-side. Client payload attempts to override `creator_share` or `price` are ignored.
2. **Treasury Account Protection:** `SYSTEM_TREASURY_USER_ID` cannot be targeted by `/api/wallet/topup`, cannot be edited by `PUT /api/admin/users`, and cannot be deleted by `DELETE /api/admin/users`.
3. **Admin Settings Control:** Only users with `role="admin"` can view (`GET /api/admin/settings`) or update (`PUT /api/admin/settings/revenue-share`) the platform revenue share percentage.
4. **Database Level Defense:** Even if application logic failed, PostgreSQL check constraints guarantee that wallet balances cannot fall below 0 and purchase splits must sum to the price.

---

## 8. TEST VERIFICATION

### Automated Test Suite
- **Before T13 Count:** 181 passed
- **New Tests Added:** 17 tests in `backend/tests/test_t13_financial_foundation.py`
  - `test_1_wallet_balance_cannot_become_negative` (PASS)
  - `test_2_financial_transaction_amount_non_zero` (PASS)
  - `test_3_split_5_stars_80_percent` (PASS)
  - `test_4_split_3_stars_80_percent` (PASS)
  - `test_5_split_1_star_80_percent` (PASS)
  - `test_6_split_100_percent` (PASS)
  - `test_7_split_0_percent` (PASS)
  - `test_8_split_conservation_exhaustive` (PASS)
  - `test_9_revenue_share_change_does_not_modify_old_snapshot` (PASS)
  - `test_10_game_price_change_does_not_modify_old_snapshot` (PASS)
  - `test_11_platform_revenue_explicitly_represented` (PASS)
  - `test_12_mathematical_conservation_of_transaction` (PASS)
  - `test_13_financial_mutation_rollback` (PASS)
  - `test_14_client_cannot_override_revenue_share` (PASS)
  - `test_15_client_cannot_override_price` (PASS)
  - `test_16_normal_user_cannot_mutate_platform_treasury` (PASS)
  - `test_17_wallet_debit_protection_prevents_negative` (PASS)
- **Total After T13.1–T13.3 Count:** **198/198 passed** in 53.75s (0 failures).

### Frontend Verification
- `npx tsc --noEmit`: 0 errors.
- `npm run build`: Production build succeeded in 2.98s.

---

## 9. ACCEPTANCE CRITERIA MATRIX

| Criteria | Status | Evidence |
| :--- | :---: | :--- |
| Wallet balance has DB non-negative invariant | **PASS** | `chk_wallet_balance_non_negative` in PostgreSQL & `models.py` |
| IQ Star arithmetic is integer-based | **PASS** | Integer floor division `//` in `financial_service.py` |
| Financial movement is atomic | **PASS** | Debit, credits, snapshot, and plays count in single DB tx |
| Platform revenue has explicit representation | **PASS** | `system_treasury` account & `doanh thu nền tảng` transactions |
| Creator/platform split always equals sale price | **PASS** | Exhaustive tests 3-8 pass; `chk_purchase_split_sum` constraint |
| Revenue share is configurable | **PASS** | `creator_revenue_share_percent` in `platform_settings` |
| Only Admin can change revenue share | **PASS** | `require_roles(["admin"])` on `PUT /api/admin/settings/revenue-share` |
| Revenue share is snapshotted at sale time | **PASS** | `Purchase.creator_revenue_share_percent` persisted on purchase |
| Purchase price is snapshotted at sale time | **PASS** | `Purchase.purchased_price` persisted on purchase |
| Historical purchase values are immutable | **PASS** | Tests 9 & 10 pass; historical earnings queries use snapshot |
| Client cannot control financial calculations | **PASS** | Tests 14 & 15 pass; server-only pricing and split calculations |
| Platform treasury cannot be manipulated through normal user APIs | **PASS** | Test 16 passes; explicit checks in top-up and admin APIs |
| Existing financial history is preserved | **PASS** | 167 transactions & 17 purchases preserved and safely backfilled |
| T11 remains functional | **PASS** | All T11 classroom tests pass |
| T12 remains functional | **PASS** | All T12 classroom live tests pass |
| All tests pass | **PASS** | 198/198 tests passed |
| TypeScript passes | **PASS** | `npx tsc --noEmit` returned 0 errors |
| Production build passes | **PASS** | `npm run build` returned 0 errors in 2.98s |

---

## 10. REMAINING T13 FINDINGS & SCOPE BOUNDARY

The following roadmap items remain pending for subsequent phases:
- **T13.4:** Game Purchase Engine Hardening (Deadlock ordered locking, self-purchase blocking, unpublished-game validation).
- **T13.5:** Idempotency Key Framework for Financial Operations.
- **T13.6:** Creator Earnings Aggregation Rewrite (Full UI & query migration).
- **T13.7:** Topup Flow Remediation & Webhook Integration (VietQR / Casso / SePay HMAC).
- **T13.8:** Course & Classroom Monetization Alignment.
- **T13.9:** Gamified Star Credits Concurrency Hardening (Spins & Quests).
- **T13.10:** Admin Financial Operations & Adjustment Audit Trail.
- **T13.11:** Financial Reconciliation & Invariant Testing Engine.
- **T13.12:** Frontend Financial UX Hardening & Transparency.

---

## 11. EXPLICIT STATUS STATEMENT

> **T13.4+ NOT IMPLEMENTED.**  
> Work has concluded strictly at Phase T13.3 in accordance with instructions.
