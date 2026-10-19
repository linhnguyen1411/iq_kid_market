# PHASE T13 — MONETIZATION & FINANCIAL ARCHITECTURE AUDIT
# IQ KID MARKET — COMPREHENSIVE FINANCIAL AUDIT REPORT

**Audit Date:** 2026-10-03  
**Auditor:** Antigravity Principal Systems & Security Architect  
**Branch:** `feature/teacher-experience-classroom-mvp`  
**Status:** COMPLETE (AUDIT-ONLY — ZERO CODE CHANGES)  

---

## 1. EXECUTIVE SUMMARY & MATURITY RATING

### 1.1 Executive Summary
IQ Kid Market was evaluated across its entire financial lifecycle: currency representation, wallet storage, game sales, course sales, classroom provisioning debits, creator earnings calculations, top-up operations, quest rewards, admin adjustments, and concurrency controls.

The current system has achieved **basic operational capability (Level 2 out of 5 - Fragile Baseline)**:
- Row-level pessimistic locking (`with_for_update()`) is adopted in `routers/games.py:195-200` during game purchases, in `routers/wallet.py:186` during top-up confirmation, and in `routers/classrooms.py:91` during classroom creation.
- Foreign keys and unique constraints (`uq_user_game_purchase`) prevent duplicate game purchase records for the same user-game pair.
- The platform successfully migrated historical 1,000 VND / "xu" representations into an integer "IQ Star" model (`migrate_currency.py`).

**Critical Vulnerabilities & Structural Gaps:**
1. **Hard-coded Revenue Split (P0):** The 80/20 revenue split is hardcoded across multiple endpoints (`backend/app/routers/games.py:271`, `backend/app/routers/wallet.py:311`, `backend/app/routers/admin.py:298`). The split is neither recorded on the `Purchase` record nor configurable dynamically. Historical earnings reports dynamically recalculate past revenue based on the *current* game price multiplied by `0.8`, corrupting financial history if prices change.
2. **Missing Platform Double-Entry Ledger (P1):** The platform operates a single-entry wallet ledger (`wallet_transactions`). The platform's 20% commission vanishes into an unrecorded accounting void: no platform wallet or treasury ledger exists. Total circulating IQ Stars cannot be mathematically reconciled (`Credits != Debits`).
3. **No Database Balance Invariant (P1):** `Wallet.balance` is an `Integer` without a `CHECK (balance >= 0)` constraint in PostgreSQL/SQLite. Although application logic checks `if wallet.balance < price:`, race conditions outside the locked block or administrative adjustments can drive balances negative.
4. **Creator Purchasing Own / Unpublished Game Flaws (P1):** `POST /api/games/purchase` lacks validation for `game.is_published` or `game.review_status == 'approved'`. Furthermore, if a creator purchases their own game, the buyer is debited 100% of the price, but line 263 (`if game.creator_id != buyer_id`) withholds the 80% creator credit—effectively causing the creator to burn 100% of their stars into the platform void without warning.
5. **Top-Up Confirmation Flow Broken for Standard Users (P1):** In `backend/app/routers/wallet.py:177`, `confirm_topup` enforces `require_admin`. However, frontend `src/pages/WalletPage.tsx:87` provides a user-facing button "Xác nhận đã chuyển khoản" that calls this endpoint, generating unhandled 403 Forbidden errors for non-admin users.
6. **No Client Idempotency Keys (P1):** Financial mutation endpoints (`/api/games/purchase`, `/api/wallet/topup`, `/api/scratch/courses/{id}/purchase`) do not accept or validate `Idempotency-Key` headers. Duplicate clicks rely solely on database unique constraint collision rollbacks.
7. **Complete Absence of Refund / Reversal Engine (P2):** Zero endpoints, data structures, or transaction audit logs exist to handle customer disputes, defective games, classroom cancellations, or accidental purchases.

### 1.2 Financial Maturity Scorecard

