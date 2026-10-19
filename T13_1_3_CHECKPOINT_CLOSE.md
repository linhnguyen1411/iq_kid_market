# T13.1–T13.3 CHECKPOINT CLOSE
# MONETIZATION FOUNDATION & TREASURY HARDENING

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Execution Date:** 2026-10-04  
**Status:** CLOSED & VERIFIED (READY FOR T13.4)  

---

## 1. TREASURY DEFENSE-IN-DEPTH GUARD

- **File:** `backend/app/routers/wallet.py`
- **Endpoint:** `POST /api/wallet/create-topup-intent`
- **Exact Protection Added (lines 137–141):**
  ```python
  if target_user_id == financial_service.SYSTEM_TREASURY_USER_ID:
      raise HTTPException(
          status_code=400,
          detail="Không thể tạo yêu cầu nạp tiền cho tài khoản Kho Bạc Nền Tảng!",
      )
  ```
- **Associated Test:** `backend/tests/test_t13_financial_foundation.py::test_18_cannot_create_topup_intent_for_treasury`
  - Validates non-admin user attempt returns `403 Forbidden`.
  - Validates admin attempt targeting `system_treasury` returns `400 Bad Request` with detail `"Không thể tạo yêu cầu nạp tiền cho tài khoản Kho Bạc Nền Tảng!"`.
  - **Test Result:** `PASSED`.

---

## 2. REGRESSION VERIFICATION

- **Backend Pytest:**
  - Total tests run: **199**
  - Result: **199 passed in 54.73s** (0 failures, 0 errors).
  - Includes:
    - 181 baseline tests (T1–T12)
    - 18 comprehensive tests in `test_t13_financial_foundation.py`
- **TypeScript:**
  - Command: `npx tsc --noEmit`
  - Result: **0 errors** (clean).
- **Production Build:**
  - Command: `npm run build`
  - Result: **Built successfully in 2.96s** with assets synced.

---

## 3. MIGRATION STATE

- **Command:** `alembic current`
- **Current HEAD:** `0013_financial_invariants (head)`
- **Migration Details:**
  - File: `backend/alembic/versions/0013_financial_invariants_and_ledger.py`
  - Constraints verified on PostgreSQL:
    - `wallets.balance >= 0`
    - `wallet_transactions.amount != 0`
    - `purchases.purchased_price >= 0`
    - `purchases.creator_amount >= 0`
    - `purchases.platform_amount >= 0`
    - `purchases.creator_amount + purchases.platform_amount = purchases.purchased_price`
  - Historical data: All 17 purchases safely backfilled; zero data fabrication.

---

## 4. GIT COMMIT INTEGRITY

- **Commit Hash:** `f32ef79` (amended with hash record)
- **Commit Message:** `feat(finance): harden monetization foundation T13.1-T13.3`
- **Scope Included:**
  - Phase T12: Classroom Live session broker, socket handlers, real-time teacher/student rooms, and contract tests.
  - Phase T13.1: Financial DB / Wallet non-negative and non-zero invariants.
  - Phase T13.2: Financial Ledger, Platform Treasury account, atomic debit/credit operations, and balance snapshots.
  - Phase T13.3: Configurable revenue share (`creator_revenue_share_percent`), immutable sale snapshots, and admin settings endpoints.
  - Defense-in-depth guard: `create-topup-intent` treasury protection.
  - All test suites and documentation reports.
- **Working Tree:** Clean (all changes tracked and committed).

---

## 5. FINAL VERDICT

> **T13.1–T13.3 = CLOSED / READY FOR T13.4**  
> *(T13.4+ NOT IMPLEMENTED. Execution stopped.)*
