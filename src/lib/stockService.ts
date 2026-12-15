import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, getSecondaryAuth } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import type {
  DepartmentRole,
  IssueOrderLineItem,
  LaminateFinish,
  LaminateThickness,
  OrderPriority,
  OrderStatus,
  PressPlan,
  PressPlanStatus,
  PressShift,
  ReadyBatch,
  SheetGrade,
  SheetSize,
  StockItem,
  StockStatus,
} from '../types/inventory';

export function computeStockStatus(availableSheets: number, reorderLevel: number): StockStatus {
  if (availableSheets <= 0) return 'out_of_stock';
  if (availableSheets <= reorderLevel) return 'low_stock';
  return 'in_stock';
}

export function sanitizeBarcode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 64);
  return cleaned.length >= 3 ? cleaned : `LM-${Date.now().toString().slice(-6)}`;
}

export function generateBarcodeValue(designCode: string, loadNo: string): string {
  const d = designCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  const l = loadNo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 14);
  return sanitizeBarcode(`LM-${d || 'SKU'}-${l || Date.now().toString().slice(-5)}`);
}

export function formatMfgDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Warehouse Operator').slice(0, 100),
        email: (user.email || 'operator@lamitrack.local').slice(0, 200),
        role: 'staff',
        warehouseName: 'Main Laminate Godown',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export interface AddStockInput {
  barcode?: string;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  thickness: LaminateThickness;
  sheetSize: SheetSize;
  mfgDate: string;
  mfgTime?: string;
  loadNo: string;
  rackLocation: string;
  quantity: number;
  reorderLevel: number;
  grade?: SheetGrade;
  pressPlanId?: string;
  notes?: string;
}

export async function addStockLoad(uid: string, input: AddStockInput): Promise<string> {
  const qty = Math.max(1, Math.floor(Number(input.quantity) || 0));
  const reorder = Math.max(0, Math.floor(Number(input.reorderLevel) || 0));
  const designCode = input.designCode.trim().slice(0, 40);
  const designName = input.designName.trim().slice(0, 100);
  const loadNo = input.loadNo.trim().toUpperCase().slice(0, 40);
  const rackLocation = input.rackLocation.trim().slice(0, 40);
  const barcode = input.barcode?.trim()
    ? sanitizeBarcode(input.barcode.trim())
    : generateBarcodeValue(designCode, loadNo);
  const status = computeStockStatus(qty, reorder);

  const stockRef = doc(collection(db, 'stockItems'));
  const moveRef = doc(collection(db, 'stockMovements'));

  const stockPayload: Record<string, unknown> = {
    ownerId: uid,
    barcode,
    designCode,
    designName,
    finish: input.finish,
    thickness: input.thickness,
    sheetSize: input.sheetSize,
    mfgDate: input.mfgDate,
    mfgTime: (input.mfgTime?.trim() || getCurrentTimeHHMM()).slice(0, 10),
    loadNo,
    rackLocation,
    totalSheets: qty,
    availableSheets: qty,
    readySheets: 0,
    dispatchedSheets: 0,
    reorderLevel: reorder,
    status,
    grade: input.grade || 'A',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.pressPlanId?.trim()) {
    stockPayload.pressPlanId = input.pressPlanId.trim().slice(0, 128);
  }
  if (input.notes?.trim()) {
    stockPayload.notes = input.notes.trim().slice(0, 300);
  }

  const batch = writeBatch(db);
  batch.set(stockRef, stockPayload);
  batch.set(moveRef, {
    ownerId: uid,
    stockItemId: stockRef.id,
    type: 'stock_in',
    barcode,
    designCode,
    loadNo,
    mfgDate: input.mfgDate,
    quantity: qty,
    referenceNo: loadNo,
    note: `New press load received at ${rackLocation}`.slice(0, 250),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return stockRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stockItems/${stockRef.id}`);
  }
}

export async function topUpStockLoad(
  uid: string,
  item: StockItem,
  addedQty: number,
  note?: string
): Promise<void> {
  const qty = Math.max(1, Math.floor(Number(addedQty) || 0));
  const nextTotal = item.totalSheets + qty;
  const nextAvailable = item.availableSheets + qty;
  const nextStatus = computeStockStatus(nextAvailable, item.reorderLevel);

  const stockRef = doc(db, 'stockItems', item.id);
  const moveRef = doc(collection(db, 'stockMovements'));
  const batch = writeBatch(db);

  batch.update(stockRef, {
    totalSheets: nextTotal,
    availableSheets: nextAvailable,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  batch.set(moveRef, {
    ownerId: uid,
    stockItemId: item.id,
    type: 'stock_in',
    barcode: item.barcode,
    designCode: item.designCode,
    loadNo: item.loadNo,
    mfgDate: item.mfgDate,
    quantity: qty,
    referenceNo: item.loadNo,
    note: (note?.trim() || `Added ${qty} sheets to existing load ${item.loadNo}`).slice(0, 250),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stockItems/${item.id}`);
  }
}