| Domain | Rating (1-5) | Status | Key Risk |
| :--- | :---: | :---: | :--- |
| **Currency Representation** | 4 / 5 | Satisfactory | Integer IQ Star model; minor integer truncation risk on revenue splits. |
| **Concurrency & Row Locking** | 3.5 / 5 | Moderate | `with_for_update` present on purchases/topups; missing on admin adjustments and spin/daily rewards. |
| **Ledger & Accounting Integrity** | 1.5 / 5 | Critical | Single-entry ledger; platform commission has no ledger record; historical reporting recalculates dynamically. |
| **Revenue Share Architecture** | 1.5 / 5 | Critical | Hardcoded `0.8` multiplier in 3 independent files; no immutable transaction snapshot. |
| **Payment Gateway Integration** | 2 / 5 | High Risk | Mock/manual admin approval only; no webhook HMAC verification; broken user confirmation button. |
| **Idempotency & Replay Defense** | 2 / 5 | High Risk | No idempotency keys; reliance on unique index exceptions to abort double-debits. |
| **Refunds & Dispute Resolution** | 1 / 5 | Critical | Completely unimplemented. |
| **Classroom Monetization Readiness**| 2 / 5 | High Risk | Simple static fee debited on creation; no seat licensing, subscription renewal, or live usage metering. |
| **OVERALL MATURITY** | **2.2 / 5** | **FRAGILE BASELINE** | **Requires foundational hardening before scaling financial throughput.** |

---

## 2. CURRENT MONETIZATION & FINANCIAL ARCHITECTURE MAP

```
                    ┌────────────────────────────┐
                    │      Real-world Fiat       │
                    │   (VND via Bank Transfer)  │
                    └──────────────┬─────────────┘
                                   │
                                   ▼
               ┌──────────────────────────────────────┐
               │         /api/wallet/topup            │
               │   Create TopupIntent (PENDING)       │
               └───────────────────┬──────────────────┘
                                   │
                    ┌──────────────┴─────────────┐
                    │ Admin Manual Confirmation  │
                    │ /api/wallet/confirm-topup  │
                    └──────────────┬─────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        USER WALLET (IQ Stars)                          │
│                                                                        │
│  Balance: Integer (1 IQ Star = 1,000 VND)                              │
│  Transactions: [TOPUP, GAME_PURCHASE, REVENUE_SHARE, REWARD, ...]      │
└────────┬─────────────────────────┬─────────────────────────┬───────────┘
         │                         │                         │
         │ Game Purchase           │ Course Purchase         │ Classroom Creation
         │ (POST /api/games/       │ (POST /api/scratch/     │ (POST /api/teacher/
         │  purchase)              │  courses/{id}/purchase) │  classes)
         ▼                         ▼                         ▼
┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐
│ Buyer Wallet    │       │ Student Wallet  │       │ Teacher Wallet  │
│ Debit: Price    │       │ Debit: Price    │       │ Debit: Flat Fee │
└────────┬────────┘       └────────┬────────┘       └────────┬────────┘
         │                         │                         │
         ├────────────────────┐    │                         │
         │ 80% Split          │    │ Platform absorbs 100%   │ Platform absorbs 100%
         ▼                    │    │ (No creator split)      │ (From platform_settings)
┌─────────────────┐           │    └─────────────────────────┘
│ Creator Wallet  │           │
│ Credit: 80%     │           │ 20% Platform Fee
└─────────────────┘           ▼
                  ┌──────────────────────────────┐
                  │      PLATFORM VOID           │
                  │ (NO ledger, NO wallet,       │
                  │  NO transaction row)         │
                  └──────────────────────────────┘
```

---

## 3. CURRENCY & UNIT ECONOMICS AUDIT

### 3.1 Currency Definition & Representation
- **Unit of Account:** `IQ Star` (sao IQ).
- **Exchange Peg:** Fixed at `1 IQ Star = 1,000 VND`.
- **Database Datatype:** `Column(Integer, default=0)` across `wallets.balance`, `wallet_transactions.amount`, `purchases.purchased_price`, `games.price`, `scratch_courses.price`.
- **Code Inspection:**
  - `backend/app/models.py:34`: `balance = Column(Integer, default=0)`
  - `backend/app/models.py:46`: `amount = Column(Integer, nullable=False)`
  - `backend/app/models.py:108`: `purchased_price = Column(Integer, default=0)`
- **Evaluation:** Using integer values for IQ Stars avoids standard floating-point binary rounding errors (e.g. IEEE 754 epsilon issues). Because 1 Star = 1,000 VND, fractional stars do not currently exist in the UI or backend.

### 3.2 Integer Division & Rounding Vulnerability
In `backend/app/routers/games.py:271`:
```python
revenue_share = int(game.price * 0.8)
```
- **Arithmetic Risk:** Python's `int()` truncates towards zero (floor division for positive integers).
- **Example Calculation:**
  - If a game is priced at `15` IQ Stars ($15,000$ VND):
    - `15 * 0.8 = 12.0` $\rightarrow$ Creator receives `12` Stars ($12,000$ VND), Platform retains `3` Stars ($3,000$ VND). Exact.
  - If a game is priced at `9` IQ Stars ($9,000$ VND):
    - `9 * 0.8 = 7.2` $\rightarrow$ `int(7.2) = 7` Stars ($7,000$ VND).
    - Buyer paid: `9` Stars.
    - Creator credited: `7` Stars.
    - Uncredited remainder: `2` Stars ($22.22\%$ platform rake instead of $20\%$).
