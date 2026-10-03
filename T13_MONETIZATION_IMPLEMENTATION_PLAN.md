# PHASE T13 — MONETIZATION & FINANCIAL ARCHITECTURE IMPLEMENTATION PLAN
# IQ KID MARKET — 12-PHASE FINANCIAL HARDENING ROADMAP

**Document Version:** 1.0.0  
**Date:** 2026-10-03  
**Status:** DRAFT / PROPOSED (AUDIT-ONLY — PENDING IMPLEMENTATION APPROVAL)  
**Target Branch:** `feature/teacher-experience-classroom-mvp`  

---

## IMPLEMENTATION OVERVIEW

This plan provides a structured, non-breaking 12-phase technical roadmap to eliminate all financial vulnerabilities identified in `T13_MONETIZATION_FINANCIAL_AUDIT.md`. Each phase contains concrete schema migrations, API contracts, transaction boundary rules, and automated test specifications.

All checklist items are marked `[ ] PENDING` to respect the AUDIT-ONLY scope boundary.

---

### PHASE T13.1: Database Integrity & Constraint Hardening
- **Objective:** Prevent negative wallet balances, zero-amount transactions, and unconstrained values at the database engine level.
- **Affected Files:**
  - `backend/app/models.py`
  - `backend/alembic/versions/xxxx_financial_constraints.py`
- **Schema Changes:**
  - Add `CheckConstraint("balance >= 0", name="chk_wallet_balance_non_negative")` to `wallets`.
  - Add `CheckConstraint("amount != 0", name="chk_tx_amount_non_zero")` to `wallet_transactions`.
  - Add `CheckConstraint("purchased_price >= 0", name="chk_purchase_price_non_negative")` to `purchases`.
- **API Impact:** None (enforced transparently by PostgreSQL/SQLite).
- **Security / Concurrency:** Prevents any application bug or race condition from driving balances below 0.
- **Verification Plan:**
  - Pytest attempting to update wallet balance to -10, asserting `IntegrityError`.
  - Pytest inserting transaction with amount 0, asserting `IntegrityError`.
- **Status:** `[ ] PENDING`

---

### PHASE T13.2: Double-Entry Platform Treasury & Running Balance Snapshotting
- **Objective:** Introduce a platform treasury ledger so all platform commissions (20%) are recorded, and snapshot running balances on each transaction for instantaneous auditing.
- **Affected Files:**
  - `backend/app/models.py`
  - `backend/app/routers/wallet.py`
- **Schema Changes:**
  - Add `balance_before = Column(Integer, nullable=True)` to `wallet_transactions`.
  - Add `balance_after = Column(Integer, nullable=True)` to `wallet_transactions`.
  - Add new table `PlatformTreasuryLedger`:
    - `id` (UUID PK)
    - `amount` (Integer, positive for fee income, negative for payout/subsidies)
    - `type` (e.g., `game_platform_fee`, `course_platform_fee`, `classroom_creation_fee`)
    - `reference_id` (UUID FK to purchase or classroom)
    - `created_at` (DateTime)
- **API Impact:** `GET /api/wallet/transactions` returns `balance_before` and `balance_after`.
- **Security / Concurrency:** Enables complete mathematical reconciliation: $\sum \Delta \text{Wallets} + \sum \text{PlatformTreasury} = 0$.
- **Verification Plan:**
  - Automated test verifying `tx.balance_after == tx.balance_before + tx.amount`.
- **Status:** `[ ] PENDING`

---

### PHASE T13.3: Configurable Revenue Split & Purchase Transaction Snapshots
- **Objective:** Eliminate hard-coded `0.8` multiplier. Snapshot exact split amounts on the `Purchase` record at transaction time.
- **Affected Files:**
  - `backend/app/models.py`
  - `backend/app/routers/games.py`
  - `backend/app/routers/admin.py`
- **Schema Changes:**
  - Add to `purchases`:
    - `creator_id = Column(String(80), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)`
    - `creator_share_rate = Column(Float, default=0.8, nullable=False)`
    - `creator_share_amount = Column(Integer, default=0, nullable=False)`
    - `platform_fee_amount = Column(Integer, default=0, nullable=False)`
    - `currency = Column(String(20), default="IQ_STAR", nullable=False)`
- **Formula:**
  $$\text{creator\_amount} = \lfloor \text{price} \times \text{creator\_rate} \rfloor$$
  $$\text{platform\_amount} = \text{price} - \text{creator\_amount}$$
- **API Impact:** Admin platform settings API supports `game_creator_revenue_share_rate` (default `0.8`).
- **Security:** Immutable transaction record protects against retroactive price or rate changes.
- **Verification Plan:**
  - Test purchase of odd-priced game (e.g. 15 Stars, 9 Stars) and verify `creator_amount + platform_amount == price`.
- **Status:** `[ ] PENDING`

---