export async function updateStockMetadata(
  item: StockItem,
  updates: { designName: string; rackLocation: string; reorderLevel: number; notes: string }
): Promise<void> {
  const reorder = Math.max(0, Math.floor(Number(updates.reorderLevel) || 0));
  const nextStatus = computeStockStatus(item.availableSheets, reorder);
  const stockRef = doc(db, 'stockItems', item.id);

  try {
    await updateDoc(stockRef, {
      designName: updates.designName.trim().slice(0, 100),
      rackLocation: updates.rackLocation.trim().slice(0, 40),
      reorderLevel: reorder,
      notes: updates.notes.trim().slice(0, 300),
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stockItems/${item.id}`);
  }
}

export async function deleteStockLoad(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stockItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stockItems/${itemId}`);
  }
}

export interface StageReadyInput {
  quantity: number;
  bundleCount: number;
  stagingBay: string;
  partyName?: string;
  issueOrderId?: string;
  orderNo?: string;
}

export async function stageReadyMaterial(
  uid: string,
  item: StockItem,
  input: StageReadyInput
): Promise<string> {
  const qty = Math.max(1, Math.floor(Number(input.quantity) || 0));
  if (qty > item.availableSheets) {
    throw new Error(`Only ${item.availableSheets} available sheets left in load ${item.loadNo}.`);
  }

  const bundles = Math.max(1, Math.floor(Number(input.bundleCount) || 1));
  const nextAvailable = item.availableSheets - qty;
  const nextReady = item.readySheets + qty;
  const nextStatus = computeStockStatus(nextAvailable, item.reorderLevel);

  const stockRef = doc(db, 'stockItems', item.id);
  const readyRef = doc(collection(db, 'readyBatches'));
  const moveRef = doc(collection(db, 'stockMovements'));

  const readyPayload: Record<string, unknown> = {
    ownerId: uid,
    stockItemId: item.id,
    barcode: item.barcode,
    designCode: item.designCode,
    designName: item.designName,
    finish: item.finish,
    thickness: item.thickness,
    mfgDate: item.mfgDate,
    loadNo: item.loadNo,
    quantity: qty,
    bundleCount: bundles,
    stagingBay: input.stagingBay.trim().slice(0, 40),
    status: 'ready',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.partyName?.trim()) {
    readyPayload.partyName = input.partyName.trim().slice(0, 120);
  }
  if (input.issueOrderId?.trim()) {
    readyPayload.issueOrderId = input.issueOrderId.trim().slice(0, 128);
  }
  if (input.orderNo?.trim()) {
    readyPayload.orderNo = input.orderNo.trim().slice(0, 40);
  }

  const batch = writeBatch(db);
  batch.update(stockRef, {
    availableSheets: nextAvailable,
    readySheets: nextReady,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  batch.set(readyRef, readyPayload);
  batch.set(moveRef, {
    ownerId: uid,
    stockItemId: item.id,
    type: 'marked_ready',
    barcode: item.barcode,
    designCode: item.designCode,
    loadNo: item.loadNo,
    mfgDate: item.mfgDate,
    quantity: qty,
    referenceNo: (input.orderNo?.trim() || input.stagingBay.trim()).slice(0, 60),
    note: `Staged ${qty} sheets (${bundles} bundles) at ${input.stagingBay.trim()}`.slice(0, 250),
    createdAt: serverTimestamp(),
  });

  if (input.issueOrderId?.trim()) {
    batch.update(doc(db, 'issueOrders', input.issueOrderId.trim()), {
      status: 'ready',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return readyRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `readyBatches/${readyRef.id}`);
  }
}

export async function returnReadyBatchToStock(
  uid: string,
  readyBatch: ReadyBatch,
  item: StockItem
): Promise<void> {
  const nextAvailable = item.availableSheets + readyBatch.quantity;
  const nextReady = Math.max(0, item.readySheets - readyBatch.quantity);
  const nextStatus = computeStockStatus(nextAvailable, item.reorderLevel);

  const batch = writeBatch(db);
  batch.update(doc(db, 'readyBatches', readyBatch.id), {
    status: 'returned',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'stockItems', item.id), {
    availableSheets: nextAvailable,
    readySheets: nextReady,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'stockMovements')), {
    ownerId: uid,
    stockItemId: item.id,
    type: 'returned_to_stock',
    barcode: item.barcode,
    designCode: item.designCode,
    loadNo: item.loadNo,
    mfgDate: item.mfgDate,
    quantity: readyBatch.quantity,
    referenceNo: readyBatch.stagingBay,
    note: `Returned ${readyBatch.quantity} ready sheets from ${readyBatch.stagingBay} to rack ${item.rackLocation}`.slice(0, 250),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `readyBatches/${readyBatch.id}`);
  }
}

export interface DispatchInput {
  challanNo: string;
  partyName: string;
  vehicleNo?: string;
  driverName?: string;
  quantity: number;
  notes?: string;
  issueOrderId?: string;
}

export async function dispatchFromReadyBatch(
  uid: string,
  readyBatch: ReadyBatch,
  item: StockItem,
  input: DispatchInput
): Promise<string> {
  const qty = readyBatch.quantity;
  const nextReady = Math.max(0, item.readySheets - qty);
  const nextDispatched = item.dispatchedSheets + qty;

  const dispatchRef = doc(collection(db, 'dispatches'));
  const batch = writeBatch(db);

  batch.update(doc(db, 'readyBatches', readyBatch.id), {
    status: 'dispatched',
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'stockItems', item.id), {
    readySheets: nextReady,
    dispatchedSheets: nextDispatched,
    updatedAt: serverTimestamp(),
  });

  const dispatchPayload: Record<string, unknown> = {
    ownerId: uid,
    challanNo: input.challanNo.trim().toUpperCase().slice(0, 40),
    partyName: input.partyName.trim().slice(0, 120),
    stockItemId: item.id,
    readyBatchId: readyBatch.id,
    barcode: item.barcode,
    designCode: item.designCode,
    designName: item.designName,
    finish: item.finish,
    thickness: item.thickness,
    mfgDate: item.mfgDate,
    loadNo: item.loadNo,
    quantity: qty,
    source: 'ready_material',
    createdAt: serverTimestamp(),
  };

  if (input.vehicleNo?.trim()) dispatchPayload.vehicleNo = input.vehicleNo.trim().toUpperCase().slice(0, 40);
  if (input.driverName?.trim()) dispatchPayload.driverName = input.driverName.trim().slice(0, 80);
  if (input.notes?.trim()) dispatchPayload.notes = input.notes.trim().slice(0, 300);
  const linkedOrder = input.issueOrderId?.trim() || readyBatch.issueOrderId?.trim();
  if (linkedOrder) {
    dispatchPayload.issueOrderId = linkedOrder.slice(0, 128);
    batch.update(doc(db, 'issueOrders', linkedOrder), {
      status: 'dispatched',
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(dispatchRef, dispatchPayload);
  batch.set(doc(collection(db, 'stockMovements')), {
    ownerId: uid,
    stockItemId: item.id,
    type: 'dispatched',
    barcode: item.barcode,
    designCode: item.designCode,
    loadNo: item.loadNo,
    mfgDate: item.mfgDate,
    quantity: qty,
    referenceNo: input.challanNo.trim().toUpperCase().slice(0, 60),
    note: `Dispatched to ${input.partyName.trim()} from Ready Bay ${readyBatch.stagingBay}`.slice(0, 250),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return dispatchRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `dispatches/${dispatchRef.id}`);
  }
}

export async function dispatchDirectFromStock(
  uid: string,
  item: StockItem,
  input: DispatchInput
): Promise<string> {
  const qty = Math.max(1, Math.floor(Number(input.quantity) || 0));
  if (qty > item.availableSheets) {
    throw new Error(`Only ${item.availableSheets} available sheets in load ${item.loadNo}.`);
  }

  const nextAvailable = item.availableSheets - qty;
  const nextDispatched = item.dispatchedSheets + qty;
  const nextStatus = computeStockStatus(nextAvailable, item.reorderLevel);

  const dispatchRef = doc(collection(db, 'dispatches'));
  const batch = writeBatch(db);

  batch.update(doc(db, 'stockItems', item.id), {
    availableSheets: nextAvailable,
    dispatchedSheets: nextDispatched,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  const dispatchPayload: Record<string, unknown> = {
    ownerId: uid,
    challanNo: input.challanNo.trim().toUpperCase().slice(0, 40),
    partyName: input.partyName.trim().slice(0, 120),
    stockItemId: item.id,
    barcode: item.barcode,
    designCode: item.designCode,
    designName: item.designName,
    finish: item.finish,
    thickness: item.thickness,
    mfgDate: item.mfgDate,
    loadNo: item.loadNo,
    quantity: qty,
    source: 'direct_stock',
    createdAt: serverTimestamp(),
  };

  if (input.vehicleNo?.trim()) dispatchPayload.vehicleNo = input.vehicleNo.trim().toUpperCase().slice(0, 40);
  if (input.driverName?.trim()) dispatchPayload.driverName = input.driverName.trim().slice(0, 80);
  if (input.notes?.trim()) dispatchPayload.notes = input.notes.trim().slice(0, 300);
  if (input.issueOrderId?.trim()) {
    dispatchPayload.issueOrderId = input.issueOrderId.trim().slice(0, 128);
    batch.update(doc(db, 'issueOrders', input.issueOrderId.trim()), {
      status: 'dispatched',
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(dispatchRef, dispatchPayload);
  batch.set(doc(collection(db, 'stockMovements')), {
    ownerId: uid,
    stockItemId: item.id,
    type: 'dispatched',
    barcode: item.barcode,
    designCode: item.designCode,
    loadNo: item.loadNo,
    mfgDate: item.mfgDate,
    quantity: qty,
    referenceNo: input.challanNo.trim().toUpperCase().slice(0, 60),
    note: `Direct dispatch to ${input.partyName.trim()}`.slice(0, 250),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return dispatchRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `dispatches/${dispatchRef.id}`);
  }
}

export interface CreateIssueOrderInput {
  orderNo: string;
  partyName: string;
  city?: string;
  contactPhone?: string;
  transportName?: string;
  orderDate?: string;
  orderTime?: string;
  priority: OrderPriority;
  dueDate?: string;
  notes?: string;
  createdByName?: string;
  items: IssueOrderLineItem[];
}

export interface UpdateIssueOrderInput {
  partyName: string;
  city?: string;
  contactPhone?: string;
  transportName?: string;
  orderDate?: string;
  orderTime?: string;
  priority: OrderPriority;
  status: OrderStatus;
  dueDate?: string;
  notes?: string;
  items: IssueOrderLineItem[];
}

function sanitizeOrderLineItems(items: IssueOrderLineItem[]): IssueOrderLineItem[] {
  return items.slice(0, 15).map((line) => ({
    designCode: line.designCode.trim().slice(0, 40),
    designName: (line.designName.trim() || line.designCode.trim()).slice(0, 100),
    finish: (line.finish.trim() || 'Suede (SF)').slice(0, 40),
    thickness: (line.thickness.trim() || '1.0mm').slice(0, 20),
    ...(line.sheetSize?.trim() ? { sheetSize: line.sheetSize.trim().slice(0, 30) } : {}),
    ...(line.grade ? { grade: line.grade } : {}),
    requestedQty: Math.max(1, Math.min(50000, Math.floor(Number(line.requestedQty) || 1))),
    ...(line.stockItemId ? { stockItemId: line.stockItemId } : {}),
    ...(line.loadNo ? { loadNo: line.loadNo.trim().slice(0, 40) } : {}),
    ...(line.barcode ? { barcode: line.barcode.trim().slice(0, 64) } : {}),
  }));
}

export async function createIssueOrder(uid: string, input: CreateIssueOrderInput): Promise<string> {
  const cleanItems = sanitizeOrderLineItems(input.items).filter((i) => i.designCode.length > 0);

  if (cleanItems.length === 0) {
    throw new Error('At least one laminate item is required for an Order.');
  }

  const totalRequestedSheets = cleanItems.reduce((sum, i) => sum + i.requestedQty, 0);
  const orderRef = doc(collection(db, 'issueOrders'));

  const payload: Record<string, unknown> = {
    ownerId: uid,
    orderNo: input.orderNo.trim().toUpperCase().slice(0, 40),
    partyName: input.partyName.trim().slice(0, 120),
    priority: input.priority,
    status: 'pending',
    items: cleanItems,
    totalRequestedSheets,
    orderDate: (input.orderDate?.trim() || new Date().toISOString().slice(0, 10)).slice(0, 10),
    orderTime: (input.orderTime?.trim() || getCurrentTimeHHMM()).slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.city?.trim()) payload.city = input.city.trim().slice(0, 80);
  if (input.contactPhone?.trim()) payload.contactPhone = input.contactPhone.trim().slice(0, 30);
  if (input.transportName?.trim()) payload.transportName = input.transportName.trim().slice(0, 80);
  if (input.dueDate?.trim()) payload.dueDate = input.dueDate.trim().slice(0, 10);
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 400);
  if (input.createdByName?.trim()) payload.createdByName = input.createdByName.trim().slice(0, 80);

  try {
    await setDoc(orderRef, payload);
    return orderRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `issueOrders/${orderRef.id}`);
  }
}

export async function updateIssueOrder(
  orderId: string,
  input: UpdateIssueOrderInput
): Promise<void> {
  const cleanItems = sanitizeOrderLineItems(input.items).filter((i) => i.designCode.length > 0);

  if (cleanItems.length === 0) {
    throw new Error('At least one laminate item is required in the order.');
  }

  const partyName = input.partyName.trim().slice(0, 120);
  if (!partyName) {
    throw new Error('Party / Dealer Name is required.');
  }

  const totalRequestedSheets = cleanItems.reduce((sum, i) => sum + i.requestedQty, 0);

  const payload: Record<string, unknown> = {
    partyName,
    city: (input.city || '').trim().slice(0, 80),
    contactPhone: (input.contactPhone || '').trim().slice(0, 30),
    transportName: (input.transportName || '').trim().slice(0, 80),
    orderDate: (input.orderDate || new Date().toISOString().slice(0, 10)).trim().slice(0, 10),
    orderTime: (input.orderTime || getCurrentTimeHHMM()).trim().slice(0, 10),
    priority: input.priority,
    status: input.status,
    dueDate: (input.dueDate || '').trim().slice(0, 10),
    notes: (input.notes || '').trim().slice(0, 400),
    items: cleanItems,
    totalRequestedSheets,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'issueOrders', orderId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `issueOrders/${orderId}`);
  }
}

export async function updateIssueOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'issueOrders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `issueOrders/${orderId}`);
  }
}

export async function deleteIssueOrder(orderId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'issueOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `issueOrders/${orderId}`);
  }
}

export interface DesignMasterInput {
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  thickness: LaminateThickness;
  sheetSize: SheetSize;
  defaultRack?: string;
  defaultReorderLevel: number;
  category?: string;
  notes?: string;
}

export async function addDesignMaster(uid: string, input: DesignMasterInput): Promise<string> {
  const designRef = doc(collection(db, 'designMasters'));
  const reorder = Math.max(0, Math.floor(Number(input.defaultReorderLevel) || 0));

  const payload: Record<string, unknown> = {
    ownerId: uid,
    designCode: input.designCode.trim().toUpperCase().slice(0, 40),
    designName: input.designName.trim().slice(0, 100),
    finish: input.finish,
    thickness: input.thickness,
    sheetSize: input.sheetSize,
    defaultReorderLevel: reorder,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.defaultRack?.trim()) {
    payload.defaultRack = input.defaultRack.trim().slice(0, 40);
  }
  if (input.category?.trim()) {
    payload.category = input.category.trim().slice(0, 60);
  }
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim().slice(0, 300);
  }

  try {
    await setDoc(designRef, payload);
    return designRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `designMasters/${designRef.id}`);
  }
}

export async function addDesignMastersBulk(
  uid: string,
  entries: DesignMasterInput[]
): Promise<number> {
  const validEntries = entries
    .filter((e) => e.designCode.trim().length > 0 && e.designName.trim().length > 0)
    .slice(0, 50);

  if (validEntries.length === 0) return 0;

  const batch = writeBatch(db);
  for (const input of validEntries) {
    const designRef = doc(collection(db, 'designMasters'));
    const reorder = Math.max(0, Math.floor(Number(input.defaultReorderLevel) || 0));
    const payload: Record<string, unknown> = {
      ownerId: uid,
      designCode: input.designCode.trim().toUpperCase().slice(0, 40),
      designName: input.designName.trim().slice(0, 100),
      finish: input.finish,
      thickness: input.thickness,
      sheetSize: input.sheetSize,
      defaultReorderLevel: reorder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.defaultRack?.trim()) payload.defaultRack = input.defaultRack.trim().slice(0, 40);
    if (input.category?.trim()) payload.category = input.category.trim().slice(0, 60);
    if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 300);
    batch.set(designRef, payload);
  }

  try {
    await batch.commit();
    return validEntries.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'designMasters');
  }
}

export async function updateDesignMaster(
  designId: string,
  input: DesignMasterInput
): Promise<void> {
  const reorder = Math.max(0, Math.floor(Number(input.defaultReorderLevel) || 0));
  const payload: Record<string, unknown> = {
    designCode: input.designCode.trim().toUpperCase().slice(0, 40),
    designName: input.designName.trim().slice(0, 100),
    finish: input.finish,
    thickness: input.thickness,
    sheetSize: input.sheetSize,
    defaultRack: (input.defaultRack || '').trim().slice(0, 40),
    defaultReorderLevel: reorder,
    category: (input.category || '').trim().slice(0, 60),
    notes: (input.notes || '').trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'designMasters', designId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `designMasters/${designId}`);
  }
}