- **Finding:** There is no standard formula enforcing `platform_share = game.price - creator_share`. The platform fee is unrecorded, so the truncated fractional star is permanently eliminated from circulation without ledger tracking.

---

## 4. WALLET SYSTEM & BALANCE CONCURRENCY AUDIT

### 4.1 Schema Definition
`backend/app/models.py:31-40`:
```python
class Wallet(Base):
    __tablename__ = "wallets"

    id = Column(String(80), primary_key=True, default=generate_uuid)
    user_id = Column(String(80), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    balance = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    transactions = relationship("WalletTransaction", back_populates="wallet", cascade="all, delete-orphan")
```

### 4.2 Deficiencies in `Wallet`
1. **Missing Negative Balance Constraint:** Neither PostgreSQL `CheckConstraint("balance >= 0", name="chk_wallet_balance_non_negative")` nor SQLite equivalent is defined.
2. **Missing Optimistic Locking Version:** `Wallet` has no `version_id` column. If application logic does not invoke pessimistic `.with_for_update()`, concurrent writes overwrite balances silently (lost update anomaly).
3. **Missing Frozen / Locked State:** No `status` or `is_locked` column exists to freeze wallets pending fraud investigation or dispute resolution.

### 4.3 Deficiencies in `WalletTransaction`
`backend/app/models.py:42-53`:
```python
class WalletTransaction(Base):
    __tablename__ = "wallet_transactions"

    id = Column(String(80), primary_key=True, default=generate_uuid)
    wallet_id = Column(String(80), ForeignKey("wallets.id", ondelete="CASCADE"), nullable=False)
    amount = Column(Integer, nullable=False)
    type = Column(String(50), nullable=False)  # topup, purchase, refund, reward
    description = Column(String(255), nullable=True)
    reference_id = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
```
1. **No Running Balance Snapshot:** The transaction does NOT record `balance_before` or `balance_after`. Auditing historical balance at a specific transaction requires replaying all historical records from inception.
2. **No Status Column:** Transactions do not have a `status` (`PENDING`, `COMPLETED`, `FAILED`, `REVERSED`). All inserted rows are implicitly treated as completed.
3. **Missing Counterparty / Secondary Wallet:** Does not link `related_wallet_id` or `platform_account_id`.
4. **Missing Idempotency Field:** No `idempotency_key` column on transactions.

---

## 5. GAME PURCHASE & TRANSACTION BOUNDARIES AUDIT

### 5.1 Step-by-Step Code Walkthrough (`backend/app/routers/games.py:180-285`)

1. **Request Received:** `POST /api/games/purchase` with body `{ "game_id": "...", "version_id": "..." }`.
2. **User Authentication:** `current_user` validated via JWT token.
3. **Pessimistic Buyer Lock (`line 195`):**
   ```python
   buyer_wallet = db.query(Wallet).filter(Wallet.user_id == current_user.id).with_for_update().first()
   ```
   *Analysis:* Effectively locks the buyer's wallet row, preventing concurrent balance drains.
4. **Existing Purchase Check (`line 204`):**
   ```python
   existing_purchase = db.query(Purchase).filter(
       Purchase.user_id == current_user.id,
       Purchase.game_id == game_id
   ).first()
   ```
   *Analysis:* If found, returns 400 `"Game already purchased"`.
5. **Game Query & Price Check (`line 211`):**
   ```python
   game = db.query(Game).filter(Game.id == game_id).first()
   if not game:
       raise HTTPException(status_code=404, detail="Game not found")
   ```
   *Critical Vulnerability:* Does NOT check `if not game.is_published:` or `if game.review_status != "approved":`. Any authenticated user can purchase draft, unreviewed, or rejected games if they obtain the UUID.
6. **Balance Check & Wallet Debit (`lines 234-247`):**
   ```python
   if buyer_wallet.balance < game.price:
       raise HTTPException(status_code=400, detail="Insufficient IQ Stars balance")
   buyer_wallet.balance -= game.price
   buyer_tx = WalletTransaction(
       wallet_id=buyer_wallet.id,
       amount=-game.price,
       type="game_purchase",
       description=f"Purchase game: {game.title}",
       reference_id=game.id
   )
   db.add(buyer_tx)
   ```
   *Analysis:* Buyer wallet correctly decremented and transaction row created.
