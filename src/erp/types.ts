export type LaminateThickness = string;

export type LaminateFinish = string;

export type DesignCategory = string;

export type SheetGrade = 'A Grade' | 'B Super' | 'B Grade' | 'C Grade' | 'Bubble';

export type RawMaterialCategory = 'chemicals' | 'kraft_rolls' | 'design_tissue_rolls' | 'accessories';

export type PaperRollSubType = 'kraft' | 'design' | 'tissue';

export type ResinType = 'Phenolic' | 'Melamine';

export type ModuleId =
  | 'dashboard'
  | 'purchase_mgmt'
  | 'raw_materials'
  | 'inventory_godowns'
  | 'design_master'
  | 'production_workflow'
  | 'resin_kitchen'
  | 'impregnation_ac'
  | 'hot_press'
  | 'qr_traceability'
  | 'sorting_qc'
  | 'warehouse'
  | 'party_sales'
  | 'wholesale_orders'
  | 'tally_sync'
  | 'employees_hr'
  | 'reports_center'
  | 'users_permissions'
  | 'settings';

export type ErpRoleCode =
  | 'super_admin'
  | 'factory_manager'
  | 'purchase_manager'
  | 'production_manager'
  | 'press_operator'
  | 'dryer_supervisor'
  | 'stock_manager'
  | 'quality_manager'
  | 'dispatch_manager'
  | 'accountant'
  | 'sales_executive'
  | 'hr_manager';

export const ERP_ROLES_12: {
  code: ErpRoleCode;
  name: string;
  nameHi: string;
  defaultModules: ModuleId[];
}[] = [
  {
    code: 'super_admin',
    name: 'Super Admin',
    nameHi: 'सुपर एडमिन',
    defaultModules: [
      'dashboard', 'purchase_mgmt', 'raw_materials', 'inventory_godowns', 'design_master',
      'production_workflow', 'resin_kitchen', 'impregnation_ac', 'hot_press', 'qr_traceability',
      'sorting_qc', 'warehouse', 'party_sales', 'wholesale_orders', 'tally_sync',
      'employees_hr', 'reports_center', 'users_permissions', 'settings',
    ],
  },
  {
    code: 'factory_manager',
    name: 'Factory Manager',
    nameHi: 'फैक्ट्री मैनेजर',
    defaultModules: [
      'dashboard', 'purchase_mgmt', 'raw_materials', 'inventory_godowns', 'design_master',
      'production_workflow', 'resin_kitchen', 'impregnation_ac', 'hot_press', 'qr_traceability',
      'sorting_qc', 'warehouse', 'wholesale_orders', 'employees_hr', 'reports_center', 'settings',
    ],
  },
  {
    code: 'purchase_manager',
    name: 'Purchase Manager',
    nameHi: 'खरीद मैनेजर',
    defaultModules: ['dashboard', 'purchase_mgmt', 'raw_materials', 'inventory_godowns', 'party_sales', 'reports_center'],
  },
  {
    code: 'production_manager',
    name: 'Production Manager',
    nameHi: 'उत्पादन मैनेजर',
    defaultModules: [
      'dashboard', 'design_master', 'production_workflow', 'resin_kitchen',
      'impregnation_ac', 'hot_press', 'qr_traceability', 'sorting_qc', 'reports_center',
    ],
  },
  {
    code: 'press_operator',
    name: 'Press Operator',
    nameHi: 'प्रेस ऑपरेटर',
    defaultModules: ['dashboard', 'production_workflow', 'hot_press', 'qr_traceability'],
  },
  {
    code: 'dryer_supervisor',
    name: 'Dryer Supervisor',
    nameHi: 'ड्रायर सुपरवाइजर',
    defaultModules: ['dashboard', 'raw_materials', 'resin_kitchen', 'impregnation_ac', 'production_workflow'],
  },
  {
    code: 'stock_manager',
    name: 'Stock Manager',
    nameHi: 'स्टॉक मैनेजर',
    defaultModules: ['dashboard', 'raw_materials', 'inventory_godowns', 'warehouse', 'qr_traceability', 'reports_center'],
  },
  {
    code: 'quality_manager',
    name: 'Quality Manager',
    nameHi: 'क्वालिटी मैनेजर',
    defaultModules: ['dashboard', 'production_workflow', 'sorting_qc', 'qr_traceability', 'reports_center'],
  },
  {
    code: 'dispatch_manager',
    name: 'Dispatch Manager',
    nameHi: 'डिस्पैच मैनेजर',
    defaultModules: ['dashboard', 'warehouse', 'wholesale_orders', 'qr_traceability', 'reports_center'],
  },
  {
    code: 'accountant',
    name: 'Accountant',
    nameHi: 'अकाउंटेंट',
    defaultModules: ['dashboard', 'purchase_mgmt', 'party_sales', 'wholesale_orders', 'tally_sync', 'reports_center'],
  },
  {
    code: 'sales_executive',
    name: 'Sales Executive',
    nameHi: 'सेल्स एग्जीक्यूटिव',
    defaultModules: ['dashboard', 'design_master', 'warehouse', 'party_sales', 'wholesale_orders', 'reports_center'],
  },
  {
    code: 'hr_manager',
    name: 'HR Manager',
    nameHi: 'एचआर मैनेजर',
    defaultModules: ['dashboard', 'employees_hr', 'reports_center'],
  },
];