export async function deleteDesignMaster(designId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'designMasters', designId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `designMasters/${designId}`);
  }
}

function sanitizeMasterList(items: string[], maxLen: number, fallback: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of items) {
    const val = raw.trim().slice(0, maxLen);
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(val);
    if (cleaned.length >= 60) break;
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function saveMasterSettings(
  uid: string,
  nextLists: {
    finishes: string[];
    thicknesses: string[];
    sheetSizes: string[];
    categories: string[];
  },
  docExists: boolean,
  settingsDocId = 'company'
): Promise<void> {
  const ref = doc(db, 'masterSettings', settingsDocId);
  const finishes = sanitizeMasterList(nextLists.finishes, 40, ['Suede (SF)']);
  const thicknesses = sanitizeMasterList(nextLists.thicknesses, 25, ['1.0mm']);
  const sheetSizes = sanitizeMasterList(nextLists.sheetSizes, 30, ['8x4 ft']);
  const categories = sanitizeMasterList(nextLists.categories, 60, ['Woodgrain']);

  try {
    if (docExists) {
      await updateDoc(ref, {
        finishes,
        thicknesses,
        sheetSizes,
        categories,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        finishes,
        thicknesses,
        sheetSizes,
        categories,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      docExists ? OperationType.UPDATE : OperationType.CREATE,
      `masterSettings/${settingsDocId}`
    );
  }
}

export interface CreatePressPlanInput {
  planNo: string;
  loadNo: string;
  pressMachine: string;
  shift: PressShift;
  mfgDate: string;
  pressTime?: string;
  operatorName?: string;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  thickness: LaminateThickness;
  sheetSize: SheetSize;
  plannedSheets: number;
  rackLocationA?: string;
  rackLocationBSuper?: string;
  rackLocationB?: string;
  rackLocationC?: string;
  rackLocationBabal?: string;
  notes?: string;
}

export async function createPressPlan(uid: string, input: CreatePressPlanInput): Promise<string> {
  const planRef = doc(collection(db, 'pressPlans'));
  const designCode = input.designCode.trim().toUpperCase().slice(0, 40);
  const loadNo = input.loadNo.trim().toUpperCase().slice(0, 40);
  const plannedSheets = Math.max(1, Math.min(100000, Math.floor(Number(input.plannedSheets) || 1)));
  const barcode = generateBarcodeValue(designCode, loadNo);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    planNo: input.planNo.trim().toUpperCase().slice(0, 40),
    loadNo,
    pressMachine: input.pressMachine.trim().slice(0, 40) || 'Press #1',
    shift: input.shift,
    mfgDate: input.mfgDate,
    pressTime: (input.pressTime?.trim() || getCurrentTimeHHMM()).slice(0, 10),
    barcode,
    designCode,
    designName: input.designName.trim().slice(0, 100),
    finish: input.finish.trim().slice(0, 40),
    thickness: input.thickness.trim().slice(0, 25),
    sheetSize: input.sheetSize.trim().slice(0, 30),
    plannedSheets,
    stickersPrinted: 0,
    gradeASheets: 0,
    gradeBSuperSheets: 0,
    gradeBSheets: 0,
    gradeCSheets: 0,
    gradeBabalSheets: 0,
    rejectSheets: 0,
    status: 'planned' as PressPlanStatus,
    postedToStock: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.operatorName?.trim()) {
    payload.operatorName = input.operatorName.trim().slice(0, 80);
  }
  if (input.rackLocationA?.trim()) payload.rackLocationA = input.rackLocationA.trim().slice(0, 40);
  if (input.rackLocationBSuper?.trim()) {
    payload.rackLocationBSuper = input.rackLocationBSuper.trim().slice(0, 40);
  }
  if (input.rackLocationB?.trim()) payload.rackLocationB = input.rackLocationB.trim().slice(0, 40);
  if (input.rackLocationC?.trim()) payload.rackLocationC = input.rackLocationC.trim().slice(0, 40);
  if (input.rackLocationBabal?.trim()) {
    payload.rackLocationBabal = input.rackLocationBabal.trim().slice(0, 40);
  }
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 300);

  try {
    await setDoc(planRef, payload);
    return planRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pressPlans/${planRef.id}`);
  }
}

export async function recordPressStickersPrinted(
  plan: PressPlan,
  stickerCount: number
): Promise<void> {
  const nextCount = Math.max(
    plan.stickersPrinted,
    Math.min(100000, Math.floor(Number(stickerCount) || plan.plannedSheets))
  );
  const nextStatus: PressPlanStatus =
    plan.status === 'planned' ? 'sticker_printed' : plan.status;

  try {
    await updateDoc(doc(db, 'pressPlans', plan.id), {
      stickersPrinted: nextCount,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pressPlans/${plan.id}`);
  }
}