### PHASE T13.4: Game Purchase Engine Hardening & Deadlock Prevention
- **Objective:** Fix self-purchase vulnerability, prevent purchasing unapproved games, and order wallet locks to eliminate deadlocks.
- **Affected Files:**
  - `backend/app/routers/games.py`
- **Logic Changes:**
  - Validate game publication status:
    ```python
    if not game.is_published or game.review_status != "approved":
        raise HTTPException(status_code=400, detail="Game is not available for purchase")
    ```
  - Block creator from buying own game:
    ```python
    if game.creator_id == current_user.id:
        raise HTTPException(status_code=400, detail="Creators cannot purchase their own game")
    ```
  - Deadlock prevention via sorted lock acquisition:
    ```python
    wallet_user_ids = sorted([current_user.id, game.creator_id])
    # Acquire locks in deterministic ascending order
    ```
- **API Impact:** Clear error responses for self-purchase and unpublished games.
- **Verification Plan:**
  - Concurrency test with 2 threads executing cross-purchases simultaneously without deadlock.
  - Test creator purchasing own game returns 400.
  - Test purchasing unapproved draft game returns 400.
- **Status:** `[ ] PENDING`

---

### PHASE T13.5: Idempotency Key Framework for Financial Operations
- **Objective:** Support `Idempotency-Key` header on all financial mutations to prevent duplicate processing on network retries.
- **Affected Files:**
  - `backend/app/models.py`
  - `backend/app/middleware/idempotency.py` (or dependency in `deps.py`)
  - `backend/app/routers/games.py`
  - `backend/app/routers/classrooms.py`
  - `backend/app/routers/scratch.py`
- **Schema Changes:**
  - New table `IdempotencyKey`:
    - `key` (String(128) PK)
    - `user_id` (String(80) FK)
    - `endpoint` (String(128))
    - `request_hash` (String(64))
    - `response_status` (Integer)
    - `response_body` (Text)
    - `created_at` (DateTime)
    - `expires_at` (DateTime)
- **API Impact:** Endpoints return cached response when presented with identical idempotency key.
- **Verification Plan:**
  - Send two identical requests with identical `Idempotency-Key`, verify second request returns cached response without charging wallet twice.
- **Status:** `[ ] PENDING`

---

### PHASE T13.6: Creator Earnings Aggregation Fix & Analytics
- **Objective:** Fix historical metric corruption on `/api/wallet/creator-earnings` by querying immutable transaction records.
- **Affected Files:**
  - `backend/app/routers/wallet.py`
- **Logic Changes:**
  - Replace dynamic recalculation `p_count * g.price * 0.8` with:
    ```python
    total_earned = db.query(func.coalesce(func.sum(Purchase.creator_share_amount), 0))\
        .filter(Purchase.creator_id == current_user.id).scalar()
    ```
- **API Impact:** Real-time, exact earnings figures unaffected by subsequent game price edits.
- **Verification Plan:**
  - Purchase game for 10 Stars. Change game price to 50 Stars. Verify creator earnings remains 8 Stars.
- **Status:** `[ ] PENDING`

---

### PHASE T13.7: Topup Flow Remediation & Webhook Integration Readiness
- **Objective:** Fix frontend 403 error on confirm-topup button and build secure webhook infrastructure for bank notifications.
- **Affected Files:**
  - `backend/app/routers/wallet.py`
  - `src/pages/WalletPage.tsx`
  - `src/services/api.ts`
- **UI Changes:**
  - Replace "Xác nhận đã chuyển khoản" button with "Tôi đã chuyển khoản - Đang chờ hệ thống xử lý" (poller/status check).
- **Backend Changes:**
  - Add automated webhook endpoint `POST /api/wallet/webhook/payment` protected by HMAC SHA-256 signature verification.
  - Enforce top-up intent TTL (e.g., 24 hours expiry).
- **Verification Plan:**
  - Test webhook processing with valid HMAC signature vs. invalid signature rejection.
- **Status:** `[ ] PENDING`

---

### PHASE T13.8: Course & Classroom Monetization Alignment
- **Objective:** Normalize course and classroom debits with explicit reference IDs and configurable fee policies.
- **Affected Files:**
  - `backend/app/routers/classrooms.py`
  - `backend/app/routers/scratch.py`
- **Logic Changes:**
  - In `classrooms.py`, record `reference_id = new_class.id` on `WalletTransaction`.
  - Record platform treasury entry for classroom creation fee.
  - Add course creator revenue share if instructor model is activated.
- **Verification Plan:**
  - Create classroom with fee > 0; verify transaction contains classroom UUID in `reference_id`.
- **Status:** `[ ] PENDING`

---

### PHASE T13.9: Gamified Star Credits Concurrency Hardening
- **Objective:** Protect quest rewards and lucky spin credits against parallel claim race conditions.
- **Affected Files:**
  - `backend/app/routers/attempts.py`
  - `backend/app/routers/daily_quests.py`
  - `backend/app/routers/quests.py`