export const ALL_MODULES: { id: ModuleId; label: string; labelHi: string; description: string }[] = [
  { id: 'dashboard', label: 'Main Dashboard', labelHi: 'मुख्य डैशबोर्ड', description: 'Live plant KPIs, press output, cash/billing & alerts' },
  { id: 'purchase_mgmt', label: 'Purchase Management', labelHi: 'खरीद प्रबंधन', description: 'Chemical, Design Roll, Control & RM POs + Approval' },
  { id: 'raw_materials', label: 'Raw Material Store', labelHi: 'कच्चा माल स्टोर', description: 'Chemicals, Kraft/Design rolls, plates & GRN inward' },
  { id: 'inventory_godowns', label: '4-Godown Inventory', labelHi: '4-गोदाम इन्वेंटरी', description: 'Stock, Roll, RM & AC Room transfer/adjustment/damage' },
  { id: 'design_master', label: 'Design Master', labelHi: 'डिज़ाइन मास्टर', description: 'Catalog folders, design CRUD & bulk CSV import' },
  { id: 'production_workflow', label: '13-Step Production', labelHi: '13-चरणीय उत्पादन', description: 'MD Paper Order -> Dispatch job floor with hold/resume' },
  { id: 'resin_kitchen', label: 'Resin Kitchen', labelHi: 'रेज़िन किचन', description: 'Phenolic & Melamine reactor logs & liquid tanks' },
  { id: 'impregnation_ac', label: 'Dryer Lines & AC Room', labelHi: 'ड्रायर व AC रूम', description: 'Kraft & Design dryers, AC room climate & press issue' },
  { id: 'hot_press', label: 'Hydraulic Hot Press', labelHi: 'हाइड्रोलिक हॉट प्रेस', description: 'Auto-BOM press loads (3.5/4.5/5.5 Kraft + WIP)' },
  { id: 'qr_traceability', label: 'QR & Bundle Traceability', labelHi: 'QR व बंडल ट्रेसेबिलिटी', description: '50×25mm thermal QR, Bundle QR, Camera Scan & immutable logs' },
  { id: 'sorting_qc', label: 'Sorting & QC', labelHi: '5-ग्रेड सॉर्टिंग व QC', description: 'Back sanding, trimming & 5-grade load reconciliation' },
  { id: 'warehouse', label: 'Finished Goods Godown', labelHi: 'तैयार माल गोदाम', description: '3-bucket stock (Godown Loose, Order Ready, Physical)' },
  { id: 'party_sales', label: 'Party & Sales (Cash/Bill)', labelHi: 'पार्टी व बिक्री', description: 'Dealer/Wholesaler/Customer/Supplier, Cash & Billing Ledger' },
  { id: 'wholesale_orders', label: 'Orders & 9-Stage Dispatch', labelHi: 'ऑर्डर व डिस्पैच', description: '9-stage dispatch linked to Load QR & Bundle QR' },
  { id: 'tally_sync', label: 'TallyPrime Sync', labelHi: 'टैली प्राइम सिंक', description: 'Ledger/GST mapping, XML vouchers, approval & verified sync' },
  { id: 'employees_hr', label: 'Employees & HR', labelHi: 'कर्मचारी व वेतन', description: 'Employee master, attendance, salary, shifts & performance' },
  { id: 'reports_center', label: 'Reports Center', labelHi: 'रिपोर्ट्स केंद्र', description: '13 enterprise reports with PDF & Excel/CSV export' },
  { id: 'users_permissions', label: 'Users, Roles & Audit', labelHi: 'यूज़र, रोल व ऑडिट', description: '12 roles RBAC, staff access, backup & audit logs' },
  { id: 'settings', label: 'Settings & Master Config', labelHi: 'सेटिंग्स व मास्टर कंट्रोल', description: 'Manage categories, thicknesses, finishes, 28 GSM, backup & delete' },
];

