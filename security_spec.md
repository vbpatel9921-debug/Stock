# LamiTrack Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is denied for read and write.
2. **Owner Isolation & PII Separation**:
   - `users/{userId}` is strictly readable and writable only by `userId == request.auth.uid` or verified admin. Users cannot self-assign `admin` role.
   - All operational collections (`stockItems`, `issueOrders`, `readyBatches`, `dispatches`, `stockMovements`) enforce `resource.data.ownerId == request.auth.uid || isAdmin()` on `get` and `list` (never blanket `isSignedIn()` reads).
3. **Verified Identity & Immutability**:
   - All writes require `request.auth != null && request.auth.token.email_verified == true`.
   - `ownerId` and `createdAt` are immutable on update.
   - `createdAt == request.time` on create; `updatedAt == request.time` on update.
4. **Relational Integrity**:
   - `readyBatches`, `dispatches`, and `stockMovements` MUST reference an existing `stockItemId` belonging to the same owner (via `exists` / `existsAfter`).
5. **Terminal State Locking**:
   - `issueOrders` in `'dispatched'` or `'cancelled'` status cannot be modified by non-admins.
   - `readyBatches` in `'dispatched'` or `'returned'` status cannot be modified by non-admins.
   - `dispatches` and `stockMovements` are append-only immutable ledgers (no client updates).
6. **Strict Schema & Bounds**:
   - Every string enforces `.size()` limits; barcodes and `mfgDate` enforce regex; arrays (`issueOrders.items`) are bounded `1..15` with element type checks; `hasAll` + `hasOnly` block shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on StockItem**: Adding `isVerified: true` on `stockItems` create -> DENIED by `hasOnly`.
2. **Identity Spoofing on StockItem**: Setting `ownerId: "victim_uid"` while signed in as `attacker_uid` -> DENIED by `ownerId == request.auth.uid`.
3. **Email Spoofing Admin Bypass**: Token has `email: "vbpatel9921@gmail.com"` with `email_verified: false` -> DENIED by `email_verified == true`.
4. **PII Blanket Read**: Authenticated user B tries `get` on `/users/userA` -> DENIED by `isOwner(userId)`.
5. **Unscoped List Scrape**: Authenticated user B runs unfiltered `list` on `/stockItems` -> DENIED because `allow list` enforces `resource.data.ownerId == request.auth.uid`.
6. **ID Poisoning**: Creating `/stockItems/<200-char-invalid-id>` -> DENIED by `isValidId(itemId)`.
7. **Timestamp Forgery**: Creating `stockItems` with client timestamp `createdAt != request.time` -> DENIED by temporal check.
8. **Negative Quantity Poisoning**: Updating `availableSheets: -50` -> DENIED by `>= 0` constraint in `isValidStockItem`.
9. **Terminal State Violation**: Updating a `readyBatch` whose `status == 'dispatched'` back to `'ready'` -> DENIED by terminal lock.
10. **Orphaned Dispatch Record**: Creating a `dispatch` with nonexistent `stockItemId` -> DENIED by `exists(...)` / `existsAfter(...)`.
11. **Unbounded Array DoS**: Creating an `issueOrder` with 25 items in `items` array -> DENIED by `items.size() <= 15`.
12. **Immutable Ledger Tampering**: Attempting `update` on `dispatches/{id}` or `stockMovements/{id}` -> DENIED (`allow update: if false`).
