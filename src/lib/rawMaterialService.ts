import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { computeStockStatus, generateBarcodeValue, getCurrentTimeHHMM } from './stockService';
import type {
  AcRoomPaperType,
  LaminateFinish,
  LaminateThickness,
  PaymentMode,
  PaymentStatus,
  PressPlanStatus,
  PressShift,
  RawMaterialCategory,
  RawMaterialItem,
  RawMaterialUnit,
  SheetSize,
  StockAccountCategory,
  StockAccountEntryType,
} from '../types/inventory';

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function clampQty(n: number): number {
  return Math.max(0, Math.min(10000000, round2(n)));
}

function computePaymentStatus(amount: number, paidAmount: number): PaymentStatus {
  if (amount <= 0 || paidAmount >= amount) return 'paid';
  if (paidAmount > 0) return 'partial';
  return 'pending';
}

function rmCategoryToAccountCategory(cat: RawMaterialCategory): StockAccountCategory {
  if (cat === 'design_roll') return 'design_roll';
  if (cat === 'kraft_roll') return 'kraft_roll';
  if (cat === 'chemical') return 'chemical';
  return 'general';
}

export interface AddRawMaterialInput {
  category: RawMaterialCategory;
  itemCode: string;
  name: string;
  rollOrBatchNo: string;
  supplierName: string;
  unit: RawMaterialUnit;
  openingQty: number;
  reorderLevel: number;
  ratePerUnit: number;
  receivedDate: string;
  receivedTime?: string;
  storageLocation: string;
  designCode?: string;
  gsm?: string;
  widthMm?: string;
  shadeLot?: string;
  lengthMeters?: number;
  chemicalType?: string;
  packaging?: string;
  acPaperType?: AcRoomPaperType;
  sheetSize?: string;
  resinPercent?: string;
  volatilePercent?: string;
  expiryDate?: string;
  roomTemp?: string;
  billNo?: string;
  notes?: string;
  postToAccounts?: boolean;
  paymentMode?: PaymentMode;
  paidAmount?: number;
  operatorName?: string;
}

