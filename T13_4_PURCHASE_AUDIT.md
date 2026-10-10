# T13.4 — PURCHASE ENGINE AUDIT REPORT
# MONETIZATION & GAME PURCHASE ARCHITECTURE AUDIT

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Execution Date:** 2026-10-04  
**Audit Mode:** READ-ONLY / AUDIT ONLY (NO CODE MODIFICATIONS)  
**Status:** COMPLETE — READY FOR REVIEW  

---

## 1. EXECUTIVE SUMMARY

Phase **T13.4** focuses on hardening the **Game Purchase Engine** (`POST /api/games/purchase`) following the completion of T13.1 (DB Financial Invariants), T13.2 (Platform Treasury & Ledger), and T13.3 (Configurable Revenue Share & Immutable Sale Snapshots).

The current audit reviewed the entire purchase lifecycle, authorization boundaries, database locking, concurrency behavior, self-purchase implications, and catalog publication controls.

### Summary of Audit Findings

| ID | Severity | Area | Core Finding | Scope |
|---|---|---|---|---|
| **PUR-01** | **P0** | Concurrency / Locking | **Deadlock Risk via Non-Deterministic Lock Ordering** (Buyer locked first, then Creator, then Treasury). Mutual purchases across creators cause circular wait deadlocks (PostgreSQL `40P01`). | T13.4 |
| **PUR-02** | **P1** | Business Rule / Catalog | **Unpublished & Unapproved Games are Purchasable**. Missing validation for `game.is_published == True` and `game.review_status == 'approved'`. | T13.4 |
| **PUR-03** | **P1** | Financial / Creator | **Creator Can Purchase Own Game**. Self-purchase is not blocked; creator pays 100% price to Platform Treasury with 0% creator revenue and gains no new access. | T13.4 |
| **PUR-04** | **P2** | Trust Boundary / API | **Redundant & Confusing `body.userId` Parameter**. Client passes `userId`, but backend hardcodes `buyer_id = current_user.id`. For admins, passing a target user debits admin's wallet instead of target. | T13.4 |
| **PUR-05** | **P2** | Error Handling | **Blind `IntegrityError` Assumption**. Any DB `IntegrityError` on commit is masked as `"Bạn đã mua và sở hữu trò chơi này trước đó!"`, obscuring financial invariant constraint violations. | T13.4 |
| **PUR-06** | **P3** | Version Snapshotting | **Unversioned/Missing Version Fallback**. Legacy games without published `GameVersion` record `game_version_id = None` without a clear version resolution policy. | T13.4 |
| **PUR-07** | **P1** (Deferred) | Idempotency | **Absence of Client `Idempotency-Key` Header**. Network drop during purchase requires user to retry; relying solely on unique constraint error. | **T13.5** |

---

## 2. DETAILED AUDIT FINDINGS

### PUR-01 (P0): Deadlock Risk via Non-Deterministic Lock Ordering
- **File:** [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L211-L315)
- **Function:** `purchase_game()`
- **Current Behavior:**
  1. At line 211, `wallet = db.query(models.Wallet).filter(models.Wallet.user_id == buyer_id).with_for_update().first()` locks the **Buyer's wallet**.
  2. At line 283, `creator_wallet = db.query(models.Wallet).filter(models.Wallet.user_id == game.creator_id).with_for_update().first()` locks the **Creator's wallet**.
  3. At line 301, `treasury_wallet = db.query(models.Wallet).filter(models.Wallet.user_id == financial_service.SYSTEM_TREASURY_USER_ID).with_for_update().first()` locks the **Treasury wallet**.
- **Evidence & Scenario:**
  - Let User A (`u_alice`) be a creator who published Game 1.
  - Let User B (`u_bob`) be a creator who published Game 2.
  - If Alice purchases Game 2 at the same instant Bob purchases Game 1:
    - **Transaction 1 (Alice):** Locks `Wallet(u_alice)`. Next, requests lock on `Wallet(u_bob)`.
    - **Transaction 2 (Bob):** Locks `Wallet(u_bob)`. Next, requests lock on `Wallet(u_alice)`.
    - Both transactions block indefinitely waiting for the other's lock.
    - PostgreSQL deadlock detector kicks in after `deadlock_timeout` (default 1s) and aborts one transaction with error:
      `DeadlockDetected: deadlock detected (SQLSTATE 40P01)`.