7. **Creator Credit Flow (`lines 250-279`):**
   ```python
   if game.creator_id and game.creator_id != current_user.id and game.price > 0:
       revenue_share = int(game.price * 0.8)
       if revenue_share > 0:
           creator_wallet = db.query(Wallet).filter(
               Wallet.user_id == game.creator_id
           ).with_for_update().first()
           if creator_wallet:
               creator_wallet.balance += revenue_share
               creator_tx = WalletTransaction(
                   wallet_id=creator_wallet.id,
                   amount=revenue_share,
                   type="creator_revenue",
                   description=f"Revenue share (80%) for game: {game.title}",
                   reference_id=game.id
               )
               db.add(creator_tx)
   ```
   *Deadlock Risk:* In a scenario where User A buys a game created by User B, and simultaneously User B buys a game created by User A:
   - Request 1 locks Wallet A (buyer), then requests lock on Wallet B (creator).
   - Request 2 locks Wallet B (buyer), then requests lock on Wallet A (creator).
   - *Result:* Classic database deadlock (`deadlock detected`).
   - *Fix Needed:* Consistent lock ordering (e.g. always lock by `user_id` ascending).
8. **Self-Purchase Anomaly:**
   - If `game.creator_id == current_user.id`: The code allows execution to proceed to line 234, debits `game.price` from the creator's wallet, skips lines 250-279, and creates a `Purchase` record. The creator loses 100% of the price with 0% credited back.

---

## 6. REVENUE SHARING & SPLIT CALCULATION AUDIT

### 6.1 Hardcoded Constants Inventory
The magic number `0.8` (80%) is duplicated in multiple backend locations:
1. `backend/app/routers/games.py:271`: `revenue_share = int(game.price * 0.8)`
2. `backend/app/routers/wallet.py:311`: `game_revenue = int(purchases_count * g.price * 0.8)`
3. `backend/app/routers/admin.py:298`: `g_rev = int(p_count * (g.price or 0) * 0.8)`

### 6.2 Data Model Snapshot Deficiency
`backend/app/models.py:100-112`:
```python
class Purchase(Base):
    __tablename__ = "purchases"

    id = Column(String(80), primary_key=True, default=generate_uuid)
    user_id = Column(String(80), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    game_id = Column(String(80), ForeignKey("games.id", ondelete="CASCADE"), nullable=False)
    game_version_id = Column(String(80), ForeignKey("game_versions.id", ondelete="SET NULL"), nullable=True)
    purchased_price = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
```
- **Missing Snapshot Columns:**
  - `creator_id` (not recorded; if game creator changes, history becomes ambiguous)
  - `creator_share_rate` (e.g., `0.8000`)
  - `creator_share_amount` (e.g., `12`)
  - `platform_fee_amount` (e.g., `3`)
  - `currency` (e.g., `"IQ_STAR"`)

### 6.3 Historical Stats Corruption Scenario
Because `routers/wallet.py:311` computes:
```python
purchases_count = db.query(Purchase).filter(Purchase.game_id == g.id).count()
game_revenue = int(purchases_count * g.price * 0.8)
```
- If a game was sold 100 times at `10` Stars: Creator earned $100 \times 8 = 800$ Stars.
- Tomorrow, creator changes game price to `50` Stars.
- Creator visits `/api/wallet/creator-earnings`: The endpoint queries `g.price` (`50`), and computes:
  $$100 \times 50 \times 0.8 = 4,000 \text{ Stars}$$
- The dashboard reports $4,000$ Stars earned instead of $800$ Stars!
- **Severity: P0 - Financial Metric Corruption.**

---

## 7. CREATOR EARNINGS, WITHDRAWALS & IDOR AUDIT

### 7.1 `/api/wallet/creator-earnings` Endpoint (`backend/app/routers/wallet.py:293-333`)
```python
@router.get("/creator-earnings")
def get_creator_earnings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    games = db.query(Game).filter(Game.creator_id == current_user.id).all()
```
- **Authorization Check:** Properly scopes query to `Game.creator_id == current_user.id`. No horizontal IDOR vulnerability was identified on this read path.
- **Accuracy Defect:** As identified in Section 6.3, relies on current `g.price` instead of aggregating actual `WalletTransaction` entries with `type == "creator_revenue"` or `Purchase.creator_share_amount`.

### 7.2 Withdrawal System Audit
- **Status:** **NON-EXISTENT.**
- There are no models (`WithdrawalRequest`), no endpoints (`POST /api/wallet/withdraw`), no bank account tokenization schemas, and no payout tracking logic.
- Creators receive IQ Stars into their wallet, but there is no legal or technical mechanism to convert Stars back to Fiat VND or request disbursement.

---

## 8. COURSE / SCRATCH MONETIZATION AUDIT

