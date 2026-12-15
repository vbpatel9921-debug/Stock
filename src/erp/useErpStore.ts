import { useState, useEffect, useCallback } from 'react';
import {
  BOM_KRAFT_PER_SHEET,
  SHEET_GRADES,
  type AcRoomBatch,
  type CatalogFolder,
  type ClimateLog,
  type DesignCategory,
  type DesignMasterItem,
  type ErpState,
  type ErpUser,
  type GradeCounts,
  type ImpregnationRun,
  type LaminateFinish,
  type LaminateThickness,
  type ModuleId,
  type OrderLineItem,
  type PaperRollSubType,
  type PressBatch,
  type PressIssueSlip,
  type PressQrSticker,
  type PurchaseGrn,
  type QcSortingRecord,
  type RawMaterialCategory,
  type RawMaterialItem,
  type ResinBatch,
  type ResinType,
  type SheetGrade,
  type WarehouseStockItem,
  type WholesaleOrder,
} from './types';
import { createInitialSeedState } from './seedData';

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
        return {
          ...seed,
          ...parsed,
          qrStickers:
            Array.isArray(parsed.qrStickers) && parsed.qrStickers.length > 0
              ? parsed.qrStickers
              : seed.qrStickers,
        };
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

export function useErpStore() {
  const [state, setState] = useState<ErpState>(loadInitialState);
  const [currentUserId, setCurrentUserId] = useState<string | null>(loadInitialSessionUserId);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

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

  const currentUser = state.users.find((u) => u.id === currentUserId && u.active) || null;

  // --- MODULE 1: AUTH & USER MANAGEMENT ---
  const login = useCallback(
    (email: string, password: string): ActionResult<ErpUser> => {
      const normalized = email.trim().toLowerCase();
      const user = state.users.find(
        (u) => u.email.toLowerCase() === normalized && u.password === password
      );
      if (!user) {
        return { ok: false, error: 'Invalid email ID or password. Please verify credentials.' };
      }
      if (!user.active) {
        return { ok: false, error: 'This staff account has been deactivated by Admin.' };
      }
      setCurrentUserId(user.id);
      return { ok: true, message: `Welcome back, ${user.fullName} (${user.roleTitle}).`, data: user };
    },
    [state.users]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
  }, []);

  const saveUser = useCallback(
    (input: SaveUserInput): ActionResult<ErpUser> => {
      if (!input.fullName.trim() || !input.email.trim() || !input.password.trim()) {
        return { ok: false, error: 'Full Name, Email ID, and Password are required.' };
      }
      const emailLower = input.email.trim().toLowerCase();
      const duplicate = state.users.find(
        (u) => u.email.toLowerCase() === emailLower && u.id !== input.id
      );
      if (duplicate) {
        return { ok: false, error: `Email ${emailLower} is already assigned to ${duplicate.fullName}.` };
      }
      if (input.permissions.length === 0) {
        return { ok: false, error: 'Assign at least one module permission.' };
      }

      if (input.id) {
        let updatedUser: ErpUser | undefined;
        setState((prev) => ({
          ...prev,
          users: prev.users.map((u) => {
            if (u.id !== input.id) return u;
            updatedUser = {
              ...u,
              fullName: input.fullName.trim(),
              roleTitle: input.roleTitle.trim() || 'Supervisor',
              email: emailLower,
              password: input.password,
              isAdmin: input.isAdmin,
              active: input.active,
              permissions: input.permissions,
            };
            return updatedUser;
          }),
        }));
        return {
          ok: true,
          message: `Updated user permissions for ${input.fullName.trim()}.`,
          data: updatedUser,
        };
      }

      const newUser: ErpUser = {
        id: makeId('usr'),
        fullName: input.fullName.trim(),
        roleTitle: input.roleTitle.trim() || 'Supervisor',
        email: emailLower,
        password: input.password,
        isAdmin: input.isAdmin,
        active: input.active,
        permissions: input.permissions,
        createdAt: todayIso(),
      };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
      }));
      return {
        ok: true,
        message: `Created staff account for ${newUser.fullName} (${newUser.email}).`,
        data: newUser,
      };
    },
    [state.users]
  );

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
          designs: prev.designs.map((d) => {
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
        standardRate: input.standardRate || 620,
        createdAt: todayIso(),
      };
      setState((prev) => ({
        ...prev,
        designs: [newDesign, ...prev.designs],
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
        designs: [...created, ...prev.designs],
      }));

      return {
        ok: true,
        message: `Imported ${created.length} designs into Design Master.`,
        data: created.length,
      };
    },
    [state.folders]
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
      const chosenDesignCode = isTissue
        ? 'OVL-28'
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
        ? '28 GSM Wear Overlay Tissue'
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

      const kraftPerSheet = BOM_KRAFT_PER_SHEET[input.thickness];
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
      setState({
        ...createInitialSeedState(),
        ...parsed,
      });
      return { ok: true, message: 'ERP JSON backup restored successfully.' };
    } catch {
      return { ok: false, error: 'Could not parse JSON file.' };
    }
  }, []);

  const resetDemoData = useCallback((): ActionResult => {
    const fresh = createInitialSeedState();
    setState(fresh);
    setCurrentUserId(fresh.users[0].id);
    return { ok: true, message: 'ERP reset to Somya Touch Morbi sample dataset.' };
  }, []);

  return {
    state,
    currentUser,
    login,
    logout,
    saveUser,
    deleteUser,
    createFolder,
    renameFolder,
    saveDesign,
    deleteDesign,
    bulkImportDesigns,
    addRawMaterial,
    recordGrn,
    createResinBatch,
    runImpregnationLineA,
    runImpregnationLineB,
    logClimateCheck,
    createPressIssueSlip,
    createPressBatch,
    generateBlindQrStickers,
    advanceFinishingStage,
    submitSortingQc,
    createWholesaleOrder,
    pickAndWrapOrder,
    finalDispatchOrder,
    importJsonState,
    resetDemoData,
  };
}

export type ErpStore = ReturnType<typeof useErpStore>;