export async function addRawMaterial(
  uid: string,
  input: AddRawMaterialInput
): Promise<string> {
  const openingQty = clampQty(input.openingQty);
  const reorderLevel = clampQty(input.reorderLevel);
  const ratePerUnit = clampQty(input.ratePerUnit);
  const itemCode = input.itemCode.trim().toUpperCase().slice(0, 40);
  const name = input.name.trim().slice(0, 120);
  const rollOrBatchNo = input.rollOrBatchNo.trim().toUpperCase().slice(0, 50);
  const supplierName = input.supplierName.trim().slice(0, 120);
  const storageLocation = (input.storageLocation.trim() || 'RM Godown').slice(0, 50);
  const receivedDate = input.receivedDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10);
  const receivedTime = (input.receivedTime?.trim() || getCurrentTimeHHMM()).slice(0, 10);

  if (!itemCode || !name || !rollOrBatchNo) {
    throw new Error('Item Code, Material Name, and Roll / Batch No are required.');
  }

  const status = computeStockStatus(openingQty, reorderLevel);
  const itemRef = doc(collection(db, 'rawMaterials'));

  const payload: Record<string, unknown> = {
    ownerId: uid,
    category: input.category,
    itemCode,
    name,
    rollOrBatchNo,
    supplierName,
    unit: input.unit,
    openingQty,
    inwardQty: 0,
    usedQty: 0,
    availableQty: openingQty,
    reorderLevel,
    ratePerUnit,
    status,
    receivedDate,
    receivedTime,
    storageLocation,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.designCode?.trim()) payload.designCode = input.designCode.trim().toUpperCase().slice(0, 40);
  if (input.gsm?.trim()) payload.gsm = input.gsm.trim().slice(0, 25);
  if (input.widthMm?.trim()) payload.widthMm = input.widthMm.trim().slice(0, 25);
  if (input.shadeLot?.trim()) payload.shadeLot = input.shadeLot.trim().slice(0, 40);
  if (input.lengthMeters !== undefined && Number(input.lengthMeters) > 0) {
    payload.lengthMeters = clampQty(input.lengthMeters);
  }
  if (input.chemicalType?.trim()) payload.chemicalType = input.chemicalType.trim().slice(0, 40);
  if (input.packaging?.trim()) payload.packaging = input.packaging.trim().slice(0, 40);
  if (input.acPaperType) payload.acPaperType = input.acPaperType;
  if (input.sheetSize?.trim()) payload.sheetSize = input.sheetSize.trim().slice(0, 30);
  if (input.resinPercent?.trim()) payload.resinPercent = input.resinPercent.trim().slice(0, 20);
  if (input.volatilePercent?.trim()) payload.volatilePercent = input.volatilePercent.trim().slice(0, 20);
  if (input.expiryDate?.trim()) payload.expiryDate = input.expiryDate.trim().slice(0, 10);
  if (input.roomTemp?.trim()) payload.roomTemp = input.roomTemp.trim().slice(0, 30);
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 300);

  const batch = writeBatch(db);
  batch.set(itemRef, payload);

  const totalValue = round2(openingQty * ratePerUnit);
  if (openingQty > 0) {
    const txRef = doc(collection(db, 'rmTransactions'));
    const txPayload: Record<string, unknown> = {
      ownerId: uid,
      rawMaterialId: itemRef.id,
      category: input.category,
      type: 'inward',
      itemCode,
      itemName: name,
      rollOrBatchNo,
      unit: input.unit,
      quantity: openingQty,
      ratePerUnit,
      totalValue,
      txDate: receivedDate,
      txTime: receivedTime,
      supplierOrOperator: (supplierName || input.operatorName || 'Opening Stock').slice(0, 100),
      note: undefined,
      notes: (input.notes?.trim() || `New raw material received at ${storageLocation}`).slice(0, 300),
      createdAt: serverTimestamp(),
    };
    delete txPayload.note;
    if (input.designCode?.trim()) txPayload.designCode = input.designCode.trim().toUpperCase().slice(0, 40);
    if (input.billNo?.trim()) txPayload.billOrSlipNo = input.billNo.trim().slice(0, 50);
    batch.set(txRef, txPayload);
  }

  if (input.postToAccounts && totalValue > 0 && supplierName) {
    const accRef = doc(collection(db, 'stockAccounts'));
    const paid = clampQty(input.paidAmount ?? 0);
    const mode: PaymentMode = input.paymentMode || (paid >= totalValue ? 'bank_neft' : 'credit');
    const accPayload: Record<string, unknown> = {
      ownerId: uid,
      voucherNo: `PUR-${Date.now().toString().slice(-6)}`,
      entryType: 'purchase' as StockAccountEntryType,
      category: rmCategoryToAccountCategory(input.category),
      partyName: supplierName,
      entryDate: receivedDate,
      entryTime: receivedTime,
      quantity: openingQty,
      unit: input.unit,
      rate: ratePerUnit,
      amount: totalValue,
      paidAmount: Math.min(paid, totalValue),
      paymentMode: mode,
      paymentStatus: computePaymentStatus(totalValue, Math.min(paid, totalValue)),
      linkedMaterialName: `${itemCode} — ${name}`.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.billNo?.trim()) accPayload.billNo = input.billNo.trim().slice(0, 50);
    if (input.notes?.trim()) accPayload.notes = input.notes.trim().slice(0, 350);
    if (input.operatorName?.trim()) accPayload.createdByName = input.operatorName.trim().slice(0, 80);
    batch.set(accRef, accPayload);
  }

  try {
    await batch.commit();
    return itemRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rawMaterials/${itemRef.id}`);
  }
}

export interface UpdateRawMaterialInput {
  category: RawMaterialCategory;
  itemCode: string;
  name: string;
  rollOrBatchNo: string;
  supplierName: string;
  unit: RawMaterialUnit;
  reorderLevel: number;
  ratePerUnit: number;
  receivedDate: string;
  receivedTime?: string;
  storageLocation: string;
  designCode?: string;
  gsm?: string;
  widthMm?: string;
  shadeLot?: string;
  lengthMeters?: number;
  chemicalType?: string;
  packaging?: string;
  acPaperType?: AcRoomPaperType;
  sheetSize?: string;
  resinPercent?: string;
  volatilePercent?: string;
  expiryDate?: string;
  roomTemp?: string;
  notes?: string;
}

export async function updateRawMaterial(
  item: RawMaterialItem,
  input: UpdateRawMaterialInput
): Promise<void> {
  const reorderLevel = clampQty(input.reorderLevel);
  const ratePerUnit = clampQty(input.ratePerUnit);
  const nextStatus = computeStockStatus(item.availableQty, reorderLevel);

  const payload: Record<string, unknown> = {
    category: input.category,
    itemCode: input.itemCode.trim().toUpperCase().slice(0, 40),
    name: input.name.trim().slice(0, 120),
    rollOrBatchNo: input.rollOrBatchNo.trim().toUpperCase().slice(0, 50),
    supplierName: input.supplierName.trim().slice(0, 120),
    unit: input.unit,
    reorderLevel,
    ratePerUnit,
    status: nextStatus,
    receivedDate: input.receivedDate.trim().slice(0, 10) || item.receivedDate,
    receivedTime: (input.receivedTime || item.receivedTime || getCurrentTimeHHMM()).trim().slice(0, 10),
    storageLocation: (input.storageLocation.trim() || 'RM Godown').slice(0, 50),
    designCode: (input.designCode || '').trim().toUpperCase().slice(0, 40),
    gsm: (input.gsm || '').trim().slice(0, 25),
    widthMm: (input.widthMm || '').trim().slice(0, 25),
    shadeLot: (input.shadeLot || '').trim().slice(0, 40),
    lengthMeters: clampQty(input.lengthMeters ?? 0),
    chemicalType: (input.chemicalType || '').trim().slice(0, 40),
    packaging: (input.packaging || '').trim().slice(0, 40),
    sheetSize: (input.sheetSize || '').trim().slice(0, 30),
    resinPercent: (input.resinPercent || '').trim().slice(0, 20),
    volatilePercent: (input.volatilePercent || '').trim().slice(0, 20),
    expiryDate: (input.expiryDate || '').trim().slice(0, 10),
    roomTemp: (input.roomTemp || '').trim().slice(0, 30),
    notes: (input.notes || '').trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  };
  if (input.acPaperType) {
    payload.acPaperType = input.acPaperType;
  }

  try {
    await updateDoc(doc(db, 'rawMaterials', item.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rawMaterials/${item.id}`);
  }
}

export interface InwardRawMaterialInput {
  quantity: number;
  ratePerUnit?: number;
  supplierName?: string;
  billNo?: string;
  txDate: string;
  txTime?: string;
  notes?: string;
  postToAccounts?: boolean;
  paymentMode?: PaymentMode;
  paidAmount?: number;
  operatorName?: string;
}