### 8.1 Step-by-Step Code Walkthrough (`backend/app/routers/scratch.py:168-208`)
```python
@router.post("/courses/{course_id}/purchase")
def purchase_course(
    course_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ...
    wallet = db.query(Wallet).filter(Wallet.user_id == current_user.id).with_for_update().first()
    ...
    if wallet.balance < course.price:
        raise HTTPException(status_code=400, detail="Insufficient IQ Stars balance")
    wallet.balance -= course.price
    tx = WalletTransaction(
        wallet_id=wallet.id,
        amount=-course.price,
        type="course_purchase",
        description=f"Purchase course: {course.title}",
        reference_id=course.id
    )
    db.add(tx)
    db.add(CoursePurchase(user_id=current_user.id, course_id=course.id, purchased_price=course.price))
    db.commit()
```
- **Concurrency:** Uses `.with_for_update()` on buyer wallet.
- **Flaw 1 (No Creator Revenue Split):** Courses do not have a creator revenue split. 100% of the price is debited from the student and 0% is credited to any instructor.
- **Flaw 2 (Course Status Check Missing):** Checks `course.is_published`, which is correct.
- **Flaw 3 (Missing Idempotency Key):** Relies solely on `CoursePurchase` duplicate key violation.

---

## 9. CLASSROOM & CLASSROOM LIVE MONETIZATION AUDIT

### 9.1 Classroom Creation Monetization (`backend/app/routers/classrooms.py:75-108`)
```python
price_setting = db.query(PlatformSetting).filter(PlatformSetting.key == "classroom_price_stars").first()
classroom_price = int(price_setting.value) if price_setting and price_setting.value else 0

if classroom_price > 0:
    teacher_wallet = db.query(Wallet).filter(Wallet.user_id == current_user.id).with_for_update().first()
    if not teacher_wallet or teacher_wallet.balance < classroom_price:
        raise HTTPException(status_code=400, detail="Insufficient IQ Stars to create classroom")
    teacher_wallet.balance -= classroom_price
    db.add(WalletTransaction(
        wallet_id=teacher_wallet.id,
        amount=-classroom_price,
        type="classroom_creation",
        description=f"Fee to create class: {payload.name}",
        reference_id=None
    ))
```
- **Findings:**
  1. Flat creation fee model works and uses `.with_for_update()`.
  2. `reference_id` is set to `None` at transaction creation time instead of the newly generated `classroom.id`.
  3. No recurring billing (monthly/term subscription) exists.
  4. No student seat limit or tier enforcement (e.g. 30 students free, fee per extra seat).
  5. Classroom Live (`/api/live/*`) sessions currently incur zero IQ Star cost.

---

## 10. TOPUP, PAYMENT GATEWAYS & WEBHOOK SECURITY AUDIT

### 10.1 Topup Flows (`backend/app/routers/wallet.py`)
1. **Mock Topup Endpoint (`/api/wallet/topup`, lines 65-115):**
   - Directly credits wallet: `wallet.balance += payload.amount`.
   - Marked as development mock. Vulnerable to arbitrary balance inflation if enabled in production.
2. **Intent Flow (`/api/wallet/create-topup-intent`, lines 122-159):**
   - Generates a `TopupIntent` record with `status="PENDING"`.
   - Generates VietQR transfer code format `IQ{user_code}{intent_short_id}`.
3. **Confirmation Endpoint (`/api/wallet/confirm-topup`, lines 166-218):**
   - Enforces `require_admin`.
   - Locks wallet via `.with_for_update()`.
   - Sets intent status to `"COMPLETED"` and increments `wallet.balance`.

### 10.2 Frontend / Backend Disconnect (P1 Defect)
In `src/pages/WalletPage.tsx:87`:
```typescript
const handleConfirmTopup = async (intentId: string) => {
    ...
    await api.wallet.confirmTopup(intentId);
    ...
}
```
- Non-admin users who initiate a top-up see a button "Xác nhận đã chuyển khoản" which triggers `handleConfirmTopup`.
- Backend rejects this with `403 Forbidden` (`Admin privileges required`).
- End-user UX is broken: user is prompted to take an action they do not possess authorization to execute.

### 10.3 Webhook Security Absence
- No automated banking webhooks (e.g., SePay, Casso, PayOS, VNPay, MoMo).
- No signature verification logic (HMAC SHA-256).
- No replay prevention via webhook nonces or request timestamps.

---

## 11. QUESTS, LUCKY SPINS & GAMIFIED CURRENCY AUDIT