export const THICKNESSES: LaminateThickness[] = ['0.72mm', '0.82mm', '0.92mm'];
export const FINISHES: LaminateFinish[] = ['SF', 'HG/SMT', 'Structure'];
export const DESIGN_CATEGORIES: DesignCategory[] = ['Fabric', 'Wooden', 'Plain/Pastel Color', 'Liner'];
export const SHEET_GRADES: SheetGrade[] = ['A Grade', 'B Super', 'B Grade', 'C Grade', 'Bubble'];
export const KRAFT_GSM_OPTIONS = [145, 155, 170];
export const TISSUE_OVERLAY_GSM_OPTIONS = [24, 28, 30, 70, 80];
export const DEFAULT_FOLDERS: string[] = [
  'Senzo Fab', 'Spinfab', 'Senzo Color', 'Spin Color', 'Swiss Color', 'Lutofab', 'Lam Craft', 'Liner',
];
export const WRAPPING_TYPES = [
  'Kraft Paper Bundle (10 Sheets)',
  'Corrugated Roll Packing',
  'HDPE Strip Export Bundle',
  'Wooden Crate Packing',
  'Loose Rack Loading',
];
export const BOM_KRAFT_PER_SHEET: Record<string, number> = {
  '0.72mm': 3.5,
  '0.82mm': 4.5,
  '0.92mm': 5.5,
};

export interface ErpMasterSettings {
  categories: string[];
  thicknesses: string[];
  finishes: string[];
  kraftGsmOptions: number[];
  tissueOverlayGsmOptions: number[];
  defaultTissueGsm: number;
  thicknessKraftBom: Record<string, number>;
}

export const DEFAULT_MASTER_SETTINGS: ErpMasterSettings = {
  categories: [...DESIGN_CATEGORIES],
  thicknesses: [...THICKNESSES],
  finishes: [...FINISHES],
  kraftGsmOptions: [...KRAFT_GSM_OPTIONS],
  tissueOverlayGsmOptions: [...TISSUE_OVERLAY_GSM_OPTIONS],
  defaultTissueGsm: 28,
  thicknessKraftBom: { ...BOM_KRAFT_PER_SHEET },
};

// Module 1: Users & 12-Role RBAC
export interface ErpUser {
  id: string;
  fullName: string;
  roleTitle: string;
  roleCode?: ErpRoleCode;
  department?: string;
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
  folder: string;
  category: DesignCategory;
  allowedThicknesses: LaminateThickness[];
  availableFinishes: LaminateFinish[];
  tissueRequired: boolean;
  status: 'Active' | 'Discontinued';
  standardRate?: number;
  createdAt: string;
}

// Module 3: Raw Material Store & Purchase Orders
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