export async function inwardRawMaterial(
  uid: string,
  item: RawMaterialItem,
  input: InwardRawMaterialInput
): Promise<void> {
  const qty = clampQty(input.quantity);
  if (qty <= 0) throw new Error('Inward quantity must be greater than 0.');

  const rate =
    input.ratePerUnit !== undefined && Number(input.ratePerUnit) >= 0
      ? clampQty(input.ratePerUnit)
      : item.ratePerUnit;
  const nextInward = round2(item.inwardQty + qty);
  const nextAvailable = round2(item.availableQty + qty);
  const nextStatus = computeStockStatus(nextAvailable, item.reorderLevel);
  const txDate = input.txDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10);
  const txTime = (input.txTime?.trim() || getCurrentTimeHHMM()).slice(0, 10);
  const supplier = (input.supplierName?.trim() || item.supplierName || 'Supplier').slice(0, 100);
  const totalValue = round2(qty * rate);

  const batch = writeBatch(db);
  batch.update(doc(db, 'rawMaterials', item.id), {
    inwardQty: nextInward,
    availableQty: nextAvailable,
    ratePerUnit: rate,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  const txPayload: Record<string, unknown> = {
    ownerId: uid,
    rawMaterialId: item.id,
    category: item.category,
    type: 'inward',
    itemCode: item.itemCode,
    itemName: item.name,
    rollOrBatchNo: item.rollOrBatchNo,
    unit: item.unit,
    quantity: qty,
    ratePerUnit: rate,
    totalValue,
    txDate,
    txTime,
    supplierOrOperator: supplier,
    notes: (input.notes?.trim() || `Stock inward added to ${item.rollOrBatchNo}`).slice(0, 300),
    createdAt: serverTimestamp(),
  };
  if (item.designCode) txPayload.designCode = item.designCode;
  if (input.billNo?.trim()) txPayload.billOrSlipNo = input.billNo.trim().slice(0, 50);
  batch.set(doc(collection(db, 'rmTransactions')), txPayload);

  if (input.postToAccounts && totalValue > 0) {
    const paid = Math.min(clampQty(input.paidAmount ?? 0), totalValue);
    const mode: PaymentMode = input.paymentMode || (paid >= totalValue ? 'bank_neft' : 'credit');
    const accPayload: Record<string, unknown> = {
      ownerId: uid,
      voucherNo: `PUR-${Date.now().toString().slice(-6)}`,
      entryType: 'purchase' as StockAccountEntryType,
      category: rmCategoryToAccountCategory(item.category),
      partyName: supplier,
      entryDate: txDate,
      entryTime: txTime,
      quantity: qty,
      unit: item.unit,
      rate,
      amount: totalValue,
      paidAmount: paid,
      paymentMode: mode,
      paymentStatus: computePaymentStatus(totalValue, paid),
      linkedMaterialName: `${item.itemCode} — ${item.name}`.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.billNo?.trim()) accPayload.billNo = input.billNo.trim().slice(0, 50);
    if (input.notes?.trim()) accPayload.notes = input.notes.trim().slice(0, 350);
    if (input.operatorName?.trim()) accPayload.createdByName = input.operatorName.trim().slice(0, 80);
    batch.set(doc(collection(db, 'stockAccounts')), accPayload);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rawMaterials/${item.id}`);
  }
}

export interface RecordUsageInput {
  quantity: number;
  txDate: string;
  txTime?: string;
  department: string;
  shift: PressShift;
  pressPlanNo?: string;
  operatorName: string;
  slipNo?: string;
  notes?: string;
}

export async function recordRawMaterialUsage(
  uid: string,
  item: RawMaterialItem,
  input: RecordUsageInput
): Promise<void> {
  const qty = clampQty(input.quantity);
  if (qty <= 0) {
    throw new Error('Usage quantity must be greater than 0.');
  }
  if (qty > item.availableQty) {
    throw new Error(
      `Only ${item.availableQty} ${item.unit} available in ${item.name} (${item.rollOrBatchNo}).`
    );
  }

  const nextUsed = round2(item.usedQty + qty);
  const nextAvailable = Math.max(0, round2(item.availableQty - qty));
  const nextStatus = computeStockStatus(nextAvailable, item.reorderLevel);
  const txDate = input.txDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10);
  const txTime = (input.txTime?.trim() || getCurrentTimeHHMM()).slice(0, 10);
  const totalValue = round2(qty * item.ratePerUnit);

  const batch = writeBatch(db);
  batch.update(doc(db, 'rawMaterials', item.id), {
    usedQty: nextUsed,
    availableQty: nextAvailable,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  const txPayload: Record<string, unknown> = {
    ownerId: uid,
    rawMaterialId: item.id,
    category: item.category,
    type: 'usage',
    itemCode: item.itemCode,
    itemName: item.name,
    rollOrBatchNo: item.rollOrBatchNo,
    unit: item.unit,
    quantity: qty,
    ratePerUnit: item.ratePerUnit,
    totalValue,
    txDate,
    txTime,
    department: (input.department.trim() || 'Impregnation / Treater #1').slice(0, 60),
    shift: input.shift,
    supplierOrOperator: (input.operatorName.trim() || 'Operator').slice(0, 100),
    notes: (
      input.notes?.trim() ||
      `Issued ${qty} ${item.unit} to ${input.department.trim() || 'Production'}`
    ).slice(0, 300),
    createdAt: serverTimestamp(),
  };

  if (item.designCode) txPayload.designCode = item.designCode;
  if (input.pressPlanNo?.trim()) {
    txPayload.pressPlanNo = input.pressPlanNo.trim().toUpperCase().slice(0, 40);
  }
  if (input.slipNo?.trim()) {
    txPayload.billOrSlipNo = input.slipNo.trim().toUpperCase().slice(0, 50);
  }

  batch.set(doc(collection(db, 'rmTransactions')), txPayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rawMaterials/${item.id}`);
  }
}

/**
 * Standard Mica / HPL Laminate sheet-wise Treated Kraft count per finished laminate sheet
 * based on thickness (operator can always override).
 */
export function suggestKraftSheetsPerLaminate(thickness: string): number {
  const num = parseFloat(thickness.replace(/[^0-9.]/g, ''));
  if (Number.isNaN(num)) return 3;
  if (num <= 0.65) return 2;
  if (num <= 0.85) return 3;
  if (num <= 1.05) return 4;
  if (num <= 1.3) return 5;
  return 6;
}

export interface RunDryerBatchInput {
  rollUsedQty: number;
  outputSheets: number;
  dryerMachine: string;
  shift: PressShift;
  txDate: string;
  txTime?: string;
  operatorName: string;
  targetExistingItem?: RawMaterialItem | null;
  newLotNo?: string;
  sheetSize?: string;
  resinPercent?: string;
  volatilePercent?: string;
  storageLocation?: string;
  roomTemp?: string;
  expiryDate?: string;
  chemicalItem?: RawMaterialItem | null;
  chemicalUsedQty?: number;
  notes?: string;
}

/**
 * Atomically runs a Dryer / Treater batch:
 * - Design Paper Roll -> Dryer -> AC Room Stock (ac_room)
 * - Kraft Paper Roll  -> Dryer -> Sada Khoda Stock (sada_khoda)
 * Deducts Roll qty (+ optional Chemical qty) and stocks Treated Sheets in AC Room or Sada Khoda.
 */