### 11.1 Reward Endpoints
1. `backend/app/routers/quests.py`: Daily login rewards.
2. `backend/app/routers/daily_quests.py`: Quest completion rewards.
3. `backend/app/routers/attempts.py`: Lucky spin star credits.

### 11.2 Concurrency & Fraud Gaps
- In `backend/app/routers/attempts.py`:
  - Spin reward credits star balance using `wallet.balance += spin_stars`.
  - **Does NOT use `.with_for_update()`** on the wallet during spin reward credit.
  - A rapid client-side script firing parallel claim requests can create race conditions resulting in lost balance updates.
- In `backend/app/routers/daily_quests.py`:
  - Quest progress update does not verify max daily reward caps across concurrent worker threads.

---

## 12. ADMIN FINANCIAL ADJUSTMENTS & AUDIT TRAIL

### 12.1 `/api/admin/users/{user_id}` (`backend/app/routers/admin.py:155-168`)
```python
if payload.balance is not None:
    wallet = db.query(Wallet).filter(Wallet.user_id == user.id).first()
    if wallet:
        diff = payload.balance - wallet.balance
        wallet.balance = payload.balance
        if diff != 0:
            db.add(WalletTransaction(
                wallet_id=wallet.id,
                amount=diff,
                type="admin_adjustment",
                description=f"Admin set balance to {payload.balance}",
                reference_id=current_admin.id
            ))
```
- **Audit Deficiencies:**
  1. `wallet` is fetched without `.with_for_update()`. If user purchases a game while admin sets balance, race condition overwrites purchase balance.
  2. No reason/ticket field required from admin.
  3. No two-man rule (dual approval) for large adjustments.
  4. Records `current_admin.id` in `reference_id`, which is commendable, but does not store previous balance.

---

## 13. RECONCILIATION & DOUBLE-ENTRY LEDGER READINESS

### 13.1 Platform Invariant Test
In a closed financial ecosystem, the conservation of money equation must hold:
$$\Delta \text{Circulating User Balances} + \Delta \text{Platform Retained Balance} = \text{Total Net External Inflow}$$

### 13.2 Current Gap
- Platform has no wallet (`SystemPlatformWallet` does not exist).
- When a user buys a game for 100 Stars:
  - Buyer: $-100$ Stars.
  - Creator: $+80$ Stars.
  - Platform: $+20$ Stars (UNRECORDED).
- Sum of all `wallet_transactions.amount` in database:
  $$-100 + 80 = -20 \text{ Stars}$$
- **Result:** System displays a net destruction of 20 Stars on every transaction. It is currently impossible to run an automated end-of-day reconciliation query without custom hard-coded reconstruction logic.

---

## 14. IDEMPOTENCY & DUPLICATE SUBMISSION MATRIX

| Endpoint | HTTP Method | Accepts Idempotency Key? | Concurrency Protection | Duplicate Request Consequence |
| :--- | :---: | :---: | :---: | :--- |
| `/api/games/purchase` | POST | ❌ NO | `with_for_update` + `uq_user_game_purchase` | Second request raises `IntegrityError`, caught and rolled back, returning 400. |
| `/api/scratch/courses/{id}/purchase` | POST | ❌ NO | `with_for_update` + `uq_user_course_purchase` | Second request raises `IntegrityError`, returning 400. |
| `/api/teacher/classes` | POST | ❌ NO | `with_for_update` on wallet | **Double charge risk!** Can create two identical classes and debit fee twice. |
| `/api/wallet/create-topup-intent` | POST | ❌ NO | None | Creates multiple pending intents with distinct IDs. |
| `/api/wallet/confirm-topup` | POST | ❌ NO | Intent status check | Intent marked `COMPLETED`; second request returns 400. |
| `/api/attempts/lucky-spin` | POST | ❌ NO | None | **Race condition risk:** parallel claims can over-credit rewards. |

---

## 15. TRANSACTION ISOLATION & ROW LOCKING AUDIT

### 15.1 Lock Ordering & Deadlock Potential
- **Scenario:**
  - Endpoint `POST /api/games/purchase` locks:
    1. `buyer_wallet` (ID: $W_{buyer}$)
    2. `creator_wallet` (ID: $W_{creator}$)
- **Vulnerability:**
  - Locks are acquired in order of role (`buyer` first, `creator` second) rather than a deterministic order (such as ascending order of `wallet_id`).
  - If Creator $C$ buys User $U$'s game while User $U$ buys Creator $C$'s game:
    - Thread 1 locks $W_U$, waits for $W_C$.
    - Thread 2 locks $W_C$, waits for $W_U$.
    - **Deadlock occurs.** Database aborts one transaction with serialization/deadlock error.

---

