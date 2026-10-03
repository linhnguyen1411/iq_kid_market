# T13.1–T13.3 Verification Report
# FINANCIAL FOUNDATION, PLATFORM TREASURY & REVENUE SHARE SNAPSHOT

**Audit Date:** 2026-10-04  
**Auditor:** Antigravity Principal Systems & Security Architect  
**Branch:** `feature/teacher-experience-classroom-mvp`  
**Head Commit:** `704989f`  
**Execution Mode:** STRICTLY READ-ONLY (No code or database modifications)  

---

## 1. Migration 0013 + Historical Backfill Assessment

### Status: PASS WITH CAVEAT

### Evidence:
1. **Migration Execution:**
   - Migration file: `backend/alembic/versions/0013_financial_invariants_and_ledger.py`
   - Revision ID: `0013_financial_invariants` (Revises: `0012_classroom_and_activities`)
   - Applied cleanly to PostgreSQL: `alembic current` confirms `0013_financial_invariants (head)`.
2. **Schema Invariants Enforced in Database:**
   - `wallets`: `CHECK (balance >= 0)` (`chk_wallet_balance_non_negative`).
   - `wallet_transactions`: `CHECK (amount != 0)` (`chk_wallet_transaction_amount_non_zero`).
   - `purchases`:
     - `CHECK (purchased_price >= 0)` (`chk_purchase_price_non_negative`)
     - `CHECK (creator_amount >= 0)` (`chk_purchase_creator_amount_non_negative`)
     - `CHECK (platform_amount >= 0)` (`chk_purchase_platform_amount_non_negative`)
     - `CHECK (creator_amount + platform_amount = purchased_price)` (`chk_purchase_split_sum`)
3. **Historical Backfill Assessment:**
   - **No Data Fabrication:** In the 7 historical paid game purchases (IDs 9, 11, 12, 14, 15, 16, 17), the backfilled `creator_amount = 12` exactly matches the pre-existing `WalletTransaction` entries (`type="nhận doanh thu", amount=12`), which were generated when the purchase occurred.
   - **Caveat:** For historical purchases, `platform_amount` ($15 - 12 = 3$) is **DERIVED_BUT_JUSTIFIED** from the conservation equation $P - C = T$. In pre-T13 versions, no Platform Treasury existed, so no platform wallet transaction rows existed prior to migration.
   - **Caveat:** For free seed purchases ($P=0$) and un-authored game purchase (ID 8), `creator_revenue_share_percent` was **DEFAULTED** to `80`, as no percentage was previously stored in the database.

---

## 2. Historical Purchase Backfill Inspection Table

All 17 historical purchase records in PostgreSQL were inspected via read-only SQL:

| Purchase ID | User ID | Game ID | Price | Creator Amount | Platform Amount | Share % | Source Evidence | Status |
|:---:|:---:|:---:|---:|---:|---:|---:|:---|:---:|
| **1** | `u1` | `g1` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **2** | `u2` | `g1` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **3** | `u2` | `g2` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **4** | `u2` | `g3` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **5** | `u3` | `g1` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **6** | `u3` | `g2` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **7** | `u_..._d9b2` | `g1` | 0 | 0 | 0 | 80 | Free initial game unlock; no wallet tx | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **8** | `u1` | `g2` | 15 | 0 | 15 | 80 | Buyer debited 15 (`tx_buy_...`); Game has no author (`creator=None`), platform kept 100% | **DERIVED_BUT_JUSTIFIED** |
| **9** | `u_..._d9b2` | `ai_fallback_...` | 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_admin` credited 12 (`tx_rev_1787671139212_u_admin` detail explicitly states "80%") | **SAFE_FROM_SOURCE** |
| **10** | `u_..._ed7e` | `g1` | 0 | 0 | 0 | 80 | Free seed purchase; no wallet tx required | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **11** | `u_..._ed7e` | `pack_tieng_viet_...` | 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_..._b49e` credited 12 (`tx_rev_1787834477621_...` detail states "80%") | **SAFE_FROM_SOURCE** |
| **12** | `u_..._ed7e` | `pack_tieng_viet_...` | 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_admin` credited 12 (`tx_rev_1787834791917_u_admin` detail states "80%") | **SAFE_FROM_SOURCE** |
| **13** | `u_..._39b3` | `g1` | 0 | 0 | 0 | 80 | Free initial game unlock; no wallet tx | **DEFAULTED** (Share %) / **SAFE** (Amounts) |
| **14** | `u_..._39b3` | `pack_logic_iq_...` | 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_admin` credited 12 (`tx_rev_1787836994760_u_admin` detail states "80%") | **SAFE_FROM_SOURCE** |
| **15** | `u_..._39b3` | `pack_tieng_anh_...` | 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_admin` credited 12 (`tx_rev_1787838388798_u_admin` detail states "80%") | **SAFE_FROM_SOURCE** |
| **16** | `u_..._39b3` | `pack_toan_nhanh_...`| 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_admin` credited 12 (`tx_rev_1787838721340_u_admin` detail states "80%") | **SAFE_FROM_SOURCE** |
| **17** | `u_..._d9b2` | `pack_toan_nhanh_...`| 15 | 12 | 3 | 80 | Buyer debited 15; Creator `u_admin` credited 12 (`tx_rev_1787838916052_u_admin` detail states "80%") | **SAFE_FROM_SOURCE** |