- **Risk:**
  High concurrency marketplace transactions will suffer random 500 crashes and failed checkouts whenever creators purchase each other's content or during multi-party concurrent purchasing.
- **Recommended Fix (T13.4):**
  Implement **Deterministic Lock Ordering**:
  - Determine all distinct wallet `user_id`s involved in the transaction before acquiring locks:
    `lock_user_ids = sorted(list(filter(None, {buyer_id, game.creator_id, financial_service.SYSTEM_TREASURY_USER_ID})))`
  - Acquire row locks in strict alphabetical/lexicographical order.
  - When all concurrent transactions acquire locks in the exact same global order, circular wait is mathematically impossible, eliminating deadlocks.

---

### PUR-02 (P1): Unpublished and Unapproved Games are Purchasable
- **File:** [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L220-L223)
- **Function:** `purchase_game()`
- **Current Behavior:**
  ```python
  game = db.get(models.Game, body.gameId)
  if not game:
      raise HTTPException(status_code=404, detail="Trò chơi không tồn tại!")
  ```
  The endpoint only verifies that the `Game` row exists in the database.
- **Evidence:**
  - `models.Game` has fields `is_published: bool` and `review_status: str` (`approved`, `pending_review`, `rejected`).
  - `GET /api/games` strictly filters `q.filter(models.Game.is_published == True)` (unless admin).
  - However, `POST /api/games/purchase` contains **zero validation** for `game.is_published` or `game.review_status`.
  - A user who crafts an API request with the `gameId` of a draft, pending review, or rejected game can successfully purchase it!
- **Risk:**
  Users can purchase incomplete, rejected, or unpublished games. The creator/platform receives money for unapproved content, and the buyer receives a broken experience.
- **Recommended Fix (T13.4):**
  Add explicit catalog publication guard:
  ```python
  if not game.is_published or game.review_status != "approved":
      raise HTTPException(
          status_code=400,
          detail="Trò chơi này hiện chưa được mở bán trên Chợ Game!",
      )
  ```

---

### PUR-03 (P1): Creator Can Purchase Own Game
- **File:** [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L231-L244)
- **Function:** `purchase_game()`
- **Current Behavior:**
  - When `buyer_id == game.creator_id`:
    `has_eligible_creator` evaluates to `False` (because `game.creator_id != buyer_id` evaluates to False).
    Consequently:
    `creator_amount = 0`
    `platform_amount = game.price`
  - The buyer (who is the creator) is debited `game.price` from their wallet.
  - 100% of the price is credited to `SYSTEM_TREASURY_USER_ID`.
  - Creator receives 0 stars in return.
  - But under `can_access_level(..., is_creator=True)`, the creator already has unrestricted free access to play and edit all levels of their own game!
- **Evidence:**
  The frontend disables the purchase button in `MarketplacePage.tsx` (`if (g.creator_id && user?.id === g.creator_id) return`), but the backend has no check rejecting self-purchase requests.
- **Risk:**
  A creator clicking an API link or testing their own game can accidentally burn their entire star balance into the platform treasury without recourse.
- **Recommended Fix (T13.4):**
  Add explicit self-purchase guard:
  ```python
  if game.creator_id and game.creator_id == buyer_id:
      raise HTTPException(
          status_code=400,
          detail="Bạn là tác giả của trò chơi này nên có toàn quyền sử dụng miễn phí, không cần mua!",
      )
  ```

---

