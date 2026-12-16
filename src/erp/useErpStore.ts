import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ALL_MODULES,
  BOM_KRAFT_PER_SHEET,
  DEFAULT_MASTER_SETTINGS,
  SHEET_GRADES,
  type AcRoomBatch,
  type AttendanceRecord,
  type AuditLogEntry,
  type CatalogFolder,
  type ClimateLog,
  type DesignCategory,
  type DesignMasterItem,
  type DispatchStage9,
  type EmployeeRecord,
  type EnterprisePurchaseOrder,
  type ErpMasterSettings,
  type ErpRoleCode,
  type ErpState,
  type ErpUser,
  type GodownCode,
  type GodownMovementLog,
  type GradeCounts,
  type ImmutableProductionEvent,
  type ImpregnationRun,
  type LaminateFinish,
  type LaminateThickness,
  type ModuleId,
  type OrderLineItem,
  type PaperRollSubType,
  type PartyLedgerTxn,
  type PartyRecord,
  type PartyType,
  type PressBatch,
  type PressIssueSlip,
  type PressQrSticker,
  type ProductionBundleQr,
  type ProductionJob13,
  type ProductionJobStatus,
  type PurchaseGrn,
  type PurchaseOrderCategory,
  type QcSortingRecord,
  type QrScanLogEntry,
  type RawMaterialCategory,
  type RawMaterialItem,
  type ResinBatch,
  type ResinType,
  type SalesQuotation,
  type SheetGrade,
  type TallyLedgerMapping,
  type TallySyncQueueItem,
  type TallyVoucherType,
  type WarehouseStockItem,
  type WholesaleOrder,
} from './types';
import { createInitialSeedState } from './seedData';
import {
  auth,
  onAuthStateChanged,
  provisionStaffAccountCloud,
  signInWithEmailCloud,
  sendPasswordResetCloud,
  signOutCloud,
  testFirestoreConnection,
  type FirebaseUser,
} from '../firebase';
import {
  appendImmutableAuditLogCloud,
  appendImmutableProductionEventCloud,
  appendImmutableQrScanLogCloud,
  appendImmutableTallySyncLogCloud,
  loadErpStateFromCloud,
  saveErpStateToCloud,
} from './cloudSync';
import { PRODUCTION_STEPS_13 } from './i18n';

const STORAGE_KEY = 'somya_touch_morbi_erp_v2';
const SESSION_KEY = 'somya_touch_morbi_session_v2';

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  message?: string;
  data?: T;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function storageZoneForCategory(cat: RawMaterialCategory): RawMaterialItem['storageZone'] {
  switch (cat) {
    case 'chemicals':
      return 'Chemical Tank / Store';
    case 'kraft_rolls':
      return 'Ambient Paper Godown';
    case 'design_tissue_rolls':
      return 'Dry Paper Store';
    case 'accessories':
      return 'Accessories & Plate Store';
  }
}