export interface SortingUpdateInput {
  gradeASheets: number;
  gradeBSuperSheets: number;
  gradeBSheets: number;
  gradeCSheets: number;
  gradeBabalSheets: number;
  rejectSheets: number;
  sortingTime?: string;
  rackLocationA?: string;
  rackLocationBSuper?: string;
  rackLocationB?: string;
  rackLocationC?: string;
  rackLocationBabal?: string;
  sorterName?: string;
  notes?: string;
  markCompleted?: boolean;
}

function clampSheetCount(n: number): number {
  return Math.max(0, Math.min(100000, Math.floor(Number(n) || 0)));
}

export async function savePressPlanSorting(
  plan: PressPlan,
  input: SortingUpdateInput
): Promise<void> {
  const gradeA = clampSheetCount(input.gradeASheets);
  const gradeBSuper = clampSheetCount(input.gradeBSuperSheets);
  const gradeB = clampSheetCount(input.gradeBSheets);
  const gradeC = clampSheetCount(input.gradeCSheets);
  const gradeBabal = clampSheetCount(input.gradeBabalSheets);
  const reject = clampSheetCount(input.rejectSheets);
  const totalSorted = gradeA + gradeBSuper + gradeB + gradeC + gradeBabal + reject;

  const nextStatus: PressPlanStatus =
    input.markCompleted || totalSorted >= plan.plannedSheets
      ? 'sorted'
      : totalSorted > 0
        ? 'sorting'
        : plan.status;

  const payload: Record<string, unknown> = {
    gradeASheets: gradeA,
    gradeBSuperSheets: gradeBSuper,
    gradeBSheets: gradeB,
    gradeCSheets: gradeC,
    gradeBabalSheets: gradeBabal,
    rejectSheets: reject,
    status: nextStatus,
    sortingTime: (input.sortingTime?.trim() || getCurrentTimeHHMM()).slice(0, 10),
    rackLocationA: (input.rackLocationA || plan.rackLocationA || 'Rack A-01').trim().slice(0, 40),
    rackLocationBSuper: (input.rackLocationBSuper || plan.rackLocationBSuper || 'Rack B-Super')
      .trim()
      .slice(0, 40),
    rackLocationB: (input.rackLocationB || plan.rackLocationB || 'Rack B-Grade')
      .trim()
      .slice(0, 40),
    rackLocationC: (input.rackLocationC || plan.rackLocationC || 'Rack C-Grade')
      .trim()
      .slice(0, 40),
    rackLocationBabal: (input.rackLocationBabal || plan.rackLocationBabal || 'Rack Babal')
      .trim()
      .slice(0, 40),
    sorterName: (input.sorterName || '').trim().slice(0, 80),
    notes: (input.notes || '').trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'pressPlans', plan.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pressPlans/${plan.id}`);
  }
}

export async function postPressPlanToStock(
  uid: string,
  plan: PressPlan,
  input: SortingUpdateInput
): Promise<{
  gradeAStockId?: string;
  gradeBSuperStockId?: string;
  gradeBStockId?: string;
  gradeCStockId?: string;
  gradeBabalStockId?: string;
}> {
  const gradeA = clampSheetCount(input.gradeASheets);
  const gradeBSuper = clampSheetCount(input.gradeBSuperSheets);
  const gradeB = clampSheetCount(input.gradeBSheets);
  const gradeC = clampSheetCount(input.gradeCSheets);
  const gradeBabal = clampSheetCount(input.gradeBabalSheets);
  const reject = clampSheetCount(input.rejectSheets);

  const totalSellable = gradeA + gradeBSuper + gradeB + gradeC + gradeBabal;
  if (totalSellable <= 0) {
    throw new Error(
      'Enter at least 1 sheet in A Grade, B Super, B Grade, C Grade, or Babal before posting to stock.'
    );
  }

  const rackA = (input.rackLocationA || plan.rackLocationA || 'Rack A-01').trim().slice(0, 40);
  const rackBSuper = (input.rackLocationBSuper || plan.rackLocationBSuper || 'Rack B-Super')
    .trim()
    .slice(0, 40);
  const rackB = (input.rackLocationB || plan.rackLocationB || 'Rack B-Grade').trim().slice(0, 40);
  const rackC = (input.rackLocationC || plan.rackLocationC || 'Rack C-Grade').trim().slice(0, 40);
  const rackBabal = (input.rackLocationBabal || plan.rackLocationBabal || 'Rack Babal')
    .trim()
    .slice(0, 40);
  const sorter = (input.sorterName || '').trim().slice(0, 80);
  const noteText = (input.notes || plan.notes || '').trim().slice(0, 300);

  const batch = writeBatch(db);

  const gradeBuckets: {
    grade: SheetGrade;
    label: string;
    qty: number;
    suffix: string;
    rack: string;
    reorderLevel: number;
    stockIdField:
      | 'gradeAStockId'
      | 'gradeBSuperStockId'
      | 'gradeBStockId'
      | 'gradeCStockId'
      | 'gradeBabalStockId';
  }[] = [
    {
      grade: 'A',
      label: 'A Grade',
      qty: gradeA,
      suffix: '',
      rack: rackA,
      reorderLevel: 30,
      stockIdField: 'gradeAStockId',
    },
    {
      grade: 'B_SUPER',
      label: 'B Super',
      qty: gradeBSuper,
      suffix: '-BS',
      rack: rackBSuper,
      reorderLevel: 10,
      stockIdField: 'gradeBSuperStockId',
    },
    {
      grade: 'B',
      label: 'B Grade',
      qty: gradeB,
      suffix: '-B',
      rack: rackB,
      reorderLevel: 0,
      stockIdField: 'gradeBStockId',
    },
    {
      grade: 'C',
      label: 'C Grade',
      qty: gradeC,
      suffix: '-C',
      rack: rackC,
      reorderLevel: 0,
      stockIdField: 'gradeCStockId',
    },
    {
      grade: 'BABAL',
      label: 'Babal',
      qty: gradeBabal,
      suffix: '-BBL',
      rack: rackBabal,
      reorderLevel: 0,
      stockIdField: 'gradeBabalStockId',
    },
  ];

  const createdStockIds: Partial<
    Record<
      | 'gradeAStockId'
      | 'gradeBSuperStockId'
      | 'gradeBStockId'
      | 'gradeCStockId'
      | 'gradeBabalStockId',
      string
    >
  > = {};

  for (const bucket of gradeBuckets) {
    if (bucket.qty <= 0) continue;
    const stockRef = doc(collection(db, 'stockItems'));
    createdStockIds[bucket.stockIdField] = stockRef.id;
    const lotBarcode = sanitizeBarcode(`${plan.barcode}${bucket.suffix}`);
    const lotLoadNo = `${plan.loadNo}${bucket.suffix}`.slice(0, 40);

    batch.set(stockRef, {
      ownerId: uid,
      barcode: lotBarcode,
      designCode: plan.designCode,
      designName: plan.designName,
      finish: plan.finish,
      thickness: plan.thickness,
      sheetSize: plan.sheetSize,
      mfgDate: plan.mfgDate,
      mfgTime: (input.sortingTime?.trim() || plan.pressTime || getCurrentTimeHHMM()).slice(0, 10),
      loadNo: lotLoadNo,
      rackLocation: bucket.rack,
      totalSheets: bucket.qty,
      availableSheets: bucket.qty,
      readySheets: 0,
      dispatchedSheets: 0,
      reorderLevel: bucket.reorderLevel,
      status: computeStockStatus(bucket.qty, bucket.reorderLevel),
      grade: bucket.grade,
      pressPlanId: plan.id,
      notes: noteText
        ? `${bucket.label} from ${plan.planNo}. ${noteText}`.slice(0, 300)
        : `${bucket.label} sorted from ${plan.planNo}`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, 'stockMovements')), {
      ownerId: uid,
      stockItemId: stockRef.id,
      type: 'stock_in',
      barcode: lotBarcode,
      designCode: plan.designCode,
      loadNo: lotLoadNo,
      mfgDate: plan.mfgDate,
      quantity: bucket.qty,
      referenceNo: plan.planNo,
      note: `Sorted ${bucket.label} (${bucket.qty} sh) posted to ${bucket.rack}`.slice(0, 250),
      createdAt: serverTimestamp(),
    });
  }

  const planUpdate: Record<string, unknown> = {
    gradeASheets: gradeA,
    gradeBSuperSheets: gradeBSuper,
    gradeBSheets: gradeB,
    gradeCSheets: gradeC,
    gradeBabalSheets: gradeBabal,
    rejectSheets: reject,
    status: 'sorted',
    sortingTime: (input.sortingTime?.trim() || getCurrentTimeHHMM()).slice(0, 10),
    postedToStock: true,
    rackLocationA: rackA,
    rackLocationBSuper: rackBSuper,
    rackLocationB: rackB,
    rackLocationC: rackC,
    rackLocationBabal: rackBabal,
    sorterName: sorter,
    notes: noteText,
    updatedAt: serverTimestamp(),
    ...createdStockIds,
  };

  batch.update(doc(db, 'pressPlans', plan.id), planUpdate);

  try {
    await batch.commit();
    return createdStockIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pressPlans/${plan.id}`);
  }
}