## 16. DATA INTEGRITY & DATABASE CONSTRAINTS AUDIT

| Table | Constraint | Current Status | Impact / Recommendation |
| :--- | :--- | :---: | :--- |
| `wallets` | `CHECK (balance >= 0)` | ❌ MISSING | Add explicit database check constraint. |
| `wallets` | `user_id UNIQUE` | ✅ PRESENT | One wallet per user enforced. |
| `purchases` | `UNIQUE(user_id, game_id)` | ✅ PRESENT | Prevents purchasing the exact same game twice. |
| `course_purchases` | `UNIQUE(user_id, course_id)`| ✅ PRESENT | Prevents purchasing the same course twice. |
| `wallet_transactions` | `amount != 0` | ❌ MISSING | Zero-amount transactions can pollute the ledger. |
| `purchases` | `purchased_price >= 0` | ❌ MISSING | Should be guaranteed by check constraint. |

---

## 17. REFUNDS, CHARGEBACKS & REVERSAL AUDIT

### 17.1 Current Capabilities
- **Refund Engine:** Completely absent.
- **Impact Analysis of Manual Refund Attempt:**
  - If an admin wants to refund a 100-Star game purchase:
    1. Buyer must be refunded 100 Stars.
    2. Creator had already received 80 Stars. Must Creator be debited 80 Stars?
    3. What if Creator has already spent their balance and has 0 Stars? Creator balance would become negative (which violates business logic).
    4. How is the `Purchase` record revoked? Deleting it allows re-purchase, but destroys audit trail. Setting `is_refunded = True` requires schema changes.

---

## 18. TAX, INVOICE & COMPLIANCE GAP ANALYSIS

1. **VAT / VAT Invoice (Hóa đơn điện tử):** Currently no tax ID, buyer corporate name, or electronic invoice integration.
2. **Vietnamese Personal Income Tax (PIT / Thuế TNCN):** Platforms withholding tax from creators earning $> 100,000,000$ VND/year must log cumulative payouts and PIT withheld. No PIT fields exist.
3. **Terms of Service & Refund Window:** No 24-hour / 7-day refund window rules or Terms of Service acceptance timestamps on checkout.

---

## 19. SECURITY VULNERABILITY REGISTER (P0 - P3)

| ID | Severity | Vulnerability Description | Location | Remediation |
| :---: | :---: | :--- | :--- | :--- |
| **FIN-01** | **P0** | Hardcoded 80% revenue split and dynamic historical revenue recalculation corrupting earnings history. | `routers/games.py:271`<br>`routers/wallet.py:311`<br>`routers/admin.py:298` | Snapshot `creator_share_amount` and `platform_fee_amount` onto `Purchase` row; configure platform fee via settings. |
| **FIN-02** | **P1** | Lack of Platform Treasury Ledger causing unbalanced books and untracked 20% platform revenue. | System Architecture | Create `PlatformTreasuryLedger` and record platform fee transaction for every sale. |
| **FIN-03** | **P1** | Missing database non-negative constraint on `wallets.balance`. | `models.py:34` | Add `CheckConstraint("balance >= 0")` to `wallets` table. |
| **FIN-04** | **P1** | Non-admin users presented with "Confirm Topup" button that fails with 403 Forbidden. | `src/pages/WalletPage.tsx:87`<br>`routers/wallet.py:177` | Update frontend to show "Waiting for Bank/Admin Verification" status; reserve confirmation for admin or automated webhook. |
| **FIN-05** | **P1** | Arbitrary game status purchase: users can buy draft, unapproved, or rejected games. | `routers/games.py:211` | Enforce `if not game.is_published or game.review_status != "approved": raise 400`. |
| **FIN-06** | **P1** | Self-purchase flaw: creators buying own game lose 100% of price without receiving creator credit. | `routers/games.py:250-279` | Explicitly block creators from buying their own games (`raise 400 ("Cannot purchase your own game")`). |
| **FIN-07** | **P1** | Missing Idempotency Key support across all financial mutation endpoints. | `routers/games.py`<br>`routers/classrooms.py`<br>`routers/scratch.py` | Implement `Idempotency-Key` middleware and storage table. |
| **FIN-08** | **P2** | Potential deadlock under concurrent cross-purchases due to un-ordered lock acquisition. | `routers/games.py:195,266` | Order wallet lock acquisition by `wallet_id ASC`. |
| **FIN-09** | **P2** | Lack of `balance_before` and `balance_after` on `wallet_transactions`. | `models.py:46` | Add balance snapshot columns to transaction records for instantaneous reconciliation. |
| **FIN-10** | **P2** | Complete lack of refund and transaction reversal infrastructure. | System Architecture | Design `RefundRequest` model, reversal transactions, and purchase invalidation flag. |
| **FIN-11** | **P3** | Classroom creation fee sets `reference_id = None` on transaction. | `routers/classrooms.py:104` | Pass `new_class.id` as `reference_id`. |