function generateOpaqueToken(existingTokens: Set<string>): string {
  const digits = '23456789';
  const alphaNum = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let mid = '';
    for (let i = 0; i < 4; i++) {
      mid += digits[Math.floor(Math.random() * digits.length)];
    }
    let tail = '';
    for (let i = 0; i < 3; i++) {
      tail += alphaNum[Math.floor(Math.random() * alphaNum.length)];
    }
    const candidate = `STL-${mid}-${tail}`;
    if (!existingTokens.has(candidate)) {
      existingTokens.add(candidate);
      return candidate;
    }
  }
  return `STL-${Math.floor(1000 + Math.random() * 9000)}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;
}

function mergeWithSeedDefaults(parsed: Partial<ErpState>): ErpState {
  const seed = createInitialSeedState();
  const allModuleIds = ALL_MODULES.map((m) => m.id);
  const users = (Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : seed.users).map((u) =>
    u.isAdmin ? { ...u, permissions: allModuleIds, roleCode: u.roleCode || ('super_admin' as ErpRoleCode) } : u
  );
  return {
    ...seed,
    ...parsed,
    users,
    folders: Array.isArray(parsed.folders) ? parsed.folders : seed.folders,
    designs: Array.isArray(parsed.designs) ? parsed.designs : seed.designs,
    rawMaterials: Array.isArray(parsed.rawMaterials) ? parsed.rawMaterials : seed.rawMaterials,
    grns: Array.isArray(parsed.grns) ? parsed.grns : seed.grns,
    resinBatches: Array.isArray(parsed.resinBatches) ? parsed.resinBatches : seed.resinBatches,
    impregnationRuns: Array.isArray(parsed.impregnationRuns) ? parsed.impregnationRuns : seed.impregnationRuns,
    acRoomBatches: Array.isArray(parsed.acRoomBatches) ? parsed.acRoomBatches : seed.acRoomBatches,
    climateLogs: Array.isArray(parsed.climateLogs) ? parsed.climateLogs : seed.climateLogs,
    pressIssueSlips: Array.isArray(parsed.pressIssueSlips) ? parsed.pressIssueSlips : seed.pressIssueSlips,
    pressBatches: Array.isArray(parsed.pressBatches) ? parsed.pressBatches : seed.pressBatches,
    qcSortings: Array.isArray(parsed.qcSortings) ? parsed.qcSortings : seed.qcSortings,
    warehouseStock: Array.isArray(parsed.warehouseStock) ? parsed.warehouseStock : seed.warehouseStock,
    orders: Array.isArray(parsed.orders) ? parsed.orders : seed.orders,
    qrStickers: Array.isArray(parsed.qrStickers) ? parsed.qrStickers : seed.qrStickers,
    purchaseOrders: Array.isArray(parsed.purchaseOrders) ? parsed.purchaseOrders : seed.purchaseOrders,
    godownStocks: Array.isArray(parsed.godownStocks) ? parsed.godownStocks : seed.godownStocks,
    godownMovements: Array.isArray(parsed.godownMovements) ? parsed.godownMovements : seed.godownMovements,
    productionJobs: Array.isArray(parsed.productionJobs) ? parsed.productionJobs : seed.productionJobs,
    bundles: Array.isArray(parsed.bundles) ? parsed.bundles : seed.bundles,
    productionEvents: Array.isArray(parsed.productionEvents) ? parsed.productionEvents : seed.productionEvents,
    qrScanLogs: Array.isArray(parsed.qrScanLogs) ? parsed.qrScanLogs : seed.qrScanLogs,
    parties: Array.isArray(parsed.parties) ? parsed.parties : seed.parties,
    partyLedger: Array.isArray(parsed.partyLedger) ? parsed.partyLedger : seed.partyLedger,
    quotations: Array.isArray(parsed.quotations) ? parsed.quotations : seed.quotations,
    tallyMappings: Array.isArray(parsed.tallyMappings) ? parsed.tallyMappings : seed.tallyMappings,
    tallySyncQueue: Array.isArray(parsed.tallySyncQueue) ? parsed.tallySyncQueue : seed.tallySyncQueue,
    employees: Array.isArray(parsed.employees) ? parsed.employees : seed.employees,
    attendance: Array.isArray(parsed.attendance) ? parsed.attendance : seed.attendance,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : seed.auditLogs,
    masterSettings: normalizeMasterSettings(parsed.masterSettings),
  };
}

function normalizeMasterSettings(raw?: Partial<ErpMasterSettings>): ErpMasterSettings {
  const categories =
    Array.isArray(raw?.categories) && raw.categories.length > 0
      ? Array.from(new Set(raw.categories.map((c) => String(c).trim()).filter(Boolean)))
      : [...DEFAULT_MASTER_SETTINGS.categories];
  const thicknesses =
    Array.isArray(raw?.thicknesses) && raw.thicknesses.length > 0
      ? Array.from(new Set(raw.thicknesses.map((t) => String(t).trim()).filter(Boolean)))
      : [...DEFAULT_MASTER_SETTINGS.thicknesses];
  const finishes =
    Array.isArray(raw?.finishes) && raw.finishes.length > 0
      ? Array.from(new Set(raw.finishes.map((f) => String(f).trim()).filter(Boolean)))
      : [...DEFAULT_MASTER_SETTINGS.finishes];
  const kraftGsmOptions =
    Array.isArray(raw?.kraftGsmOptions) && raw.kraftGsmOptions.length > 0
      ? Array.from(
          new Set(raw.kraftGsmOptions.map((n) => Math.round(Number(n))).filter((n) => n > 0))
        ).sort((a, b) => a - b)
      : [...DEFAULT_MASTER_SETTINGS.kraftGsmOptions];
  const tissueOverlayGsmOptions =
    Array.isArray(raw?.tissueOverlayGsmOptions) && raw.tissueOverlayGsmOptions.length > 0
      ? Array.from(
          new Set(
            raw.tissueOverlayGsmOptions.map((n) => Math.round(Number(n))).filter((n) => n > 0)
          )
        ).sort((a, b) => a - b)
      : [...DEFAULT_MASTER_SETTINGS.tissueOverlayGsmOptions];
  const defaultTissueGsm =
    Number(raw?.defaultTissueGsm) > 0
      ? Math.round(Number(raw?.defaultTissueGsm))
      : tissueOverlayGsmOptions.includes(28)
      ? 28
      : tissueOverlayGsmOptions[0] || 28;
  const thicknessKraftBom: Record<string, number> = {
    ...DEFAULT_MASTER_SETTINGS.thicknessKraftBom,
    ...(raw?.thicknessKraftBom || {}),
  };
  return {
    categories,
    thicknesses,
    finishes,
    kraftGsmOptions,
    tissueOverlayGsmOptions,
    defaultTissueGsm,
    thicknessKraftBom,
  };
}

function loadInitialState(): ErpState {
  const seed = createInitialSeedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ErpState>;
      if (
        parsed &&
        Array.isArray(parsed.users) &&
        Array.isArray(parsed.folders) &&
        Array.isArray(parsed.designs) &&
        Array.isArray(parsed.warehouseStock) &&
        Array.isArray(parsed.orders)
      ) {
        return mergeWithSeedDefaults(parsed);
      }
    }
  } catch {
    // fallback to seed
  }
  return seed;
}

function loadInitialSessionUserId(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

// Input interfaces
export interface SaveUserInput {
  id?: string;
  fullName: string;
  roleTitle: string;
  roleCode?: ErpRoleCode;
  email: string;
  password: string;
  isAdmin: boolean;
  active: boolean;
  permissions: ModuleId[];
}

export interface SaveDesignInput {
  id?: string;
  designCode: string;
  designName: string;
  folder: string;
  category: DesignCategory;
  allowedThicknesses: LaminateThickness[];
  availableFinishes: LaminateFinish[];
  tissueRequired: boolean;
  status: 'Active' | 'Discontinued';
  standardRate?: number;
}

export interface AddRawMaterialInput {
  sku: string;
  name: string;
  category: RawMaterialCategory;
  unit: 'KG' | 'Litres' | 'Pieces' | 'Rolls';
  stockQty: number;
  reorderLevel: number;
  ratePerUnit: number;
  supplier: string;
  paperSubType?: PaperRollSubType;
  rollBatchNo?: string;
  gsm?: number;
  rollWidthMm?: number;
  designCode?: string;
  folder?: string;
  designCategory?: DesignCategory;
  moldFinish?: LaminateFinish;
  notes?: string;
}

export interface RecordGrnInput {
  poNumber: string;
  grnNumber: string;
  date: string;
  supplierName: string;
  materialId: string;
  quantity: number;
  rate: number;
  invoiceNo: string;
  remarks?: string;
}

export interface CreateResinBatchInput {
  batchNo: string;
  date: string;
  resinType: ResinType;
  kettleNo: string;
  operator: string;
  chemicalsUsed: { materialId: string; qtyKg: number }[];
  waterAdditivesKg: number;
  outputWeightKg: number;
  solidContentPercent: number;
  viscositySec: number;
  notes?: string;
}

export interface RunImpregnationLineAInput {
  runNo: string;
  date: string;
  shift: 'Day' | 'Night';
  sourceMaterialId: string;
  rollWeightUsedKg: number;
  resinUsedKg: number;
  ovenTempC: number;
  machineSpeedMpm: number;
  volatilePercent: number;
  wastageKg: number;
  outputSheets: number;
  operator: string;
}

export interface RunImpregnationLineBInput {
  runNo: string;
  date: string;
  shift: 'Day' | 'Night';
  paperType: 'design' | 'tissue';
  folder?: string;
  designCode?: string;
  sourceMaterialId: string;
  rollWeightUsedKg: number;
  resinUsedKg: number;
  ovenTempC: number;
  machineSpeedMpm: number;
  volatilePercent: number;
  wastageKg: number;
  outputSheets: number;
  acBatchId: string;
  rackLocation: string;
  operator: string;
}

export interface LogClimateCheckInput {
  date: string;
  time: string;
  shift: 'Morning' | 'Evening' | 'Night';
  temperatureC: number;
  humidityPercent: number;
  checkedBy: string;
  remarks?: string;
}

export interface CreatePressIssueSlipInput {
  slipNo: string;
  pressBatchId: string;
  date: string;
  shift: 'Morning' | 'Evening' | 'Night';
  designBatchId: string;
  issuedDesignSheets: number;
  tissueBatchId: string;
  issuedTissueSheets: number;
  issuedBy: string;
  receivedBy: string;
}

export interface CreatePressBatchInput {
  issueSlipId: string;
  date: string;
  pressNo: string;
  thickness: LaminateThickness;
  folder: string;
  finish: LaminateFinish;
  sheetsProduced: number;
  daylightLoad: string;
  temperatureC: number;
  pressurePsi: number;
  cycleTimeMin: number;
  operator: string;
}

export interface SubmitSortingQcInput {
  pressBatchDocId: string;
  date: string;
  grades: GradeCounts;
  micrometerThicknessMm: number;
  flexibilityTest: 'Pass' | 'Fail';
  inspector: string;
  rackLocation: string;
  standardRate: number;
  defectNotes?: string;
}

export interface CreateWholesaleOrderInput {
  partyName: string;
  referenceName: string;
  date: string;
  folder: string;
  wrappingType: string;
  gstPercent: number;
  transportName: string;
  transportCharge: number;
  items: {
    thickness: LaminateThickness;
    designCode: string;
    designName: string;
    finish: LaminateFinish;
    grade: SheetGrade;
    quantity: number;
    rate: number;
  }[];
  notes?: string;
}

export interface PickWrapOrderInput {
  orderId: string;
  bundlesCount: number;
  wrappingDate: string;
  wrappedBy: string;
}

export interface FinalDispatchOrderInput {
  orderId: string;
  vehicleNo: string;
  transportName: string;
  driverMobile: string;
  dispatchedDate: string;
  dispatchedBy: string;
}

export interface GenerateBlindQrStickersInput {
  productionDate: string;
  shift: 'Day' | 'Night';
  pressNo: string;
  loadNo: string;
  pressBatchId?: string;
  daylightFrom: number;
  daylightTo: number;
  folder: string;
  designCode: string;
  designName: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  dryerRunNo?: string;
  acBatchId?: string;
  resinBatchNo?: string;
  generatedBy: string;
  isAdvancePrePrint: boolean;
}

export interface AddWarehouseReadyStockInput {
  designCode: string;
  designName: string;
  folder: string;
  category: DesignCategory;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  grade: SheetGrade;
  godownLooseSheets: number;
  orderReadySheets: number;
  rackLocation: string;
  reorderLevel: number;
  mode: 'add' | 'set';
  actor: string;
  remarks?: string;
}

export function useErpStore() {
  const [state, setState] = useState<ErpState>(loadInitialState);
  const [currentUserId, setCurrentUserId] = useState<string | null>(loadInitialSessionUserId);
  const [cloudUser, setCloudUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const skipNextCloudSave = useRef(false);

  // Test Firestore connection once on boot
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Listen to Firebase Email/Password Auth state & load cloud shards when signed in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setCloudUser(fbUser);
      setAuthLoading(false);
      if (fbUser) {
        setCloudSyncStatus('syncing');
        const cloudData = await loadErpStateFromCloud();
        if (cloudData) {
          skipNextCloudSave.current = true;
          setState((prev) => mergeWithSeedDefaults({ ...prev, ...cloudData }));
        }
        setCloudSyncStatus('synced');
      } else {
        setCurrentUserId(null);
        setCloudSyncStatus('local');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

  // Resolve authenticated ERP user strictly from active Firebase Email/Password session
  const currentUser: ErpUser | null = (() => {
    if (!cloudUser) return null;
    const fbEmail = (cloudUser.email || '').trim().toLowerCase();
    const matchedByEmail = state.users.find(
      (u) => u.email.trim().toLowerCase() === fbEmail
    );
    if (matchedByEmail) {
      if (!matchedByEmail.active) return null;
      return matchedByEmail;
    }
    const fallbackName =
      cloudUser.displayName?.trim() ||
      (fbEmail ? fbEmail.split('@')[0].replace(/[._-]+/g, ' ') : 'ERP Admin');
    return {
      id: cloudUser.uid,
      fullName: fallbackName.replace(/\b\w/g, (ch) => ch.toUpperCase()),
      roleTitle: 'Super Admin',
      roleCode: 'super_admin',
      email: fbEmail || 'admin@somyatouch.com',
      password: '',
      isAdmin: true,
      active: true,
      permissions: ALL_MODULES.map((m) => m.id),
      createdAt: todayIso(),
    };
  })();

  // Debounced cloud sync whenever authenticated with Firebase Auth
  useEffect(() => {
    if (!cloudUser) return;
    if (skipNextCloudSave.current) {
      skipNextCloudSave.current = false;
      return;
    }
    const timer = window.setTimeout(async () => {
      setCloudSyncStatus('syncing');
      const res = await saveErpStateToCloud(state, currentUser?.fullName || cloudUser.email || 'ERP User');
      setCloudSyncStatus(res.ok ? 'synced' : 'error');
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [state, cloudUser, currentUser?.fullName]);

  useEffect(() => {
    try {
      if (currentUserId) {
        window.localStorage.setItem(SESSION_KEY, currentUserId);
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore
    }
  }, [currentUserId]);

  const mapFirebaseAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'ईमेल या पासवर्ड गलत है (Invalid email or password)। यदि यह स्टाफ खाता पहले बनाया गया था, तो एडमिन से "Users & Permissions" में जाकर "लॉगिन एक्टिवेट करें" पर क्लिक करवाएँ।';
      case 'auth/invalid-email':
        return 'कृपया सही ईमेल एड्रेस दर्ज करें। (Please enter a valid email address.)';
      case 'auth/user-disabled':
        return 'यह खाता Firebase Console में निष्क्रिय (disabled) किया गया है।';
      case 'auth/too-many-requests':
        return 'बहुत अधिक गलत प्रयास हुए हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें।';
      case 'auth/operation-not-allowed':
        return 'Firebase Console -> Authentication -> Sign-in method में Email/Password लॉगिन चालू करें।';
      case 'auth/network-request-failed':
        return 'नेटवर्क त्रुटि। कृपया अपना इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें।';
      default:
        return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
    }
  };

  const loginWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<ActionResult<ErpUser>> => {
      try {
        const fbUser = await signInWithEmailCloud(email, password);
        const fbEmail = (fbUser.email || email).trim().toLowerCase();

        // Pull latest cloud users directory immediately so staff roles & active flags are fresh
        let usersList = state.users;
        try {
          const cloudData = await loadErpStateFromCloud();
          if (cloudData && Array.isArray(cloudData.users) && cloudData.users.length > 0) {
            usersList = cloudData.users;
            skipNextCloudSave.current = true;
            setState((prev) => mergeWithSeedDefaults({ ...prev, ...cloudData }));
          }
        } catch {
          // fallback to current state.users
        }

        const matchedByEmail = usersList.find(
          (u) => u.email.trim().toLowerCase() === fbEmail
        );
        if (matchedByEmail && !matchedByEmail.active) {
          await signOutCloud();
          setCloudUser(null);
          setCurrentUserId(null);
          return {
            ok: false,
            error: 'यह खाता एडमिन द्वारा निष्क्रिय किया गया है। (This account is disabled by Admin.)',
          };
        }

        setCloudUser(fbUser);
        const resolvedUser: ErpUser = matchedByEmail || {
          id: fbUser.uid,
          fullName: fbUser.displayName || fbEmail.split('@')[0] || 'Admin',
          roleTitle: 'Super Admin',
          roleCode: 'super_admin',
          email: fbEmail,
          password: '',
          isAdmin: true,
          active: true,
          permissions: ALL_MODULES.map((m) => m.id),
          createdAt: todayIso(),
        };
        setCurrentUserId(resolvedUser.id);
        return {
          ok: true,
          message: `स्वागत है, ${resolvedUser.fullName} (${fbEmail})`,
          data: resolvedUser,
        };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    [state.users]
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<ActionResult> => {
    const trimmed = email.trim();
    if (!trimmed) {
      return { ok: false, error: 'Please enter your registered email address.' };
    }
    try {
      await sendPasswordResetCloud(trimmed);
      return {
        ok: true,
        message: `पासवर्ड रीसेट ईमेल ${trimmed} पर भेज दिया गया है। इनबॉक्स या स्पैम फ़ोल्डर जांचें।`,
      };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  }, []);

  const syncNowToCloud = useCallback(async (): Promise<ActionResult> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'Sign in with Email & Password first to sync data to Firebase Cloud.' };
    }
    setCloudSyncStatus('syncing');
    const res = await saveErpStateToCloud(state, currentUser?.fullName || auth.currentUser.email || 'Admin');
    setCloudSyncStatus(res.ok ? 'synced' : 'error');
    return res.ok
      ? { ok: true, message: 'All 6 ERP domain shards synchronized to Firebase Cloud.' }
      : { ok: false, error: res.error || 'Cloud sync failed.' };
  }, [state, currentUser?.fullName]);

  // --- MODULE 1: AUTH & USER MANAGEMENT ---
  const logout = useCallback(() => {
    setCurrentUserId(null);
    void signOutCloud().catch(() => {});
    setCloudUser(null);
    setCloudSyncStatus('local');
  }, []);

  const saveUser = useCallback(
    async (input: SaveUserInput): Promise<ActionResult<ErpUser>> => {
      if (!input.fullName.trim() || !input.email.trim() || !input.password.trim()) {
        return { ok: false, error: 'पूरा नाम, ईमेल ID और पासवर्ड आवश्यक हैं। (Full Name, Email ID, and Password are required.)' };
      }
      if (input.password.length < 6) {
        return {
          ok: false,
          error: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए। (Firebase requires password of at least 6 characters.)',
        };
      }
      const emailLower = input.email.trim().toLowerCase();
      const duplicate = state.users.find(
        (u) => u.email.toLowerCase() === emailLower && u.id !== input.id
      );
      if (duplicate) {
        return { ok: false, error: `Email ${emailLower} is already assigned to ${duplicate.fullName}.` };
      }
      if (input.permissions.length === 0) {
        return { ok: false, error: 'कम से कम एक मॉड्यूल अनुमति चुनें। (Assign at least one module permission.)' };
      }

      const previousUser = input.id ? state.users.find((u) => u.id === input.id) : undefined;

      // Provision or sync real Firebase Email/Password credentials without logging out Admin
      const provisionRes = await provisionStaffAccountCloud(
        emailLower,
        input.password,
        input.fullName.trim(),
        previousUser?.password
      );
      if (provisionRes.status === 'error') {
        return { ok: false, error: provisionRes.error || 'Could not create Firebase Auth account.' };
      }

      let savedUser: ErpUser;
      let nextUsers: ErpUser[];

      if (input.id && previousUser) {
        savedUser = {
          ...previousUser,
          fullName: input.fullName.trim(),
          roleTitle: input.roleTitle.trim() || 'Supervisor',
          roleCode: input.roleCode || previousUser.roleCode,
          email: emailLower,
          password: input.password,
          isAdmin: input.isAdmin,
          active: input.active,
          permissions: input.permissions,
        };
        nextUsers = state.users.map((u) => (u.id === input.id ? savedUser : u));
      } else {
        savedUser = {
          id: makeId('usr'),
          fullName: input.fullName.trim(),
          roleTitle: input.roleTitle.trim() || 'Supervisor',
          roleCode: input.roleCode || (input.isAdmin ? 'super_admin' : 'production_manager'),
          email: emailLower,
          password: input.password,
          isAdmin: input.isAdmin,
          active: input.active,
          permissions: input.permissions,
          createdAt: todayIso(),
        };
        nextUsers = [...state.users, savedUser];
      }

      const nextState: ErpState = { ...state, users: nextUsers };
      setState(nextState);

      // Immediately flush updated users & permissions to Firestore so the staff user can sign in from any device right away
      if (auth.currentUser) {
        setCloudSyncStatus('syncing');
        const syncRes = await saveErpStateToCloud(
          nextState,
          currentUser?.fullName || auth.currentUser.email || 'Admin'
        );
        setCloudSyncStatus(syncRes.ok ? 'synced' : 'error');
      }

      if (provisionRes.status === 'created') {
        return {
          ok: true,
          message: `खाता बन गया और Firebase लॉगिन चालू हो गया: ${savedUser.fullName} (${savedUser.email}) — अब तुरंत लॉगिन कर सकते हैं!`,
          data: savedUser,
        };
      }
      if (provisionRes.status === 'password_updated') {
        return {
          ok: true,
          message: `यूज़र प्रोफ़ाइल व नया पासवर्ड Firebase Auth में अपडेट हो गया: ${savedUser.fullName} (${savedUser.email})`,
          data: savedUser,
        };
      }
      if (provisionRes.status === 'already_synced') {
        return {
          ok: true,
          message: `यूज़र प्रोफ़ाइल सेव हुई और Firebase लॉगिन सक्रिय है: ${savedUser.fullName} (${savedUser.email})`,
          data: savedUser,
        };
      }
      return {
        ok: true,
        message: `रोल सेव हो गया, लेकिन ${savedUser.email} पहले से Firebase में अलग पासवर्ड से बना है — नया पासवर्ड सेट करने के लिए "रीसेट ईमेल" भेजें।`,
        data: savedUser,
      };
    },
    [state, currentUser?.fullName]
  );

  const activateUserFirebaseLogin = useCallback(
    async (userId: string): Promise<ActionResult> => {
      const target = state.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'User not found.' };
      if (!target.password || target.password.length < 6) {
        return {
          ok: false,
          error: `${target.fullName} का पासवर्ड 6 अक्षरों से कम है। पहले Edit करके कम से कम 6 अक्षरों का पासवर्ड सेट करें।`,
        };
      }
      const res = await provisionStaffAccountCloud(target.email, target.password, target.fullName);
      if (res.status === 'error') {
        return { ok: false, error: res.error || 'Could not activate login.' };
      }
      if (res.status === 'created') {
        return {
          ok: true,
          message: `${target.fullName} (${target.email}) का Firebase लॉगिन एक्टिवेट हो गया — अब यह ID/पासवर्ड से लॉगिन कर सकते हैं!`,
        };
      }
      if (res.status === 'already_synced') {
        return {
          ok: true,
          message: `${target.fullName} (${target.email}) का ID व पासवर्ड Firebase Auth में पहले से सही मैच है।`,
        };
      }
      return {
        ok: false,
        error: `${target.email} पहले से Firebase में अलग पासवर्ड से रजिस्टर्ड है। कृपया इस रो के "रीसेट ईमेल" बटन से पासवर्ड रीसेट लिंक भेजें।`,
      };
    },
    [state.users]
  );

  const syncAllStaffLoginsToFirebase = useCallback(async (): Promise<ActionResult> => {
    const activeUsers = state.users.filter((u) => u.active && u.email.trim());
    if (activeUsers.length === 0) {
      return { ok: false, error: 'कोई सक्रिय स्टाफ यूज़र नहीं मिला।' };
    }
    let created = 0;
    let synced = 0;
    let mismatch = 0;
    let skipped = 0;

    for (const u of activeUsers) {
      if (!u.password || u.password.length < 6) {
        skipped++;
        continue;
      }
      const res = await provisionStaffAccountCloud(u.email, u.password, u.fullName);
      if (res.status === 'created') created++;
      else if (res.status === 'already_synced' || res.status === 'password_updated') synced++;
      else if (res.status === 'exists_different_password') mismatch++;
      else skipped++;
    }

    if (auth.currentUser) {
      await saveErpStateToCloud(state, currentUser?.fullName || auth.currentUser.email || 'Admin');
    }

    return {
      ok: true,
      message: `स्टाफ लॉगिन सिंक पूर्ण: ${created} नए एक्टिवेट, ${synced} पहले से चालू${
        mismatch > 0 ? `, ${mismatch} अलग पासवर्ड (रीसेट ईमेल भेजें)` : ''
      }${skipped > 0 ? `, ${skipped} स्किप (<6 अक्षर पासवर्ड)` : ''}।`,
    };
  }, [state, currentUser?.fullName]);

  const deleteUser = useCallback(
    (userId: string): ActionResult => {
      if (userId === currentUserId) {
        return { ok: false, error: 'You cannot delete your own currently logged-in account.' };
      }
      const target = state.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'User not found.' };
      const adminCount = state.users.filter((u) => u.isAdmin && u.active).length;
      if (target.isAdmin && adminCount <= 1) {
        return { ok: false, error: 'At least one active Admin account must remain.' };
      }
      setState((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
      }));
      return { ok: true, message: `Removed user ${target.fullName}.` };
    },
    [currentUserId, state.users]
  );

  // --- MODULE 2: DESIGN MASTER & FOLDERS ---
  const createFolder = useCallback(
    (name: string, description?: string): ActionResult<CatalogFolder> => {
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: 'Folder / Brand name is required.' };
      if (state.folders.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) {
        return { ok: false, error: `Folder "${trimmed}" already exists.` };
      }
      const folder: CatalogFolder = {
        id: makeId('fld'),
        name: trimmed,
        description: description?.trim() || `${trimmed} decorative laminate catalog`,
        createdAt: todayIso(),
      };
      setState((prev) => ({
        ...prev,
        folders: [...prev.folders, folder],
      }));
      return { ok: true, message: `Created catalog folder "${trimmed}".`, data: folder };
    },
    [state.folders]
  );

  const renameFolder = useCallback(
    (folderId: string, newName: string): ActionResult => {
      const trimmed = newName.trim();
      if (!trimmed) return { ok: false, error: 'New folder name cannot be empty.' };
      const target = state.folders.find((f) => f.id === folderId);
      if (!target) return { ok: false, error: 'Folder not found.' };
      if (
        state.folders.some(
          (f) => f.id !== folderId && f.name.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        return { ok: false, error: `Folder "${trimmed}" already exists.` };
      }
      const oldName = target.name;
      setState((prev) => ({
        ...prev,
        folders: prev.folders.map((f) => (f.id === folderId ? { ...f, name: trimmed } : f)),
        designs: prev.designs.map((d) => (d.folder === oldName ? { ...d, folder: trimmed } : d)),
        rawMaterials: prev.rawMaterials.map((m) =>
          m.folder === oldName ? { ...m, folder: trimmed } : m
        ),
        acRoomBatches: prev.acRoomBatches.map((b) =>
          b.folder === oldName ? { ...b, folder: trimmed } : b
        ),
        pressBatches: prev.pressBatches.map((p) =>
          p.folder === oldName ? { ...p, folder: trimmed } : p
        ),
        warehouseStock: prev.warehouseStock.map((w) =>
          w.folder === oldName ? { ...w, folder: trimmed } : w
        ),
        orders: prev.orders.map((o) => (o.folder === oldName ? { ...o, folder: trimmed } : o)),
      }));
      return { ok: true, message: `Renamed folder "${oldName}" to "${trimmed}" across ERP.` };
    },
    [state.folders]
  );

  const saveDesign = useCallback(
    (input: SaveDesignInput): ActionResult<DesignMasterItem> => {
      const code = input.designCode.trim().toUpperCase();
      const name = input.designName.trim();
      if (!code || !name || !input.folder.trim()) {
        return { ok: false, error: 'Design Code, Design Name, and Folder/Brand are required.' };
      }
      if (input.allowedThicknesses.length === 0 || input.availableFinishes.length === 0) {
        return { ok: false, error: 'Select at least one Thickness and one Finish.' };
      }

      if (input.id) {
        let updated: DesignMasterItem | undefined;
        setState((prev) => ({
          ...prev,
          designs: prev.designs
            .map((d) => {
              if (d.id !== input.id) return d;
              updated = {
                ...d,
                designCode: code,
                designName: name,
                folder: input.folder,
                category: input.category,
                allowedThicknesses: input.allowedThicknesses,
                availableFinishes: input.availableFinishes,
                tissueRequired: input.tissueRequired,
                status: input.status,
                standardRate: input.standardRate,
              };
              return updated;
            })
            .sort((a, b) => {
              const c = a.designCode.localeCompare(b.designCode, undefined, {
                numeric: true,
                sensitivity: 'base',
              });
              return c !== 0
                ? c
                : a.designName.localeCompare(b.designName, undefined, {
                    numeric: true,
                    sensitivity: 'base',
                  });
            }),
        }));
        return { ok: true, message: `Updated design ${code} — ${name}.`, data: updated };
      }

      const duplicate = state.designs.find(
        (d) =>
          d.designCode.toUpperCase() === code &&
          d.folder.toLowerCase() === input.folder.toLowerCase()
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Design ${code} already exists in folder "${input.folder}".`,
        };
      }

      const newDesign: DesignMasterItem = {
        id: makeId('des'),
        designCode: code,
        designName: name,
        folder: input.folder,
        category: input.category,
        allowedThicknesses: input.allowedThicknesses,
        availableFinishes: input.availableFinishes,
        tissueRequired: input.tissueRequired,
        status: input.status,
        standardRate: 0,
        createdAt: todayIso(),
      };
      setState((prev) => ({
        ...prev,
        designs: [newDesign, ...prev.designs].sort((a, b) => {
          const c = a.designCode.localeCompare(b.designCode, undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          return c !== 0
            ? c
            : a.designName.localeCompare(b.designName, undefined, {
                numeric: true,
                sensitivity: 'base',
              });
        }),
      }));
      return { ok: true, message: `Added design ${code} to ${input.folder}.`, data: newDesign };
    },
    [state.designs]
  );

  const deleteDesign = useCallback((designId: string): ActionResult => {
    setState((prev) => ({
      ...prev,
      designs: prev.designs.filter((d) => d.id !== designId),
    }));
    return { ok: true, message: 'Removed design from Design Master.' };
  }, []);

  const bulkImportDesigns = useCallback(
    (rawLines: string, fallbackFolder: string): ActionResult<number> => {
      const lines = rawLines
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('design code'));
      if (lines.length === 0) {
        return { ok: false, error: 'Paste at least one valid line to import.' };
      }

      const created: DesignMasterItem[] = [];
      const newFolderNames = new Set<string>();
      const existingFolderSet = new Set(state.folders.map((f) => f.name.toLowerCase()));

      for (const line of lines) {
        const parts = line.split(',').map((p) => p.trim());
        const [codeRaw, nameRaw, folderRaw, catRaw, finishRaw] = parts;
        if (!codeRaw || !nameRaw) continue;

        const folder = folderRaw || fallbackFolder || state.folders[0]?.name || 'Senzo Fab';
        if (!existingFolderSet.has(folder.toLowerCase())) {
          newFolderNames.add(folder);
          existingFolderSet.add(folder.toLowerCase());
        }

        const catNorm = (catRaw || '').toLowerCase();
        const category: DesignCategory = catNorm.includes('wood')
          ? 'Wooden'
          : catNorm.includes('liner')
          ? 'Liner'
          : catNorm.includes('plain') || catNorm.includes('pastel') || catNorm.includes('color')
          ? 'Plain/Pastel Color'
          : 'Fabric';

        const finNorm = (finishRaw || 'SF').toUpperCase();
        const finishes: LaminateFinish[] = [];
        if (finNorm.includes('HG') || finNorm.includes('SMT')) finishes.push('HG/SMT');
        if (finNorm.includes('STR')) finishes.push('Structure');
        if (finNorm.includes('SF') || finishes.length === 0) finishes.push('SF');

        created.push({
          id: makeId('des'),
          designCode: codeRaw.toUpperCase(),
          designName: nameRaw,
          folder,
          category,
          allowedThicknesses: ['0.72mm', '0.82mm', '0.92mm'],
          availableFinishes: finishes,
          tissueRequired: category !== 'Liner',
          status: 'Active',
          standardRate: category === 'Liner' ? 310 : 620,
          createdAt: todayIso(),
        });
      }

      if (created.length === 0) {
        return {
          ok: false,
          error: 'No valid rows found. Format: Design Code, Design Name, Folder, Category, Finish',
        };
      }

      setState((prev) => ({
        ...prev,
        folders: [
          ...prev.folders,
          ...Array.from(newFolderNames).map((name) => ({
            id: makeId('fld'),
            name,
            description: `${name} catalog folder`,
            createdAt: todayIso(),
          })),
        ],
        designs: [...created, ...prev.designs].sort((a, b) => {
          const c = a.designCode.localeCompare(b.designCode, undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          return c !== 0
            ? c
            : a.designName.localeCompare(b.designName, undefined, {
                numeric: true,
                sensitivity: 'base',
              });
        }),
      }));

      return {
        ok: true,
        message: `Imported ${created.length} designs into Design Master.`,
        data: created.length,
      };
    },
    [state.folders]
  );

  const importDesignExcelRows = useCallback(
    (
      rows: {
        designCode: string;
        designName: string;
        folder?: string;
        category?: string;
        allowedThicknesses?: string[];
        availableFinishes?: string[];
        tissueRequired?: boolean;
        status?: 'Active' | 'Discontinued';
      }[],
      fallbackFolder: string
    ): ActionResult<{ added: number; updated: number; foldersCreated: number }> => {
      if (!rows || rows.length === 0) {
        return { ok: false, error: 'Excel फाइल में कोई मान्य डिज़ाइन रो नहीं मिली (No valid rows found).' };
      }

      const activeMaster = normalizeMasterSettings(state.masterSettings);
      const defaultFolder = fallbackFolder.trim() || state.folders[0]?.name || 'Senzo Fab';
      const defaultCategory = activeMaster.categories[0] || 'Fabric';
      const defaultThicknesses = [...activeMaster.thicknesses];
      const defaultFinishes = activeMaster.finishes.slice(0, 2);

      const newFolderNames: string[] = [];
      const existingFolderMap = new Map<string, string>();
      for (const f of state.folders) {
        existingFolderMap.set(f.name.toLowerCase(), f.name);
      }

      const extraCategories = new Set<string>(activeMaster.categories);
      const extraThicknesses = new Set<string>(activeMaster.thicknesses);
      const extraFinishes = new Set<string>(activeMaster.finishes);
      const extraKraftBom = { ...activeMaster.thicknessKraftBom };

      const existingByCode = new Map<string, DesignMasterItem>();
      for (const d of state.designs) {
        existingByCode.set(d.designCode.trim().toUpperCase(), d);
      }

      const incomingByCode = new Map<string, DesignMasterItem>();
      let added = 0;
      let updated = 0;

      for (const raw of rows) {
        const code = String(raw.designCode || '').trim().toUpperCase();
        const name = String(raw.designName || '').trim() || code;
        if (!code) continue;

        const rawFolder = String(raw.folder || '').trim() || defaultFolder;
        let resolvedFolder = existingFolderMap.get(rawFolder.toLowerCase());
        if (!resolvedFolder) {
          resolvedFolder = rawFolder;
          existingFolderMap.set(rawFolder.toLowerCase(), resolvedFolder);
          newFolderNames.push(resolvedFolder);
        }

        const rawCat = String(raw.category || '').trim();
        let resolvedCat = defaultCategory;
        if (rawCat) {
          const matchedCat = Array.from(extraCategories).find(
            (c) => c.toLowerCase() === rawCat.toLowerCase()
          );
          if (matchedCat) {
            resolvedCat = matchedCat;
          } else {
            resolvedCat = rawCat;
            extraCategories.add(rawCat);
          }
        }

        const parsedThicknesses = (raw.allowedThicknesses || [])
          .map((t) => String(t).trim())
          .filter(Boolean);
        const resolvedThicknesses =
          parsedThicknesses.length > 0 ? parsedThicknesses : [...defaultThicknesses];
        for (const t of resolvedThicknesses) {
          if (!extraThicknesses.has(t)) {
            extraThicknesses.add(t);
            if (extraKraftBom[t] === undefined) {
              extraKraftBom[t] = BOM_KRAFT_PER_SHEET[t] ?? 4.5;
            }
          }
        }

        const parsedFinishes = (raw.availableFinishes || [])
          .map((f) => String(f).trim())
          .filter(Boolean);
        const resolvedFinishes =
          parsedFinishes.length > 0 ? parsedFinishes : [...defaultFinishes];
        for (const f of resolvedFinishes) {
          extraFinishes.add(f);
        }

        const prev = existingByCode.get(code);
        const status: 'Active' | 'Discontinued' =
          raw.status === 'Discontinued' ? 'Discontinued' : 'Active';
        const tissueRequired =
          typeof raw.tissueRequired === 'boolean'
            ? raw.tissueRequired
            : resolvedCat.toLowerCase() !== 'liner';

        if (prev) {
          if (!incomingByCode.has(code)) updated += 1;
          incomingByCode.set(code, {
            ...prev,
            designName: name,
            folder: resolvedFolder,
            category: resolvedCat,
            allowedThicknesses: resolvedThicknesses,
            availableFinishes: resolvedFinishes,
            tissueRequired,
            status,
            standardRate: 0,
          });
        } else {
          if (!incomingByCode.has(code)) added += 1;
          incomingByCode.set(code, {
            id: makeId('des'),
            designCode: code,
            designName: name,
            folder: resolvedFolder,
            category: resolvedCat,
            allowedThicknesses: resolvedThicknesses,
            availableFinishes: resolvedFinishes,
            tissueRequired,
            status,
            standardRate: 0,
            createdAt: todayIso(),
          });
        }
      }

      if (incomingByCode.size === 0) {
        return {
          ok: false,
          error: 'Excel में Design Code कॉलम खाली है। कम से कम 1 वैध डिज़ाइन कोड डालें।',
        };
      }

      setState((prev) => {
        const updatedExisting = prev.designs.map((d) => {
          const replacement = incomingByCode.get(d.designCode.trim().toUpperCase());
          return replacement ? replacement : d;
        });
        const existingCodesSet = new Set(
          prev.designs.map((d) => d.designCode.trim().toUpperCase())
        );
        const brandNewDesigns = Array.from(incomingByCode.entries())
          .filter(([code]) => !existingCodesSet.has(code))
          .map(([, item]) => item);

        const nextMaster: ErpMasterSettings = {
          ...normalizeMasterSettings(prev.masterSettings),
          categories: Array.from(extraCategories),
          thicknesses: Array.from(extraThicknesses),
          finishes: Array.from(extraFinishes),
          thicknessKraftBom: extraKraftBom,
        };

        return {
          ...prev,
          masterSettings: nextMaster,
          folders: [
            ...prev.folders,
            ...newFolderNames.map((name) => ({
              id: makeId('fld'),
              name,
              description: `${name} catalog folder (Excel Import)`,
              createdAt: todayIso(),
            })),
          ],
          designs: [...brandNewDesigns, ...updatedExisting].sort((a, b) => {
            const c = a.designCode.localeCompare(b.designCode, undefined, {
              numeric: true,
              sensitivity: 'base',
            });
            return c !== 0
              ? c
              : a.designName.localeCompare(b.designName, undefined, {
                  numeric: true,
                  sensitivity: 'base',
                });
          }),
        };
      });

      const parts: string[] = [];
      if (added > 0) parts.push(`${added} नए डिज़ाइन जुड़े`);
      if (updated > 0) parts.push(`${updated} मौजूदा डिज़ाइन अपडेट हुए`);
      if (newFolderNames.length > 0) parts.push(`${newFolderNames.length} नए फ़ोल्डर बने`);

      return {
        ok: true,
        message: `Excel Import सफल: ${parts.join(', ')} (${added} added, ${updated} updated).`,
        data: { added, updated, foldersCreated: newFolderNames.length },
      };
    },
    [state.folders, state.designs, state.masterSettings]
  );

  // --- MODULE 3: RAW MATERIAL & STOCK INWARD (GRN) ---
  const addRawMaterial = useCallback(
    (input: AddRawMaterialInput): ActionResult<RawMaterialItem> => {
      if (!input.sku.trim() || !input.name.trim()) {
        return { ok: false, error: 'SKU and Material Name are required.' };
      }
      const zone = storageZoneForCategory(input.category);
      const newItem: RawMaterialItem = {
        id: makeId('rm'),
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        category: input.category,
        storageZone: zone,
        unit: input.unit,
        stockQty: Math.max(0, Number(input.stockQty) || 0),
        reorderLevel: Math.max(0, Number(input.reorderLevel) || 0),
        ratePerUnit: Math.max(0, Number(input.ratePerUnit) || 0),
        supplier: input.supplier.trim() || 'General Supplier',
        lastUpdated: todayIso(),
        paperSubType:
          input.category === 'kraft_rolls'
            ? 'kraft'
            : input.category === 'design_tissue_rolls'
            ? input.paperSubType || 'design'
            : undefined,
        rollBatchNo:
          input.category === 'kraft_rolls' || input.category === 'design_tissue_rolls'
            ? input.rollBatchNo?.trim().toUpperCase() ||
              `RL-${Date.now().toString().slice(-5)}`
            : undefined,
        initialRollWeightKg:
          input.category === 'kraft_rolls' || input.category === 'design_tissue_rolls'
            ? Math.max(0, Number(input.stockQty) || 0)
            : undefined,
        gsm:
          (input.category === 'kraft_rolls' || input.category === 'design_tissue_rolls') &&
          input.gsm
            ? Number(input.gsm)
            : undefined,
        rollWidthMm:
          (input.category === 'kraft_rolls' || input.category === 'design_tissue_rolls') &&
          input.rollWidthMm
            ? Number(input.rollWidthMm)
            : undefined,
        designCode:
          input.category === 'design_tissue_rolls' && input.paperSubType === 'design'
            ? input.designCode?.trim().toUpperCase()
            : undefined,
        folder:
          input.category === 'design_tissue_rolls' && input.paperSubType === 'design'
            ? input.folder
            : undefined,
        designCategory:
          input.category === 'design_tissue_rolls' && input.paperSubType === 'design'
            ? input.designCategory
            : undefined,
        moldFinish: input.category === 'accessories' ? input.moldFinish : undefined,
        notes: input.notes?.trim() || undefined,
      };

      const initialGrn: PurchaseGrn | null =
        newItem.stockQty > 0
          ? {
              id: makeId('grn'),
              poNumber: `PO-OPEN-${Date.now().toString().slice(-4)}`,
              grnNumber: `GRN-OPEN-${Date.now().toString().slice(-4)}`,
              date: todayIso(),
              supplierName: newItem.supplier,
              materialId: newItem.id,
              materialName: newItem.name,
              category: newItem.category,
              storageZone: newItem.storageZone,
              quantity: newItem.stockQty,
              unit: newItem.unit,
              rate: newItem.ratePerUnit,
              totalAmount: newItem.stockQty * newItem.ratePerUnit,
              invoiceNo: 'OPENING-STOCK',
              remarks: 'Initial stock inward on SKU registration',
            }
          : null;

      setState((prev) => ({
        ...prev,
        rawMaterials: [newItem, ...prev.rawMaterials],
        grns: initialGrn ? [initialGrn, ...prev.grns] : prev.grns,
      }));
      return {
        ok: true,
        message: `Registered ${newItem.name} in ${newItem.storageZone}.`,
        data: newItem,
      };
    },
    []
  );

  const recordGrn = useCallback(
    (input: RecordGrnInput): ActionResult<PurchaseGrn> => {
      const material = state.rawMaterials.find((m) => m.id === input.materialId);
      if (!material) return { ok: false, error: 'Select a valid raw material.' };
      if (!input.quantity || input.quantity <= 0) {
        return { ok: false, error: 'Inward quantity must be greater than zero.' };
      }

      const grn: PurchaseGrn = {
        id: makeId('grn'),
        poNumber: input.poNumber.trim() || `PO-${Date.now().toString().slice(-6)}`,
        grnNumber: input.grnNumber.trim() || `GRN-${Date.now().toString().slice(-6)}`,
        date: input.date || todayIso(),
        supplierName: input.supplierName.trim() || material.supplier,
        materialId: material.id,
        materialName: material.name,
        category: material.category,
        storageZone: material.storageZone,
        quantity: Number(input.quantity),
        unit: material.unit,
        rate: Number(input.rate) || material.ratePerUnit,
        totalAmount: Number(input.quantity) * (Number(input.rate) || material.ratePerUnit),
        invoiceNo: input.invoiceNo.trim() || 'PENDING-INV',
        remarks: input.remarks?.trim() || undefined,
      };

      setState((prev) => ({
        ...prev,
        rawMaterials: prev.rawMaterials.map((m) =>
          m.id === material.id
            ? {
                ...m,
                stockQty: Number((m.stockQty + grn.quantity).toFixed(2)),
                ratePerUnit: grn.rate,
                supplier: grn.supplierName,
                lastUpdated: grn.date,
              }
            : m
        ),
        grns: [grn, ...prev.grns],
      }));

      return {
        ok: true,
        message: `GRN ${grn.grnNumber}: +${grn.quantity.toLocaleString('en-IN')} ${grn.unit} added to ${material.name} (${material.storageZone}).`,
        data: grn,
      };
    },
    [state.rawMaterials]
  );

  // --- MODULE 4: RESIN KITCHEN ---
  const createResinBatch = useCallback(
    (input: CreateResinBatchInput): ActionResult<ResinBatch> => {
      const validLines = input.chemicalsUsed.filter((c) => c.materialId && c.qtyKg > 0);
      if (validLines.length === 0) {
        return { ok: false, error: 'Add at least one raw chemical with quantity > 0.' };
      }
      if (input.outputWeightKg <= 0) {
        return { ok: false, error: 'Output liquid resin weight must be > 0 KG.' };
      }

      const neededByMaterial = new Map<string, number>();
      for (const line of validLines) {
        neededByMaterial.set(
          line.materialId,
          (neededByMaterial.get(line.materialId) ?? 0) + Number(line.qtyKg)
        );
      }

      const resolvedChemicals: { materialId: string; materialName: string; qtyKg: number }[] = [];
      for (const [materialId, qtyKg] of neededByMaterial.entries()) {
        const mat = state.rawMaterials.find((m) => m.id === materialId);
        if (!mat) return { ok: false, error: 'Selected chemical not found in Chemical Store.' };
        if (mat.stockQty < qtyKg) {
          return {
            ok: false,
            error: `Insufficient ${mat.name}: available ${mat.stockQty} ${mat.unit}, required ${qtyKg}.`,
          };
        }
        resolvedChemicals.push({ materialId: mat.id, materialName: mat.name, qtyKg });
      }

      const chemTotal = resolvedChemicals.reduce((sum, c) => sum + c.qtyKg, 0);
      const waterKg = Math.max(0, Number(input.waterAdditivesKg) || 0);
      const totalChargeKg = Number((chemTotal + waterKg).toFixed(1));
      const outputWeightKg = Number(input.outputWeightKg);
      const yieldPercent =
        totalChargeKg > 0 ? Number(((outputWeightKg / totalChargeKg) * 100).toFixed(1)) : 0;

      const batch: ResinBatch = {
        id: makeId('rb'),
        batchNo:
          input.batchNo.trim() ||
          `${input.resinType === 'Phenolic' ? 'PF' : 'MF'}-${Date.now().toString().slice(-5)}`,
        date: input.date || todayIso(),
        resinType: input.resinType,
        targetTank: input.resinType === 'Phenolic' ? 'Phenolic Tank' : 'Melamine Tank',
        kettleNo: input.kettleNo.trim() || 'Reactor Kettle #1',
        operator: input.operator.trim() || 'Resin Operator',
        chemicalsUsed: resolvedChemicals,
        waterAdditivesKg: waterKg,
        totalChargeKg,
        outputWeightKg,
        yieldPercent,
        solidContentPercent: Number(input.solidContentPercent) || 53,
        viscositySec: Number(input.viscositySec) || 16,
        notes: input.notes?.trim() || undefined,
      };

      setState((prev) => ({
        ...prev,
        rawMaterials: prev.rawMaterials.map((m) => {
          const used = neededByMaterial.get(m.id);
          if (!used) return m;
          return {
            ...m,
            stockQty: Number(Math.max(0, m.stockQty - used).toFixed(2)),
            lastUpdated: batch.date,
          };
        }),
        resinStock: {
          phenolicKg:
            input.resinType === 'Phenolic'
              ? Number((prev.resinStock.phenolicKg + outputWeightKg).toFixed(1))
              : prev.resinStock.phenolicKg,
          melamineKg:
            input.resinType === 'Melamine'
              ? Number((prev.resinStock.melamineKg + outputWeightKg).toFixed(1))
              : prev.resinStock.melamineKg,
        },
        resinBatches: [batch, ...prev.resinBatches],
      }));

      return {
        ok: true,
        message: `${batch.resinType} Batch ${batch.batchNo} stored in ${batch.targetTank} (+${batch.outputWeightKg} KG, Yield ${batch.yieldPercent}%).`,
        data: batch,
      };
    },
    [state.rawMaterials]
  );

  // --- MODULE 5: KRAFT DRYER, DESIGN DRYER & STRICT AC ROOM ---
  const runImpregnationLineA = useCallback(
    (input: RunImpregnationLineAInput): ActionResult<ImpregnationRun> => {
      const roll = state.rawMaterials.find((m) => m.id === input.sourceMaterialId);
      if (!roll || roll.category !== 'kraft_rolls') {
        return {
          ok: false,
          error: 'Kraft Dryer requires a Kraft Paper Roll from Ambient Paper Godown.',
        };
      }
      if (input.rollWeightUsedKg <= 0 || input.outputSheets <= 0) {
        return { ok: false, error: 'Roll Weight Used (KG) and Output Kraft Sheets must be > 0.' };
      }
      if (roll.stockQty < input.rollWeightUsedKg) {
        return {
          ok: false,
          error: `Insufficient ${roll.name}: available ${roll.stockQty} KG, needed ${input.rollWeightUsedKg} KG.`,
        };
      }
      if (state.resinStock.phenolicKg < input.resinUsedKg) {
        return {
          ok: false,
          error: `Insufficient Phenolic Tank resin: available ${state.resinStock.phenolicKg} KG, needed ${input.resinUsedKg} KG.`,
        };
      }

      const rollUsed = Number(input.rollWeightUsedKg);
      const resinUsed = Number(input.resinUsedKg);
      const wastageKg = Math.max(0, Number(input.wastageKg) || 0);
      const outputSheets = Math.round(Number(input.outputSheets));
      const remainingKg = Number(Math.max(0, roll.stockQty - rollUsed).toFixed(2));
      const resinPickupPercent =
        rollUsed + resinUsed > 0
          ? Number(((resinUsed / (rollUsed + resinUsed)) * 100).toFixed(1))
          : 0;
      const yieldSheetsPerKg = rollUsed > 0 ? Number((outputSheets / rollUsed).toFixed(2)) : 0;
      const wastagePercent = rollUsed > 0 ? Number(((wastageKg / rollUsed) * 100).toFixed(2)) : 0;

      const run: ImpregnationRun = {
        id: makeId('imp'),
        runNo: input.runNo.trim() || `KD-${Date.now().toString().slice(-5)}`,
        date: input.date || todayIso(),
        shift: input.shift,
        line: 'Kraft Dryer (Phenolic Line)',
        sourceMaterialId: roll.id,
        sourceMaterialName: roll.name,
        rollBatchNo: roll.rollBatchNo || roll.sku,
        rollWeightUsedKg: rollUsed,
        rollRemainingKg: remainingKg,
        rollStatusAfterRun: remainingKg <= 0.01 ? 'Finished' : 'Open Roll',
        resinType: 'Phenolic',
        resinUsedKg: resinUsed,
        ovenTempC: Number(input.ovenTempC),
        machineSpeedMpm: Number(input.machineSpeedMpm) || 28,
        resinPickupPercent,
        volatilePercent: Number(input.volatilePercent) || 5.8,
        wastageKg,
        wastagePercent,
        yieldSheetsPerKg,
        outputSheets,
        destination: 'Standard Kraft Store',
        paperKind: 'kraft',
        operator: input.operator.trim() || 'Kraft Dryer Operator',
      };

      setState((prev) => ({
        ...prev,
        rawMaterials: prev.rawMaterials.map((m) =>
          m.id === roll.id
            ? {
                ...m,
                stockQty: remainingKg,
                lastUpdated: run.date,
              }
            : m
        ),
        resinStock: {
          ...prev.resinStock,
          phenolicKg: Number(Math.max(0, prev.resinStock.phenolicKg - resinUsed).toFixed(1)),
        },
        standardKraftSheets: prev.standardKraftSheets + outputSheets,
        impregnationRuns: [run, ...prev.impregnationRuns],
      }));

      return {
        ok: true,
        message: `Kraft Dryer ${run.runNo}: +${outputSheets.toLocaleString('en-IN')} Treated Kraft Sheets added to Standard Kraft Store (Roll ${run.rollBatchNo}: ${remainingKg > 0 ? `${remainingKg} KG left` : 'Finished'}).`,
        data: run,
      };
    },
    [state.rawMaterials, state.resinStock.phenolicKg]
  );

  const runImpregnationLineB = useCallback(
    (input: RunImpregnationLineBInput): ActionResult<ImpregnationRun> => {
      const roll = state.rawMaterials.find((m) => m.id === input.sourceMaterialId);
      if (!roll || roll.category !== 'design_tissue_rolls') {
        return {
          ok: false,
          error: 'Design Dryer requires a Design Paper or Tissue/Overlay Roll from Dry Paper Store.',
        };
      }
      if (input.rollWeightUsedKg <= 0 || input.outputSheets <= 0) {
        return { ok: false, error: 'Roll Weight Used (KG) and Output Sheets must be > 0.' };
      }
      if (roll.stockQty < input.rollWeightUsedKg) {
        return {
          ok: false,
          error: `Insufficient ${roll.name}: available ${roll.stockQty} KG, needed ${input.rollWeightUsedKg} KG.`,
        };
      }
      if (state.resinStock.melamineKg < input.resinUsedKg) {
        return {
          ok: false,
          error: `Insufficient Melamine Tank resin: available ${state.resinStock.melamineKg} KG, needed ${input.resinUsedKg} KG.`,
        };
      }

      const isTissue = input.paperType === 'tissue' || roll.paperSubType === 'tissue';
      const activeTissueGsm =
        roll.gsm || state.masterSettings?.defaultTissueGsm || 28;
      const chosenDesignCode = isTissue
        ? `OVL-${activeTissueGsm}`
        : (input.designCode || roll.designCode || roll.sku).trim().toUpperCase();
      const linkedDesign = state.designs.find(
        (d) => d.designCode.toUpperCase() === chosenDesignCode
      );
      const folder = isTissue
        ? 'Overlay / Tissue'
        : input.folder || roll.folder || linkedDesign?.folder || state.folders[0]?.name || 'Senzo Fab';
      const designCategory: DesignCategory =
        linkedDesign?.category || roll.designCategory || 'Plain/Pastel Color';
      const designName = isTissue
        ? `${activeTissueGsm} GSM Wear Overlay Tissue`
        : linkedDesign?.designName ||
          roll.name.replace(/Decor Roll/i, '').replace(/Roll/i, '').trim();

      const rollUsed = Number(input.rollWeightUsedKg);
      const resinUsed = Number(input.resinUsedKg);
      const wastageKg = Math.max(0, Number(input.wastageKg) || 0);
      const outputSheets = Math.round(Number(input.outputSheets));
      const remainingKg = Number(Math.max(0, roll.stockQty - rollUsed).toFixed(2));
      const resinPickupPercent =
        rollUsed + resinUsed > 0
          ? Number(((resinUsed / (rollUsed + resinUsed)) * 100).toFixed(1))
          : 0;
      const yieldSheetsPerKg = rollUsed > 0 ? Number((outputSheets / rollUsed).toFixed(2)) : 0;
      const wastagePercent = rollUsed > 0 ? Number(((wastageKg / rollUsed) * 100).toFixed(2)) : 0;

      const acBatchCode =
        input.acBatchId.trim().toUpperCase() ||
        `ACR-${chosenDesignCode.replace(/[^A-Z0-9]/g, '')}-${Date.now().toString().slice(-3)}`;

      const run: ImpregnationRun = {
        id: makeId('imp'),
        runNo: input.runNo.trim() || `DD-${Date.now().toString().slice(-5)}`,
        date: input.date || todayIso(),
        shift: input.shift,
        line: 'Design Dryer (Melamine Line)',
        sourceMaterialId: roll.id,
        sourceMaterialName: roll.name,
        rollBatchNo: roll.rollBatchNo || roll.sku,
        rollWeightUsedKg: rollUsed,
        rollRemainingKg: remainingKg,
        rollStatusAfterRun: remainingKg <= 0.01 ? 'Finished' : 'Open Roll',
        resinType: 'Melamine',
        resinUsedKg: resinUsed,
        ovenTempC: Number(input.ovenTempC),
        machineSpeedMpm: Number(input.machineSpeedMpm) || 22,
        resinPickupPercent,
        volatilePercent: Number(input.volatilePercent) || 6.1,
        wastageKg,
        wastagePercent,
        yieldSheetsPerKg,
        outputSheets,
        destination: 'AC Room Inventory',
        acBatchId: acBatchCode,
        folder,
        designCode: chosenDesignCode,
        designCategory,
        paperKind: isTissue ? 'tissue' : 'design',
        operator: input.operator.trim() || 'Design Dryer Operator',
      };

      const newAcBatch: AcRoomBatch = {
        id: makeId('ac'),
        batchId: acBatchCode,
        paperType: isTissue ? 'Tissue/Overlay' : 'Design Paper',
        folder,
        designCode: chosenDesignCode,
        designName,
        category: designCategory,
        productionDate: run.date,
        initialSheets: outputSheets,
        availableSheets: outputSheets,
        resinPickupPercent,
        rackLocation:
          input.rackLocation.trim() ||
          (isTissue ? 'AC Zone C · Overlay Rack' : 'AC Zone A · Fresh Rack'),
        sourceRunNo: run.runNo,
      };

      setState((prev) => ({
        ...prev,
        rawMaterials: prev.rawMaterials.map((m) =>
          m.id === roll.id
            ? {
                ...m,
                stockQty: remainingKg,
                lastUpdated: run.date,
              }
            : m
        ),
        resinStock: {
          ...prev.resinStock,
          melamineKg: Number(Math.max(0, prev.resinStock.melamineKg - resinUsed).toFixed(1)),
        },
        acRoomBatches: [newAcBatch, ...prev.acRoomBatches],
        impregnationRuns: [run, ...prev.impregnationRuns],
      }));

      return {
        ok: true,
        message: `Design Dryer ${run.runNo}: ${outputSheets.toLocaleString('en-IN')} sheets transferred directly to AC Room Inventory as Batch ${acBatchCode}.`,
        data: run,
      };
    },
    [state.rawMaterials, state.resinStock.melamineKg, state.designs, state.folders]
  );

  const logClimateCheck = useCallback((input: LogClimateCheckInput): ActionResult<ClimateLog> => {
    const temp = Number(input.temperatureC);
    const rh = Number(input.humidityPercent);
    const isOptimal = temp >= 18 && temp <= 22.5 && rh >= 38 && rh <= 50;

    const entry: ClimateLog = {
      id: makeId('clim'),
      date: input.date || todayIso(),
      time: input.time || new Date().toTimeString().slice(0, 5),
      shift: input.shift,
      temperatureC: temp,
      humidityPercent: rh,
      checkedBy: input.checkedBy.trim() || 'AC Supervisor',
      status: isOptimal ? 'Optimal' : 'Attention',
      remarks: input.remarks?.trim() || undefined,
    };

    setState((prev) => ({
      ...prev,
      climateLogs: [entry, ...prev.climateLogs],
    }));

    return {
      ok: true,
      message: `AC Room climate recorded (${temp}°C · ${rh}% RH — ${entry.status}).`,
      data: entry,
    };
  }, []);

  const createPressIssueSlip = useCallback(
    (input: CreatePressIssueSlipInput): ActionResult<PressIssueSlip> => {
      const designBatch = state.acRoomBatches.find(
        (b) => b.id === input.designBatchId && b.paperType === 'Design Paper'
      );
      const tissueBatch = state.acRoomBatches.find(
        (b) => b.id === input.tissueBatchId && b.paperType === 'Tissue/Overlay'
      );

      if (!designBatch) return { ok: false, error: 'Select a valid AC Room Design Paper batch.' };
      if (!tissueBatch) return { ok: false, error: 'Select a valid AC Room Tissue/Overlay batch.' };
      if (!input.pressBatchId.trim()) return { ok: false, error: 'Press Batch ID is required.' };

      const dQty = Math.round(Number(input.issuedDesignSheets));
      const tQty = Math.round(Number(input.issuedTissueSheets));
      if (dQty <= 0 || tQty <= 0) {
        return { ok: false, error: 'Issued Design and Tissue sheet counts must be > 0.' };
      }
      if (designBatch.availableSheets < dQty) {
        return {
          ok: false,
          error: `Only ${designBatch.availableSheets} sheets available in AC Batch ${designBatch.batchId}.`,
        };
      }
      if (tissueBatch.availableSheets < tQty) {
        return {
          ok: false,
          error: `Only ${tissueBatch.availableSheets} sheets available in Tissue Batch ${tissueBatch.batchId}.`,
        };
      }

      const slip: PressIssueSlip = {
        id: makeId('pis'),
        slipNo: input.slipNo.trim() || `AC-ISS-${Date.now().toString().slice(-5)}`,
        pressBatchId: input.pressBatchId.trim().toUpperCase(),
        date: input.date || todayIso(),
        shift: input.shift,
        designBatchId: designBatch.id,
        folder: designBatch.folder,
        designCode: designBatch.designCode,
        designName: designBatch.designName,
        designCategory: designBatch.category,
        issuedDesignSheets: dQty,
        remainingDesignWip: dQty,
        tissueBatchId: tissueBatch.id,
        tissueBatchCode: tissueBatch.batchId,
        issuedTissueSheets: tQty,
        remainingTissueWip: tQty,
        issuedBy: input.issuedBy.trim() || 'AC Supervisor',
        receivedBy: input.receivedBy.trim() || 'Press Collation Floor',
        status: 'Open WIP',
      };

      setState((prev) => ({
        ...prev,
        acRoomBatches: prev.acRoomBatches.map((b) => {
          if (b.id === designBatch.id) return { ...b, availableSheets: b.availableSheets - dQty };
          if (b.id === tissueBatch.id) return { ...b, availableSheets: b.availableSheets - tQty };
          return b;
        }),
        pressIssueSlips: [slip, ...prev.pressIssueSlips],
      }));

      return {
        ok: true,
        message: `Issue Slip ${slip.slipNo} moved ${dQty} Design + ${tQty} Tissue sheets from AC Room to Press WIP (${slip.pressBatchId}).`,
        data: slip,
      };
    },
    [state.acRoomBatches]
  );

  // --- MODULE 6: HYDRAULIC HOT PRESS ---
  const createPressBatch = useCallback(
    (input: CreatePressBatchInput): ActionResult<PressBatch> => {
      const slip = state.pressIssueSlips.find((s) => s.id === input.issueSlipId);
      if (!slip) {
        return { ok: false, error: 'Select an active AC Room Issue Slip from Press Floor WIP.' };
      }
      const sheets = Math.round(Number(input.sheetsProduced));
      if (sheets <= 0) return { ok: false, error: 'Total sheets pressed must be > 0.' };

      const resolvedSettings = normalizeMasterSettings(state.masterSettings);
      const kraftPerSheet =
        resolvedSettings.thicknessKraftBom[input.thickness] ??
        BOM_KRAFT_PER_SHEET[input.thickness] ??
        4.5;
      const kraftNeeded = Number((sheets * kraftPerSheet).toFixed(1));
      const designNeeded = sheets;
      const tissueNeeded = sheets;

      if (state.standardKraftSheets < kraftNeeded) {
        return {
          ok: false,
          error: `Insufficient Standard Kraft Store balance: need ${kraftNeeded} sh (${kraftPerSheet}/sh), available ${state.standardKraftSheets}.`,
        };
      }
      if (slip.remainingDesignWip < designNeeded) {
        return {
          ok: false,
          error: `Insufficient Press WIP Design sheets (${slip.pressBatchId}): need ${designNeeded}, available ${slip.remainingDesignWip}.`,
        };
      }
      if (slip.remainingTissueWip < tissueNeeded) {
        return {
          ok: false,
          error: `Insufficient Press WIP Tissue sheets (${slip.pressBatchId}): need ${tissueNeeded}, available ${slip.remainingTissueWip}.`,
        };
      }

      const batch: PressBatch = {
        id: makeId('pb'),
        pressBatchId: slip.pressBatchId,
        issueSlipId: slip.id,
        date: input.date || todayIso(),
        pressNo: input.pressNo.trim() || 'Hydraulic Press #1 (14 Daylight)',
        thickness: input.thickness,
        folder: input.folder || slip.folder,
        designCode: slip.designCode,
        designName: slip.designName,
        finish: input.finish,
        sheetsProduced: sheets,
        kraftSheetsUsed: kraftNeeded,
        designSheetsUsed: designNeeded,
        tissueSheetsUsed: tissueNeeded,
        daylightLoad: input.daylightLoad.trim() || '12 Daylights × 10 Sheets',
        temperatureC: Number(input.temperatureC),
        pressurePsi: Number(input.pressurePsi),
        cycleTimeMin: Number(input.cycleTimeMin),
        operator: input.operator.trim() || 'Press Operator',
        finishingStage: 'Pending Sanding',
      };

      setState((prev) => ({
        ...prev,
        standardKraftSheets: Number(
          Math.max(0, prev.standardKraftSheets - kraftNeeded).toFixed(1)
        ),
        pressIssueSlips: prev.pressIssueSlips.map((s) => {
          if (s.id !== slip.id) return s;
          const nextDesign = Math.max(0, s.remainingDesignWip - designNeeded);
          const nextTissue = Math.max(0, s.remainingTissueWip - tissueNeeded);
          const nextStatus: PressIssueSlip['status'] =
            nextDesign === 0 || nextTissue === 0 ? 'Consumed' : 'Partially Pressed';
          return {
            ...s,
            remainingDesignWip: nextDesign,
            remainingTissueWip: nextTissue,
            status: nextStatus,
          };
        }),
        pressBatches: [batch, ...prev.pressBatches],
        qrStickers: prev.qrStickers.map((st) =>
          st.pressBatchId && st.pressBatchId.toUpperCase() === batch.pressBatchId.toUpperCase()
            ? { ...st, status: 'Pressed' as const }
            : st
        ),
      }));

      return {
        ok: true,
        message: `Press Load ${batch.pressBatchId} logged (${sheets} sh). Auto-BOM deducted ${kraftNeeded} Kraft + ${designNeeded} Design + ${tissueNeeded} Tissue.`,
        data: batch,
      };
    },
    [state.standardKraftSheets, state.pressIssueSlips]
  );

  // --- MODULE 7: BACK SANDING, TRIMMING & 5-GRADE SORTING / QC ---
  const advanceFinishingStage = useCallback((pressBatchDocId: string): ActionResult => {
    setState((prev) => ({
      ...prev,
      pressBatches: prev.pressBatches.map((b) =>
        b.id === pressBatchDocId && b.finishingStage === 'Pending Sanding'
          ? { ...b, finishingStage: 'Sanding & Trimming' }
          : b
      ),
    }));
    return { ok: true, message: 'Load moved to Back Sanding & 8×4 Edge Trimming.' };
  }, []);

  const submitSortingQc = useCallback(
    (input: SubmitSortingQcInput): ActionResult<QcSortingRecord> => {
      const batch = state.pressBatches.find((b) => b.id === input.pressBatchDocId);
      if (!batch) return { ok: false, error: 'Press load not found.' };
      if (batch.finishingStage === 'Sorted & QC Completed') {
        return { ok: false, error: 'This press load has already been sorted and reconciled.' };
      }

      const grades: GradeCounts = {
        'A Grade': Math.max(0, Math.round(Number(input.grades['A Grade']) || 0)),
        'B Super': Math.max(0, Math.round(Number(input.grades['B Super']) || 0)),
        'B Grade': Math.max(0, Math.round(Number(input.grades['B Grade']) || 0)),
        'C Grade': Math.max(0, Math.round(Number(input.grades['C Grade']) || 0)),
        Bubble: Math.max(0, Math.round(Number(input.grades.Bubble) || 0)),
      };

      const totalSorted =
        grades['A Grade'] +
        grades['B Super'] +
        grades['B Grade'] +
        grades['C Grade'] +
        grades.Bubble;

      if (totalSorted !== batch.sheetsProduced) {
        return {
          ok: false,
          error: `Strict Reconciliation Error: Sum of all 5 grades (${totalSorted}) must exactly equal Total Sheets in Press Load (${batch.sheetsProduced}).`,
        };
      }

      const aGradeYieldPercent = Number(
        ((grades['A Grade'] / batch.sheetsProduced) * 100).toFixed(1)
      );
      const bubblePercent = Number(((grades.Bubble / batch.sheetsProduced) * 100).toFixed(1));

      const linkedDesign = state.designs.find(
        (d) => d.designCode.toUpperCase() === batch.designCode.toUpperCase()
      );
      const inferredCategory: DesignCategory = linkedDesign?.category || 'Fabric';

      const qcRecord: QcSortingRecord = {
        id: makeId('qc'),
        qcNo: `QC-${Date.now().toString().slice(-5)}`,
        pressBatchDocId: batch.id,
        pressBatchId: batch.pressBatchId,
        date: input.date || todayIso(),
        folder: batch.folder,
        thickness: batch.thickness,
        designCode: batch.designCode,
        designName: batch.designName,
        finish: batch.finish,
        totalLoadSheets: batch.sheetsProduced,
        grades,
        aGradeYieldPercent,
        bubblePercent,
        micrometerThicknessMm: Number(input.micrometerThicknessMm),
        flexibilityTest: input.flexibilityTest,
        inspector: input.inspector.trim() || 'QC Supervisor',
        defectNotes: input.defectNotes?.trim() || undefined,
      };

      const gradeRateMultiplier: Record<SheetGrade, number> = {
        'A Grade': 1.0,
        'B Super': 0.82,
        'B Grade': 0.68,
        'C Grade': 0.52,
        Bubble: 0.25,
      };

      setState((prev) => {
        const nextBatches = prev.pressBatches.map((b) =>
          b.id === batch.id ? { ...b, finishingStage: 'Sorted & QC Completed' as const } : b
        );

        const nextWarehouse = [...prev.warehouseStock];
        for (const grade of SHEET_GRADES) {
          const qty = grades[grade];
          if (qty <= 0) continue;

          const idx = nextWarehouse.findIndex(
            (w) =>
              w.folder === batch.folder &&
              w.thickness === batch.thickness &&
              w.finish === batch.finish &&
              w.designCode.toUpperCase() === batch.designCode.toUpperCase() &&
              w.grade === grade
          );

          if (idx >= 0) {
            nextWarehouse[idx] = {
              ...nextWarehouse[idx],
              godownLooseSheets: nextWarehouse[idx].godownLooseSheets + qty,
              lastUpdated: qcRecord.date,
            };
          } else {
            const newWh: WarehouseStockItem = {
              id: makeId('wh'),
              folder: batch.folder,
              thickness: batch.thickness,
              finish: batch.finish,
              designCode: batch.designCode,
              designName: batch.designName,
              category: inferredCategory,
              grade,
              godownLooseSheets: qty,
              orderReadySheets: 0,
              reorderLevel: grade === 'A Grade' ? 100 : 0,
              standardRate: Math.round(
                (Number(input.standardRate) || 620) * gradeRateMultiplier[grade]
              ),
              rackLocation:
                grade === 'Bubble'
                  ? 'Scrap / Rejection Bay'
                  : input.rackLocation.trim() || 'Godown Bay A-02',
              lastUpdated: qcRecord.date,
            };
            nextWarehouse.unshift(newWh);
          }
        }

        return {
          ...prev,
          pressBatches: nextBatches,
          qcSortings: [qcRecord, ...prev.qcSortings],
          warehouseStock: nextWarehouse,
          qrStickers: prev.qrStickers.map((st) =>
            st.pressBatchId && st.pressBatchId.toUpperCase() === batch.pressBatchId.toUpperCase()
              ? { ...st, status: 'QC Sorted' as const }
              : st
          ),
        };
      });

      return {
        ok: true,
        message: `Load ${batch.pressBatchId} reconciled (${aGradeYieldPercent}% A-Grade, ${bubblePercent}% Bubble). Sorted sheets credited to Godown Loose Stock.`,
        data: qcRecord,
      };
    },
    [state.pressBatches, state.designs]
  );

  // --- MODULE 8A: LIVE GODOWN READY STOCK (OPENING / DIRECT STOCK ENTRY & BULK UPLOAD) ---
  const addWarehouseReadyStock = useCallback(
    (input: AddWarehouseReadyStockInput): ActionResult<WarehouseStockItem> => {
      const code = input.designCode.trim().toUpperCase();
      if (!code) {
        return {
          ok: false,
          error: 'कृपया डिज़ाइन कोड दर्ज करें। (Design Code is required.)',
        };
      }
      const folderName = input.folder.trim() || 'Senzo Fab';
      const name = input.designName.trim() || code;
      const loose = Math.max(0, Math.round(Number(input.godownLooseSheets) || 0));
      const ready = Math.max(0, Math.round(Number(input.orderReadySheets) || 0));
      const reorder = Math.max(0, Math.round(Number(input.reorderLevel) || 0));
      const rack = input.rackLocation.trim() || 'Godown Bay A-01';

      if (input.mode === 'add' && loose + ready <= 0) {
        return {
          ok: false,
          error: 'कम से कम 1 शीट (खुला या बंडल पैक) दर्ज करें। (Enter at least 1 sheet to add.)',
        };
      }

      const today = todayIso();
      const nowTime = new Date().toTimeString().slice(0, 5);
      let savedItem: WarehouseStockItem | undefined;

      setState((prev) => {
        // 1. Ensure folder exists
        const nextFolders = prev.folders.some(
          (f) => f.name.toLowerCase() === folderName.toLowerCase()
        )
          ? prev.folders
          : [
              ...prev.folders,
              {
                id: makeId('fld'),
                name: folderName,
                description: `${folderName} decorative laminate catalog`,
                createdAt: today,
              },
            ];

        // 2. Ensure design exists in Design Master
        const existingDesign = prev.designs.find(
          (d) => d.designCode.toUpperCase() === code
        );
        const nextDesigns = existingDesign
          ? prev.designs.map((d) => {
              if (d.id !== existingDesign.id) return d;
              return {
                ...d,
                allowedThicknesses: d.allowedThicknesses.includes(input.thickness)
                  ? d.allowedThicknesses
                  : [...d.allowedThicknesses, input.thickness],
                availableFinishes: d.availableFinishes.includes(input.finish)
                  ? d.availableFinishes
                  : [...d.availableFinishes, input.finish],
              };
            })
          : [
              {
                id: makeId('des'),
                designCode: code,
                designName: name,
                folder: folderName,
                category: input.category,
                allowedThicknesses: [input.thickness],
                availableFinishes: [input.finish],
                tissueRequired: input.category !== 'Liner',
                status: 'Active' as const,
                standardRate: 0,
                createdAt: today,
              },
              ...prev.designs,
            ];

        // 3. Upsert into Warehouse Finished Goods Stock
        const nextWarehouse = [...prev.warehouseStock];
        const existingIdx = nextWarehouse.findIndex(
          (w) =>
            w.designCode.toUpperCase() === code &&
            w.thickness === input.thickness &&
            w.finish === input.finish &&
            w.grade === input.grade
        );

        if (existingIdx >= 0) {
          const cur = nextWarehouse[existingIdx];
          savedItem = {
            ...cur,
            folder: folderName,
            designName: name,
            category: input.category,
            godownLooseSheets: input.mode === 'add' ? cur.godownLooseSheets + loose : loose,
            orderReadySheets: input.mode === 'add' ? cur.orderReadySheets + ready : ready,
            reorderLevel: reorder > 0 ? reorder : cur.reorderLevel,
            rackLocation: rack,
            lastUpdated: today,
          };
          nextWarehouse[existingIdx] = savedItem;
        } else {
          savedItem = {
            id: makeId('wh'),
            folder: folderName,
            thickness: input.thickness,
            finish: input.finish,
            designCode: code,
            designName: name,
            category: input.category,
            grade: input.grade,
            godownLooseSheets: loose,
            orderReadySheets: ready,
            reorderLevel: reorder || (input.grade === 'A Grade' ? 100 : 0),
            standardRate: 0,
            rackLocation: rack,
            lastUpdated: today,
          };
          nextWarehouse.unshift(savedItem);
        }

        // 4. Mirror into 4-Godown Stock Godown register & movement log
        const totalEntryQty = loose + ready;
        const batchRef = `OPENING-${code}-${input.grade.replace(/\s+/g, '').toUpperCase()}`;
        const nextGodownStocks = [...prev.godownStocks];
        const gdIdx = nextGodownStocks.findIndex(
          (g) =>
            g.godown === 'stock_godown' &&
            g.designNo.toUpperCase() === code &&
            g.thickness === input.thickness &&
            g.batchNo.toUpperCase() === batchRef
        );
        if (gdIdx >= 0) {
          const curG = nextGodownStocks[gdIdx];
          nextGodownStocks[gdIdx] = {
            ...curG,
            availableQty: input.mode === 'add' ? curG.availableQty + loose : loose,
            reservedQty: input.mode === 'add' ? curG.reservedQty + ready : ready,
            location: rack,
            lastUpdated: today,
          };
        } else {
          nextGodownStocks.unshift({
            id: makeId('gd'),
            godown: 'stock_godown',
            category: `Finished Laminate (${input.grade})`,
            designNo: code,
            thickness: input.thickness,
            batchNo: batchRef,
            location: rack,
            availableQty: loose,
            reservedQty: ready,
            damagedQty: 0,
            unit: 'Sheets',
            reorderLevel: reorder || 100,
            lastUpdated: today,
          });
        }

        const movementEntry: GodownMovementLog = {
          id: makeId('gmv'),
          date: today,
          time: nowTime,
          movementType: input.mode === 'add' ? 'Stock In' : 'Stock Adjustment',
          godown: 'stock_godown',
          designNo: code,
          batchNo: batchRef,
          qty: totalEntryQty,
          unit: 'Sheets',
          actor: input.actor || 'Stock Manager',
          remarks:
            input.remarks?.trim() ||
            `${folderName} · ${input.thickness} ${input.finish} (${input.grade}) — ${
              input.mode === 'add' ? 'Added' : 'Set'
            } Loose: ${loose}, Ready: ${ready}`,
        };

        const auditEntry: AuditLogEntry = {
          id: makeId('aud'),
          timestamp: new Date().toISOString(),
          actorName: input.actor || 'Stock Manager',
          actorRole: currentUser?.roleTitle || 'Stock Manager',
          moduleKey: 'warehouse',
          action: input.mode === 'add' ? 'GODOWN_STOCK_ADDED' : 'GODOWN_STOCK_ADJUSTED',
          entityRef: `${code} (${input.thickness} ${input.finish} ${input.grade})`,
          details: `Loose: ${loose} sh, Order Ready: ${ready} sh · Rack: ${rack}`,
        };

        return {
          ...prev,
          folders: nextFolders,
          designs: nextDesigns,
          warehouseStock: nextWarehouse,
          godownStocks: nextGodownStocks,
          godownMovements: [movementEntry, ...prev.godownMovements],
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      });

      return {
        ok: true,
        message:
          input.mode === 'add'
            ? `${code} (${input.thickness} · ${input.finish} · ${input.grade}) का ${loose + ready} शीट रेडी स्टॉक गोदाम में जुड़ गया।`
            : `${code} (${input.thickness} · ${input.finish} · ${input.grade}) का लाइव गोदाम स्टॉक अपडेट हो गया (${loose + ready} शीट)।`,
        data: savedItem,
      };
    },
    [currentUser?.roleTitle]
  );

  const bulkImportWarehouseReadyStock = useCallback(
    (
      rows: Omit<AddWarehouseReadyStockInput, 'actor' | 'mode'>[],
      actor: string
    ): ActionResult<{ imported: number }> => {
      const validRows = rows.filter(
        (r) =>
          r.designCode.trim().length > 0 &&
          (Math.max(0, Math.round(Number(r.godownLooseSheets) || 0)) +
            Math.max(0, Math.round(Number(r.orderReadySheets) || 0)) >
            0)
      );
      if (validRows.length === 0) {
        return {
          ok: false,
          error: 'CSV फ़ाइल में कोई मान्य स्टॉक रो नहीं मिली। (No valid stock rows found in CSV.)',
        };
      }

      const today = todayIso();
      const nowTime = new Date().toTimeString().slice(0, 5);

      setState((prev) => {
        const nextFolders = [...prev.folders];
        const nextDesigns = [...prev.designs];
        const nextWarehouse = [...prev.warehouseStock];
        const nextGodownStocks = [...prev.godownStocks];
        const newMovements: GodownMovementLog[] = [];

        for (const r of validRows) {
          const code = r.designCode.trim().toUpperCase();
          const folderName = r.folder.trim() || 'Senzo Fab';
          const name = r.designName.trim() || code;
          const loose = Math.max(0, Math.round(Number(r.godownLooseSheets) || 0));
          const ready = Math.max(0, Math.round(Number(r.orderReadySheets) || 0));
          const reorder = Math.max(0, Math.round(Number(r.reorderLevel) || 0));
          const rack = r.rackLocation.trim() || 'Godown Bay A-01';

          if (!nextFolders.some((f) => f.name.toLowerCase() === folderName.toLowerCase())) {
            nextFolders.push({
              id: makeId('fld'),
              name: folderName,
              description: `${folderName} decorative laminate catalog`,
              createdAt: today,
            });
          }

          if (!nextDesigns.some((d) => d.designCode.toUpperCase() === code)) {
            nextDesigns.unshift({
              id: makeId('des'),
              designCode: code,
              designName: name,
              folder: folderName,
              category: r.category,
              allowedThicknesses: [r.thickness],
              availableFinishes: [r.finish],
              tissueRequired: r.category !== 'Liner',
              status: 'Active',
              standardRate: 0,
              createdAt: today,
            });
          }

          const idx = nextWarehouse.findIndex(
            (w) =>
              w.designCode.toUpperCase() === code &&
              w.thickness === r.thickness &&
              w.finish === r.finish &&
              w.grade === r.grade
          );
          if (idx >= 0) {
            nextWarehouse[idx] = {
              ...nextWarehouse[idx],
              godownLooseSheets: nextWarehouse[idx].godownLooseSheets + loose,
              orderReadySheets: nextWarehouse[idx].orderReadySheets + ready,
              rackLocation: rack,
              lastUpdated: today,
            };
          } else {
            nextWarehouse.unshift({
              id: makeId('wh'),
              folder: folderName,
              thickness: r.thickness,
              finish: r.finish,
              designCode: code,
              designName: name,
              category: r.category,
              grade: r.grade,
              godownLooseSheets: loose,
              orderReadySheets: ready,
              reorderLevel: reorder || (r.grade === 'A Grade' ? 100 : 0),
              standardRate: 0,
              rackLocation: rack,
              lastUpdated: today,
            });
          }

          const batchRef = `OPENING-${code}-${r.grade.replace(/\s+/g, '').toUpperCase()}`;
          const gdIdx = nextGodownStocks.findIndex(
            (g) =>
              g.godown === 'stock_godown' &&
              g.designNo.toUpperCase() === code &&
              g.thickness === r.thickness &&
              g.batchNo.toUpperCase() === batchRef
          );
          if (gdIdx >= 0) {
            nextGodownStocks[gdIdx] = {
              ...nextGodownStocks[gdIdx],
              availableQty: nextGodownStocks[gdIdx].availableQty + loose,
              reservedQty: nextGodownStocks[gdIdx].reservedQty + ready,
              location: rack,
              lastUpdated: today,
            };
          } else {
            nextGodownStocks.unshift({
              id: makeId('gd'),
              godown: 'stock_godown',
              category: `Finished Laminate (${r.grade})`,
              designNo: code,
              thickness: r.thickness,
              batchNo: batchRef,
              location: rack,
              availableQty: loose,
              reservedQty: ready,
              damagedQty: 0,
              unit: 'Sheets',
              reorderLevel: reorder || 100,
              lastUpdated: today,
            });
          }

          newMovements.push({
            id: makeId('gmv'),
            date: today,
            time: nowTime,
            movementType: 'Stock In',
            godown: 'stock_godown',
            designNo: code,
            batchNo: batchRef,
            qty: loose + ready,
            unit: 'Sheets',
            actor: actor || 'Stock Manager',
            remarks: `Bulk Opening Stock (${folderName} · ${r.thickness} ${r.finish} ${r.grade}) — Loose: ${loose}, Ready: ${ready}`,
          });
        }

        const auditEntry: AuditLogEntry = {
          id: makeId('aud'),
          timestamp: new Date().toISOString(),
          actorName: actor || 'Stock Manager',
          actorRole: currentUser?.roleTitle || 'Stock Manager',
          moduleKey: 'warehouse',
          action: 'GODOWN_BULK_IMPORT',
          entityRef: `${validRows.length} SKUs`,
          details: `Imported ${validRows.length} ready godown stock rows via CSV`,
        };

        return {
          ...prev,
          folders: nextFolders,
          designs: nextDesigns,
          warehouseStock: nextWarehouse,
          godownStocks: nextGodownStocks,
          godownMovements: [...newMovements, ...prev.godownMovements],
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      });

      return {
        ok: true,
        message: `${validRows.length} रेडी स्टॉक एंट्री सफलतापूर्वक लाइव गोदाम में जुड़ गईं।`,
        data: { imported: validRows.length },
      };
    },
    [currentUser?.roleTitle]
  );

  // --- MODULE 8: 3-STAGE ORDER-TO-DISPATCH WORKFLOW ---
  const createWholesaleOrder = useCallback(
    (input: CreateWholesaleOrderInput): ActionResult<WholesaleOrder> => {
      if (!input.partyName.trim()) return { ok: false, error: 'Party Name is required.' };
      if (!input.referenceName.trim()) return { ok: false, error: 'Reference Name is required.' };
      const validItems = input.items.filter(
        (i) => i.designCode.trim() && Number(i.quantity) > 0 && Number(i.rate) >= 0
      );
      if (validItems.length === 0) {
        return { ok: false, error: 'Add at least one valid line item with quantity > 0.' };
      }

      const items: OrderLineItem[] = validItems.map((i) => {
        const qty = Math.round(Number(i.quantity));
        const rate = Number(i.rate);
        return {
          id: makeId('ol'),
          thickness: i.thickness,
          designCode: i.designCode.trim().toUpperCase(),
          designName: i.designName.trim() || i.designCode.trim().toUpperCase(),
          finish: i.finish,
          grade: i.grade,
          quantity: qty,
          rate,
          amount: qty * rate,
        };
      });

      const subtotal = items.reduce((sum, i) => sum + i.amount, 0);
      const gstPercent = Math.max(0, Number(input.gstPercent) || 0);
      const gstAmount = Number(((subtotal * gstPercent) / 100).toFixed(2));
      const transportCharge = Math.max(0, Number(input.transportCharge) || 0);
      const grandTotal = Number((subtotal + gstAmount + transportCharge).toFixed(2));

      const order: WholesaleOrder = {
        id: makeId('ord'),
        orderNo: `ST-ORD-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(
          state.orders.length + 105
        )}`,
        partyName: input.partyName.trim(),
        referenceName: input.referenceName.trim(),
        date: input.date || todayIso(),
        items,
        folder: input.folder,
        wrappingType: input.wrappingType,
        gstPercent,
        transportName: input.transportName.trim() || 'To Pay',
        transportCharge,
        subtotal,
        gstAmount,
        grandTotal,
        status: 'Pending Picking',
        notes: input.notes?.trim() || undefined,
      };

      setState((prev) => ({
        ...prev,
        orders: [order, ...prev.orders],
      }));

      return {
        ok: true,
        message: `Order ${order.orderNo} created (Status: Pending Picking).`,
        data: order,
      };
    },
    [state.orders.length]
  );

  // Step 2: Pick from Godown Loose -> Move into Order Ready Stock (Waiting for Vehicle)
  const pickAndWrapOrder = useCallback(
    (input: PickWrapOrderInput): ActionResult<WholesaleOrder> => {
      const order = state.orders.find((o) => o.id === input.orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status !== 'Pending Picking') {
        return { ok: false, error: 'Only Pending Picking orders can be picked & wrapped.' };
      }
      if (!input.bundlesCount || input.bundlesCount <= 0) {
        return { ok: false, error: 'Enter wrapped bundle count (> 0).' };
      }

      const workingWh = state.warehouseStock.map((w) => ({ ...w }));
      for (const item of order.items) {
        let idx = workingWh.findIndex(
          (w) =>
            w.folder === order.folder &&
            w.thickness === item.thickness &&
            w.designCode.toUpperCase() === item.designCode.toUpperCase() &&
            w.finish === item.finish &&
            w.grade === item.grade
        );
        if (idx === -1) {
          idx = workingWh.findIndex(
            (w) =>
              w.thickness === item.thickness &&
              w.designCode.toUpperCase() === item.designCode.toUpperCase() &&
              w.finish === item.finish &&
              w.grade === item.grade
          );
        }
        if (idx === -1) {
          return {
            ok: false,
            error: `Godown SKU not found: ${item.designCode} (${item.thickness} · ${item.finish} · ${item.grade}).`,
          };
        }
        if (workingWh[idx].godownLooseSheets < item.quantity) {
          return {
            ok: false,
            error: `Insufficient Godown Loose Stock for ${item.designCode} (${item.grade}): available ${workingWh[idx].godownLooseSheets}, needed ${item.quantity}.`,
          };
        }
        workingWh[idx].godownLooseSheets -= item.quantity;
        workingWh[idx].orderReadySheets += item.quantity;
        workingWh[idx].lastUpdated = input.wrappingDate || todayIso();
      }

      const updatedOrder: WholesaleOrder = {
        ...order,
        status: 'Order Ready',
        bundlesCount: Math.round(Number(input.bundlesCount)),
        wrappingDate: input.wrappingDate || todayIso(),
        wrappedBy: input.wrappedBy.trim() || 'Loading Supervisor',
      };

      setState((prev) => ({
        ...prev,
        warehouseStock: workingWh,
        orders: prev.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      }));

      return {
        ok: true,
        message: `Order ${order.orderNo} wrapped (${updatedOrder.bundlesCount} bundles). Sheets moved from Godown Loose → Order Ready Stock.`,
        data: updatedOrder,
      };
    },
    [state.orders, state.warehouseStock]
  );

  // Step 3: Truck Arrival & Final Dispatch (Deduct from Order Ready Stock permanently)
  const finalDispatchOrder = useCallback(
    (input: FinalDispatchOrderInput): ActionResult<WholesaleOrder> => {
      const order = state.orders.find((o) => o.id === input.orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status !== 'Order Ready') {
        return {
          ok: false,
          error: 'Order must be Picked & Wrapped (Order Ready) before Final Dispatch.',
        };
      }
      if (!input.vehicleNo.trim() || !input.transportName.trim() || !input.driverMobile.trim()) {
        return {
          ok: false,
          error: 'Vehicle Number, Transporter Name, and Driver Mobile are required for Gate Out.',
        };
      }

      const workingWh = state.warehouseStock.map((w) => ({ ...w }));
      for (const item of order.items) {
        let idx = workingWh.findIndex(
          (w) =>
            w.folder === order.folder &&
            w.thickness === item.thickness &&
            w.designCode.toUpperCase() === item.designCode.toUpperCase() &&
            w.finish === item.finish &&
            w.grade === item.grade
        );
        if (idx === -1) {
          idx = workingWh.findIndex(
            (w) =>
              w.thickness === item.thickness &&
              w.designCode.toUpperCase() === item.designCode.toUpperCase() &&
              w.finish === item.finish &&
              w.grade === item.grade
          );
        }
        if (idx === -1 || workingWh[idx].orderReadySheets < item.quantity) {
          return {
            ok: false,
            error: `Order Ready Stock mismatch for ${item.designCode} (${item.grade}). Cannot complete Gate Out.`,
          };
        }
        workingWh[idx].orderReadySheets -= item.quantity;
        workingWh[idx].lastUpdated = input.dispatchedDate || todayIso();
      }

      const challanNo = `GP-${order.orderNo.replace('ST-ORD-', '')}`;
      const dispatchedOrder: WholesaleOrder = {
        ...order,
        status: 'Dispatched',
        challanNo,
        dispatchedDate: input.dispatchedDate || todayIso(),
        vehicleNo: input.vehicleNo.trim().toUpperCase(),
        transportName: input.transportName.trim(),
        driverMobile: input.driverMobile.trim(),
        dispatchedBy: input.dispatchedBy.trim() || 'Dispatch Supervisor',
      };

      setState((prev) => ({
        ...prev,
        warehouseStock: workingWh,
        orders: prev.orders.map((o) => (o.id === order.id ? dispatchedOrder : o)),
      }));

      return {
        ok: true,
        message: `Gate Pass ${challanNo} issued for ${dispatchedOrder.vehicleNo}. Order Ready Stock permanently deducted.`,
        data: dispatchedOrder,
      };
    },
    [state.orders, state.warehouseStock]
  );

  // --- MODULE 6B: CONFIDENTIAL / BLIND PRESS QR STICKERS ---
  const generateBlindQrStickers = useCallback(
    (input: GenerateBlindQrStickersInput): ActionResult<PressQrSticker[]> => {
      if (!input.productionDate) {
        return { ok: false, error: 'Production Date is required for internal mapping.' };
      }
      if (!input.loadNo.trim()) {
        return { ok: false, error: 'Press Load Number is required for internal mapping.' };
      }
      if (!input.designCode.trim()) {
        return { ok: false, error: 'Select a valid Design from Design Master.' };
      }
      const startDl = Math.max(1, Math.min(20, Math.round(Number(input.daylightFrom) || 1)));
      const endDl = Math.max(startDl, Math.min(20, Math.round(Number(input.daylightTo) || startDl)));
      const count = endDl - startDl + 1;
      if (count > 20) {
        return { ok: false, error: 'Maximum 20 daylights per load sticker batch.' };
      }

      const existingTokens = new Set(state.qrStickers.map((s) => s.token.toUpperCase()));
      const created: PressQrSticker[] = [];
      const createdDate = todayIso();

      for (let dl = startDl; dl <= endDl; dl++) {
        const token = generateOpaqueToken(existingTokens);
        created.push({
          id: makeId('qr'),
          token,
          productionDate: input.productionDate,
          shift: input.shift,
          pressNo: input.pressNo.trim() || 'Hydraulic Press #1 (14 Daylight)',
          loadNo: input.loadNo.trim().toUpperCase(),
          pressBatchId: input.pressBatchId?.trim().toUpperCase() || undefined,
          daylightNo: dl,
          daylightIndexCode: `P-${String(dl).padStart(2, '0')}`,
          folder: input.folder,
          designCode: input.designCode.trim().toUpperCase(),
          designName: input.designName.trim() || input.designCode.trim().toUpperCase(),
          thickness: input.thickness,
          finish: input.finish,
          dryerRunNo: input.dryerRunNo?.trim() || undefined,
          acBatchId: input.acBatchId?.trim() || undefined,
          resinBatchNo: input.resinBatchNo?.trim() || undefined,
          generatedBy: input.generatedBy.trim() || 'Press Supervisor',
          generatedAt: createdDate,
          isAdvancePrePrint: input.isAdvancePrePrint,
          status: input.isAdvancePrePrint ? 'Pre-Printed' : 'Pressed',
        });
      }

      setState((prev) => ({
        ...prev,
        qrStickers: [...created, ...prev.qrStickers],
      }));

      return {
        ok: true,
        message: `Generated ${created.length} Confidential Blind QR Stickers (DL-${String(
          startDl
        ).padStart(2, '0')} to DL-${String(endDl).padStart(
          2,
          '0'
        )}). Date & Load hidden inside opaque tokens.`,
        data: created,
      };
    },
    [state.qrStickers]
  );

  // --- ENTERPRISE MODULE ACTIONS ---

  const appendAuditLog = useCallback(
    (moduleKey: AuditLogEntry['moduleKey'], action: string, entityRef: string, details: string) => {
      const entry: AuditLogEntry = {
        id: makeId('aud'),
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
        actorName: currentUser?.fullName || 'System Admin',
        actorRole: currentUser?.roleTitle || 'Super Admin',
        moduleKey,
        action,
        entityRef,
        details,
      };
      setState((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs].slice(0, 300) }));
      void appendImmutableAuditLogCloud(entry);
    },
    [currentUser]
  );

  // Purchase Management
  const createPurchaseOrder = useCallback(
    (input: {
      supplierId: string;
      purchaseCategory: PurchaseOrderCategory;
      materialName: string;
      qty: number;
      unit: string;
      rate: number;
      gstPercent: number;
      expectedDelivery: string;
      paymentMode: 'CASH' | 'BILLING';
      remarks?: string;
    }): ActionResult<EnterprisePurchaseOrder> => {
      const supplier = state.parties.find((p) => p.id === input.supplierId);
      if (!supplier) return { ok: false, error: 'Select a valid supplier.' };
      if (!input.materialName.trim() || input.qty <= 0 || input.rate < 0) {
        return { ok: false, error: 'Material name and quantity (> 0) must be valid.' };
      }
      const subtotal = Number((input.qty * input.rate).toFixed(2));
      const gstAmount = Number(((subtotal * (input.gstPercent || 0)) / 100).toFixed(2));
      const totalAmount = Number((subtotal + gstAmount).toFixed(2));
      const po: EnterprisePurchaseOrder = {
        id: makeId('po'),
        poNo: `PO-ST-${Date.now().toString().slice(-6)}`,
        date: todayIso(),
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseCategory: input.purchaseCategory,
        materialName: input.materialName.trim(),
        qty: Number(input.qty),
        unit: input.unit || 'KG',
        rate: Number(input.rate) || 0,
        gstPercent: Number(input.gstPercent) || 0,
        gstAmount,
        totalAmount,
        expectedDelivery: input.expectedDelivery || todayIso(),
        status: 'Pending Approval',
        paymentMode: input.paymentMode,
        paidAmount: 0,
        remarks: input.remarks?.trim(),
      };
      setState((prev) => ({ ...prev, purchaseOrders: [po, ...prev.purchaseOrders] }));
      appendAuditLog('purchase_mgmt', 'PO_CREATED', po.poNo, `${po.purchaseCategory}: ${po.materialName} (${po.qty} ${po.unit})`);
      return { ok: true, message: `Purchase Order ${po.poNo} created (Pending Approval).`, data: po };
    },
    [state.parties, appendAuditLog]
  );

  const approvePurchaseOrder = useCallback(
    (poId: string, approver: string): ActionResult => {
      const target = state.purchaseOrders.find((p) => p.id === poId);
      if (!target) return { ok: false, error: 'PO not found.' };
      setState((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId ? { ...p, status: 'Approved', approvedBy: approver, approvedAt: todayIso() } : p
        ),
      }));
      appendAuditLog('purchase_mgmt', 'PO_APPROVED', target.poNo, `Approved by ${approver} (${target.materialName}, ${target.qty} ${target.unit})`);
      return { ok: true, message: `PO ${target.poNo} approved by ${approver}.` };
    },
    [state.purchaseOrders, appendAuditLog]
  );

  const receivePurchaseOrder = useCallback(
    (poId: string, receiver: string): ActionResult => {
      const po = state.purchaseOrders.find((p) => p.id === poId);
      if (!po) return { ok: false, error: 'PO not found.' };
      if (po.status !== 'Approved') return { ok: false, error: 'PO must be Approved before receiving stock.' };
      const targetGodown: GodownCode =
        po.purchaseCategory === 'Design Roll Purchase' || po.purchaseCategory === 'Raw Material Purchase'
          ? 'roll_godown'
          : 'raw_material_godown';
      const mov: GodownMovementLog = {
        id: makeId('gm'),
        date: todayIso(),
        time: new Date().toTimeString().slice(0, 5),
        godown: targetGodown,
        movementType: 'Stock In',
        batchNo: po.poNo,
        designNo: po.materialName.slice(0, 24),
        qty: po.qty,
        unit: po.unit,
        actor: receiver,
        remarks: `Received PO ${po.poNo} from ${po.supplierName}`,
      };
      const ledgerTxn: PartyLedgerTxn = {
        id: makeId('plg'),
        date: todayIso(),
        partyId: po.supplierId,
        partyName: po.supplierName,
        partyType: 'Supplier',
        bookType: po.paymentMode,
        txnType: 'Purchase',
        voucherNo: po.poNo,
        amount: po.totalAmount,
        gstAmount: po.gstAmount,
        paymentMode: po.paymentMode === 'CASH' ? 'Cash' : 'Credit',
        remarks: `${po.purchaseCategory} — ${po.materialName}`,
        tallyApproved: false,
        tallySynced: false,
      };
      setState((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) => (p.id === poId ? { ...p, status: 'Received' } : p)),
        godownStocks: [
          {
            id: makeId('gd'),
            godown: targetGodown,
            category: po.purchaseCategory,
            designNo: po.materialName.slice(0, 30),
            thickness: po.unit,
            batchNo: po.poNo,
            location: targetGodown === 'roll_godown' ? 'Roll Godown · Inward Bay' : 'RM Godown · Store Bay',
            availableQty: po.qty,
            reservedQty: 0,
            damagedQty: 0,
            reorderLevel: Math.round(po.qty * 0.2),
            unit: po.unit,
            lastUpdated: todayIso(),
          },
          ...prev.godownStocks,
        ],
        godownMovements: [mov, ...prev.godownMovements],
        partyLedger: [ledgerTxn, ...prev.partyLedger],
        parties: prev.parties.map((pt) =>
          pt.id === po.supplierId
            ? {
                ...pt,
                cashBalance: po.paymentMode === 'CASH' ? pt.cashBalance + po.totalAmount : pt.cashBalance,
                billingBalance: po.paymentMode === 'BILLING' ? pt.billingBalance + po.totalAmount : pt.billingBalance,
              }
            : pt
        ),
      }));
      appendAuditLog('purchase_mgmt', 'PO_RECEIVED', po.poNo, `Inward ${po.qty} ${po.unit} to ${targetGodown}`);
      return { ok: true, message: `PO ${po.poNo} received & posted to Godown Stock.` };
    },
    [state.purchaseOrders, appendAuditLog]
  );

  // 4-Godown Inventory Movement
  const recordGodownMovement = useCallback(
    (input: {
      godown: GodownCode;
      targetGodown?: GodownCode;
      movementType: GodownMovementLog['movementType'];
      category: string;
      designNo: string;
      thickness: string;
      batchNo: string;
      location: string;
      qty: number;
      unit: string;
      actor: string;
      remarks: string;
    }): ActionResult => {
      const qty = Number(input.qty);
      if (!input.batchNo.trim() || !input.designNo.trim() || qty <= 0) {
        return { ok: false, error: 'Batch No, Design/Item Code, and Quantity > 0 are required.' };
      }
      const mov: GodownMovementLog = {
        id: makeId('gm'),
        date: todayIso(),
        time: new Date().toTimeString().slice(0, 5),
        godown: input.godown,
        targetGodown: input.movementType === 'Stock Transfer' ? input.targetGodown : undefined,
        movementType: input.movementType,
        batchNo: input.batchNo.trim().toUpperCase(),
        designNo: input.designNo.trim().toUpperCase(),
        qty,
        unit: input.unit || 'Sheets',
        actor: input.actor || 'Stock Manager',
        remarks: input.remarks.trim() || input.movementType,
      };
      setState((prev) => {
        const nextStocks = [...prev.godownStocks];
        const idx = nextStocks.findIndex(
          (s) => s.godown === input.godown && s.batchNo.toUpperCase() === mov.batchNo
        );
        if (idx >= 0) {
          const cur = { ...nextStocks[idx] };
          if (input.movementType === 'Stock In' || input.movementType === 'Stock Adjustment') {
            cur.availableQty = Number((cur.availableQty + qty).toFixed(2));
          } else if (input.movementType === 'Stock Out' || input.movementType === 'Stock Transfer') {
            cur.availableQty = Number(Math.max(0, cur.availableQty - qty).toFixed(2));
          } else if (input.movementType === 'Damaged') {
            cur.availableQty = Number(Math.max(0, cur.availableQty - qty).toFixed(2));
            cur.damagedQty = Number((cur.damagedQty + qty).toFixed(2));
          } else if (input.movementType === 'Reserved') {
            cur.availableQty = Number(Math.max(0, cur.availableQty - qty).toFixed(2));
            cur.reservedQty = Number((cur.reservedQty + qty).toFixed(2));
          }
          cur.lastUpdated = todayIso();
          nextStocks[idx] = cur;
        } else {
          nextStocks.unshift({
            id: makeId('gd'),
            godown: input.godown,
            category: input.category || 'General Stock',
            designNo: mov.designNo,
            thickness: input.thickness || '0.82mm',
            batchNo: mov.batchNo,
            location: input.location || 'Main Rack',
            availableQty: input.movementType === 'Damaged' || input.movementType === 'Reserved' ? 0 : qty,
            reservedQty: input.movementType === 'Reserved' ? qty : 0,
            damagedQty: input.movementType === 'Damaged' ? qty : 0,
            reorderLevel: 100,
            unit: mov.unit,
            lastUpdated: todayIso(),
          });
        }
        if (input.movementType === 'Stock Transfer' && input.targetGodown && input.targetGodown !== input.godown) {
          const tIdx = nextStocks.findIndex(
            (s) => s.godown === input.targetGodown && s.batchNo.toUpperCase() === mov.batchNo
          );
          if (tIdx >= 0) {
            nextStocks[tIdx] = {
              ...nextStocks[tIdx],
              availableQty: Number((nextStocks[tIdx].availableQty + qty).toFixed(2)),
              lastUpdated: todayIso(),
            };
          } else {
            nextStocks.unshift({
              id: makeId('gd'),
              godown: input.targetGodown,
              category: input.category || 'Transferred Stock',
              designNo: mov.designNo,
              thickness: input.thickness || '0.82mm',
              batchNo: mov.batchNo,
              location: input.location || 'Transfer Bay',
              availableQty: qty,
              reservedQty: 0,
              damagedQty: 0,
              reorderLevel: 100,
              unit: mov.unit,
              lastUpdated: todayIso(),
            });
          }
        }
        return {
          ...prev,
          godownStocks: nextStocks,
          godownMovements: [mov, ...prev.godownMovements],
        };
      });
      appendAuditLog('inventory_godowns', 'GODOWN_MOVEMENT', mov.batchNo, `${mov.movementType} ${mov.qty} ${mov.unit} (${mov.godown})`);
      return { ok: true, message: `${mov.movementType} recorded for ${mov.batchNo} (${mov.qty} ${mov.unit}).` };
    },
    [appendAuditLog]
  );

  // 13-Step Production Workflow
  const createProductionJob13 = useCallback(
    (input: {
      designNo: string;
      folder: string;
      productName: string;
      thickness: LaminateThickness;
      finish: LaminateFinish;
      inputQty: number;
      employeeName: string;
      supervisorName: string;
      pressNo: string;
      rollNo: string;
      paperBatch: string;
      chemicalBatch: string;
      startStep?: number;
      remarks?: string;
    }): ActionResult<ProductionJob13> => {
      if (!input.designNo.trim() || input.inputQty <= 0) {
        return { ok: false, error: 'Design No and Input Quantity > 0 are required.' };
      }
      const step = Math.max(1, Math.min(13, input.startStep || 1));
      const stepMeta = PRODUCTION_STEPS_13.find((s) => s.step === step) || PRODUCTION_STEPS_13[0];
      const dateCompact = todayIso().replace(/-/g, '').slice(2);
      const seq = String(state.productionJobs.length + 1).padStart(3, '0');
      const pressTag = (input.pressNo || 'P01').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'P01';
      const loadId = `ST-${pressTag}-${dateCompact}-${seq}`;

      const job: ProductionJob13 = {
        id: makeId('job'),
        jobNo: `JOB-${dateCompact}-${seq}`,
        productionDate: todayIso(),
        currentStep: step,
        department: stepMeta.department,
        productName: input.productName.trim() || `${input.folder} — ${input.designNo}`,
        designNo: input.designNo.trim().toUpperCase(),
        folder: input.folder,
        thickness: input.thickness,
        finish: input.finish,
        inputQty: Math.round(input.inputQty),
        outputQty: 0,
        rejectedQty: 0,
        employeeName: input.employeeName.trim() || 'Operator',
        supervisorName: input.supervisorName.trim() || 'Supervisor',
        pressNo: input.pressNo.trim() || 'Press-01',
        rollNo: input.rollNo.trim() || 'RL-AUTO',
        paperBatch: input.paperBatch.trim() || 'ACR-AUTO',
        chemicalBatch: input.chemicalBatch.trim() || 'PF/MF-AUTO',
        startTime: new Date().toTimeString().slice(0, 5),
        status: 'In Progress',
        remarks: input.remarks?.trim() || 'Started in 13-step workflow',
        linkedLoadId: loadId,
      };

      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId,
        eventType: 'STEP_CHANGE',
        department: stepMeta.department,
        actorName: job.employeeName,
        details: `Created Job ${job.jobNo} at ${stepMeta.en} (${job.designNo} ${job.thickness}, Input ${job.inputQty} sh).`,
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };

      setState((prev) => ({
        ...prev,
        productionJobs: [job, ...prev.productionJobs],
        productionEvents: [ev, ...prev.productionEvents],
      }));
      void appendImmutableProductionEventCloud(ev);
      appendAuditLog('production_workflow', 'JOB_CREATED', job.jobNo, `${job.designNo} ${job.thickness} at Step ${step}`);
      return { ok: true, message: `Job ${job.jobNo} started at ${stepMeta.hi}.`, data: job };
    },
    [state.productionJobs.length, appendAuditLog]
  );

  const advanceProductionJobStep = useCallback(
    (jobId: string, outputQty: number, rejectedQty: number, actor: string, remarks?: string): ActionResult => {
      const job = state.productionJobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Production job not found.' };
      if (job.status === 'On Hold') return { ok: false, error: 'Resume job before advancing step.' };
      const nextStep = Math.min(13, job.currentStep + 1);
      const stepMeta = PRODUCTION_STEPS_13.find((s) => s.step === nextStep) || PRODUCTION_STEPS_13[12];
      const nextStatus: ProductionJobStatus = nextStep === 13 ? 'Completed' : 'In Progress';

      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId: job.linkedLoadId || job.jobNo,
        eventType: nextStep === 13 ? 'DISPATCH' : 'STEP_CHANGE',
        department: stepMeta.department,
        actorName: actor,
        details: `Moved ${job.jobNo} -> ${stepMeta.en}. Output: ${outputQty}, Rejected: ${rejectedQty}. ${remarks || ''}`.trim(),
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };

      setState((prev) => ({
        ...prev,
        productionJobs: prev.productionJobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                currentStep: nextStep,
                department: stepMeta.department,
                outputQty: Math.max(0, Math.round(outputQty)),
                rejectedQty: Math.max(0, Math.round(rejectedQty)),
                status: nextStatus,
                endTime: nextStep === 13 ? new Date().toTimeString().slice(0, 5) : j.endTime,
                remarks: remarks?.trim() || j.remarks,
              }
            : j
        ),
        productionEvents: [ev, ...prev.productionEvents],
      }));
      void appendImmutableProductionEventCloud(ev);
      appendAuditLog('production_workflow', 'JOB_STEP_ADVANCED', job.jobNo, `Step ${job.currentStep} -> ${nextStep} (${stepMeta.en})`);
      return { ok: true, message: `${job.jobNo} advanced to ${stepMeta.hi}.` };
    },
    [state.productionJobs, appendAuditLog]
  );

  const updateProductionJobStatus = useCallback(
    (
      jobId: string,
      action: 'HOLD' | 'RESUME' | 'TRANSFER' | 'APPROVE',
      actor: string,
      note: string,
      transferStep?: number
    ): ActionResult => {
      const job = state.productionJobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Production job not found.' };
      let nextStatus: ProductionJobStatus = job.status;
      let nextStep = job.currentStep;
      let nextDept = job.department;
      let eventType: ImmutableProductionEvent['eventType'] = 'STEP_CHANGE';

      if (action === 'HOLD') {
        nextStatus = 'On Hold';
        eventType = 'HOLD';
      } else if (action === 'RESUME') {
        nextStatus = 'In Progress';
        eventType = 'RESUME';
      } else if (action === 'APPROVE') {
        nextStatus = 'Approved';
        eventType = 'APPROVED';
      } else if (action === 'TRANSFER') {
        nextStatus = 'Transferred';
        eventType = 'TRANSFER';
        if (transferStep && transferStep >= 1 && transferStep <= 13) {
          nextStep = transferStep;
          const m = PRODUCTION_STEPS_13.find((s) => s.step === transferStep);
          if (m) nextDept = m.department;
        }
      }

      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId: job.linkedLoadId || job.jobNo,
        eventType,
        department: nextDept,
        actorName: actor,
        details: `${action} on ${job.jobNo}: ${note || 'Authorized update'}`,
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };

      setState((prev) => ({
        ...prev,
        productionJobs: prev.productionJobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                currentStep: nextStep,
                department: nextDept,
                status: nextStatus,
                approvedBy: action === 'APPROVE' ? actor : j.approvedBy,
                remarks: note || j.remarks,
              }
            : j
        ),
        productionEvents: [ev, ...prev.productionEvents],
      }));
      void appendImmutableProductionEventCloud(ev);
      appendAuditLog('production_workflow', `JOB_${action}`, job.jobNo, note || action);
      return { ok: true, message: `${job.jobNo}: ${action} updated.` };
    },
    [state.productionJobs, appendAuditLog]
  );

  // 50x25mm Load QR + Bundle QR + Scan Logs + Authorized Correction
  const generateLoadQr50x25 = useCallback(
    (input: {
      productionDate: string;
      pressNo: string;
      loadNo: string;
      folder: string;
      designCode: string;
      designName: string;
      category: DesignCategory;
      thickness: LaminateThickness;
      finish: LaminateFinish;
      rollNo: string;
      acBatchId: string;
      resinBatchNo: string;
      operatorName: string;
      supervisorName: string;
      inputQty: number;
      outputQty: number;
      rejectedQty: number;
      copies: number;
      generatedBy: string;
    }): ActionResult<PressQrSticker[]> => {
      if (!input.designCode.trim() || !input.pressNo.trim()) {
        return { ok: false, error: 'Press No and Design Code are required.' };
      }
      const copies = Math.max(1, Math.min(20, Math.round(input.copies || 1)));
      const existingTokens = new Set(state.qrStickers.map((s) => s.token.toUpperCase()));
      const dateCompact = (input.productionDate || todayIso()).replace(/-/g, '').slice(2);
      const pressCode = input.pressNo.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'P01';
      const created: PressQrSticker[] = [];
      const baseSeq = state.qrStickers.length + 1;

      for (let i = 0; i < copies; i++) {
        const seqStr = String(baseSeq + i).padStart(3, '0');
        const loadQrId = `ST-${pressCode}-${dateCompact}-${seqStr}`;
        const token = generateOpaqueToken(existingTokens);
        created.push({
          id: makeId('qr'),
          token,
          loadQrId,
          secureUrl: `https://erp.somyatouchlaminate.com/trace/${loadQrId}`,
          productionDate: input.productionDate || todayIso(),
          productionTime: new Date().toTimeString().slice(0, 5),
          shift: 'Day',
          pressNo: input.pressNo,
          loadNo: input.loadNo || `LD-${seqStr}`,
          pressBatchId: `PL-${dateCompact.slice(0, 4)}-${seqStr}`,
          daylightNo: i + 1,
          daylightIndexCode: `P-${String(i + 1).padStart(2, '0')}`,
          folder: input.folder,
          designCode: input.designCode.trim().toUpperCase(),
          designName: input.designName.trim() || input.designCode,
          category: input.category,
          thickness: input.thickness,
          finish: input.finish,
          rollNo: input.rollNo || 'DRL-AUTO',
          acBatchId: input.acBatchId || 'ACR-AUTO',
          resinBatchNo: input.resinBatchNo || 'MF/PF-AUTO',
          operatorName: input.operatorName || 'Press Operator',
          supervisorName: input.supervisorName || 'Production Supervisor',
          inputQty: Math.round(input.inputQty || 140),
          outputQty: Math.round(input.outputQty || 138),
          rejectedQty: Math.round(input.rejectedQty || 2),
          printCount: 1,
          generatedBy: input.generatedBy,
          generatedAt: todayIso(),
          isAdvancePrePrint: false,
          status: 'Pressed',
        });
      }

      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId: created[0].loadQrId || created[0].token,
        eventType: 'QR_GENERATED',
        department: 'QR Traceability',
        actorName: input.generatedBy,
        details: `Generated ${created.length} 50×25mm Thermal Load QR labels starting ${created[0].loadQrId} (${input.designCode} ${input.thickness}).`,
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };

      setState((prev) => ({
        ...prev,
        qrStickers: [...created, ...prev.qrStickers],
        productionEvents: [ev, ...prev.productionEvents],
      }));
      void appendImmutableProductionEventCloud(ev);
      appendAuditLog('qr_traceability', 'LOAD_QR_CREATED', created[0].loadQrId || created[0].token, `${created.length} labels generated`);
      return { ok: true, message: `Generated ${created.length} Load QR (50×25mm): ${created[0].loadQrId}`, data: created };
    },
    [state.qrStickers, appendAuditLog]
  );

  const incrementQrPrintCount = useCallback((stickerIds: string[]) => {
    const idSet = new Set(stickerIds);
    setState((prev) => ({
      ...prev,
      qrStickers: prev.qrStickers.map((s) =>
        idSet.has(s.id) ? { ...s, printCount: (s.printCount || 1) + 1 } : s
      ),
    }));
  }, []);

  const createProductionBundle = useCallback(
    (input: {
      parentLoadId: string;
      bundleQty: number;
      packedBy: string;
      linkedOrderNo?: string;
    }): ActionResult<ProductionBundleQr> => {
      const parent = state.qrStickers.find(
        (s) =>
          (s.loadQrId && s.loadQrId.toUpperCase() === input.parentLoadId.toUpperCase()) ||
          s.token.toUpperCase() === input.parentLoadId.toUpperCase()
      );
      if (!parent) return { ok: false, error: 'Parent Load QR not found.' };
      const qty = Math.round(Number(input.bundleQty));
      if (qty <= 0) return { ok: false, error: 'Bundle quantity must be > 0.' };

      const parentKey = parent.loadQrId || parent.token;
      const existingBundles = state.bundles.filter((b) => b.parentLoadId === parentKey);
      const alreadyPacked = existingBundles.reduce((s, b) => s + b.bundleQty, 0);
      const loadCapacity = parent.outputQty || parent.inputQty || 140;
      if (alreadyPacked + qty > loadCapacity) {
        return {
          ok: false,
          error: `Reconciliation blocked: Parent Load ${parentKey} capacity is ${loadCapacity} sheets (${alreadyPacked} already packed, only ${Math.max(0, loadCapacity - alreadyPacked)} remaining).`,
        };
      }

      const bSeq = String(existingBundles.length + 1).padStart(2, '0');
      const bundle: ProductionBundleQr = {
        id: makeId('bnd'),
        bundleNo: `${parentKey}-B${bSeq}`,
        parentLoadId: parentKey,
        designCode: parent.designCode,
        designName: parent.designName,
        folder: parent.folder,
        thickness: parent.thickness,
        finish: parent.finish,
        bundleQty: qty,
        dispatchedQty: 0,
        packingDate: todayIso(),
        packedBy: input.packedBy || 'Packing Supervisor',
        dispatchStatus: 'Packed',
        linkedOrderNo: input.linkedOrderNo?.trim() || undefined,
      };

      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId: parentKey,
        eventType: 'PACKING',
        department: 'Packing Bay',
        actorName: bundle.packedBy,
        details: `Created Bundle ${bundle.bundleNo} (${bundle.bundleQty} sh). Reconciled ${alreadyPacked + qty}/${loadCapacity} sh.`,
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };

      setState((prev) => ({
        ...prev,
        bundles: [bundle, ...prev.bundles],
        productionEvents: [ev, ...prev.productionEvents],
      }));
      void appendImmutableProductionEventCloud(ev);
      appendAuditLog('qr_traceability', 'BUNDLE_QR_CREATED', bundle.bundleNo, `${bundle.bundleQty} sheets from ${parentKey}`);
      return { ok: true, message: `Bundle ${bundle.bundleNo} (${qty} sheets) created & reconciled.`, data: bundle };
    },
    [state.qrStickers, state.bundles, appendAuditLog]
  );

  const dispatchBundlePartial = useCallback(
    (bundleId: string, dispatchQty: number, orderNo: string, challanNo: string, actor: string): ActionResult => {
      const b = state.bundles.find((x) => x.id === bundleId);
      if (!b) return { ok: false, error: 'Bundle not found.' };
      const rem = b.bundleQty - b.dispatchedQty;
      const qty = Math.round(Number(dispatchQty));
      if (qty <= 0 || qty > rem) {
        return { ok: false, error: `Dispatch qty must be between 1 and remaining ${rem} sheets.` };
      }
      const nextDispatched = b.dispatchedQty + qty;
      const nextStatus: ProductionBundleQr['dispatchStatus'] =
        nextDispatched >= b.bundleQty ? 'Dispatched' : 'Partial Dispatch';
      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId: b.parentLoadId,
        eventType: 'DISPATCH',
        department: 'Dispatch Gate',
        actorName: actor,
        details: `Bundle ${b.bundleNo}: Dispatched ${qty} sh (${nextDispatched}/${b.bundleQty}) -> Order ${orderNo || '-'} Challan ${challanNo || '-'}.`,
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };
      setState((prev) => ({
        ...prev,
        bundles: prev.bundles.map((x) =>
          x.id === bundleId
            ? {
                ...x,
                dispatchedQty: nextDispatched,
                dispatchStatus: nextStatus,
                linkedOrderNo: orderNo || x.linkedOrderNo,
                linkedChallanNo: challanNo || x.linkedChallanNo,
              }
            : x
        ),
        productionEvents: [ev, ...prev.productionEvents],
      }));
      void appendImmutableProductionEventCloud(ev);
      return { ok: true, message: `Bundle ${b.bundleNo} updated (${nextStatus}).` };
    },
    [state.bundles]
  );

  const logQrScanEvent = useCallback(
    (qrId: string, scanSource: QrScanLogEntry['scanSource'], scannerName: string, details: string) => {
      const entry: QrScanLogEntry = {
        id: makeId('qsl'),
        qrId: qrId.trim().toUpperCase(),
        scanSource,
        scannerName: scannerName || 'ERP Operator',
        details,
        scannedAt: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };
      setState((prev) => ({ ...prev, qrScanLogs: [entry, ...prev.qrScanLogs].slice(0, 300) }));
      void appendImmutableQrScanLogCloud(entry);
    },
    []
  );

  const addAuthorizedCorrection = useCallback(
    (loadId: string, actorName: string, reason: string): ActionResult => {
      if (!reason.trim()) return { ok: false, error: 'Correction remark is required.' };
      const ev: ImmutableProductionEvent = {
        id: makeId('pev'),
        loadId: loadId.trim().toUpperCase(),
        eventType: 'AUTHORIZED_CORRECTION',
        department: 'Management Audit',
        actorName,
        details: `AUTHORIZED CORRECTION (Historical record preserved): ${reason.trim()}`,
        timestamp: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
      };
      setState((prev) => ({ ...prev, productionEvents: [ev, ...prev.productionEvents] }));
      void appendImmutableProductionEventCloud(ev);
      appendAuditLog('qr_traceability', 'AUTHORIZED_CORRECTION', loadId, reason.trim());
      return { ok: true, message: `Authorized correction appended immutably for ${loadId}.` };
    },
    [appendAuditLog]
  );

  // Party & Sales (CASH / BILLING)
  const saveParty = useCallback(
    (input: {
      name: string;
      partyType: PartyType;
      city: string;
      state: string;
      phone: string;
      gstin?: string;
      billingPreference: 'CASH' | 'BILLING' | 'BOTH';
      creditLimit: number;
      tallyLedgerName: string;
      priceTierDiscountPercent: number;
    }): ActionResult<PartyRecord> => {
      if (!input.name.trim() || !input.city.trim()) {
        return { ok: false, error: 'Party Name and City are required.' };
      }
      const prefix = input.partyType.slice(0, 3).toUpperCase();
      const party: PartyRecord = {
        id: makeId('pty'),
        code: `${prefix}-${Date.now().toString().slice(-4)}`,
        name: input.name.trim(),
        partyType: input.partyType,
        city: input.city.trim(),
        state: input.state.trim() || 'Gujarat',
        phone: input.phone.trim() || '-',
        gstin: input.gstin?.trim().toUpperCase() || undefined,
        billingPreference: input.billingPreference,
        creditLimit: Math.max(0, Number(input.creditLimit) || 0),
        cashBalance: 0,
        billingBalance: 0,
        tallyLedgerName: input.tallyLedgerName.trim() || input.name.trim(),
        priceTierDiscountPercent: Math.max(0, Number(input.priceTierDiscountPercent) || 0),
        createdAt: todayIso(),
      };
      setState((prev) => ({ ...prev, parties: [party, ...prev.parties] }));
      appendAuditLog('party_sales', 'PARTY_CREATED', party.code, `${party.partyType}: ${party.name} (${party.city})`);
      return { ok: true, message: `${party.partyType} "${party.name}" added to Party Master.`, data: party };
    },
    [appendAuditLog]
  );

  const recordPartyLedgerTxn = useCallback(
    (input: {
      partyId: string;
      bookType: 'CASH' | 'BILLING';
      txnType: PartyLedgerTxn['txnType'];
      voucherNo: string;
      amount: number;
      gstAmount: number;
      paymentMode: PartyLedgerTxn['paymentMode'];
      remarks: string;
    }): ActionResult<PartyLedgerTxn> => {
      const party = state.parties.find((p) => p.id === input.partyId);
      if (!party) return { ok: false, error: 'Select a valid Party.' };
      const amt = Number(input.amount);
      if (!Number.isFinite(amt) || amt <= 0) return { ok: false, error: 'Amount must be > 0.' };

      const txn: PartyLedgerTxn = {
        id: makeId('plg'),
        date: todayIso(),
        partyId: party.id,
        partyName: party.name,
        partyType: party.partyType,
        bookType: input.bookType,
        txnType: input.txnType,
        voucherNo: input.voucherNo.trim() || `${input.bookType.slice(0, 3)}-${Date.now().toString().slice(-5)}`,
        amount: amt,
        gstAmount: input.bookType === 'CASH' ? 0 : Math.max(0, Number(input.gstAmount) || 0),
        paymentMode: input.paymentMode,
        remarks: input.remarks.trim() || `${input.txnType} entry`,
        tallyApproved: false,
        tallySynced: false,
      };

      const isReducing = input.txnType === 'Receipt' || input.txnType === 'Payment' || input.txnType === 'Credit Note';
      const delta = isReducing ? -amt : amt;

      setState((prev) => ({
        ...prev,
        partyLedger: [txn, ...prev.partyLedger],
        parties: prev.parties.map((p) =>
          p.id === party.id
            ? {
                ...p,
                cashBalance: input.bookType === 'CASH' ? Math.max(0, p.cashBalance + delta) : p.cashBalance,
                billingBalance: input.bookType === 'BILLING' ? Math.max(0, p.billingBalance + delta) : p.billingBalance,
              }
            : p
        ),
      }));
      appendAuditLog('party_sales', 'LEDGER_TXN', txn.voucherNo, `${txn.bookType} ${txn.txnType} ₹${txn.amount} — ${party.name}`);
      return { ok: true, message: `${txn.bookType} ${txn.txnType} ${txn.voucherNo} recorded for ${party.name}.`, data: txn };
    },
    [state.parties, appendAuditLog]
  );

  const createQuotation = useCallback(
    (input: {
      partyId: string;
      bookType: 'CASH' | 'BILLING';
      folder: string;
      thickness: LaminateThickness;
      designCode: string;
      qtySheets: number;
      ratePerSheet: number;
    }): ActionResult<SalesQuotation> => {
      const party = state.parties.find((p) => p.id === input.partyId);
      if (!party) return { ok: false, error: 'Select a valid Party.' };
      if (input.qtySheets <= 0 || input.ratePerSheet < 0) return { ok: false, error: 'Qty must be > 0.' };
      const validD = new Date();
      validD.setDate(validD.getDate() + 10);
      const quote: SalesQuotation = {
        id: makeId('qt'),
        quoteNo: `INQ-ST-${Date.now().toString().slice(-5)}`,
        date: todayIso(),
        validUntil: validD.toISOString().slice(0, 10),
        partyId: party.id,
        partyName: party.name,
        bookType: input.bookType,
        folder: input.folder,
        thickness: input.thickness,
        designCode: input.designCode,
        qtySheets: Math.round(input.qtySheets),
        ratePerSheet: Number(input.ratePerSheet) || 0,
        totalAmount: Math.round(input.qtySheets * (Number(input.ratePerSheet) || 0)),
        status: 'Sent',
      };
      setState((prev) => ({ ...prev, quotations: [quote, ...prev.quotations] }));
      return { ok: true, message: `Order Inquiry ${quote.quoteNo} created for ${party.name}.`, data: quote };
    },
    [state.parties]
  );

  // 9-Stage Dispatch Upgrade
  const advanceOrderDispatchStage9 = useCallback(
    (orderId: string, nextStage: DispatchStage9, linkedLoadQr?: string, linkedBundleNo?: string): ActionResult => {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Order not found.' };
      const mappedLegacyStatus: WholesaleOrder['status'] =
        nextStage === 'Dispatched' || nextStage === 'Delivered'
          ? 'Dispatched'
          : nextStage === 'Packing Completed' || nextStage === 'Ready to Dispatch'
          ? 'Order Ready'
          : 'Pending Picking';
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => {
          if (o.id !== orderId) return o;
          const loads = new Set(o.linkedLoadQrIds || []);
          const bundles = new Set(o.linkedBundleNos || []);
          if (linkedLoadQr?.trim()) loads.add(linkedLoadQr.trim().toUpperCase());
          if (linkedBundleNo?.trim()) bundles.add(linkedBundleNo.trim().toUpperCase());
          return {
            ...o,
            dispatchStage9: nextStage,
            status: mappedLegacyStatus,
            deliveredDate: nextStage === 'Delivered' ? todayIso() : o.deliveredDate,
            linkedLoadQrIds: Array.from(loads),
            linkedBundleNos: Array.from(bundles),
          };
        }),
      }));
      appendAuditLog('wholesale_orders', 'DISPATCH_STAGE_9', ord.orderNo, `Stage updated -> ${nextStage}`);
      return { ok: true, message: `Order ${ord.orderNo} moved to "${nextStage}".` };
    },
    [state.orders, appendAuditLog]
  );

  // TallyPrime Integration
  const saveTallyMapping = useCallback(
    (input: Omit<TallyLedgerMapping, 'id'>): ActionResult => {
      if (!input.erpEntityName.trim() || !input.tallyLedgerName.trim()) {
        return { ok: false, error: 'ERP Entity Name and Tally Ledger Name are required.' };
      }
      const item: TallyLedgerMapping = { ...input, id: makeId('tm') };
      setState((prev) => ({ ...prev, tallyMappings: [item, ...prev.tallyMappings] }));
      appendAuditLog('tally_sync', 'TALLY_MAPPING_SAVED', item.erpEntityName, `Mapped -> ${item.tallyLedgerName}`);
      return { ok: true, message: `Mapped ${item.erpEntityName} -> ${item.tallyLedgerName}.` };
    },
    [appendAuditLog]
  );

  const queueTallyVoucher = useCallback(
    (input: {
      voucherType: TallyVoucherType;
      voucherNo: string;
      date: string;
      partyLedgerName: string;
      counterLedgerName: string;
      amount: number;
      gstAmount: number;
      narration: string;
    }): ActionResult<TallySyncQueueItem> => {
      const idempotencyKey = `ST-${input.voucherType.replace(/\s+/g, '').toUpperCase()}-${input.voucherNo.trim().toUpperCase()}`;
      if (state.tallySyncQueue.some((t) => t.idempotencyKey === idempotencyKey)) {
        return { ok: false, error: `Duplicate prevented: Voucher ${input.voucherNo} already exists in Tally sync queue.` };
      }
      const item: TallySyncQueueItem = {
        id: makeId('tsq'),
        idempotencyKey,
        voucherType: input.voucherType,
        voucherNo: input.voucherNo.trim().toUpperCase(),
        date: input.date || todayIso(),
        partyLedgerName: input.partyLedgerName.trim(),
        counterLedgerName: input.counterLedgerName.trim(),
        amount: Number(input.amount),
        gstAmount: Number(input.gstAmount || 0),
        narration: input.narration.trim() || `Somya Touch ERP ${input.voucherType} ${input.voucherNo}`,
        status: 'Pending Approval',
        retryCount: 0,
      };
      setState((prev) => ({ ...prev, tallySyncQueue: [item, ...prev.tallySyncQueue] }));
      void appendImmutableTallySyncLogCloud(item);
      appendAuditLog('tally_sync', 'VOUCHER_QUEUED', item.voucherNo, `${item.voucherType} ₹${item.amount} (Awaiting Financial Approval)`);
      return { ok: true, message: `Voucher ${item.voucherNo} queued (Requires Financial Approval before sync).`, data: item };
    },
    [state.tallySyncQueue, appendAuditLog]
  );

  const approveTallyVoucher = useCallback(
    (queueId: string, approver: string): ActionResult => {
      const target = state.tallySyncQueue.find((t) => t.id === queueId);
      if (!target) return { ok: false, error: 'Voucher not found.' };
      const updated: TallySyncQueueItem = {
        ...target,
        status: 'Approved Ready',
        approvedBy: approver,
        approvedAt: todayIso(),
      };
      setState((prev) => ({
        ...prev,
        tallySyncQueue: prev.tallySyncQueue.map((t) => (t.id === queueId ? updated : t)),
      }));
      void appendImmutableTallySyncLogCloud(updated);
      appendAuditLog('tally_sync', 'VOUCHER_APPROVED', target.voucherNo, `Financial sync approved by ${approver}`);
      return { ok: true, message: `Voucher ${target.voucherNo} approved for TallyPrime sync.` };
    },
    [state.tallySyncQueue, appendAuditLog]
  );

  const recordTallyVerificationResult = useCallback(
    (
      queueId: string,
      verified: boolean,
      rawXml: string,
      summary: string,
      tallyVoucherNo?: string
    ): ActionResult => {
      const target = state.tallySyncQueue.find((t) => t.id === queueId);
      if (!target) return { ok: false, error: 'Voucher not found.' };
      if (!target.approvedBy) {
        return { ok: false, error: 'Authorized financial approval is mandatory before marking sync.' };
      }
      const updated: TallySyncQueueItem = {
        ...target,
        status: verified ? 'Synced Verified' : 'Failed',
        tallyVoucherNo: verified ? tallyVoucherNo || `TLY-${target.voucherNo}` : target.tallyVoucherNo,
        lastError: verified ? undefined : summary,
        retryCount: verified ? target.retryCount : target.retryCount + 1,
        lastResponseXml: rawXml,
        syncedAt: verified ? `${todayIso()} ${new Date().toTimeString().slice(0, 5)}` : undefined,
      };
      setState((prev) => ({
        ...prev,
        tallySyncQueue: prev.tallySyncQueue.map((t) => (t.id === queueId ? updated : t)),
      }));
      void appendImmutableTallySyncLogCloud(updated);
      appendAuditLog('tally_sync', verified ? 'TALLY_VERIFIED' : 'TALLY_FAILED', target.voucherNo, summary);
      return verified
        ? { ok: true, message: `TallyPrime XML verified: ${summary}` }
        : { ok: false, error: `Sync not marked complete: ${summary}` };
    },
    [state.tallySyncQueue, appendAuditLog]
  );

  // Employee & HR Management
  const saveEmployee = useCallback(
    (input: {
      fullName: string;
      department: string;
      designation: string;
      shift: 'Day' | 'Night' | 'General';
      monthlySalary: number;
      phone: string;
      workAssigned: string;
      performanceScore: number;
    }): ActionResult<EmployeeRecord> => {
      if (!input.fullName.trim() || !input.department.trim()) {
        return { ok: false, error: 'Employee name and department are required.' };
      }
      const emp: EmployeeRecord = {
        id: makeId('emp'),
        empCode: `ST-EMP-${String(state.employees.length + 1).padStart(3, '0')}`,
        fullName: input.fullName.trim(),
        department: input.department.trim(),
        designation: input.designation.trim() || 'Operator',
        shift: input.shift,
        monthlySalary: Math.max(0, Number(input.monthlySalary) || 0),
        phone: input.phone.trim() || '-',
        workAssigned: input.workAssigned.trim() || '-',
        performanceScore: Math.min(100, Math.max(0, Number(input.performanceScore) || 90)),
        active: true,
        joinedDate: todayIso(),
      };
      setState((prev) => ({ ...prev, employees: [emp, ...prev.employees] }));
      appendAuditLog('employees_hr', 'EMPLOYEE_ADDED', emp.empCode, `${emp.fullName} — ${emp.department}`);
      return { ok: true, message: `Employee ${emp.fullName} (${emp.empCode}) added.`, data: emp };
    },
    [state.employees.length, appendAuditLog]
  );

  const markAttendance = useCallback(
    (employeeId: string, date: string, status: AttendanceRecord['status'], overtimeHours: number): ActionResult => {
      const emp = state.employees.find((e) => e.id === employeeId);
      if (!emp) return { ok: false, error: 'Employee not found.' };
      const d = date || todayIso();
      setState((prev) => {
        const filtered = prev.attendance.filter((a) => !(a.employeeId === employeeId && a.date === d));
        const rec: AttendanceRecord = {
          id: makeId('att'),
          employeeId: emp.id,
          employeeName: emp.fullName,
          department: emp.department,
          date: d,
          status,
          overtimeHours: Math.max(0, Number(overtimeHours) || 0),
        };
        return { ...prev, attendance: [rec, ...filtered] };
      });
      return { ok: true, message: `Attendance marked for ${emp.fullName}: ${status} (${d}).` };
    },
    [state.employees]
  );

  // Backup / Restore / Reset
  const importJsonState = useCallback((jsonText: string): ActionResult => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<ErpState>;
      if (
        !parsed ||
        !Array.isArray(parsed.users) ||
        !Array.isArray(parsed.designs) ||
        !Array.isArray(parsed.warehouseStock)
      ) {
        return { ok: false, error: 'Invalid Somya Touch ERP JSON backup file.' };
      }
      setState(mergeWithSeedDefaults(parsed));
      return { ok: true, message: 'ERP JSON backup restored successfully.' };
    } catch {
      return { ok: false, error: 'Could not parse JSON file.' };
    }
  }, []);

  const resetDemoData = useCallback((): ActionResult => {
    const fresh = createInitialSeedState();
    setState(fresh);
    return { ok: true, message: 'ERP reset to Somya Touch Morbi sample dataset.' };
  }, []);

  const masterSettings: ErpMasterSettings = normalizeMasterSettings(state.masterSettings);

  const updateMasterSettings = useCallback(
    (nextRaw: Partial<ErpMasterSettings>): ActionResult<ErpMasterSettings> => {
      const normalized = normalizeMasterSettings({
        ...normalizeMasterSettings(state.masterSettings),
        ...nextRaw,
      });
      if (normalized.categories.length === 0) {
        return { ok: false, error: 'कम से कम 1 कैटेगरी होना आवश्यक है। (At least 1 category is required.)' };
      }
      if (normalized.thicknesses.length === 0) {
        return { ok: false, error: 'कम से कम 1 थिकनेस होना आवश्यक है। (At least 1 thickness is required.)' };
      }
      if (normalized.finishes.length === 0) {
        return { ok: false, error: 'कम से कम 1 फ़िनिश होना आवश्यक है। (At least 1 finish is required.)' };
      }
      const nextState: ErpState = {
        ...state,
        masterSettings: normalized,
        auditLogs: [
          {
            id: makeId('aud'),
            timestamp: new Date().toISOString(),
            actorName: currentUser?.fullName || 'Admin',
            actorRole: currentUser?.roleTitle || 'Super Admin',
            moduleKey: 'settings',
            action: 'MASTER_SETTINGS_UPDATED',
            entityRef: 'System Master Config',
            details: `Categories: ${normalized.categories.length}, Thicknesses: ${normalized.thicknesses.length}, Finishes: ${normalized.finishes.length}, Default Tissue GSM: ${normalized.defaultTissueGsm}`,
          },
          ...state.auditLogs,
        ],
      };
      setState(nextState);
      return {
        ok: true,
        message: 'सेटिंग्स सफलतापूर्वक सेव हो गईं! (Master settings saved & synced.)',
        data: normalized,
      };
    },
    [state, currentUser?.fullName, currentUser?.roleTitle]
  );

  type DataDeleteSection =
    | 'stock'
    | 'orders'
    | 'production'
    | 'raw_materials'
    | 'designs'
    | 'parties'
    | 'logs';

  const deleteSelectedData = useCallback(
    (sections: DataDeleteSection[]): ActionResult => {
      if (sections.length === 0) {
        return { ok: false, error: 'डिलीट करने के लिए कम से कम एक सेक्शन चुनें। (Select at least one data section to clear.)' };
      }
      const has = (s: DataDeleteSection) => sections.includes(s);
      const nextState: ErpState = {
        ...state,
        warehouseStock: has('stock') ? [] : state.warehouseStock,
        godownStocks: has('stock') ? [] : state.godownStocks,
        godownMovements: has('stock') ? [] : state.godownMovements,
        orders: has('orders') ? [] : state.orders,
        quotations: has('orders') ? [] : state.quotations,
        resinStock: has('production') ? { phenolicKg: 0, melamineKg: 0 } : state.resinStock,
        resinBatches: has('production') ? [] : state.resinBatches,
        standardKraftSheets: has('production') ? 0 : state.standardKraftSheets,
        impregnationRuns: has('production') ? [] : state.impregnationRuns,
        acRoomBatches: has('production') ? [] : state.acRoomBatches,
        climateLogs: has('production') ? [] : state.climateLogs,
        pressIssueSlips: has('production') ? [] : state.pressIssueSlips,
        pressBatches: has('production') ? [] : state.pressBatches,
        productionJobs: has('production') ? [] : state.productionJobs,
        qcSortings: has('production') ? [] : state.qcSortings,
        qrStickers: has('production') ? [] : state.qrStickers,
        bundles: has('production') ? [] : state.bundles,
        rawMaterials: has('raw_materials') ? [] : state.rawMaterials,
        grns: has('raw_materials') ? [] : state.grns,
        purchaseOrders: has('raw_materials') ? [] : state.purchaseOrders,
        folders: has('designs') ? [] : state.folders,
        designs: has('designs') ? [] : state.designs,
        parties: has('parties') ? [] : state.parties,
        partyLedger: has('parties') ? [] : state.partyLedger,
        tallyMappings: has('parties') ? [] : state.tallyMappings,
        tallySyncQueue: has('parties') ? [] : state.tallySyncQueue,
        employees: has('parties') ? [] : state.employees,
        attendance: has('parties') ? [] : state.attendance,
        productionEvents: has('logs') ? [] : state.productionEvents,
        qrScanLogs: has('logs') ? [] : state.qrScanLogs,
        auditLogs: has('logs') ? [] : state.auditLogs,
      };
      setState(nextState);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch {
        // ignore storage errors
      }
      if (auth.currentUser) {
        setCloudSyncStatus('syncing');
        void saveErpStateToCloud(
          nextState,
          currentUser?.fullName || auth.currentUser.email || 'Admin'
        ).then((res) => {
          setCloudSyncStatus(res.ok ? 'synced' : 'error');
        });
      }
      return {
        ok: true,
        message: `चुने हुए ${sections.length} डेटा सेक्शन सफलतापूर्वक डिलीट हो गए। (Selected data cleared.)`,
      };
    },
    [state, currentUser?.fullName]
  );

  const clearAllData = useCallback((): ActionResult => {
    const clearedState: ErpState = {
      users: state.users,
      masterSettings: normalizeMasterSettings(state.masterSettings),
      folders: [],
      designs: [],
      rawMaterials: [],
      grns: [],
      resinStock: { phenolicKg: 0, melamineKg: 0 },
      resinBatches: [],
      standardKraftSheets: 0,
      impregnationRuns: [],
      acRoomBatches: [],
      climateLogs: [],
      pressIssueSlips: [],
      pressBatches: [],
      qrStickers: [],
      qcSortings: [],
      warehouseStock: [],
      orders: [],
      purchaseOrders: [],
      godownStocks: [],
      godownMovements: [],
      productionJobs: [],
      bundles: [],
      productionEvents: [],
      qrScanLogs: [],
      parties: [],
      partyLedger: [],
      quotations: [],
      tallyMappings: [],
      tallySyncQueue: [],
      employees: [],
      attendance: [],
      auditLogs: [],
    };
    setState(clearedState);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clearedState));
    } catch {
      // ignore storage errors
    }
    if (auth.currentUser) {
      setCloudSyncStatus('syncing');
      void saveErpStateToCloud(
        clearedState,
        currentUser?.fullName || auth.currentUser.email || 'Admin'
      ).then((res) => {
        setCloudSyncStatus(res.ok ? 'synced' : 'error');
      });
    }
    return {
      ok: true,
      message: 'सभी फैक्ट्री डेटा सफलतापूर्वक डिलीट कर दिया गया है। (All factory data permanently cleared.)',
    };
  }, [state.users, state.masterSettings, currentUser?.fullName]);

  return {
    state,
    masterSettings,
    currentUser,
    cloudUser,
    authLoading,
    cloudSyncStatus,
    loginWithEmailPassword,
    sendPasswordReset,
    syncNowToCloud,
    logout,
    saveUser,
    activateUserFirebaseLogin,
    syncAllStaffLoginsToFirebase,
    deleteUser,
    updateMasterSettings,
    deleteSelectedData,
    createFolder,
    renameFolder,
    saveDesign,
    deleteDesign,
    bulkImportDesigns,
    importDesignExcelRows,
    addRawMaterial,
    recordGrn,
    createPurchaseOrder,
    approvePurchaseOrder,
    receivePurchaseOrder,
    recordGodownMovement,
    createResinBatch,
    runImpregnationLineA,
    runImpregnationLineB,
    logClimateCheck,
    createPressIssueSlip,
    createProductionJob13,
    advanceProductionJobStep,
    updateProductionJobStatus,
    createPressBatch,
    generateBlindQrStickers,
    generateLoadQr50x25,
    incrementQrPrintCount,
    createProductionBundle,
    dispatchBundlePartial,
    logQrScanEvent,
    addAuthorizedCorrection,
    advanceFinishingStage,
    submitSortingQc,
    addWarehouseReadyStock,
    bulkImportWarehouseReadyStock,
    createWholesaleOrder,
    pickAndWrapOrder,
    finalDispatchOrder,
    advanceOrderDispatchStage9,
    saveParty,
    recordPartyLedgerTxn,
    createQuotation,
    saveTallyMapping,
    queueTallyVoucher,
    approveTallyVoucher,
    recordTallyVerificationResult,
    saveEmployee,
    markAttendance,
    appendAuditLog,
    importJsonState,
    resetDemoData,
    clearAllData,
  };
}

export type ErpStore = ReturnType<typeof useErpStore>;