export async function deletePressPlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pressPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pressPlans/${planId}`);
  }
}

export async function seedSampleWarehouseData(uid: string): Promise<void> {
  const sampleLoads: AddStockInput[] = [
    {
      designCode: '1042 SF',
      designName: 'Burma Teak Natural',
      finish: 'Suede (SF)',
      thickness: '1.0mm',
      sheetSize: '8x4 ft',
      mfgDate: '2026-12-08',
      loadNo: 'LD-2612-01',
      rackLocation: 'Rack A-01',
      quantity: 140,
      reorderLevel: 40,
      notes: 'Press #1 primary batch, matched shade',
    },
    {
      designCode: '2108 HG',
      designName: 'Frost White Acrylic Gloss',
      finish: 'High Gloss (HG)',
      thickness: '1.0mm',
      sheetSize: '8x4 ft',
      mfgDate: '2026-12-10',
      loadNo: 'LD-2612-04',
      rackLocation: 'Rack A-04',
      quantity: 32,
      reorderLevel: 50,
      notes: 'Fast-moving kitchen grade gloss',
    },
    {
      designCode: '3055 TX',
      designName: 'Charcoal Slate Stone',
      finish: 'Texture (TX)',
      thickness: '1.25mm',
      sheetSize: '8x4 ft',
      mfgDate: '2026-11-22',
      loadNo: 'LD-2611-19',
      rackLocation: 'Rack B-02',
      quantity: 95,
      reorderLevel: 30,
      notes: 'Older press batch — prioritize FIFO',
    },
    {
      designCode: '4410 MT',
      designName: 'Warm Linen Matte',
      finish: 'Matte (MT)',
      thickness: '0.8mm',
      sheetSize: '8x4 ft',
      mfgDate: '2026-12-11',
      loadNo: 'LD-2612-07',
      rackLocation: 'Rack B-06',
      quantity: 185,
      reorderLevel: 45,
      notes: 'Wardrobe liner grade',
    },
    {
      designCode: '5090 WG',
      designName: 'Smoked Walnut Sync',
      finish: 'Woodgrain (WG)',
      thickness: '1.0mm',
      sheetSize: '10x4.25 ft',
      mfgDate: '2026-12-05',
      loadNo: 'LD-2612-02',
      rackLocation: 'Rack C-03',
      quantity: 22,
      reorderLevel: 35,
      notes: 'Door-height synchronized grain',
    },
  ];

  await addDesignMastersBulk(
    uid,
    sampleLoads.map((load) => ({
      designCode: load.designCode,
      designName: load.designName,
      finish: load.finish,
      thickness: load.thickness,
      sheetSize: load.sheetSize,
      defaultRack: load.rackLocation,
      defaultReorderLevel: load.reorderLevel,
      category:
        load.finish === 'Woodgrain (WG)' || load.finish === 'Suede (SF)'
          ? 'Woodgrain'
          : load.finish === 'Texture (TX)'
            ? 'Stone'
            : 'Solid',
      notes: load.notes,
    }))
  );

  const createdIds: { id: string; item: AddStockInput; barcode: string }[] = [];
  for (const load of sampleLoads) {
    const id = await addStockLoad(uid, load);
    createdIds.push({
      id,
      item: load,
      barcode: generateBarcodeValue(load.designCode, load.loadNo),
    });
  }

  const order1Id = await createIssueOrder(uid, {
    orderNo: 'ORD-2612-101',
    partyName: 'Patel Plywood & Laminates',
    city: 'Rajkot',
    priority: 'urgent',
    dueDate: '2026-12-14',
    notes: 'Send via Maruti Transport, check shade batch match',
    items: [
      {
        designCode: '1042 SF',
        designName: 'Burma Teak Natural',
        finish: 'Suede (SF)',
        thickness: '1.0mm',
        requestedQty: 40,
        stockItemId: createdIds[0].id,
        loadNo: createdIds[0].item.loadNo,
        barcode: createdIds[0].barcode,
      },
      {
        designCode: '2108 HG',
        designName: 'Frost White Acrylic Gloss',
        finish: 'High Gloss (HG)',
        thickness: '1.0mm',
        requestedQty: 45,
        stockItemId: createdIds[1].id,
        loadNo: createdIds[1].item.loadNo,
        barcode: createdIds[1].barcode,
      },
    ],
  });

  await createIssueOrder(uid, {
    orderNo: 'ORD-2612-102',
    partyName: 'Shreeji Timber Mart',
    city: 'Surat',
    priority: 'normal',
    dueDate: '2026-12-16',
    notes: 'Standard kraft paper wrapping',
    items: [
      {
        designCode: '4410 MT',
        designName: 'Warm Linen Matte',
        finish: 'Matte (MT)',
        thickness: '0.8mm',
        requestedQty: 60,
        stockItemId: createdIds[3].id,
        loadNo: createdIds[3].item.loadNo,
        barcode: createdIds[3].barcode,
      },
    ],
  });

  // Stage one ready batch for order 1 so Ready Material has an immediate live example
  const firstStock: StockItem = {
    id: createdIds[0].id,
    ownerId: uid,
    barcode: createdIds[0].barcode,
    designCode: createdIds[0].item.designCode,
    designName: createdIds[0].item.designName,
    finish: createdIds[0].item.finish,
    thickness: createdIds[0].item.thickness,
    sheetSize: createdIds[0].item.sheetSize,
    mfgDate: createdIds[0].item.mfgDate,
    loadNo: createdIds[0].item.loadNo,
    rackLocation: createdIds[0].item.rackLocation,
    totalSheets: createdIds[0].item.quantity,
    availableSheets: createdIds[0].item.quantity,
    readySheets: 0,
    dispatchedSheets: 0,
    reorderLevel: createdIds[0].item.reorderLevel,
    status: 'in_stock',
  };

  await stageReadyMaterial(uid, firstStock, {
    quantity: 40,
    bundleCount: 4,
    stagingBay: 'Dispatch Bay 1',
    partyName: 'Patel Plywood & Laminates',
    issueOrderId: order1Id,
    orderNo: 'ORD-2612-101',
  });
}

// ============================================================
// SINGLE-COMPANY TEAM MEMBERS (Native Firebase Email/Password Auth)
// ============================================================

export interface CreateTeamMemberInput {
  name: string;
  email: string;
  password: string;
  role: DepartmentRole;
}

export async function createTeamMember(
  adminUid: string,
  input: CreateTeamMemberInput
): Promise<string> {
  const name = input.name.trim().slice(0, 100);
  const email = input.email.trim().toLowerCase().slice(0, 200);
  if (!name) throw new Error('Staff name is required.');
  if (!email || !email.includes('@')) throw new Error('Valid email ID is required.');
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  // Create real Firebase Auth Email/Password user on secondary app so Admin stays signed in
  const secondaryAuth = getSecondaryAuth();
  let newUid: string;
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, input.password);
    newUid = cred.user.uid;
    await signOut(secondaryAuth);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error('EMAIL_AUTH_NOT_ENABLED');
    }
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        'This Email ID already exists in Firebase Auth. Use a new Email ID (e.g. name2@somyatouch.com).'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('Password is too weak. Use at least 6 characters.');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Please enter a valid Email ID format.');
    }
    throw new Error(err instanceof Error ? err.message.replace('Firebase: ', '') : 'Failed to create staff login.');
  }

  const ref = doc(db, 'teamMembers', newUid);
  try {
    await setDoc(ref, {
      uid: newUid,
      name,
      email,
      role: input.role,
      active: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newUid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teamMembers/${newUid}`);
  }
}

export async function updateTeamMember(
  memberUid: string,
  updates: {
    name?: string;
    role?: DepartmentRole;
    active?: boolean;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.name !== undefined) {
    const clean = updates.name.trim().slice(0, 100);
    if (!clean) throw new Error('Staff name is required.');
    payload.name = clean;
  }
  if (updates.role !== undefined) {
    payload.role = updates.role;
  }
  if (updates.active !== undefined) {
    payload.active = updates.active;
  }

  try {
    await updateDoc(doc(db, 'teamMembers', memberUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teamMembers/${memberUid}`);
  }
}

export async function deleteTeamMember(memberUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teamMembers', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teamMembers/${memberUid}`);
  }
}

export async function sendTeamPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error('EMAIL_AUTH_NOT_ENABLED');
    }
    throw new Error(
      err instanceof Error ? err.message.replace('Firebase: ', '') : 'Could not send reset email.'
    );
  }
}
