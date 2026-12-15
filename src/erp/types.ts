export type LaminateThickness = '0.72mm' | '0.82mm' | '0.92mm';

export type LaminateFinish = 'SF' | 'HG/SMT' | 'Structure';

export type DesignCategory = 'Fabric' | 'Wooden' | 'Plain/Pastel Color' | 'Liner';

export type SheetGrade = 'A Grade' | 'B Super' | 'B Grade' | 'C Grade' | 'Bubble';

export type RawMaterialCategory = 'chemicals' | 'kraft_rolls' | 'design_tissue_rolls' | 'accessories';

export type PaperRollSubType = 'kraft' | 'design' | 'tissue';

export type ResinType = 'Phenolic' | 'Melamine';

export type ModuleId =
  | 'dashboard'
  | 'design_master'
  | 'raw_materials'
  | 'resin_kitchen'
  | 'impregnation_ac'
  | 'hot_press'
  | 'sorting_qc'
  | 'warehouse'
  | 'wholesale_orders'
  | 'users_permissions';

export const ALL_MODULES: { id: ModuleId; label: string; description: string }[] = [
  { id: 'dashboard', label: 'Dashboard', description: 'Executive KPIs, stock buckets & plant charts' },
  { id: 'design_master', label: 'Design Master', description: 'Catalog folders, design CRUD & bulk CSV import' },
  { id: 'raw_materials', label: 'Raw Material Store', description: 'Chemicals, Kraft/Design rolls, plates & GRN inward' },
  { id: 'resin_kitchen', label: 'Resin Kitchen', description: 'Phenolic & Melamine reactor logs & liquid tanks' },
  { id: 'impregnation_ac', label: 'Impregnation & AC Room', description: 'Lines A/B, strict AC Room stock, climate & press issue' },
  { id: 'hot_press', label: 'Hydraulic Hot Press', description: 'Auto-BOM press loads (3.5/4.5/5.5 Kraft + WIP)' },
  { id: 'sorting_qc', label: 'Sorting & QC', description: 'Back sanding, trimming & 5-grade load reconciliation' },
  { id: 'warehouse', label: 'Warehouse & Godown', description: '3-bucket stock (Godown Loose, Order Ready, Physical)' },
  { id: 'wholesale_orders', label: 'Wholesale Orders & Dispatch', description: '3-stage Pending → Wrapped → Truck Dispatched' },
  { id: 'users_permissions', label: 'Users & Permissions', description: 'Admin user accounts & module access control' },
];

export const THICKNESSES: LaminateThickness[] = ['0.72mm', '0.82mm', '0.92mm'];

export const FINISHES: LaminateFinish[] = ['SF', 'HG/SMT', 'Structure'];

export const DESIGN_CATEGORIES: DesignCategory[] = [
  'Fabric',
  'Wooden',
  'Plain/Pastel Color',
  'Liner',
];

export const SHEET_GRADES: SheetGrade[] = [
  'A Grade',
  'B Super',
  'B Grade',
  'C Grade',
  'Bubble',
];

export const KRAFT_GSM_OPTIONS = [145, 155, 170];

export const DEFAULT_FOLDERS: string[] = [
  'Senzo Fab',
  'Spinfab',
  'Senzo Color',
  'Spin Color',
  'Swiss Color',
  'Lutofab',
  'Lam Craft',
  'Liner',
];

export const WRAPPING_TYPES = [
  'Kraft Paper Bundle (10 Sheets)',
  'Corrugated Roll Packing',
  'HDPE Strip Export Bundle',
  'Wooden Crate Packing',
  'Loose Rack Loading',
];

export const BOM_KRAFT_PER_SHEET: Record<LaminateThickness, number> = {
  '0.72mm': 3.5,
  '0.82mm': 4.5,
  '0.92mm': 5.5,
};

// Module 1: Users & Access Control
export interface ErpUser {
  id: string;
  fullName: string;
  roleTitle: string;
  email: string;
  password: string;
  isAdmin: boolean;
  active: boolean;
  permissions: ModuleId[];
  createdAt: string;
}