export type PurchaseOrderCategory = 'Chemical Purchase' | 'Design Roll Purchase' | 'Control Purchase' | 'Raw Material Purchase';
export type PurchaseOrderStatus = 'Pending Approval' | 'Approved' | 'Received' | 'Cancelled';

export interface EnterprisePurchaseOrder {
  id: string;
  poNo: string;
  date: string;
  supplierId: string;
  supplierName: string;
  purchaseCategory: PurchaseOrderCategory;
  materialName: string;
  materialId?: string;
  qty: number;
  unit: string;
  rate: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  expectedDelivery: string;
  status: PurchaseOrderStatus;
  approvedBy?: string;
  approvedAt?: string;
  paymentMode: 'CASH' | 'BILLING';
  paidAmount: number;
  remarks?: string;
}

// Module 4: 4-Godown Inventory Tracking
export type GodownCode = 'stock_godown' | 'roll_godown' | 'raw_material_godown' | 'ac_room';

export interface GodownStockRecord {
  id: string;
  godown: GodownCode;
  category: string;
  designNo: string;
  thickness: string;
  batchNo: string;
  location: string;
  availableQty: number;
  reservedQty: number;
  damagedQty: number;
  reorderLevel: number;
  unit: string;
  lastUpdated: string;
}

export interface GodownMovementLog {
  id: string;
  date: string;
  time: string;
  godown: GodownCode;
  targetGodown?: GodownCode;
  movementType: 'Stock In' | 'Stock Out' | 'Stock Transfer' | 'Stock Adjustment' | 'Damaged' | 'Reserved';
  batchNo: string;
  designNo: string;
  qty: number;
  unit: string;
  actor: string;
  remarks: string;
}

// Module 5: Resin Kitchen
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
  chemicalsUsed: { materialId: string; materialName: string; qtyKg: number }[];
  waterAdditivesKg: number;
  totalChargeKg: number;
  outputWeightKg: number;
  yieldPercent: number;
  solidContentPercent: number;
  viscositySec: number;
  notes?: string;
}

// Module 6: Dryer Lines & Strict AC Room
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
  productionDate: string;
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

// Module 7: 13-Step Production Jobs
export type ProductionJobStatus = 'In Progress' | 'On Hold' | 'Transferred' | 'Approved' | 'Completed';

export interface ProductionJob13 {
  id: string;
  jobNo: string;
  productionDate: string;
  currentStep: number; // 1..13
  department: string;
  productName: string;
  designNo: string;
  folder: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  inputQty: number;
  outputQty: number;
  rejectedQty: number;
  employeeName: string;
  supervisorName: string;
  pressNo: string;
  rollNo: string;
  paperBatch: string;
  chemicalBatch: string;
  startTime: string;
  endTime?: string;
  status: ProductionJobStatus;
  approvedBy?: string;
  remarks: string;
  linkedLoadId?: string;
}

// Module 8: Hydraulic Hot Press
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

// Module 9: 5-Grade Sorting & QC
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

// Module 10: Warehouse Stock
export interface WarehouseStockItem {
  id: string;
  folder: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  designCode: string;
  designName: string;
  category: DesignCategory;
  grade: SheetGrade;
  godownLooseSheets: number;
  orderReadySheets: number;
  reorderLevel: number;
  standardRate: number;
  rackLocation: string;
  lastUpdated: string;
}

// Module 11: QR Traceability (50x25mm Thermal Load QR + Bundle QR + Immutable Events + Scan Logs)
export interface PressQrSticker {
  id: string;
  token: string; // Opaque token e.g. STL-8492-X9A
  loadQrId?: string; // Structured Load QR ID e.g. ST-P01-261215-001
  secureUrl?: string; // https://erp.somyatouchlaminate.com/trace/ST-P01-261215-001
  productionDate: string;
  productionTime?: string;
  shift: 'Day' | 'Night';
  pressNo: string;
  loadNo: string;
  pressBatchId?: string;
  daylightNo: number;
  daylightIndexCode: string;
  folder: string;
  designCode: string;
  designName: string;
  category?: DesignCategory;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  rollNo?: string;
  dryerRunNo?: string;
  acBatchId?: string;
  resinBatchNo?: string;
  operatorName?: string;
  supervisorName?: string;
  inputQty?: number;
  outputQty?: number;
  rejectedQty?: number;
  printCount?: number;
  generatedBy: string;
  generatedAt: string;
  isAdvancePrePrint: boolean;
  status: 'Pre-Printed' | 'Pressed' | 'QC Sorted' | 'Dispatched';
}

