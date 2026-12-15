import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  collection,
  getDocs,
  limit,
  query,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuditLogEntry,
  ErpState,
  ImmutableProductionEvent,
  QrScanLogEntry,
  TallySyncQueueItem,
} from './types';

type ShardKey =
  | 'master_users'
  | 'purchase_inventory'
  | 'production_press'
  | 'qr_bundles'
  | 'sales_dispatch'
  | 'tally_hr';

const SHARD_KEYS: ShardKey[] = [
  'master_users',
  'purchase_inventory',
  'production_press',
  'qr_bundles',
  'sales_dispatch',
  'tally_hr',
];

function extractShard(state: ErpState, key: ShardKey): Record<string, unknown> {
  switch (key) {
    case 'master_users':
      return {
        users: state.users,
        folders: state.folders,
        designs: state.designs,
        masterSettings: state.masterSettings,
      };
    case 'purchase_inventory':
      return {
        rawMaterials: state.rawMaterials,
        grns: state.grns,
        purchaseOrders: state.purchaseOrders,
        godownStocks: state.godownStocks,
        godownMovements: state.godownMovements,
      };
    case 'production_press':
      return {
        resinStock: state.resinStock,
        resinBatches: state.resinBatches,
        standardKraftSheets: state.standardKraftSheets,
        impregnationRuns: state.impregnationRuns,
        acRoomBatches: state.acRoomBatches,
        climateLogs: state.climateLogs,
        pressIssueSlips: state.pressIssueSlips,
        productionJobs: state.productionJobs,
        pressBatches: state.pressBatches,
        qcSortings: state.qcSortings,
      };
    case 'qr_bundles':
      return {
        qrStickers: state.qrStickers,
        bundles: state.bundles,
        productionEvents: state.productionEvents,
        qrScanLogs: state.qrScanLogs,
      };
    case 'sales_dispatch':
      return {
        warehouseStock: state.warehouseStock,
        orders: state.orders,
        parties: state.parties,
        partyLedger: state.partyLedger,
        quotations: state.quotations,
      };
    case 'tally_hr':
      return {
        tallyMappings: state.tallyMappings,
        tallySyncQueue: state.tallySyncQueue,
        employees: state.employees,
        attendance: state.attendance,
        auditLogs: state.auditLogs,
      };
  }
}

export async function loadErpStateFromCloud(): Promise<Partial<ErpState> | null> {
  if (!auth.currentUser) return null;
  try {
    const q = query(collection(db, 'erpStateShards'), limit(10));
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const merged: Partial<ErpState> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.payloadJson === 'string') {
        try {
          const parsed = JSON.parse(data.payloadJson) as Partial<ErpState>;
          Object.assign(merged, parsed);
        } catch {
          // ignore malformed shard
        }
      }
    });
    return Object.keys(merged).length > 0 ? merged : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'erpStateShards');
    return null;
  }
}

export async function saveErpStateToCloud(
  state: ErpState,
  updatedBy: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Not signed in to Firebase Cloud.' };

  try {
    await Promise.all(
      SHARD_KEYS.map(async (shardKey) => {
        const ref = doc(db, 'erpStateShards', shardKey);
        const existing = await getDoc(ref);
        const payloadJson = JSON.stringify(extractShard(state, shardKey));
        if (payloadJson.length > 880000) {
          throw new Error(`Shard ${shardKey} exceeds compact document limit.`);
        }
        if (existing.exists()) {
          await setDoc(
            ref,
            {
              ownerId: existing.data().ownerId || user.uid,
              shardKey,
              payloadJson,
              updatedBy: updatedBy.slice(0, 120),
              schemaVersion: 1,
              createdAt: existing.data().createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: false }
          );
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            shardKey,
            payloadJson,
            updatedBy: updatedBy.slice(0, 120),
            schemaVersion: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      })
    );
    return { ok: true };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, 'erpStateShards');
    return { ok: false, error: info.error };
  }
}

export async function appendImmutableProductionEventCloud(ev: ImmutableProductionEvent): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(doc(db, 'erpProductionEvents', ev.id), {
      ownerId: user.uid,
      loadId: ev.loadId.slice(0, 80),
      eventType: ev.eventType,
      department: ev.department.slice(0, 80),
      actorName: ev.actorName.slice(0, 100),
      details: ev.details.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `erpProductionEvents/${ev.id}`);
  }
}

export async function appendImmutableQrScanLogCloud(entry: QrScanLogEntry): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(doc(db, 'erpQrScanLogs', entry.id), {
      ownerId: user.uid,
      qrId: entry.qrId.slice(0, 120),
      scanSource: entry.scanSource,
      scannerName: entry.scannerName.slice(0, 100),
      details: entry.details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `erpQrScanLogs/${entry.id}`);
  }
}

export async function appendImmutableTallySyncLogCloud(item: TallySyncQueueItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const statusMap: Record<TallySyncQueueItem['status'], string> = {
    'Pending Approval': 'QUEUED',
    'Approved Ready': 'QUEUED',
    'Synced Verified': 'SYNCED_VERIFIED',
    Failed: 'FAILED',
  };
  const logId = `tlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'erpTallySyncLogs', logId), {
      ownerId: user.uid,
      idempotencyKey: item.idempotencyKey.slice(0, 100),
      voucherType: item.voucherType,
      referenceNo: item.voucherNo.slice(0, 60),
      approvedBy: (item.approvedBy || 'Pending').slice(0, 100),
      amount: Number(item.amount) || 0,
      status: statusMap[item.status] || 'QUEUED',
      summary: (item.lastError || item.narration || 'Tally sync event').slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `erpTallySyncLogs/${logId}`);
  }
}

export async function appendImmutableAuditLogCloud(entry: AuditLogEntry): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(doc(db, 'erpAuditLogs', entry.id), {
      ownerId: user.uid,
      actorName: entry.actorName.slice(0, 100),
      actorRole: entry.actorRole.slice(0, 80),
      moduleKey: String(entry.moduleKey).slice(0, 60),
      action: entry.action.slice(0, 80),
      entityRef: (entry.entityRef || '').slice(0, 100),
      details: entry.details.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `erpAuditLogs/${entry.id}`);
  }
}
