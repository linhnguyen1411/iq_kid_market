# T13.4 — PURCHASE ENGINE IMPLEMENTATION PLAN
# MONETIZATION & GAME PURCHASE ENGINE HARDENING

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Execution Date:** 2026-10-04  
**Status:** PLAN ONLY — AWAITING REVIEW & APPROVAL  
**Source Audit:** [`T13_4_PURCHASE_AUDIT.md`](file:///Users/linhnguyen21/workspace/iq-kids-market/T13_4_PURCHASE_AUDIT.md)  

---

## 1. ARCHITECTURE OVERVIEW

The goal of **Phase T13.4** is to harden the backend Game Purchase Engine (`POST /api/games/purchase`) so that every purchase is:
- **Server-Authoritative:** Buyer identity, price, creator, version, revenue share, and wallet transactions are derived exclusively on the server.
- **Deadlock-Free:** Wallet locks are acquired in a strict, deterministic lexicographical order.
- **Protected Against Self-Purchase:** Creators are strictly prevented from buying their own content.
- **Catalog-Enforced:** Only published (`is_published=True`) and approved (`review_status='approved'`) games can be purchased.
- **Atomic & Consistent:** Follows the financial foundation established in T13.1–T13.3, strictly preserving all ledger balance and transaction invariants.
- **Resilient to Concurrency:** Serializes concurrent purchases by the same buyer, handles cross-purchases between creators without deadlocks, and gracefully handles database constraint collisions.

```
                      Client Request: POST /api/games/purchase
                                { gameId: "g_123" }
                                         │
                                         ▼
                   ┌───────────────────────────────────────────┐
                   │  1. Auth & Input Validation               │
                   │     - Authenticate JWT (current_user)     │
                   │     - Authoritative buyer_id              │
                   │     - Reject if body.userId != current_id │
                   └─────────────────────┬─────────────────────┘
                                         ▼
                   ┌───────────────────────────────────────────┐
                   │  2. Catalog & Business Policy Checks       │
                   │     - Game exists                         │
                   │     - Game is published (is_published)   │
                   │     - Game is approved (review_status)    │
                   │     - Reject self-purchase (buyer==creator│
                   │     - Check already owned                 │
                   └─────────────────────┬─────────────────────┘
                                         ▼
                   ┌───────────────────────────────────────────┐
                   │  3. Deterministic Wallet Locking           │
                   │     - Target wallets:                     │
                   │       [buyer_id, creator_id, treasury_id] │
                   │     - Sort IDs alphabetically             │
                   │     - Acquire WITH FOR UPDATE in order    │
                   └─────────────────────┬─────────────────────┘
                                         ▼
                   ┌───────────────────────────────────────────┐
                   │  4. Financial Calculation & Validation    │
                   │     - Check wallet.balance >= game.price  │
                   │     - Calculate revenue split (integer //)│
                   │     - Snapshot GameVersion ID             │
                   └─────────────────────┬─────────────────────┘
                                         ▼
                   ┌───────────────────────────────────────────┐
                   │  5. Atomic Ledger Mutations               │
                   │     - Debit buyer wallet                  │
                   │     - Insert Purchase snapshot record     │
                   │     - Credit creator wallet (if > 0)      │
                   │     - Credit platform treasury (if > 0)   │
                   │     - Increment game plays_count          │
                   └─────────────────────┬─────────────────────┘
                                         ▼
                   ┌───────────────────────────────────────────┐
                   │  6. Commit & Specific Error Handling       │
                   │     - Commit transaction                  │
                   │     - Differentiate duplicate vs error    │
                   └───────────────────────────────────────────┘
```

---

## 2. EXACT FILES LIKELY TO CHANGE

| File | Nature of Change | Details |
|---|---|---|
| [`backend/app/routers/games.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/routers/games.py) | **Primary Modification** | Refactor `purchase_game()` to enforce deterministic wallet locking, catalog checks (`is_published`, `review_status`), self-purchase prevention, differentiated `IntegrityError` handling, and server-authoritative buyer resolution. |
| [`backend/app/schemas.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/app/schemas.py) | **Schema Update** | Make `userId` in `PurchaseIn` optional (`userId: Optional[str] = None`) to maintain backward compatibility while declaring `gameId` as the primary client payload. |
| [`backend/tests/test_t13_financial_foundation.py`](file:///Users/linhnguyen21/workspace/iq-kids-market/backend/tests/test_t13_financial_foundation.py) (or `test_t13_4_purchase_engine.py`) | **New Tests** | Add comprehensive unit, integration, and concurrency tests covering all T13.4 hardening rules. |

*Note: No changes required to frontend files (`PurchaseModal.tsx`, `api.ts`), database migrations, or classroom/live modules.*

---

## 3. TRANSACTION BOUNDARY

1. **Scope:** The entire purchase operation runs inside a single database transaction session provided by FastAPI `db: Session = Depends(get_db)`.
2. **Isolation Level:** PostgreSQL `READ COMMITTED` with explicit pessimistic row-level locking (`SELECT ... FOR UPDATE`).
3. **Commit Point:** A single explicit `db.commit()` at the conclusion of all debit, credit, purchase creation, and counter increment operations.
4. **Rollback Guarantee:**
   - Any unhandled exception or explicit HTTP error triggers immediate `db.rollback()` (handled via try-except or FastAPI dependency cleanup).
   - If an `IntegrityError` occurs on commit, `db.rollback()` is invoked immediately before responding to the client.

---

## 4. DETERMINISTIC WALLET LOCK ORDERING (DEADLOCK ELIMINATION)

To completely eliminate deadlocks between concurrent cross-purchases (e.g. Alice buying Bob's game while Bob buys Alice's game), locks must be acquired in a deterministic global order:

### Algorithm:
1. Identify all wallet accounts that may be modified during this transaction:
   ```python
   target_user_ids = {buyer_id}
   if has_eligible_creator and creator_amount > 0:
       target_user_ids.add(game.creator_id)
   if platform_amount > 0:
       target_user_ids.add(financial_service.SYSTEM_TREASURY_USER_ID)
   ```
2. Sort the unique IDs lexicographically (alphabetical order):
   ```python
   sorted_ids = sorted(list(target_user_ids))
   ```
3. Acquire `with_for_update()` row locks on all target wallets in `sorted_ids` order:
   ```python
   wallets = (
       db.query(models.Wallet)
       .filter(models.Wallet.user_id.in_(sorted_ids))
       .order_by(models.Wallet.user_id.asc())
       .with_for_update()
       .all()
   )
   wallet_map = {w.user_id: w for w in wallets}
   ```
4. If the platform treasury wallet does not exist yet, call `financial_service.ensure_platform_treasury(db)` and lock it deterministically.

**Mathematical Guarantee:** Since all transactions requesting multiple wallet locks acquire them in the exact same sequence ($U_1 < U_2 < U_3$), a circular wait graph ($T_1 \to T_2 \to T_1$) is mathematically impossible.

---

## 5. PURCHASE BUSINESS RULES

The purchase engine must enforce the following validation pipeline before mutating balances:

1. **Authentication:**
   `current_user` must be authenticated and valid (`get_current_user_required`).
2. **Authoritative Buyer:**
   `buyer_id = current_user.id`. If `body.userId` is provided and does not match `current_user.id`, reject with HTTP 403.
3. **Game Existence:**
   `game = db.get(models.Game, body.gameId)`. If not found, reject with HTTP 404.
4. **Catalog Publication & Approval:**
   ```python
   if not game.is_published or game.review_status != "approved":
       raise HTTPException(
           status_code=400,
           detail="Trò chơi này hiện chưa được mở bán trên Chợ Game!",
       )
   ```
5. **Self-Purchase Prevention:**
   ```python
   if game.creator_id and game.creator_id == buyer_id:
       raise HTTPException(
           status_code=400,
           detail="Bạn là tác giả của trò chơi này nên có toàn quyền sử dụng miễn phí, không cần mua!",
       )
   ```
6. **Duplicate Ownership:**
   ```python
   already = db.query(models.Purchase).filter_by(user_id=buyer_id, game_id=game.id).first()
   if already:
       raise HTTPException(
           status_code=400,
           detail="Bạn đã mua và sở hữu trò chơi này trước đó!",
       )
   ```
7. **Sufficient Balance:**
   If `game.price > 0`, `buyer_wallet.balance` must be $\ge \text{game.price}$. If insufficient, reject with HTTP 400.

---

## 6. GAMEVERSION SELECTION

- Resolve the active published snapshot via:
  ```python
  _, published_gv = schemas.resolve_game_version_content(game, db, is_creator_or_admin=False)
  game_version_id = published_gv.id if published_gv else None
  ```
- For modern published games, `published_gv` is guaranteed to exist.
- For legacy unversioned games (seed data), `game_version_id = None` is preserved for backward compatibility.
- The `Purchase` record saves `game_version_id` to establish an immutable historical link indicating which content version was purchased at sale time.
- Living gameplay continues to serve the latest published version via `/api/games/{id}`, allowing teachers/creators to publish improvements without breaking existing buyer licenses.

---

## 7. PRICE AUTHORITY

- The price is taken strictly from `game.price` on the database row.
- Any price in client payloads is discarded.
- Invariant: `game.price >= 0`.
- If `game.price == 0`, the purchase succeeds without wallet debit or credit operations, creating a valid `Purchase` record with `purchased_price = 0, creator_amount = 0, platform_amount = 0`.

---

## 8. REVENUE SNAPSHOT

- Loaded dynamically from `financial_service.get_creator_revenue_share_percent(db)`.
- Calculated via integer floor division:
  ```python
  creator_amount, platform_amount = financial_service.calculate_revenue_split(game.price, share_percent)
  ```
- Preserved immutably in `models.Purchase`:
  - `purchased_price`: `game.price`
  - `creator_id`: `game.creator_id` if eligible else `None`
  - `creator_revenue_share_percent`: `share_percent`
  - `creator_amount`: `creator_amount`
  - `platform_amount`: `platform_amount`
  - `currency`: `"VND"`

---

## 9. DUPLICATE PURCHASE POLICY

- **Rule:** A user can own a game at most once.
- **Primary Guard:** Application check `filter_by(user_id=buyer_id, game_id=game.id).first()`.
- **Database Invariant:** `UniqueConstraint("user_id", "game_id", name="uq_user_game_purchase")`.
- **Race Condition Behavior:** If concurrent requests arrive for the same user and game, the deterministic lock on the buyer's wallet serializes them. The second request detects the newly committed purchase and returns HTTP 400. If the lock is somehow bypassed, the DB unique constraint prevents duplicate rows.

---

## 10. CONCURRENCY HANDLING

1. **Same Buyer, Multiple Purchases:** Serialized cleanly via the buyer's wallet lock.
2. **Multiple Buyers, Same Game:** Each buyer locks their own wallet; creator and treasury wallets are locked in sorted order. If prices differ, revenue accumulates safely.
3. **Cross-Purchasing Creators:** Completely deadlock-free due to deterministic sorted lock acquisition.
4. **High Concurrency Treasury Updates:** Serialized cleanly at the `system_treasury` lock in the final position of the sorted lock sequence.

---

## 11. ROLLBACK & ERROR SEMANTICS

- Distinguish `IntegrityError` types:
  ```python
  try:
      db.commit()
  except IntegrityError as exc:
      db.rollback()
      err_str = str(exc.orig) if hasattr(exc, "orig") else str(exc)
      if "uq_user_game_purchase" in err_str:
          raise HTTPException(status_code=400, detail="Bạn đã mua và sở hữu trò chơi này trước đó!")
      elif "chk_wallet_balance_non_negative" in err_str:
          raise HTTPException(status_code=400, detail="Số dư ví không đủ để thực hiện giao dịch!")
      elif "chk_purchase_" in err_str:
          raise HTTPException(status_code=500, detail="Lỗi vi phạm ràng buộc tài chính của hệ thống!")
      else:
          raise HTTPException(status_code=400, detail="Giao dịch không hợp lệ hoặc đã tồn tại!")
  ```

---

## 12. SECURITY & IDOR MODEL

- `current_user` is extracted strictly from the validated JWT token.
- `buyer_id` is assigned strictly to `current_user.id`.
- Any attempt by non-admin users to supply a mismatching `body.userId` is rejected with HTTP 403.
- Wallets are loaded by internal IDs, preventing any IDOR manipulation.
- Platform Treasury account (`system_treasury`) has no password, role `"system"`, and cannot be targeted as a buyer.

---

## 13. TEST SUITE & VERIFICATION PLAN

Create a dedicated test file: `backend/tests/test_t13_4_purchase_engine.py` (or extend `test_t13_financial_foundation.py`):

1. **Unauthenticated Purchase:** Test request without JWT returns 401.
2. **UserId Spoofing:** Test non-admin user passing another user's ID returns 403.
3. **Unpublished Game:** Test purchasing game with `is_published=False` returns 400.
4. **Pending Review Game:** Test purchasing game with `review_status='pending_review'` returns 400.
5. **Rejected Game:** Test purchasing game with `review_status='rejected'` returns 400.
6. **Self-Purchase Prevention:** Test creator attempting to purchase their own game returns 400.
7. **Client Price Manipulation:** Test sending arbitrary price or split in payload is completely ignored.
8. **Insufficient Balance:** Test buying with balance < price returns 400 without mutating wallet.
9. **Zero-Price Game Purchase:** Test purchasing free game (`price=0`) succeeds without wallet debit and creates valid 0-amount snapshot.
10. **Duplicate Purchase:** Test buying an already owned game returns 400.
11. **Concurrent Duplicate Purchase:** Test 5 parallel requests for same game and buyer results in exactly 1 success, 4 rejections, and single price debit.
12. **Cross-Purchase Deadlock Elimination:** Test simultaneous mutual purchases between Creator A and Creator B completes without PostgreSQL deadlock (40P01).
13. **Revenue Split Conservation:** Test that creator credit + platform credit == buyer debit across all test purchases.
14. **Snapshot Immutability:** Test that modifying game price or revenue share after purchase does not alter existing purchase record.

---

## 14. DATABASE & MIGRATION IMPACT

- **MIGRATION REQUIRED: NO**
- Justification: All required database schema elements are already present in PostgreSQL from migrations 0001 through 0013:
  - `wallets.balance >= 0` check constraint
  - `wallet_transactions` ledger columns and non-zero check
  - `purchases` financial snapshot columns and split check constraints
  - `purchases.uq_user_game_purchase` unique constraint
  - `games.is_published` and `games.review_status` columns
- All T13.4 changes are pure backend application logic hardening.

---

## 15. ACCEPTANCE CRITERIA

- [ ] All 14 test scenarios in Section 13 pass consistently.
- [ ] No regression across existing 199 backend tests (total $\ge 210$ tests passing).
- [ ] TypeScript `npx tsc --noEmit` produces 0 errors.
- [ ] Production build `npm run build` succeeds cleanly.
- [ ] Git commit history remains clean and atomic.