- **Logic Changes:**
  - Apply `with_for_update()` on user wallet when crediting lucky spin and daily quest rewards.
  - Enforce atomic status checks (`if quest.is_claimed: raise 400`) inside the locked transaction.
- **Verification Plan:**
  - Fire 10 concurrent requests to claim same quest; exactly 1 succeeds and 9 return 400.
- **Status:** `[ ] PENDING`

---

### PHASE T13.10: Admin Financial Operations & Adjustment Audit Trail
- **Objective:** Mandate audit reasons, record admin ID, and lock wallet during admin balance adjustments.
- **Affected Files:**
  - `backend/app/routers/admin.py`
  - `backend/app/schemas.py`
- **Schema & Validation Changes:**
  - Require `reason: str = Field(..., min_length=5)` on `AdminUserUpdate` when `balance` is provided.
  - Acquire `with_for_update()` on target wallet before calculating balance delta.
  - Log `balance_before` and `balance_after` on transaction.
- **Verification Plan:**
  - Attempt admin adjustment without reason -> 422 Unprocessable Entity.
- **Status:** `[ ] PENDING`

---

### PHASE T13.11: Financial Reconciliation & Invariant Testing Engine
- **Objective:** Build an automated reconciliation background job and suite of integrity assertions.
- **Affected Files:**
  - `backend/app/services/reconciliation.py`
  - `backend/tests/test_t13_financial_invariants.py`
- **Invariants Checked:**
  1. `wallet.balance == sum(wallet_transactions.amount)` for all wallets.
  2. `sum(purchases.purchased_price) == sum(purchases.creator_share_amount) + sum(purchases.platform_fee_amount)`.
  3. No negative balances in `wallets`.
- **Verification Plan:**
  - Automated CI test running `reconcile_all_wallets()` across sample transaction sets.
- **Status:** `[ ] PENDING`

---

### PHASE T13.12: Frontend Financial UX Hardening & Transparency
- **Objective:** Improve checkout transparency with two-step confirmation modals and accurate breakdown.
- **Affected Files:**
  - `src/pages/GameDetailPage.tsx`
  - `src/pages/WalletPage.tsx`
  - `src/components/CheckoutModal.tsx`
- **UI Improvements:**
  - Checkout modal showing:
    - Item Name & Price (IQ Stars + VND equivalent)
    - Current Wallet Balance
    - Balance After Purchase
    - Non-refundable terms notice
  - Wallet transaction list displays running balance after each transaction.
- **Verification Plan:**
  - Manual UI flow verification and snapshot testing.
- **Status:** `[ ] PENDING`

---

## EXECUTION SUMMARY TABLE

| Phase | Title | Key Artifacts | Concurrency / Integrity Scope | Risk | Status |
| :---: | :--- | :--- | :--- | :---: | :---: |
| **T13.1** | DB Constraints | `models.py`, Alembic migration | Balance $\ge 0$, Tx $\ne 0$ | Low | `[ ] PENDING` |
| **T13.2** | Platform Treasury | `models.py`, `PlatformTreasuryLedger` | Double-entry tracking | Med | `[ ] PENDING` |
| **T13.3** | Revenue Split Snapshots | `purchases` table columns, `games.py` | Immutable transaction audit | Med | `[ ] PENDING` |
| **T13.4** | Purchase Engine Hardening | `games.py` | Deadlock defense, self-purchase block | Med | `[ ] PENDING` |
| **T13.5** | Idempotency Framework | `IdempotencyKey` table, Middleware | Replay attack / retry protection | Med | `[ ] PENDING` |
| **T13.6** | Creator Earnings Fix | `wallet.py` | Real earnings query from snapshots | Low | `[ ] PENDING` |
| **T13.7** | Topup & Webhook | `WalletPage.tsx`, `wallet.py` | Fix 403 UI bug, HMAC webhooks | Med | `[ ] PENDING` |
| **T13.8** | Classroom / Course Fees | `classrooms.py`, `scratch.py` | Transaction reference IDs | Low | `[ ] PENDING` |
| **T13.9** | Gamified Rewards Lock | `attempts.py`, `daily_quests.py` | `with_for_update` on spins/rewards | Low | `[ ] PENDING` |
| **T13.10**| Admin Audit Trail | `admin.py`, `schemas.py` | Mandatory reason, row locks | Low | `[ ] PENDING` |
| **T13.11**| Reconciliation Engine | `reconciliation.py`, Pytest suite | Automated ledger verification | Low | `[ ] PENDING` |
| **T13.12**| Frontend Financial UX | `GameDetailPage.tsx`, `CheckoutModal`| Two-step confirmation modal | Low | `[ ] PENDING` |

---

*End of Implementation Plan. Implementation is blocked pending user approval.*