export async function runDryerBatch(
  uid: string,
  rollItem: RawMaterialItem,
  input: RunDryerBatchInput
): Promise<{ destination: 'ac_room' | 'sada_khoda'; outputLotId: string }> {
  const rollUsedQty = clampQty(input.rollUsedQty);
  const outputSheets = Math.max(1, Math.floor(Number(input.outputSheets) || 0));
  if (rollUsedQty <= 0) throw new Error('Roll quantity used on Dryer must be greater than 0.');
  if (rollUsedQty > rollItem.availableQty) {
    throw new Error(
      `Only ${rollItem.availableQty} ${rollItem.unit} available in roll ${rollItem.rollOrBatchNo}.`
    );
  }
  if (outputSheets <= 0) throw new Error('Output treated sheets must be at least 1.');

  const isKraft = rollItem.category === 'kraft_roll';
  const destination: 'ac_room' | 'sada_khoda' = isKraft ? 'sada_khoda' : 'ac_room';
  const destLabel = isKraft ? 'Sada Khoda' : 'AC Room';
  const dryerMachine = (input.dryerMachine.trim() || 'Dryer / Treater #1').slice(0, 60);
  const txDate = input.txDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10);
  const txTime = (input.txTime?.trim() || getCurrentTimeHHMM()).slice(0, 10);
  const operatorName = (input.operatorName.trim() || 'Dryer Operator').slice(0, 100);

  const chemItem = input.chemicalItem || null;
  const chemUsedQty = chemItem ? clampQty(input.chemicalUsedQty ?? 0) : 0;
  if (chemItem && chemUsedQty > chemItem.availableQty) {
    throw new Error(
      `Only ${chemItem.availableQty} ${chemItem.unit} available in ${chemItem.name}.`
    );
  }

  const batch = writeBatch(db);

  // 1) Deduct Roll Stock + log Dryer usage
  const nextRollUsed = round2(rollItem.usedQty + rollUsedQty);
  const nextRollAvail = Math.max(0, round2(rollItem.availableQty - rollUsedQty));
  batch.update(doc(db, 'rawMaterials', rollItem.id), {
    usedQty: nextRollUsed,
    availableQty: nextRollAvail,
    status: computeStockStatus(nextRollAvail, rollItem.reorderLevel),
    updatedAt: serverTimestamp(),
  });

  const rollTxPayload: Record<string, unknown> = {
    ownerId: uid,
    rawMaterialId: rollItem.id,
    category: rollItem.category,
    type: 'usage',
    itemCode: rollItem.itemCode,
    itemName: rollItem.name,
    rollOrBatchNo: rollItem.rollOrBatchNo,
    unit: rollItem.unit,
    quantity: rollUsedQty,
    ratePerUnit: rollItem.ratePerUnit,
    totalValue: round2(rollUsedQty * rollItem.ratePerUnit),
    txDate,
    txTime,
    department: dryerMachine,
    shift: input.shift,
    supplierOrOperator: operatorName,
    notes: `Loaded on ${dryerMachine} → ${outputSheets} treated sheets to ${destLabel}${input.notes?.trim() ? ` · ${input.notes.trim()}` : ''}`.slice(
      0,
      300
    ),
    createdAt: serverTimestamp(),
  };
  if (rollItem.designCode) rollTxPayload.designCode = rollItem.designCode;
  batch.set(doc(collection(db, 'rmTransactions')), rollTxPayload);

  // 2) Optional Chemical deduction + usage log
  if (chemItem && chemUsedQty > 0) {
    const nextChemUsed = round2(chemItem.usedQty + chemUsedQty);
    const nextChemAvail = Math.max(0, round2(chemItem.availableQty - chemUsedQty));
    batch.update(doc(db, 'rawMaterials', chemItem.id), {
      usedQty: nextChemUsed,
      availableQty: nextChemAvail,
      status: computeStockStatus(nextChemAvail, chemItem.reorderLevel),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'rmTransactions')), {
      ownerId: uid,
      rawMaterialId: chemItem.id,
      category: chemItem.category,
      type: 'usage',
      itemCode: chemItem.itemCode,
      itemName: chemItem.name,
      rollOrBatchNo: chemItem.rollOrBatchNo,
      unit: chemItem.unit,
      quantity: chemUsedQty,
      ratePerUnit: chemItem.ratePerUnit,
      totalValue: round2(chemUsedQty * chemItem.ratePerUnit),
      txDate,
      txTime,
      department: dryerMachine,
      shift: input.shift,
      supplierOrOperator: operatorName,
      notes: `Impregnation resin for ${rollItem.rollOrBatchNo} → ${outputSheets} sh (${destLabel})`.slice(
        0,
        300
      ),
      createdAt: serverTimestamp(),
    });
  }

  // 3) Credit destination (AC Room for Design Paper, Sada Khoda for Kraft Paper)
  const rollCost = rollUsedQty * rollItem.ratePerUnit + (chemItem ? chemUsedQty * chemItem.ratePerUnit : 0);
  const estRatePerSheet = outputSheets > 0 ? round2(rollCost / outputSheets) : 0;

  let outputLotId: string;
  if (input.targetExistingItem) {
    const target = input.targetExistingItem;
    outputLotId = target.id;
    const nextInward = round2(target.inwardQty + outputSheets);
    const nextAvail = round2(target.availableQty + outputSheets);
    batch.update(doc(db, 'rawMaterials', target.id), {
      inwardQty: nextInward,
      availableQty: nextAvail,
      status: computeStockStatus(nextAvail, target.reorderLevel),
      updatedAt: serverTimestamp(),
    });
    const inTx: Record<string, unknown> = {
      ownerId: uid,
      rawMaterialId: target.id,
      category: target.category,
      type: 'inward',
      itemCode: target.itemCode,
      itemName: target.name,
      rollOrBatchNo: target.rollOrBatchNo,
      unit: target.unit,
      quantity: outputSheets,
      ratePerUnit: target.ratePerUnit || estRatePerSheet,
      totalValue: round2(outputSheets * (target.ratePerUnit || estRatePerSheet)),
      txDate,
      txTime,
      department: dryerMachine,
      shift: input.shift,
      supplierOrOperator: operatorName,
      notes: `Dryer output from Roll ${rollItem.rollOrBatchNo} (${rollUsedQty} ${rollItem.unit}) into ${destLabel}`.slice(
        0,
        300
      ),
      createdAt: serverTimestamp(),
    };
    if (target.designCode) inTx.designCode = target.designCode;
    batch.set(doc(collection(db, 'rmTransactions')), inTx);
  } else {
    const newRef = doc(collection(db, 'rawMaterials'));
    outputLotId = newRef.id;
    const suffix = Date.now().toString().slice(-4);
    const lotNo = (
      input.newLotNo?.trim() || `${isKraft ? 'SK' : 'AC'}-${txDate.slice(5, 7)}${txDate.slice(8, 10)}-${suffix}`
    )
      .toUpperCase()
      .slice(0, 50);
    const itemCode = `${isKraft ? 'SK' : 'AC'}-${(rollItem.designCode || rollItem.gsm || suffix)
      .replace(/[^A-Z0-9]/gi, '')
      .slice(0, 12)
      .toUpperCase()}`;
    const itemName = isKraft
      ? `${rollItem.gsm || '180 GSM'} Treated Kraft (${rollItem.rollOrBatchNo})`.slice(0, 120)
      : `${rollItem.designCode ? `${rollItem.designCode} ` : ''}${rollItem.name} (Treated)`.slice(
          0,
          120
        );
    const storageLoc = (
      input.storageLocation?.trim() ||
      (isKraft ? 'Sada Khoda #1 · Stack K-01' : 'AC Room #1 · Rack D-01')
    ).slice(0, 50);
    const reorder = isKraft ? 500 : 150;

    const destPayload: Record<string, unknown> = {
      ownerId: uid,
      category: destination,
      itemCode,
      name: itemName,
      rollOrBatchNo: lotNo,
      supplierName: dryerMachine,
      unit: 'sheet',
      openingQty: outputSheets,
      inwardQty: 0,
      usedQty: 0,
      availableQty: outputSheets,
      reorderLevel: reorder,
      ratePerUnit: estRatePerSheet,
      status: computeStockStatus(outputSheets, reorder),
      receivedDate: txDate,
      receivedTime: txTime,
      storageLocation: storageLoc,
      acPaperType: isKraft ? 'treated_kraft' : 'treated_design',
      sheetSize: (input.sheetSize?.trim() || '8x4 ft').slice(0, 30),
      resinPercent: (input.resinPercent?.trim() || (isKraft ? '34%' : '52%')).slice(0, 20),
      volatilePercent: (input.volatilePercent?.trim() || (isKraft ? '5.8%' : '6.2%')).slice(0, 20),
      notes: `From Roll ${rollItem.rollOrBatchNo} (${rollUsedQty} ${rollItem.unit}) via ${dryerMachine}${input.notes?.trim() ? ` · ${input.notes.trim()}` : ''}`.slice(
        0,
        300
      ),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (rollItem.designCode) destPayload.designCode = rollItem.designCode;
    if (rollItem.gsm) destPayload.gsm = rollItem.gsm;
    if (rollItem.widthMm) destPayload.widthMm = rollItem.widthMm;
    if (rollItem.shadeLot) destPayload.shadeLot = rollItem.shadeLot;
    if (!isKraft && input.roomTemp?.trim()) destPayload.roomTemp = input.roomTemp.trim().slice(0, 30);
    if (!isKraft && input.expiryDate?.trim()) destPayload.expiryDate = input.expiryDate.trim().slice(0, 10);
    batch.set(newRef, destPayload);

    const inTx: Record<string, unknown> = {
      ownerId: uid,
      rawMaterialId: newRef.id,
      category: destination,
      type: 'inward',
      itemCode,
      itemName,
      rollOrBatchNo: lotNo,
      unit: 'sheet',
      quantity: outputSheets,
      ratePerUnit: estRatePerSheet,
      totalValue: round2(outputSheets * estRatePerSheet),
      txDate,
      txTime,
      department: dryerMachine,
      shift: input.shift,
      supplierOrOperator: operatorName,
      notes: `New ${destLabel} lot from Dryer (${rollItem.rollOrBatchNo})`.slice(0, 300),
      createdAt: serverTimestamp(),
    };
    if (rollItem.designCode) inTx.designCode = rollItem.designCode;
    batch.set(doc(collection(db, 'rmTransactions')), inTx);
  }

  try {
    await batch.commit();
    return { destination, outputLotId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rawMaterials/${rollItem.id}`);
  }
}

export interface SendAcRoomToPressPlanInput {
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
  /** Optional custom design paper sheet deduction (defaults to plannedSheets = 1 per laminate sheet) */
  designPaperSheets?: number;
  /** Optional Sada Khoda Treated Kraft lot to deduct sheet-wise */
  kraftItem?: RawMaterialItem | null;
  /** Number of treated kraft sheets per finished laminate sheet (e.g. 3 for 0.8mm, 4 for 1.0mm) */
  kraftPerSheet?: number;
  /** Optional explicit total kraft sheets to deduct (overrides plannedSheets * kraftPerSheet) */
  kraftSheetsUsed?: number;
  rackLocationA?: string;
  notes?: string;
}

/**
 * Atomically creates a Hot-Press Production Plan while deducting sheet-wise from:
 * 1) AC Room Stock (Treated Design Paper)
 * 2) Sada Khoda Stock (Treated Kraft Paper — e.g. 3 or 4 sheets per laminate sheet)
 * and logs immutable usage records in /rmTransactions referencing the Press Load No.
 */
export async function sendAcRoomToPressPlan(
  uid: string,
  acItem: RawMaterialItem | null,
  input: SendAcRoomToPressPlanInput
): Promise<string> {
  const plannedSheets = Math.max(1, Math.min(100000, Math.floor(Number(input.plannedSheets) || 0)));
  if (plannedSheets <= 0) {
    throw new Error('Planned sheets must be at least 1.');
  }

  const designSheetsToDeduct = acItem
    ? Math.max(1, Math.floor(Number(input.designPaperSheets ?? plannedSheets) || plannedSheets))
    : 0;

  if (acItem && designSheetsToDeduct > acItem.availableQty) {
    throw new Error(
      `Only ${acItem.availableQty} ${acItem.unit} available in AC Room lot ${acItem.rollOrBatchNo}.`
    );
  }

  const kraftItem = input.kraftItem || null;
  const kraftPerSheet = Math.max(
    1,
    Math.round(Number(input.kraftPerSheet ?? suggestKraftSheetsPerLaminate(input.thickness)) || 3)
  );
  const kraftSheetsToDeduct = kraftItem
    ? Math.max(
        1,
        Math.floor(Number(input.kraftSheetsUsed ?? plannedSheets * kraftPerSheet) || 0)
      )
    : 0;

  if (kraftItem && kraftSheetsToDeduct > kraftItem.availableQty) {
    throw new Error(
      `Only ${kraftItem.availableQty} ${kraftItem.unit} available in Sada Khoda lot ${kraftItem.rollOrBatchNo} (need ${kraftSheetsToDeduct} sheets).`
    );
  }

  const planNo = input.planNo.trim().toUpperCase().slice(0, 40);
  const loadNo = input.loadNo.trim().toUpperCase().slice(0, 40);
  const designCode = (input.designCode.trim() || acItem?.designCode || acItem?.itemCode || '')
    .toUpperCase()
    .slice(0, 40);
  const designName = (input.designName.trim() || acItem?.name || '').slice(0, 100);
  const pressMachine = (input.pressMachine.trim() || 'Press #1').slice(0, 40);
  const mfgDate = input.mfgDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10);
  const pressTime = (input.pressTime?.trim() || getCurrentTimeHHMM()).slice(0, 10);

  if (!planNo || !loadNo || !designCode || !designName) {
    throw new Error('Plan No, Load No, Design Code, and Design Name are required.');
  }

  const barcode = generateBarcodeValue(designCode, loadNo);
  const planRef = doc(collection(db, 'pressPlans'));

  const tags: string[] = [];
  if (acItem) {
    tags.push(`AC Room ${acItem.rollOrBatchNo}: ${designSheetsToDeduct} sh`);
  }
  if (kraftItem) {
    tags.push(`Sada Khoda ${kraftItem.rollOrBatchNo}: ${kraftSheetsToDeduct} sh (${kraftPerSheet}/sh)`);
  }
  const tagPrefix = tags.length > 0 ? `[${tags.join(' + ')}]` : '';
  const combinedNotes = [tagPrefix, input.notes?.trim() || ''].filter(Boolean).join(' ').slice(0, 300);

  const planPayload: Record<string, unknown> = {
    ownerId: uid,
    planNo,
    loadNo,
    pressMachine,
    shift: input.shift,
    mfgDate,
    pressTime,
    barcode,
    designCode,
    designName,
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
  if (combinedNotes) planPayload.notes = combinedNotes;
  if (input.operatorName?.trim()) {
    planPayload.operatorName = input.operatorName.trim().slice(0, 80);
  }
  if (input.rackLocationA?.trim()) {
    planPayload.rackLocationA = input.rackLocationA.trim().slice(0, 40);
  }

  const batch = writeBatch(db);
  batch.set(planRef, planPayload);

  // Deduct AC Room Design Paper
  if (acItem && designSheetsToDeduct > 0) {
    const nextUsed = round2(acItem.usedQty + designSheetsToDeduct);
    const nextAvailable = Math.max(0, round2(acItem.availableQty - designSheetsToDeduct));
    batch.update(doc(db, 'rawMaterials', acItem.id), {
      usedQty: nextUsed,
      availableQty: nextAvailable,
      status: computeStockStatus(nextAvailable, acItem.reorderLevel),
      updatedAt: serverTimestamp(),
    });
    const txPayload: Record<string, unknown> = {
      ownerId: uid,
      rawMaterialId: acItem.id,
      category: acItem.category,
      type: 'usage',
      itemCode: acItem.itemCode,
      itemName: acItem.name,
      rollOrBatchNo: acItem.rollOrBatchNo,
      unit: acItem.unit,
      quantity: designSheetsToDeduct,
      ratePerUnit: acItem.ratePerUnit,
      totalValue: round2(designSheetsToDeduct * acItem.ratePerUnit),
      txDate: mfgDate,
      txTime: pressTime,
      department: pressMachine,
      shift: input.shift,
      pressPlanNo: loadNo,
      supplierOrOperator: (input.operatorName?.trim() || 'Press Operator').slice(0, 100),
      notes: `AC Room Design Paper issued to Press Plan ${planNo} (${loadNo}) — ${plannedSheets} laminate sheets`.slice(
        0,
        300
      ),
      createdAt: serverTimestamp(),
    };
    if (acItem.designCode) txPayload.designCode = acItem.designCode;
    batch.set(doc(collection(db, 'rmTransactions')), txPayload);
  }

  // Deduct Sada Khoda Treated Kraft Paper (sheet-wise)
  if (kraftItem && kraftSheetsToDeduct > 0) {
    const nextKraftUsed = round2(kraftItem.usedQty + kraftSheetsToDeduct);
    const nextKraftAvail = Math.max(0, round2(kraftItem.availableQty - kraftSheetsToDeduct));
    batch.update(doc(db, 'rawMaterials', kraftItem.id), {
      usedQty: nextKraftUsed,
      availableQty: nextKraftAvail,
      status: computeStockStatus(nextKraftAvail, kraftItem.reorderLevel),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'rmTransactions')), {
      ownerId: uid,
      rawMaterialId: kraftItem.id,
      category: kraftItem.category,
      type: 'usage',
      itemCode: kraftItem.itemCode,
      itemName: kraftItem.name,
      rollOrBatchNo: kraftItem.rollOrBatchNo,
      unit: kraftItem.unit,
      quantity: kraftSheetsToDeduct,
      ratePerUnit: kraftItem.ratePerUnit,
      totalValue: round2(kraftSheetsToDeduct * kraftItem.ratePerUnit),
      txDate: mfgDate,
      txTime: pressTime,
      department: pressMachine,
      shift: input.shift,
      pressPlanNo: loadNo,
      supplierOrOperator: (input.operatorName?.trim() || 'Press Operator').slice(0, 100),
      notes: `Sada Khoda Kraft issued sheet-wise to Press Plan ${planNo} (${loadNo}) — ${plannedSheets} × ${kraftPerSheet} kraft/sh`.slice(
        0,
        300
      ),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return planRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pressPlans/${planRef.id}`);
  }
}