---

## 20. ENDPOINT-BY-ENDPOINT FINANCIAL MATRIX

| Endpoint | Method | Role | Balance Mutation? | Locks Row? | Audit Record? | Idempotency? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `/api/wallet/balance` | GET | User | No | No | No | N/A |
| `/api/wallet/transactions` | GET | User | No | No | No | N/A |
| `/api/wallet/topup` (Dev) | POST | User | Yes | Yes | Yes | No |
| `/api/wallet/create-topup-intent`| POST | User | No | No | Yes (Intent) | No |
| `/api/wallet/confirm-topup` | POST | Admin | Yes | Yes | Yes | Partial |
| `/api/wallet/creator-earnings` | GET | User | No | No | No | N/A |
| `/api/games/purchase` | POST | User | Yes (Buyer & Creator) | Yes | Yes | Partial (UQ index) |
| `/api/scratch/courses/{id}/purchase` | POST | User | Yes (Buyer) | Yes | Yes | Partial (UQ index) |
| `/api/teacher/classes` | POST | Teacher | Yes (Teacher) | Yes | Yes | ❌ None |
| `/api/admin/users/{id}` | PUT | Admin | Yes (Target User) | ❌ No | Yes | ❌ None |
| `/api/attempts/lucky-spin` | POST | User | Yes (User) | ❌ No | No | ❌ None |

---

## 21. FRONTEND FINANCIAL UX & CLIENT-SIDE TRUST AUDIT

### 21.1 `WalletPage.tsx` Audit
- Displays current balance and transaction history clearly.
- Correctly formats IQ Stars and VND equivalents ($1 \text{ Star} = 1,000 \text{ VND}$).
- **Flaw:** QR code modal includes "Xác nhận chuyển khoản" button pointing to `confirm-topup`, creating an expectation of instant client confirmation which fails with 403 Forbidden for regular users.

### 21.2 Game Detail & Checkout Modal (`GameDetailPage.tsx`)
- Displays game price in IQ Stars.
- Correctly disables purchase button if `wallet.balance < game.price`.
- Lacks a two-step confirmation modal detailing:
  - Current balance
  - Deducted stars
  - Remaining balance post-purchase
  - Terms of sale & non-refundable notice

---

## 22. 12-PHASE MONETIZATION ROADMAP SPECIFICATION

The full technical implementation plan is structured into 12 discrete engineering phases, documented in detail in `T13_MONETIZATION_IMPLEMENTATION_PLAN.md`:

1. **Phase T13.1:** Database Integrity & Constraint Hardening (Balance $\ge 0$, Tx $\ne 0$).
2. **Phase T13.2:** Double-Entry Platform Treasury & Running Balance Snapshotting.
3. **Phase T13.3:** Configurable Platform Revenue Split & Transaction Snapshots on `Purchase`.
4. **Phase T13.4:** Game Purchase Engine Hardening (Deadlock defense, Self-purchase block, Status check).
5. **Phase T13.5:** Idempotency Key Framework for Financial Operations.
6. **Phase T13.6:** Creator Earnings Aggregation Fix & Creator Revenue Analytics.
7. **Phase T13.7:** Topup Flow Remediation & Webhook Integration Readiness.
8. **Phase T13.8:** Course & Classroom Monetization Alignment.
9. **Phase T13.9:** Gamified Star Credits Concurrency Hardening (Spins & Quests).
10. **Phase T13.10:** Admin Financial Operations & Adjustment Audit Trail.
11. **Phase T13.11:** Financial Reconciliation & Invariant Testing Engine.
12. **Phase T13.12:** Frontend Financial UX Hardening & Transparency.

---

## 23. CONCLUSION & AUDITOR SIGN-OFF

The IQ Kid Market platform has established working prototypes for game purchases, top-up intents, and wallet operations. However, the architecture currently exhibits financial vulnerabilities that would produce inaccurate reporting, untracked commission, and potential deadlocks under moderate concurrent load.

Implementing the recommended 12-phase hardening plan will transition IQ Kid Market to an **Enterprise-Grade Financial System (Level 5)** with full double-entry reconciliation, immutable transaction snapshots, and strict mathematical guarantees.

**Audit Sign-off:**  
*Lead Architect & Financial Security Auditor, Antigravity Team*  
*Timestamp: 2026-10-03T20:45:00+07:00*
