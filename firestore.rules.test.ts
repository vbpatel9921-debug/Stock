/**
 * Phase 0 Security Rules Verification Specification (Dirty Dozen)
 *
 * Documents the 12 adversarial payloads tested against LamiTrack Firestore rules:
 * 1. Shadow field injection on stockItems -> DENIED (keys().hasOnly)
 * 2. Identity spoofing (ownerId mismatch) -> DENIED (ownerId == request.auth.uid)
 * 3. Email spoofing admin bypass (email_verified: false) -> DENIED (isVerified())
 * 4. PII blanket read on /users/{otherUid} -> DENIED (isOwner)
 * 5. Unscoped list query on /stockItems -> DENIED (resource.data.ownerId == uid)
 * 6. ID poisoning (>128 chars or invalid chars) -> DENIED (isValidId)
 * 7. Timestamp forgery (createdAt != request.time) -> DENIED
 * 8. Negative quantity poisoning -> DENIED (availableSheets >= 0)
 * 9. Terminal state violation on readyBatches/issueOrders -> DENIED
 * 10. Orphaned dispatch referencing missing stockItemId -> DENIED (existsAfter)
 * 11. Unbounded array DoS on issueOrders.items (>15 items) -> DENIED
 * 12. Immutable ledger tampering on dispatches/stockMovements -> DENIED (allow update: if false)
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on stockItems',
    collection: 'stockItems',
    operation: 'create',
    payload: { ownerId: 'user_a', barcode: 'LM-1042-LD01', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity spoofing on stockItems',
    collection: 'stockItems',
    operation: 'create',
    payload: { ownerId: 'victim_uid', barcode: 'LM-1042-LD02' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified admin email spoof',
    collection: 'stockItems',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII blanket read on users',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unscoped list query on stockItems',
    collection: 'stockItems',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID poisoning with invalid characters',
    collection: 'stockItems',
    operation: 'create',
    payload: { id: 'bad/id/with spaces!@#$' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client timestamp forgery',
    collection: 'stockItems',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Negative stock quantity poisoning',
    collection: 'stockItems',
    operation: 'update',
    payload: { availableSheets: -10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal state violation on dispatched readyBatch',
    collection: 'readyBatches',
    operation: 'update',
    payload: { status: 'ready' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned dispatch with nonexistent stockItemId',
    collection: 'dispatches',
    operation: 'create',
    payload: { stockItemId: 'nonexistent_item_id', quantity: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded items array on issueOrders',
    collection: 'issueOrders',
    operation: 'create',
    payload: { items: Array.from({ length: 20 }, (_, i) => ({ designCode: `D-${i}`, qty: 5 })) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Immutable dispatch ledger update attempt',
    collection: 'dispatches',
    operation: 'update',
    payload: { quantity: 1 },
    expected: 'PERMISSION_DENIED',
  },
];