export interface ProductionBundleQr {
  id: string;
  bundleNo: string; // e.g. ST-P01-261215-001-B01
  parentLoadId: string; // matches PressQrSticker.loadQrId or loadNo
  designCode: string;
  designName: string;
  folder: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  bundleQty: number;
  dispatchedQty: number;
  packingDate: string;
  packedBy: string;
  dispatchStatus: 'Packed' | 'Partial Dispatch' | 'Dispatched';
  linkedOrderNo?: string;
  linkedChallanNo?: string;
}

export interface ImmutableProductionEvent {
  id: string;
  loadId: string;
  eventType:
    | 'STEP_CHANGE'
    | 'HOLD'
    | 'RESUME'
    | 'TRANSFER'
    | 'APPROVED'
    | 'QC_PASS'
    | 'PACKING'
    | 'DISPATCH'
    | 'AUTHORIZED_CORRECTION'
    | 'QR_GENERATED';
  department: string;
  actorName: string;
  details: string;
  timestamp: string;
}

export interface QrScanLogEntry {
  id: string;
  qrId: string;
  scanSource: 'CAMERA' | 'MANUAL_SEARCH' | 'DISPATCH_SCAN';
  scannerName: string;
  details: string;
  scannedAt: string;
}

// Module 12: Party Master, Quotations, Rate List & CASH/BILLING Ledger
export type PartyType = 'Dealer' | 'Wholesaler' | 'Customer' | 'Supplier';

export interface PartyRecord {
  id: string;
  code: string;
  name: string;
  partyType: PartyType;
  city: string;
  state: string;
  phone: string;
  gstin?: string;
  billingPreference: 'CASH' | 'BILLING' | 'BOTH';
  creditLimit: number;
  cashBalance: number; // Positive = receivable for customer/dealer, payable for supplier
  billingBalance: number;
  tallyLedgerName: string;
  priceTierDiscountPercent: number;
  createdAt: string;
}

export interface PartyLedgerTxn {
  id: string;
  date: string;
  partyId: string;
  partyName: string;
  partyType: PartyType;
  bookType: 'CASH' | 'BILLING';
  txnType: 'Sales' | 'Purchase' | 'Receipt' | 'Payment' | 'Credit Note' | 'Debit Note';
  voucherNo: string;
  amount: number;
  gstAmount: number;
  paymentMode: 'Cash' | 'NEFT/RTGS' | 'UPI' | 'Cheque' | 'Credit';
  remarks: string;
  tallyApproved?: boolean;
  tallySynced?: boolean;
}

export interface SalesQuotation {
  id: string;
  quoteNo: string;
  date: string;
  validUntil: string;
  partyId: string;
  partyName: string;
  bookType: 'CASH' | 'BILLING';
  folder: string;
  thickness: LaminateThickness;
  designCode: string;
  qtySheets: number;
  ratePerSheet: number;
  totalAmount: number;
  status: 'Draft' | 'Sent' | 'Converted' | 'Expired';
}

// Module 13: Wholesale Orders & 9-Stage Dispatch
export type OrderStage = 'Pending Picking' | 'Order Ready' | 'Dispatched';