**Summary:**  
- 7 records are **SAFE_FROM_SOURCE** with corresponding buyer debit (-15) and creator credit (+12) rows in `wallet_transactions`.
- 1 record (ID 8) is **DERIVED_BUT_JUSTIFIED** where buyer was debited 15 and author was None.
- 9 records (free games) have amounts $0/0$ which are **SAFE**, with share percentage **DEFAULTED** to 80%.
- Zero instances of `FABRICATED_RISK`.

---

## 3. System Treasury Security Verification

### Status: PASS WITH CAVEAT

### A. Authentication & Credential Isolation:
- `system_treasury` user has empty password hash (`password_hash=""`) and `role="system"`.
- Attempting to log in as `system_treasury` via `POST /api/auth/login` always fails with `401 Unauthorized` (`not user.password_hash` check in `auth.py:141`).
- Public registration (`POST /api/auth/register`) only permits roles `student`, `teacher`, `creator` (`auth.py:81`), preventing creation of system-level accounts.

### B. Public Wallet Attack Paths:
- **`POST /api/wallet/topup`:**
  - Enforces `require_admin`.
  - Explicitly blocks targeting the treasury account (`wallet.py:46`):
    ```python
    if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID:
        raise HTTPException(status_code=400, detail="Không thể nạp tiền trực tiếp vào tài khoản Kho Bạc Nền Tảng!")
    ```
- **`POST /api/wallet/confirm-topup`:**
  - Enforces `require_admin`.
  - Wallet target is read strictly from pre-validated `TopupIntent.user_id`, not client body parameters.
- **`POST /api/games/purchase`:**
  - Uses `current_user.id` from JWT session. Client-supplied `body.userId` cannot divert debits to another user.
  - If a game has `creator_id == "system_treasury"`, `has_eligible_creator` evaluates to `False`, withholding creator credit and treating it as 100% platform revenue.
- **Classroom, Scratch, Quests, Lucky Spins:**
  - All debit and reward paths read user identity directly from authenticated `current_user.id`. None accept user-controlled target wallet parameters.

### C. Admin API Isolation:
- `PUT /api/admin/users/{user_id}`: Explicitly blocks updates to treasury (`admin.py:2276`).
- `DELETE /api/admin/users/{user_id}`: Explicitly blocks deletion of treasury (`admin.py:2347`).

### D. Identified Caveat (Defense-in-depth):
- **Path:** `POST /api/wallet/create-topup-intent` (`backend/app/routers/wallet.py:130`).
- **Observation:** While standard users are prevented from targeting other accounts (`if target_user_id != current_user.id and current_user.role != "admin"`), an authenticated admin could theoretically pass `body.userId = "system_treasury"` because `create_topup_intent` lacks the explicit check `if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID: raise 400`.
- **Recommendation:** Add the explicit check in `wallet.py:130` during T13.4.

---

## 4. Git & Commit Integrity

### Status: NOT COMMITTED (WORKING TREE ONLY)

### Evidence from Git Inspection:
1. **Commit `704989f` Inspection:**
   - Commit exists: `704989f feat(teacher): implement Phase T11 Classroom 2.0 and score semantics`.
   - **Crucial Finding:** Commit `704989f` is the commit for **Phase T11**, NOT T13!
   - `git diff 704989f^ 704989f -- backend/alembic/versions/0013_financial_invariants_and_ledger.py` produces NO output because the migration and financial service were implemented AFTER commit `704989f`.
2. **Current Branch:** `feature/teacher-experience-classroom-mvp`
3. **Working Tree State:** **DIRTY**
   - The T13.1–T13.3 implementation files reside currently in the **unstaged/untracked working tree**:
     - **Modified unstaged:**
       - `backend/app/models.py`
       - `backend/app/schemas.py`
       - `backend/app/routers/games.py`
       - `backend/app/routers/wallet.py`
       - `backend/app/routers/admin.py`
       - `backend/app/seed.py`
       - *(plus previous uncommitted T12 files)*
     - **Untracked:**
       - `backend/alembic/versions/0013_financial_invariants_and_ledger.py`
       - `backend/app/financial_service.py`
       - `backend/tests/test_t13_financial_foundation.py`
       - `PHASE_T13_1_3_IMPLEMENTATION_REPORT.md`
       - `T13_MONETIZATION_FINANCIAL_AUDIT.md`
       - `T13_MONETIZATION_IMPLEMENTATION_PLAN.md`
       - *(plus previous uncommitted T12 files)*

---

## 5. Existing Test Regression & Build Status

- **Backend Pytest:**
  - Total tests run: **198**
  - Passed: **198/198 passed** (53.65s)
  - Failures: **0**
- **TypeScript:**
  - Command: `npx tsc --noEmit`
  - Output: Clean (0 errors)
- **Production Build:**
  - Command: `npm run build`
  - Output: Built successfully in 3.28s

---

## 6. Final Verdict

### **B. VERIFIED WITH CAVEATS — FIX BEFORE T13.4**

### Rationale:
1. **Architecture & Logic Verified:** Integer arithmetic, non-negative wallet invariants, platform treasury recording, and immutable purchase snapshots are 100% verified, active in PostgreSQL, and passing 198/198 automated tests.
2. **Caveats to Resolve Before Starting T13.4:**
   - **Git Commit:** All T12 and T13.1–T13.3 changes currently reside uncommitted in the working tree. A clean git commit should be created before advancing to Phase T13.4.
   - **Topup Intent Defense-in-depth:** Add `if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID: raise 400` in `POST /api/wallet/create-topup-intent` (`wallet.py:130`) to block admin intent creation for treasury.

> **T13.4+ NOT IMPLEMENTED.**  
> Verification complete. Stopped as instructed.