// Module 2: Folder-Wise Design Master
export interface CatalogFolder {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface DesignMasterItem {
  id: string;
  designCode: string;
  designName: string;
  folder: string; // matches CatalogFolder.name
  category: DesignCategory;
  allowedThicknesses: LaminateThickness[];
  availableFinishes: LaminateFinish[];
  tissueRequired: boolean;
  status: 'Active' | 'Discontinued';
  standardRate?: number;
  createdAt: string;
}

// Module 3: Raw Material Store
export interface RawMaterialItem {
  id: string;
  sku: string;
  name: string;
  category: RawMaterialCategory;
  storageZone:
    | 'Chemical Tank / Store'
    | 'Ambient Paper Godown'
    | 'Dry Paper Store'
    | 'Accessories & Plate Store';
  unit: 'KG' | 'Litres' | 'Pieces' | 'Rolls';
  stockQty: number;
  reorderLevel: number;
  ratePerUnit: number;
  supplier: string;
  lastUpdated: string;
  paperSubType?: PaperRollSubType;
  rollBatchNo?: string;
  initialRollWeightKg?: number;
  gsm?: number;
  rollWidthMm?: number;
  designCode?: string;
  folder?: string;
  designCategory?: DesignCategory;
  moldFinish?: LaminateFinish;
  notes?: string;
}

export interface PurchaseGrn {
  id: string;
  poNumber: string;
  grnNumber: string;
  date: string;
  supplierName: string;
  materialId: string;
  materialName: string;
  category: RawMaterialCategory;
  storageZone: string;
  quantity: number;
  unit: string;
  rate: number;
  totalAmount: number;
  invoiceNo: string;
  remarks?: string;
}

// Module 4: Resin Kitchen
export interface ResinStock {
  phenolicKg: number;
  melamineKg: number;
}

export interface ResinBatch {
  id: string;
  batchNo: string;
  date: string;
  resinType: ResinType;
  targetTank: 'Phenolic Tank' | 'Melamine Tank';
  kettleNo: string;
  operator: string;
  chemicalsUsed: {
    materialId: string;
    materialName: string;
    qtyKg: number;
  }[];
  waterAdditivesKg: number;
  totalChargeKg: number;
  outputWeightKg: number;
  yieldPercent: number;
  solidContentPercent: number;
  viscositySec: number;
  notes?: string;
}

// Module 5: Impregnation / Dryer Lines & Strict AC Room
export interface ImpregnationRun {
  id: string;
  runNo: string;
  date: string;
  shift: 'Day' | 'Night';
  line: 'Kraft Dryer (Phenolic Line)' | 'Design Dryer (Melamine Line)';
  sourceMaterialId: string;
  sourceMaterialName: string;
  rollBatchNo: string;
  rollWeightUsedKg: number;
  rollRemainingKg: number;
  rollStatusAfterRun: 'Open Roll' | 'Finished';
  resinType: ResinType;
  resinUsedKg: number;
  ovenTempC: number;
  machineSpeedMpm: number;
  resinPickupPercent: number;
  volatilePercent: number;
  wastageKg: number;
  wastagePercent: number;
  yieldSheetsPerKg: number;
  outputSheets: number;
  destination: 'Standard Kraft Store' | 'AC Room Inventory';
  acBatchId?: string;
  folder?: string;
  designCode?: string;
  designCategory?: DesignCategory;
  paperKind: 'kraft' | 'design' | 'tissue';
  operator: string;
}

export interface AcRoomBatch {
  id: string;
  batchId: string;
  paperType: 'Design Paper' | 'Tissue/Overlay';
  folder: string;
  designCode: string;
  designName: string;
  category: DesignCategory;
  productionDate: string; // YYYY-MM-DD
  initialSheets: number;
  availableSheets: number;
  resinPickupPercent: number;
  rackLocation: string;
  sourceRunNo: string;
}

export interface ClimateLog {
  id: string;
  date: string;
  time: string;
  shift: 'Morning' | 'Evening' | 'Night';
  temperatureC: number;
  humidityPercent: number;
  checkedBy: string;
  status: 'Optimal' | 'Attention';
  remarks?: string;
}

export interface PressIssueSlip {
  id: string;
  slipNo: string;
  pressBatchId: string;
  date: string;
  shift: 'Morning' | 'Evening' | 'Night';
  designBatchId: string;
  folder: string;
  designCode: string;
  designName: string;
  designCategory: DesignCategory;
  issuedDesignSheets: number;
  remainingDesignWip: number;
  tissueBatchId: string;
  tissueBatchCode: string;
  issuedTissueSheets: number;
  remainingTissueWip: number;
  issuedBy: string;
  receivedBy: string;
  status: 'Open WIP' | 'Partially Pressed' | 'Consumed';
}

// Module 6: Hydraulic Hot Press
export interface PressBatch {
  id: string;
  pressBatchId: string;
  issueSlipId: string;
  date: string;
  pressNo: string;
  thickness: LaminateThickness;
  folder: string;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  sheetsProduced: number;
  kraftSheetsUsed: number;
  designSheetsUsed: number;
  tissueSheetsUsed: number;
  daylightLoad: string;
  temperatureC: number;
  pressurePsi: number;
  cycleTimeMin: number;
  operator: string;
  finishingStage: 'Pending Sanding' | 'Sanding & Trimming' | 'Sorted & QC Completed';
}

// Module 7: Back Sanding, Trimming & 5-Grade Sorting / QC
export interface GradeCounts {
  'A Grade': number;
  'B Super': number;
  'B Grade': number;
  'C Grade': number;
  Bubble: number;
}

export interface QcSortingRecord {
  id: string;
  qcNo: string;
  pressBatchDocId: string;
  pressBatchId: string;
  date: string;
  folder: string;
  thickness: LaminateThickness;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  totalLoadSheets: number;
  grades: GradeCounts;
  aGradeYieldPercent: number;
  bubblePercent: number;
  micrometerThicknessMm: number;
  flexibilityTest: 'Pass' | 'Fail';
  inspector: string;
  defectNotes?: string;
}

// Module 8: 3-Bucket Warehouse (Godown Loose + Order Ready = Total Physical)
export interface WarehouseStockItem {
  id: string;
  folder: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  designCode: string;
  designName: string;
  category: DesignCategory;
  grade: SheetGrade;
  godownLooseSheets: number; // Free & available for picking
  orderReadySheets: number; // Picked & wrapped, waiting for vehicle
  reorderLevel: number;
  standardRate: number;
  rackLocation: string;
  lastUpdated: string;
}

export type OrderStage = 'Pending Picking' | 'Order Ready' | 'Dispatched';

export interface OrderLineItem {
  id: string;
  thickness: LaminateThickness;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  grade: SheetGrade;
  quantity: number;
  rate: number;
  amount: number;
}

export interface WholesaleOrder {
  id: string;
  orderNo: string;
  partyName: string;
  referenceName: string;
  date: string;
  items: OrderLineItem[];
  folder: string; // Brand / Folder
  wrappingType: string;
  gstPercent: number;
  transportName: string;
  transportCharge: number;
  subtotal: number;
  gstAmount: number;
  grandTotal: number;
  status: OrderStage;
  // Step 2: Wrapping & Order Ready metadata
  bundlesCount?: number;
  wrappingDate?: string;
  wrappedBy?: string;
  // Step 3: Truck Arrival & Final Dispatch metadata
  challanNo?: string;
  dispatchedDate?: string;
  vehicleNo?: string;
  driverMobile?: string;
  dispatchedBy?: string;
  notes?: string;
}

// Module 6B: Confidential / Blind Press QR Stickers (Opaque Token Mapping)
export interface PressQrSticker {
  id: string;
  token: string; // Opaque internal token e.g. STL-8492-X9A (NO date/load/daylight in string)
  productionDate: string; // Actual hidden YYYY-MM-DD
  shift: 'Day' | 'Night';
  pressNo: string;
  loadNo: string; // Hidden load identifier e.g. LD-01
  pressBatchId?: string; // Linked PressBatch.pressBatchId if assigned
  daylightNo: number; // 1..14 hidden daylight number
  daylightIndexCode: string; // Subtle internal coded slot e.g. P-05 (optional on sticker)
  folder: string;
  designCode: string;
  designName: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  dryerRunNo?: string;
  acBatchId?: string;
  resinBatchNo?: string;
  generatedBy: string;
  generatedAt: string;
  isAdvancePrePrint: boolean;
  status: 'Pre-Printed' | 'Pressed' | 'QC Sorted' | 'Dispatched';
}

export interface ErpState {
  users: ErpUser[];
  folders: CatalogFolder[];
  designs: DesignMasterItem[];
  rawMaterials: RawMaterialItem[];
  grns: PurchaseGrn[];
  resinStock: ResinStock;
  resinBatches: ResinBatch[];
  standardKraftSheets: number;
  impregnationRuns: ImpregnationRun[];
  acRoomBatches: AcRoomBatch[];
  climateLogs: ClimateLog[];
  pressIssueSlips: PressIssueSlip[];
  pressBatches: PressBatch[];
  qcSortings: QcSortingRecord[];
  warehouseStock: WarehouseStockItem[];
  orders: WholesaleOrder[];
  qrStickers: PressQrSticker[];
}
