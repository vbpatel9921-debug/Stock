import type { Timestamp } from 'firebase/firestore';

export const DEFAULT_FINISHES = [
  'Suede (SF)',
  'High Gloss (HG)',
  'Matte (MT)',
  'Texture (TX)',
  'Woodgrain (WG)',
  'Metallic (ML)',
];

export const DEFAULT_THICKNESSES = ['0.8mm', '1.0mm', '1.25mm', '1.5mm'];

export const DEFAULT_SHEET_SIZES = ['8x4 ft', '10x4.25 ft', '7x3 ft'];

export const DEFAULT_CATEGORIES = [
  'Woodgrain',
  'Solid',
  'Marble',
  'Stone',
  'Fabric',
  'Metallic',
  'Door Skin',
  'Liner',
];

// Backward-compatible aliases
export const LAMINATE_FINISHES = DEFAULT_FINISHES;
export const LAMINATE_THICKNESSES = DEFAULT_THICKNESSES;
export const SHEET_SIZES = DEFAULT_SHEET_SIZES;

export type LaminateFinish = string;
export type LaminateThickness = string;
export type SheetSize = string;

export interface MasterSettings {
  id: string;
  ownerId: string;
  finishes: string[];
  thicknesses: string[];
  sheetSizes: string[];
  categories: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type MasterListKey = 'thicknesses' | 'finishes' | 'sheetSizes' | 'categories';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type SheetGrade = 'A' | 'B_SUPER' | 'B' | 'C' | 'BABAL';

export interface SheetGradeMeta {
  id: SheetGrade;
  label: string;
  shortTag: string; // Compact 50x25mm thermal sticker tag
  exportLabel: string; // BarTender CSV / PRN Grade column
  suffix: string; // Barcode & Load suffix when posting separate lots
  textColor: string;
  borderColor: string;
}

export const SHEET_GRADE_OPTIONS: SheetGradeMeta[] = [
  {
    id: 'A',
    label: 'A Grade',
    shortTag: 'A-GRD',
    exportLabel: 'A-GRADE',
    suffix: '',
    textColor: 'text-emerald-700',
    borderColor: 'border-emerald-300',
  },
  {
    id: 'B_SUPER',
    label: 'B Super',
    shortTag: 'B-SUP',
    exportLabel: 'B-SUPER',
    suffix: '-BS',
    textColor: 'text-blue-700',
    borderColor: 'border-blue-300',
  },
  {
    id: 'B',
    label: 'B Grade',
    shortTag: 'B-GRD',
    exportLabel: 'B-GRADE',
    suffix: '-B',
    textColor: 'text-amber-700',
    borderColor: 'border-amber-300',
  },
  {
    id: 'C',
    label: 'C Grade',
    shortTag: 'C-GRD',
    exportLabel: 'C-GRADE',
    suffix: '-C',
    textColor: 'text-orange-700',
    borderColor: 'border-orange-300',
  },
  {
    id: 'BABAL',
    label: 'Babal',
    shortTag: 'BABAL',
    exportLabel: 'BABAL',
    suffix: '-BBL',
    textColor: 'text-rose-700',
    borderColor: 'border-rose-300',
  },
];

export function getSheetGradeMeta(grade?: SheetGrade | string): SheetGradeMeta {
  const found = SHEET_GRADE_OPTIONS.find((g) => g.id === grade);
  return found || SHEET_GRADE_OPTIONS[0];
}

export type DepartmentRole = 'admin' | 'dispatch' | 'sorting' | 'press';

export interface TeamMember {
  id: string; // Same as Firebase Auth uid
  uid: string;
  name: string;
  email: string;
  role: DepartmentRole;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffSession {
  uid: string;
  operatorName: string;
  email: string;
  department: DepartmentRole;
  loginTime: string;
}

export type PressShift = 'Day' | 'Night';
export type PressPlanStatus = 'planned' | 'sticker_printed' | 'sorting' | 'sorted';
export type OrderPriority = 'normal' | 'urgent';
export type OrderStatus = 'pending' | 'ready' | 'dispatched' | 'cancelled';
export type ReadyStatus = 'ready' | 'dispatched' | 'returned';
export type DispatchSource = 'ready_material' | 'direct_stock';
export type MovementType =
  | 'stock_in'
  | 'marked_ready'
  | 'returned_to_stock'
  | 'dispatched'
  | 'adjustment';

export interface DesignMaster {
  id: string;
  ownerId: string;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  thickness: LaminateThickness;
  sheetSize: SheetSize;
  defaultRack?: string;
  defaultReorderLevel: number;
  category?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StockItem {
  id: string;
  ownerId: string;
  barcode: string;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  thickness: LaminateThickness;
  sheetSize: SheetSize;
  mfgDate: string; // Sheet Banne Ki Date (YYYY-MM-DD)
  mfgTime?: string; // Entry / Sheet Time (HH:mm)
  loadNo: string; // Press Load No
  rackLocation: string;
  totalSheets: number;
  availableSheets: number;
  readySheets: number;
  dispatchedSheets: number;
  reorderLevel: number;
  status: StockStatus;
  grade?: SheetGrade;
  pressPlanId?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PressPlan {
  id: string;
  ownerId: string;
  planNo: string;
  loadNo: string;
  pressMachine: string;
  shift: PressShift;
  mfgDate: string; // Sheet Banne Ki Date (YYYY-MM-DD)
  pressTime?: string; // Press Load Time (HH:mm)
  sortingTime?: string; // QC Sorting Time (HH:mm)
  operatorName?: string; // Press Operator / Team Name
  barcode: string;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  thickness: LaminateThickness;
  sheetSize: SheetSize;
  plannedSheets: number;
  stickersPrinted: number;
  gradeASheets: number;
  gradeBSuperSheets?: number;
  gradeBSheets: number;
  gradeCSheets?: number;
  gradeBabalSheets?: number;
  rejectSheets: number;
  status: PressPlanStatus;
  postedToStock: boolean;
  gradeAStockId?: string;
  gradeBSuperStockId?: string;
  gradeBStockId?: string;
  gradeCStockId?: string;
  gradeBabalStockId?: string;
  rackLocationA?: string;
  rackLocationBSuper?: string;
  rackLocationB?: string;
  rackLocationC?: string;
  rackLocationBabal?: string;
  sorterName?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface IssueOrderLineItem {
  designCode: string;
  designName: string;
  finish: string;
  thickness: string;
  sheetSize?: string;
  grade?: SheetGrade;
  requestedQty: number;
  stockItemId?: string;
  loadNo?: string;
  barcode?: string;
}

export interface IssueOrder {
  id: string;
  ownerId: string;
  orderNo: string;
  partyName: string;
  city?: string;
  contactPhone?: string;
  transportName?: string;
  orderDate?: string; // YYYY-MM-DD
  orderTime?: string; // HH:mm
  priority: OrderPriority;
  status: OrderStatus;
  items: IssueOrderLineItem[];
  totalRequestedSheets: number;
  notes?: string;
  dueDate?: string;
  createdByName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ReadyBatch {
  id: string;
  ownerId: string;
  stockItemId: string;
  issueOrderId?: string;
  orderNo?: string;
  barcode: string;
  designCode: string;
  designName: string;
  finish: string;
  thickness: string;
  mfgDate: string;
  loadNo: string;
  quantity: number;
  bundleCount: number;
  stagingBay: string;
  partyName?: string;
  status: ReadyStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DispatchRecord {
  id: string;
  ownerId: string;
  challanNo: string;
  partyName: string;
  vehicleNo?: string;
  driverName?: string;
  stockItemId: string;
  readyBatchId?: string;
  issueOrderId?: string;
  barcode: string;
  designCode: string;
  designName: string;
  finish: string;
  thickness: string;
  mfgDate: string;
  loadNo: string;
  quantity: number;
  source: DispatchSource;
  notes?: string;
  createdAt?: Timestamp | null;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  stockItemId: string;
  type: MovementType;
  barcode: string;
  designCode: string;
  loadNo: string;
  mfgDate: string;
  quantity: number;
  referenceNo?: string;
  note?: string;
  createdAt?: Timestamp | null;
}

export interface AiStockInsightsResponse {
  executiveSummary: string;
  pressRecommendations: {
    designCode: string;
    designName: string;
    finish: string;
    thickness: string;
    suggestedSheets: number;
    urgency: 'high' | 'medium' | 'low';
    reason: string;
  }[];
  agingLoadAlerts: {
    loadNo: string;
    designCode: string;
    mfgDate: string;
    availableSheets: number;
    action: string;
  }[];
  fulfillmentRisks: {
    orderNo: string;
    partyName: string;
    issue: string;
    recommendation: string;
  }[];
}

export interface AiParsedOrderResponse {
  partyName: string;
  city: string;
  priority: OrderPriority;
  notes: string;
  items: {
    designCode: string;
    designName: string;
    finish: string;
    thickness: string;
    requestedQty: number;
    matchedStockItemId?: string;
    matchedLoadNo?: string;
    matchedBarcode?: string;
  }[];
}

// ============================================================
// MICA LAMINATE ERP: RAW MATERIAL, USAGE & A/C STOCK LEDGER
// ============================================================

export type RawMaterialCategory =
  | 'design_roll'
  | 'kraft_roll'
  | 'chemical'
  | 'ac_room'
  | 'sada_khoda'
  | 'other_rm';

export type AcRoomPaperType =
  | 'treated_design'
  | 'treated_kraft'
  | 'treated_overlay'
  | 'balance_paper';

export const AC_ROOM_PAPER_TYPES: Record<
  AcRoomPaperType,
  { id: AcRoomPaperType; label: string; shortLabel: string; badgeBg: string }
> = {
  treated_design: {
    id: 'treated_design',
    label: 'Treated Design Paper',
    shortLabel: 'Treated Design',
    badgeBg: 'bg-indigo-50 border-indigo-200 text-indigo-700',
  },
  treated_kraft: {
    id: 'treated_kraft',
    label: 'Treated Kraft Paper',
    shortLabel: 'Treated Kraft',
    badgeBg: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  treated_overlay: {
    id: 'treated_overlay',
    label: 'Treated Overlay / Tissue',
    shortLabel: 'Overlay / Tissue',
    badgeBg: 'bg-cyan-50 border-cyan-200 text-cyan-700',
  },
  balance_paper: {
    id: 'balance_paper',
    label: 'Barrier / Balance Paper',
    shortLabel: 'Barrier / Balance',
    badgeBg: 'bg-slate-100 border-slate-200 text-slate-700',
  },
};

export type RawMaterialUnit = 'kg' | 'mtr' | 'ltr' | 'roll' | 'drum' | 'bag' | 'sheet';

export type RawMaterialTxType = 'inward' | 'usage' | 'return' | 'adjustment';

export const RAW_MATERIAL_CATEGORY_META: Record<
  RawMaterialCategory,
  {
    id: RawMaterialCategory;
    label: string;
    shortLabel: string;
    defaultUnit: RawMaterialUnit;
    codePrefix: string;
    accentColor: string;
    badgeBg: string;
  }
> = {
  design_roll: {
    id: 'design_roll',
    label: 'Design Paper Roll Stock',
    shortLabel: 'Design Roll',
    defaultUnit: 'kg',
    codePrefix: 'DR',
    accentColor: 'text-indigo-700',
    badgeBg: 'bg-indigo-50 border-indigo-200 text-indigo-700',
  },
  kraft_roll: {
    id: 'kraft_roll',
    label: 'Kraft Paper Roll Stock',
    shortLabel: 'Kraft Roll',
    defaultUnit: 'kg',
    codePrefix: 'KR',
    accentColor: 'text-amber-800',
    badgeBg: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  chemical: {
    id: 'chemical',
    label: 'Chemical & Resin Stock',
    shortLabel: 'Chemical',
    defaultUnit: 'kg',
    codePrefix: 'CH',
    accentColor: 'text-emerald-700',
    badgeBg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  },
  ac_room: {
    id: 'ac_room',
    label: 'AC Room Stock (Design Paper)',
    shortLabel: 'AC Room',
    defaultUnit: 'sheet',
    codePrefix: 'AC',
    accentColor: 'text-sky-700',
    badgeBg: 'bg-sky-50 border-sky-200 text-sky-700',
  },
  sada_khoda: {
    id: 'sada_khoda',
    label: 'Sada Khoda Stock (Treated Kraft)',
    shortLabel: 'Sada Khoda',
    defaultUnit: 'sheet',
    codePrefix: 'SK',
    accentColor: 'text-orange-800',
    badgeBg: 'bg-orange-50 border-orange-200 text-orange-800',
  },
  other_rm: {
    id: 'other_rm',
    label: 'Overlay / Tissue & Accessories',
    shortLabel: 'Overlay / Other',
    defaultUnit: 'kg',
    codePrefix: 'RM',
    accentColor: 'text-slate-700',
    badgeBg: 'bg-slate-100 border-slate-200 text-slate-700',
  },
};

export const CHEMICAL_TYPE_PRESETS = [
  'Phenol',
  'Formaldehyde (Formalin)',
  'Melamine Powder',
  'Methanol',
  'PF Resin',
  'MF Resin',
  'Caustic Soda',
  'Catalyst / Hardener',
  'Release Agent',
  'Plasticizer / Wax',
  'Other Chemical',
];

export const USAGE_DEPARTMENTS = [
  'Impregnation / Treater #1',
  'Impregnation / Treater #2',
  'Resin Kettle Plant',
  'AC Room Conditioning',
  'Hot Press #1',
  'Hot Press #2',
  'Hot Press #3',
  'Sanding & Finishing',
  'General Factory',
];

export interface RawMaterialItem {
  id: string;
  ownerId: string;
  category: RawMaterialCategory;
  itemCode: string;
  name: string;
  rollOrBatchNo: string;
  supplierName: string;
  unit: RawMaterialUnit;
  openingQty: number;
  inwardQty: number;
  usedQty: number;
  availableQty: number;
  reorderLevel: number;
  ratePerUnit: number;
  status: StockStatus;
  receivedDate: string; // YYYY-MM-DD
  receivedTime?: string; // HH:mm
  storageLocation: string;
  designCode?: string;
  gsm?: string;
  widthMm?: string;
  shadeLot?: string;
  lengthMeters?: number;
  chemicalType?: string;
  packaging?: string;
  // AC Room (Treated / Impregnated Paper) specific fields
  acPaperType?: AcRoomPaperType;
  sheetSize?: string;
  resinPercent?: string;
  volatilePercent?: string;
  expiryDate?: string; // YYYY-MM-DD
  roomTemp?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RawMaterialTransaction {
  id: string;
  ownerId: string;
  rawMaterialId: string;
  category: RawMaterialCategory;
  type: RawMaterialTxType;
  itemCode: string;
  itemName: string;
  rollOrBatchNo: string;
  unit: RawMaterialUnit;
  quantity: number;
  ratePerUnit: number;
  totalValue: number;
  txDate: string; // YYYY-MM-DD
  txTime?: string; // HH:mm
  department?: string;
  pressPlanNo?: string;
  designCode?: string;
  shift?: PressShift;
  supplierOrOperator: string;
  billOrSlipNo?: string;
  notes?: string;
  createdAt?: Timestamp | null;
}

export type StockAccountEntryType =
  | 'purchase'
  | 'payment'
  | 'expense'
  | 'sale_bill'
  | 'opening_balance';

export type StockAccountCategory =
  | 'design_roll'
  | 'kraft_roll'
  | 'chemical'
  | 'finished_sheets'
  | 'general';

export type PaymentMode = 'cash' | 'bank_neft' | 'upi' | 'cheque' | 'credit';
export type PaymentStatus = 'paid' | 'partial' | 'pending';

export interface StockAccountEntry {
  id: string;
  ownerId: string;
  voucherNo: string;
  entryType: StockAccountEntryType;
  category: StockAccountCategory;
  partyName: string;
  billNo?: string;
  entryDate: string; // YYYY-MM-DD
  entryTime?: string; // HH:mm
  quantity?: number;
  unit?: string;
  rate?: number;
  amount: number;
  paidAmount: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  linkedMaterialName?: string;
  notes?: string;
  createdByName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}