export async function deleteRawMaterial(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rawMaterials', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rawMaterials/${itemId}`);
  }
}

// ============================================================
// A/C STOCK & PARTY ACCOUNT LEDGER CRUD
// ============================================================

export interface StockAccountInput {
  voucherNo: string;
  entryType: StockAccountEntryType;
  category: StockAccountCategory;
  partyName: string;
  billNo?: string;
  entryDate: string;
  entryTime?: string;
  quantity?: number;
  unit?: string;
  rate?: number;
  amount: number;
  paidAmount: number;
  paymentMode: PaymentMode;
  linkedMaterialName?: string;
  notes?: string;
  createdByName?: string;
}

export async function createStockAccountEntry(
  uid: string,
  input: StockAccountInput
): Promise<string> {
  const partyName = input.partyName.trim().slice(0, 120);
  const voucherNo = input.voucherNo.trim().toUpperCase().slice(0, 40);
  if (!partyName || !voucherNo) {
    throw new Error('Voucher No and Party Name are required.');
  }

  const amount = clampQty(input.amount);
  const paidAmount = Math.min(clampQty(input.paidAmount), amount);
  const paymentStatus = computePaymentStatus(amount, paidAmount);
  const ref = doc(collection(db, 'stockAccounts'));

  const payload: Record<string, unknown> = {
    ownerId: uid,
    voucherNo,
    entryType: input.entryType,
    category: input.category,
    partyName,
    entryDate: input.entryDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10),
    entryTime: (input.entryTime?.trim() || getCurrentTimeHHMM()).slice(0, 10),
    amount,
    paidAmount,
    paymentMode: input.paymentMode,
    paymentStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.billNo?.trim()) payload.billNo = input.billNo.trim().slice(0, 50);
  if (input.quantity !== undefined && Number(input.quantity) > 0) {
    payload.quantity = clampQty(input.quantity);
  }
  if (input.unit?.trim()) payload.unit = input.unit.trim().slice(0, 20);
  if (input.rate !== undefined && Number(input.rate) > 0) {
    payload.rate = clampQty(input.rate);
  }
  if (input.linkedMaterialName?.trim()) {
    payload.linkedMaterialName = input.linkedMaterialName.trim().slice(0, 120);
  }
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 350);
  if (input.createdByName?.trim()) payload.createdByName = input.createdByName.trim().slice(0, 80);

  try {
    await setDoc(ref, payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stockAccounts/${ref.id}`);
  }
}

export async function updateStockAccountEntry(
  entryId: string,
  input: Omit<StockAccountInput, 'voucherNo' | 'createdByName'>
): Promise<void> {
  const partyName = input.partyName.trim().slice(0, 120);
  if (!partyName) {
    throw new Error('Party Name is required.');
  }

  const amount = clampQty(input.amount);
  const paidAmount = Math.min(clampQty(input.paidAmount), amount);
  const paymentStatus = computePaymentStatus(amount, paidAmount);

  const payload: Record<string, unknown> = {
    entryType: input.entryType,
    category: input.category,
    partyName,
    billNo: (input.billNo || '').trim().slice(0, 50),
    entryDate: input.entryDate.trim().slice(0, 10) || new Date().toISOString().slice(0, 10),
    entryTime: (input.entryTime || getCurrentTimeHHMM()).trim().slice(0, 10),
    quantity: clampQty(input.quantity ?? 0),
    unit: (input.unit || '').trim().slice(0, 20),
    rate: clampQty(input.rate ?? 0),
    amount,
    paidAmount,
    paymentMode: input.paymentMode,
    paymentStatus,
    linkedMaterialName: (input.linkedMaterialName || '').trim().slice(0, 120),
    notes: (input.notes || '').trim().slice(0, 350),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'stockAccounts', entryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stockAccounts/${entryId}`);
  }
}