### PUR-04 (P2): Redundant & Leaky `body.userId` in `PurchaseIn` Schema
- **File:** [`backend/app/schemas.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/schemas.py#L262-L265) & [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L206-L209)
- **Current Behavior:**
  - Schema:
    ```python
    class PurchaseIn(BaseModel):
        userId: str
        gameId: str
    ```
  - Router check:
    ```python
    buyer_id = current_user.id
    if body.userId and body.userId != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Bạn không thể dùng ví của người khác để mua game!")
    ```
  - However, line 206 already fixed `buyer_id = current_user.id`.
  - Even if an admin provides `body.userId = "student_1"`, the code uses `buyer_id = current_user.id` (the admin's own user ID). The admin is debited and the admin receives the purchase, NOT `student_1`.
- **Risk:**
  Exposing `userId` in the request body creates an illusion of delegation while introducing confusion and legacy IDOR checking logic.
- **Recommended Fix (T13.4):**
  Make `userId` optional in `PurchaseIn` (`userId: Optional[str] = None`) for backward compatibility with frontend clients, but strictly derive `buyer_id = current_user.id` on the server. If `body.userId` is provided and doesn't match `current_user.id`, reject with 400/403.

---

### PUR-05 (P2): Blind `IntegrityError` Masking on Database Commit
- **File:** [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L327-L334)
- **Current Behavior:**
  ```python
  try:
      db.commit()
  except IntegrityError:
      db.rollback()
      raise HTTPException(
          status_code=400,
          detail="Bạn đã mua và sở hữu trò chơi này trước đó!",
      )
  ```
- **Evidence:**
  The `purchases` table has multiple constraints added in T13.1–T13.3:
  - `uq_user_game_purchase` (Unique user_id, game_id)
  - `chk_purchase_price_non_negative`
  - `chk_purchase_creator_amount_non_negative`
  - `chk_purchase_platform_amount_non_negative`
  - `chk_purchase_split_sum`
  - `chk_wallet_balance_non_negative` (on `wallets`)
  - `chk_wallet_tx_amount_non_zero` (on `wallet_transactions`)
- **Risk:**
  If any financial invariant constraint fails (e.g., negative balance, split mismatch), the system rolls back and reports to the user: *"Bạn đã mua và sở hữu trò chơi này trước đó!"*. This creates severe debugging confusion and masks financial errors as duplicate purchases.
- **Recommended Fix (T13.4):**
  Inspect the `IntegrityError.orig` / `pgcode` or constraint name:
  - If constraint is `uq_user_game_purchase` $\rightarrow$ return 400 `"Bạn đã mua và sở hữu trò chơi này trước đó!"`.
  - Otherwise $\rightarrow$ raise HTTP 500 / 400 with generic transaction failure message and log the real constraint error.

---

### PUR-06 (P3): GameVersion Snapshot Fallback for Legacy Unversioned Games
- **File:** [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py#L263-L265)
- **Current Behavior:**
  ```python
  _, published_gv = schemas.resolve_game_version_content(game, db, is_creator_or_admin=False)
  game_version_id = published_gv.id if published_gv else None
  ```
- **Analysis:**
  If a legacy game exists without any `GameVersion` row (e.g. from early pre-T7 seeds), `game_version_id` is recorded as `None`.
  For all newly created or modern games, `published_gv` is guaranteed to exist once published.
- **Recommendation:**
  Ensure that when a game is published, a valid `published_gv` must exist. If `game.is_published == True` but no `published_gv` is found, fallback gracefully to `None` for legacy games or validate during publication.

---

### PUR-07 (P1 — Deferred to T13.5): Absence of Client `Idempotency-Key`
- **File:** [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py)
- **Status:** **EXPLICITLY OUT OF SCOPE FOR T13.4 — ASSIGNED TO T13.5**.
- **Note:**
  T13.4 provides database-level serializability and duplicate purchase blocking via `with_for_update` and `uq_user_game_purchase`. Client HTTP-level idempotency via `Idempotency-Key` header with cached response replay belongs to T13.5.

---

## 3. COMPREHENSIVE AUDIT EVALUATION ACROSS ALL ROADMAP DIMENSIONS

### Dimension 1: Authentication & Authorization Trust Boundary
- **Current User Source:** FastAPI dependency `get_current_user_required` extracts and verifies the JWT Bearer token.
- **Buyer Identity:** Confirmed as `current_user.id`.
- **Client Manipulation:**
  - `price`: Client CANNOT manipulate. Authoritative source is `game.price`.
  - `creatorId`: Client CANNOT manipulate. Authoritative source is `game.creator_id`.
  - `amounts`: Client CANNOT manipulate. Calculated via `financial_service.calculate_revenue_split()`.
  - `currency`: Client CANNOT manipulate. Fixed server-side to `"VND"`.
  - `revenue_share`: Client CANNOT manipulate. Loaded server-side from `platform_settings`.

### Dimension 2: Game Lifecycle & Publication State
- Current `models.Game` states:
  - `review_status`: `pending_review` | `approved` | `rejected`
  - `is_published`: `True` | `False`
- Current `models.GameVersion` states:
  - `status`: `draft` | `pending_review` | `published` | `rejected` | `archived`
- Audit finding: `purchase_game()` must enforce `game.is_published is True` and `game.review_status == 'approved'`.

### Dimension 3: GameVersion Authority & Living Content Access
- The purchase record stores `game_version_id = published_gv.id`.
- When the owner plays the game later:
  - `GET /api/games/{id}` without version param resolves the latest `published` version.
  - This allows the creator/teacher to patch typos or enhance questions in subsequent approved versions without locking buyers into obsolete bugs.
  - However, the `Purchase` record retains the immutable snapshot of the version active at transaction time for financial and audit reconciliation.

### Dimension 4: Self-Purchase
- Currently allowed, resulting in 100% price burning to Treasury.
- T13.4 must reject self-purchase with HTTP 400.

### Dimension 5: Price Authority
- Price is integer IQ Stars (`game.price`).
- `game.price == 0` is supported for free game acquisition (creates purchase record with 0 amounts, no wallet debit).
- DB constraint `chk_purchase_price_non_negative` enforces non-negative price.

### Dimension 6: Revenue Split
- Verified: `financial_service.calculate_revenue_split(game.price, share_percent)` uses integer floor division `//`.
- Perfect conservation: `creator_amount + platform_amount == game.price`.
- No lingering hardcoded 80% in the calculation logic.

### Dimension 7: Wallet Atomicity
- All operations occur within a single SQLAlchemy transaction session.
- Both debit and credits record `balance_before` and `balance_after` in `WalletTransaction`.
- The sum of all wallet mutations equals 0:
  $(- \text{price}) + \text{creator\_amount} + \text{platform\_amount} = 0$.

### Dimension 8: Concurrency & Lock Ordering
- **Current Flaw:** Deadlock risk when concurrent mutual purchases happen between creators.
- **Solution:** Sort wallet IDs (`sorted([buyer_id, creator_id, treasury_id])`) before applying `with_for_update()`.

### Dimension 9: Duplicate Purchase
- Protected by `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")`.
- Row-level lock on buyer's wallet ensures concurrent duplicate requests serialize and encounter the `already` check safely.

### Dimension 10: Snapshot Immutability
- Audit verified: There are **zero** UPDATE queries on `models.Purchase` in the codebase.
- Changing `creator_revenue_share_percent` or `game.price` later does not alter historical purchase records.

### Dimension 11: Access After Purchase
- Verified: Game access in `attempts.py` (`can_access_level`), `session.py` (`purchases` array), and `classrooms.py` (`is_purchased`) relies strictly on the presence of a record in `models.Purchase`.
- T13.4 hardening does not modify access logic.

### Dimension 12: Frontend Trust Boundary
- Frontend sends `{ userId, gameId }`.
- Server validates and relies solely on `current_user.id` and `gameId`.

### Dimension 13: Existing Test Coverage
- Missing tests identified:
  1. Self-purchase rejection.
  2. Unpublished game rejection.
  3. Unapproved/rejected game rejection.
  4. Deadlock-free concurrent cross-purchasing.
  5. Differentiated error for non-duplicate IntegrityError.

### Dimension 14: Database & Migration Impact
- **NO MIGRATION REQUIRED**.
- All needed constraints and columns (`uq_user_game_purchase`, `chk_purchase_*`, `chk_wallet_*`, `game_version_id`, `is_published`, `review_status`) already exist in PostgreSQL.

---

## 4. AUDIT VERDICT

- **AUDIT STATUS:** **READY FOR REVIEW**
- **IMPLEMENTATION READINESS:** All vulnerabilities and architecture requirements identified. Proceed to review implementation plan.