export type DispatchStage9 =
  | 'Order Received'
  | 'Stock Verification'
  | 'Production Pending'
  | 'Production Completed'
  | 'Quality Checked'
  | 'Packing Completed'
  | 'Ready to Dispatch'
  | 'Dispatched'
  | 'Delivered';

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
  partyId?: string;
  referenceName: string;
  date: string;
  bookType?: 'CASH' | 'BILLING';
  paidAmount?: number;
  items: OrderLineItem[];
  folder: string;
  wrappingType: string;
  gstPercent: number;
  transportName: string;
  transportCharge: number;
  subtotal: number;
  gstAmount: number;
  grandTotal: number;
  status: OrderStage;
  dispatchStage9?: DispatchStage9;
  linkedLoadQrIds?: string[];
  linkedBundleNos?: string[];
  bundlesCount?: number;
  wrappingDate?: string;
  wrappedBy?: string;
  challanNo?: string;
  dispatchedDate?: string;
  deliveredDate?: string;
  vehicleNo?: string;
  driverMobile?: string;
  dispatchedBy?: string;
  notes?: string;
}

// Module 14: TallyPrime Integration
export type TallyVoucherType = 'Sales' | 'Purchase' | 'Receipt' | 'Payment' | 'Credit Note' | 'Debit Note';

export interface TallyLedgerMapping {
  id: string;
  erpEntityType: 'PARTY' | 'SUPPLIER' | 'SALES_LEDGER' | 'PURCHASE_LEDGER' | 'GST_CGST' | 'GST_SGST' | 'GST_IGST';
  erpEntityName: string;
  tallyLedgerName: string;
  gstRatePercent?: number;
  active: boolean;
}

export interface TallySyncQueueItem {
  id: string;
  idempotencyKey: string;
  voucherType: TallyVoucherType;
  voucherNo: string;
  date: string;
  partyLedgerName: string;
  counterLedgerName: string;
  amount: number;
  gstAmount: number;
  narration: string;
  approvedBy?: string;
  approvedAt?: string;
  status: 'Pending Approval' | 'Approved Ready' | 'Synced Verified' | 'Failed';
  tallyVoucherNo?: string;
  lastError?: string;
  retryCount: number;
  lastResponseXml?: string;
  syncedAt?: string;
}

// Module 15: Employee & HR Management
export interface EmployeeRecord {
  id: string;
  empCode: string;
  fullName: string;
  department: string;
  designation: string;
  shift: 'Day' | 'Night' | 'General';
  monthlySalary: number;
  phone: string;
  workAssigned: string;
  performanceScore: number; // 0..100
  active: boolean;
  joinedDate: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  status: 'Present' | 'Absent' | 'Half Day' | 'Leave';
  overtimeHours: number;
}

// Module 16: System Audit Logs
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  moduleKey: ModuleId | 'auth' | 'system';
  action: string;
  entityRef: string;
  details: string;
}

export interface ErpState {
  users: ErpUser[];
  folders: CatalogFolder[];
  designs: DesignMasterItem[];
  rawMaterials: RawMaterialItem[];
  grns: PurchaseGrn[];
  purchaseOrders: EnterprisePurchaseOrder[];
  godownStocks: GodownStockRecord[];
  godownMovements: GodownMovementLog[];
  resinStock: ResinStock;
  resinBatches: ResinBatch[];
  standardKraftSheets: number;
  impregnationRuns: ImpregnationRun[];
  acRoomBatches: AcRoomBatch[];
  climateLogs: ClimateLog[];
  pressIssueSlips: PressIssueSlip[];
  productionJobs: ProductionJob13[];
  pressBatches: PressBatch[];
  qcSortings: QcSortingRecord[];
  warehouseStock: WarehouseStockItem[];
  orders: WholesaleOrder[];
  qrStickers: PressQrSticker[];
  bundles: ProductionBundleQr[];
  productionEvents: ImmutableProductionEvent[];
  qrScanLogs: QrScanLogEntry[];
  parties: PartyRecord[];
  partyLedger: PartyLedgerTxn[];
  quotations: SalesQuotation[];
  tallyMappings: TallyLedgerMapping[];
  tallySyncQueue: TallySyncQueueItem[];
  employees: EmployeeRecord[];
  attendance: AttendanceRecord[];
  auditLogs: AuditLogEntry[];
  masterSettings?: ErpMasterSettings;
}