export async function deleteStockAccountEntry(entryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stockAccounts', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stockAccounts/${entryId}`);
  }
}

export async function seedSampleRawMaterialData(
  uid: string,
  operatorName: string
): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = getCurrentTimeHHMM();

  const samples: AddRawMaterialInput[] = [
    {
      category: 'design_roll',
      itemCode: 'DR-1042-01',
      name: '1042 SF Burma Teak Decor Paper',
      rollOrBatchNo: 'DRL-2612-01',
      supplierName: 'Shree Decor Paper Mills',
      unit: 'kg',
      openingQty: 620,
      reorderLevel: 150,
      ratePerUnit: 245,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Design Roll Bay A-1',
      designCode: '1042 SF',
      gsm: '80 GSM',
      widthMm: '1250mm',
      shadeLot: 'SH-402A',
      lengthMeters: 6200,
      billNo: 'SDPM/26-27/412',
      notes: 'Primary woodgrain base decor paper roll',
      postToAccounts: true,
      paymentMode: 'bank_neft',
      paidAmount: 100000,
      operatorName,
    },
    {
      category: 'design_roll',
      itemCode: 'DR-2108-01',
      name: '2108 HG Frost White Base Paper',
      rollOrBatchNo: 'DRL-2612-04',
      supplierName: 'EuroDecor Print India',
      unit: 'kg',
      openingQty: 480,
      reorderLevel: 150,
      ratePerUnit: 210,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Design Roll Bay A-3',
      designCode: '2108 HG',
      gsm: '75 GSM',
      widthMm: '1250mm',
      shadeLot: 'FW-108',
      lengthMeters: 5100,
      billNo: 'EDPI/889',
      notes: 'High gloss white titanium base paper',
      postToAccounts: true,
      paymentMode: 'credit',
      paidAmount: 0,
      operatorName,
    },
    {
      category: 'kraft_roll',
      itemCode: 'KR-180-01',
      name: '180 GSM Absorbent Kraft Paper Reel',
      rollOrBatchNo: 'KRL-2612-11',
      supplierName: 'Morbi Kraft Paper Industries',
      unit: 'kg',
      openingQty: 4850,
      reorderLevel: 1200,
      ratePerUnit: 58,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Kraft Godown Bay K-1',
      gsm: '180 GSM',
      widthMm: '1260mm',
      lengthMeters: 21000,
      billNo: 'MKPI/1145',
      notes: '1.0mm laminate core absorbent kraft reels',
      postToAccounts: true,
      paymentMode: 'bank_neft',
      paidAmount: 281300,
      operatorName,
    },
    {
      category: 'kraft_roll',
      itemCode: 'KR-160-02',
      name: '160 GSM Liner Kraft Paper Reel',
      rollOrBatchNo: 'KRL-2612-14',
      supplierName: 'Morbi Kraft Paper Industries',
      unit: 'kg',
      openingQty: 2600,
      reorderLevel: 1000,
      ratePerUnit: 55,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Kraft Godown Bay K-2',
      gsm: '160 GSM',
      widthMm: '1260mm',
      lengthMeters: 12800,
      billNo: 'MKPI/1146',
      notes: '0.8mm sheet backing kraft reels',
      postToAccounts: false,
      operatorName,
    },
    {
      category: 'chemical',
      itemCode: 'CH-PHN-01',
      name: 'Liquid Phenol 99% (PF Resin Base)',
      rollOrBatchNo: 'TNK-PH-2612',
      supplierName: 'Gujarat PetroChem Traders',
      unit: 'kg',
      openingQty: 3200,
      reorderLevel: 800,
      ratePerUnit: 118,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Chemical Tank #1',
      chemicalType: 'Phenol',
      packaging: 'Bulk Tanker',
      billNo: 'GPT/2026/771',
      notes: 'Core PF resin kettle stock',
      postToAccounts: true,
      paymentMode: 'bank_neft',
      paidAmount: 200000,
      operatorName,
    },
    {
      category: 'chemical',
      itemCode: 'CH-FRM-01',
      name: 'Formaldehyde 37% Solution',
      rollOrBatchNo: 'TNK-FM-2612',
      supplierName: 'Gujarat PetroChem Traders',
      unit: 'kg',
      openingQty: 4500,
      reorderLevel: 1000,
      ratePerUnit: 32,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Chemical Tank #2',
      chemicalType: 'Formaldehyde (Formalin)',
      packaging: 'Bulk Tanker',
      billNo: 'GPT/2026/772',
      notes: 'PF & MF resin synthesis formalin',
      postToAccounts: false,
      operatorName,
    },
    {
      category: 'chemical',
      itemCode: 'CH-MEL-01',
      name: 'Melamine Powder 99.8%',
      rollOrBatchNo: 'BCH-ML-904',
      supplierName: 'Kutch Chemical Corp',
      unit: 'kg',
      openingQty: 1750,
      reorderLevel: 500,
      ratePerUnit: 96,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Chemical Store Rack C-1',
      chemicalType: 'Melamine Powder',
      packaging: '25Kg Bag (70 Bags)',
      billNo: 'KCC/559',
      notes: 'Surface decor paper impregnation resin',
      postToAccounts: true,
      paymentMode: 'upi',
      paidAmount: 168000,
      operatorName,
    },
    {
      category: 'ac_room',
      itemCode: 'AC-1042-01',
      name: '1042 SF Burma Teak Design Paper',
      rollOrBatchNo: 'ACT-2612-01',
      supplierName: 'Dryer / Treater #1',
      unit: 'sheet',
      openingQty: 850,
      reorderLevel: 200,
      ratePerUnit: 68,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'AC Room #1 · Rack D-01',
      designCode: '1042 SF',
      gsm: '80 GSM',
      widthMm: '1250mm',
      shadeLot: 'SH-402A',
      acPaperType: 'treated_design',
      sheetSize: '8x4 ft',
      resinPercent: '52%',
      volatilePercent: '6.2%',
      expiryDate: '2027-01-12',
      roomTemp: '21°C / 45% RH',
      notes: 'Conditioned melamine design paper from Dryer #1 ready for Press Plan',
      postToAccounts: false,
      operatorName,
    },
    {
      category: 'ac_room',
      itemCode: 'AC-2108-01',
      name: '2108 HG Frost White Design Paper',
      rollOrBatchNo: 'ACT-2612-04',
      supplierName: 'Dryer / Treater #1',
      unit: 'sheet',
      openingQty: 620,
      reorderLevel: 150,
      ratePerUnit: 62,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'AC Room #1 · Rack D-03',
      designCode: '2108 HG',
      gsm: '75 GSM',
      widthMm: '1250mm',
      shadeLot: 'FW-108',
      acPaperType: 'treated_design',
      sheetSize: '8x4 ft',
      resinPercent: '54%',
      volatilePercent: '6.0%',
      expiryDate: '2027-01-14',
      roomTemp: '21°C / 45% RH',
      notes: 'High gloss white design paper conditioned in AC Room',
      postToAccounts: false,
      operatorName,
    },
    {
      category: 'sada_khoda',
      itemCode: 'SK-KRF-180',
      name: '180 GSM Treated Kraft Core Paper (PF)',
      rollOrBatchNo: 'KHD-2612-01',
      supplierName: 'Dryer / Treater #2',
      unit: 'sheet',
      openingQty: 4200,
      reorderLevel: 1000,
      ratePerUnit: 24,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Sada Khoda #1 · Stack K-01',
      gsm: '180 GSM',
      widthMm: '1260mm',
      acPaperType: 'treated_kraft',
      sheetSize: '8x4 ft',
      resinPercent: '34%',
      volatilePercent: '5.8%',
      notes: 'Phenolic treated kraft from Dryer #2 stored in Sada Khoda for Press Loads',
      postToAccounts: false,
      operatorName,
    },
    {
      category: 'sada_khoda',
      itemCode: 'SK-KRF-160',
      name: '160 GSM Treated Kraft Liner Paper (PF)',
      rollOrBatchNo: 'KHD-2612-02',
      supplierName: 'Dryer / Treater #2',
      unit: 'sheet',
      openingQty: 3100,
      reorderLevel: 800,
      ratePerUnit: 21,
      receivedDate: today,
      receivedTime: nowTime,
      storageLocation: 'Sada Khoda #1 · Stack K-02',
      gsm: '160 GSM',
      widthMm: '1260mm',
      acPaperType: 'treated_kraft',
      sheetSize: '8x4 ft',
      resinPercent: '33%',
      volatilePercent: '5.6%',
      notes: '0.8mm laminate core treated kraft stored in Sada Khoda',
      postToAccounts: false,
      operatorName,
    },
  ];

  for (const entry of samples) {
    await addRawMaterial(uid, entry);
  }
}
