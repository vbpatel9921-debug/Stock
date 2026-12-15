import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Eye,
  Flame,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import {
  addRawMaterial,
  deleteRawMaterial,
  inwardRawMaterial,
  recordRawMaterialUsage,
  runDryerBatch,
  seedSampleRawMaterialData,
  updateRawMaterial,
} from '../lib/rawMaterialService';
import { formatMfgDate, getCurrentTimeHHMM } from '../lib/stockService';
import {
  CHEMICAL_TYPE_PRESETS,
  RAW_MATERIAL_CATEGORY_META,
  USAGE_DEPARTMENTS,
  type DesignMaster,
  type PressPlan,
  type PressShift,
  type RawMaterialCategory,
  type RawMaterialItem,
  type RawMaterialTransaction,
  type RawMaterialUnit,
} from '../types/inventory';

interface RawMaterialStockViewProps {
  uid: string;
  rawMaterials: RawMaterialItem[];
  rmTransactions: RawMaterialTransaction[];
  designMasters: DesignMaster[];
  pressPlans: PressPlan[];
  operatorName: string;
  onGoToAcRoom: () => void;
  onGoToUsage: () => void;
  onNotify: (msg: string) => void;
}

type RmFilterTab = 'all' | 'design_roll' | 'kraft_roll' | 'chemical' | 'other_rm';

const UNITS: RawMaterialUnit[] = ['kg', 'mtr', 'ltr', 'roll', 'drum', 'bag', 'sheet'];

function formatCurrency(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function RawMaterialStockView({
  uid,
  rawMaterials,
  rmTransactions,
  designMasters,
  pressPlans,
  operatorName,
  onGoToAcRoom,
  onGoToUsage,
  onNotify,
}: RawMaterialStockViewProps) {
  // Exclude AC Room & Sada Khoda treated sheet stock (managed in AC Room & Sada Khoda module)
  const rmItems = useMemo(
    () => rawMaterials.filter((r) => r.category !== 'ac_room' && r.category !== 'sada_khoda'),
    [rawMaterials]
  );

  const chemicalItems = useMemo(
    () => rawMaterials.filter((r) => r.category === 'chemical' && r.availableQty > 0),
    [rawMaterials]
  );

  const [categoryTab, setCategoryTab] = useState<RmFilterTab>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Modals
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState<RawMaterialItem | null>(null);
  const [inwardTarget, setInwardTarget] = useState<RawMaterialItem | null>(null);
  const [usageTarget, setUsageTarget] = useState<RawMaterialItem | null>(null);
  const [dryerTarget, setDryerTarget] = useState<RawMaterialItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<RawMaterialItem | null>(null);

  // Dryer / Treater Run Modal fields
  const [dryerRollQty, setDryerRollQty] = useState('100');
  const [dryerOutputSheets, setDryerOutputSheets] = useState('300');
  const [dryerMachine, setDryerMachine] = useState('Dryer / Treater #1');
  const [dryerShift, setDryerShift] = useState<PressShift>('Day');
  const [dryerDate, setDryerDate] = useState(new Date().toISOString().slice(0, 10));
  const [dryerTime, setDryerTime] = useState(getCurrentTimeHHMM());
  const [dryerTargetLotId, setDryerTargetLotId] = useState('__new__');
  const [dryerNewLotNo, setDryerNewLotNo] = useState('');
  const [dryerSheetSize, setDryerSheetSize] = useState('8x4 ft');
  const [dryerResinPct, setDryerResinPct] = useState('52%');
  const [dryerVolatilePct, setDryerVolatilePct] = useState('6.2%');
  const [dryerLocation, setDryerLocation] = useState('AC Room #1 · Rack D-01');
  const [dryerChemId, setDryerChemId] = useState('');
  const [dryerChemQty, setDryerChemQty] = useState('0');
  const [dryerNotes, setDryerNotes] = useState('');

  // Add/Edit form fields
  const [category, setCategory] =
    useState<Exclude<RawMaterialCategory, 'ac_room' | 'sada_khoda'>>('design_roll');
  const [itemCode, setItemCode] = useState('');
  const [name, setName] = useState('');
  const [rollOrBatchNo, setRollOrBatchNo] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [unit, setUnit] = useState<RawMaterialUnit>('kg');
  const [openingQty, setOpeningQty] = useState('500');
  const [reorderLevel, setReorderLevel] = useState('100');
  const [ratePerUnit, setRatePerUnit] = useState('0');
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [receivedTime, setReceivedTime] = useState(getCurrentTimeHHMM());
  const [storageLocation, setStorageLocation] = useState('RM Godown Bay A-1');
  const [designCode, setDesignCode] = useState('');
  const [gsm, setGsm] = useState('80 GSM');
  const [widthMm, setWidthMm] = useState('1250mm');
  const [shadeLot, setShadeLot] = useState('');
  const [lengthMeters, setLengthMeters] = useState('');
  const [chemicalType, setChemicalType] = useState('Phenol');
  const [packaging, setPackaging] = useState('');
  const [billNo, setBillNo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inward modal fields
  const [inwardQty, setInwardQty] = useState('250');
  const [inwardRate, setInwardRate] = useState('');
  const [inwardSupplier, setInwardSupplier] = useState('');
  const [inwardBillNo, setInwardBillNo] = useState('');
  const [inwardDate, setInwardDate] = useState(new Date().toISOString().slice(0, 10));
  const [inwardTime, setInwardTime] = useState(getCurrentTimeHHMM());
  const [inwardNotes, setInwardNotes] = useState('');

  // Quick Usage modal fields
  const [useQty, setUseQty] = useState('50');
  const [useDate, setUseDate] = useState(new Date().toISOString().slice(0, 10));
  const [useTime, setUseTime] = useState(getCurrentTimeHHMM());
  const [useDepartment, setUseDepartment] = useState(USAGE_DEPARTMENTS[0]);
  const [useShift, setUseShift] = useState<PressShift>('Day');
  const [usePressPlanNo, setUsePressPlanNo] = useState('');
  const [useSlipNo, setUseSlipNo] = useState('');
  const [useNotes, setUseNotes] = useState('');

  const viewingItem = useMemo(
    () => (viewingId ? rmItems.find((i) => i.id === viewingId) || null : null),
    [rmItems, viewingId]
  );

  const viewingHistory = useMemo(
    () =>
      viewingItem
        ? rmTransactions.filter((t) => t.rawMaterialId === viewingItem.id).slice(0, 20)
        : [],
    [viewingItem, rmTransactions]
  );

  const kpis = useMemo(() => {
    let designQty = 0;
    let designCount = 0;
    let kraftQty = 0;
    let kraftCount = 0;
    let chemQty = 0;
    let chemCount = 0;
    let totalValue = 0;
    let lowCount = 0;

    for (const item of rmItems) {
      totalValue += item.availableQty * item.ratePerUnit;
      if (item.status === 'low_stock' || item.status === 'out_of_stock') lowCount += 1;
      if (item.category === 'design_roll') {
        designQty += item.availableQty;
        designCount += 1;
      } else if (item.category === 'kraft_roll') {
        kraftQty += item.availableQty;
        kraftCount += 1;
      } else if (item.category === 'chemical') {
        chemQty += item.availableQty;
        chemCount += 1;
      }
    }
    return { designQty, designCount, kraftQty, kraftCount, chemQty, chemCount, totalValue, lowCount };
  }, [rmItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rmItems.filter((item) => {
      if (categoryTab !== 'all' && item.category !== categoryTab) return false;
      if (!q) return true;
      return (
        item.itemCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.rollOrBatchNo.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        (item.designCode || '').toLowerCase().includes(q) ||
        (item.chemicalType || '').toLowerCase().includes(q) ||
        (item.gsm || '').toLowerCase().includes(q) ||
        item.storageLocation.toLowerCase().includes(q)
      );
    });
  }, [rmItems, categoryTab, searchTerm]);

  const applyCategoryDefaults = (cat: Exclude<RawMaterialCategory, 'ac_room' | 'sada_khoda'>) => {
    setCategory(cat);
    const suffix = Date.now().toString().slice(-4);
    if (cat === 'design_roll') {
      setItemCode(`DR-${suffix}`);
      setRollOrBatchNo(`DRL-${suffix}`);
      setUnit('kg');
      setGsm('80 GSM');
      setWidthMm('1250mm');
      setStorageLocation('Design Roll Bay A-1');
    } else if (cat === 'kraft_roll') {
      setItemCode(`KR-${suffix}`);
      setRollOrBatchNo(`KRL-${suffix}`);
      setUnit('kg');
      setGsm('180 GSM');
      setWidthMm('1260mm');
      setStorageLocation('Kraft Godown Bay K-1');
    } else if (cat === 'chemical') {
      setItemCode(`CH-${suffix}`);
      setRollOrBatchNo(`BCH-${suffix}`);
      setUnit('kg');
      setChemicalType('Phenol');
      setPackaging('200L Drum');
      setStorageLocation('Chemical Store / Tank');
    } else {
      setItemCode(`RM-${suffix}`);
      setRollOrBatchNo(`LOT-${suffix}`);
      setUnit('kg');
      setStorageLocation('RM Store Rack');
    }
  };

  const openCreateModal = (presetCat?: Exclude<RawMaterialCategory, 'ac_room' | 'sada_khoda'>) => {
    setEditingItem(null);
    const chosenCat =
      presetCat || (categoryTab !== 'all' ? categoryTab : 'design_roll');
    applyCategoryDefaults(chosenCat);
    setName('');
    setSupplierName('');
    setOpeningQty('500');
    setReorderLevel('100');
    setRatePerUnit('0');
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setReceivedTime(getCurrentTimeHHMM());
    setDesignCode('');
    setShadeLot('');
    setLengthMeters('');
    setBillNo('');
    setNotes('');
    setFormError(null);
    setShowFormModal(true);
  };

  const openEditModal = (item: RawMaterialItem) => {
    if (item.category === 'ac_room' || item.category === 'sada_khoda') return;
    setEditingItem(item);
    setCategory(item.category);
    setItemCode(item.itemCode);
    setName(item.name);
    setRollOrBatchNo(item.rollOrBatchNo);
    setSupplierName(item.supplierName);
    setUnit(item.unit);
    setOpeningQty(String(item.availableQty));
    setReorderLevel(String(item.reorderLevel));
    setRatePerUnit(String(item.ratePerUnit));
    setReceivedDate(item.receivedDate);
    setReceivedTime(item.receivedTime || getCurrentTimeHHMM());
    setStorageLocation(item.storageLocation);
    setDesignCode(item.designCode || '');
    setGsm(item.gsm || '');
    setWidthMm(item.widthMm || '');
    setShadeLot(item.shadeLot || '');
    setLengthMeters(item.lengthMeters ? String(item.lengthMeters) : '');
    setChemicalType(item.chemicalType || 'Phenol');
    setPackaging(item.packaging || '');
    setBillNo('');
    setNotes(item.notes || '');
    setFormError(null);
    setShowFormModal(true);
  };

  const handleSelectDesignMaster = (designId: string) => {
    const found = designMasters.find((d) => d.id === designId);
    if (!found) return;
    setDesignCode(found.designCode);
    setName(`${found.designCode} ${found.designName} Decor Roll`);
    setItemCode(`DR-${found.designCode.replace(/[^A-Z0-9]/gi, '').slice(0, 10).toUpperCase()}`);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingItem) {
        await updateRawMaterial(editingItem, {
          category,
          itemCode,
          name,
          rollOrBatchNo,
          supplierName,
          unit,
          reorderLevel: Number(reorderLevel) || 0,
          ratePerUnit: Number(ratePerUnit) || 0,
          receivedDate,
          receivedTime,
          storageLocation,
          designCode: category === 'design_roll' ? designCode : '',
          gsm: category === 'chemical' ? '' : gsm,
          widthMm: category === 'chemical' ? '' : widthMm,
          shadeLot: category === 'design_roll' ? shadeLot : '',
          lengthMeters: category === 'chemical' ? 0 : Number(lengthMeters) || 0,
          chemicalType: category === 'chemical' ? chemicalType : '',
          packaging: category === 'chemical' || category === 'other_rm' ? packaging : '',
          notes,
        });
        onNotify(`${name.trim()} updated.`);
      } else {
        await addRawMaterial(uid, {
          category,
          itemCode,
          name,
          rollOrBatchNo,
          supplierName,
          unit,
          openingQty: Number(openingQty) || 0,
          reorderLevel: Number(reorderLevel) || 0,
          ratePerUnit: Number(ratePerUnit) || 0,
          receivedDate,
          receivedTime,
          storageLocation,
          designCode: category === 'design_roll' ? designCode : undefined,
          gsm: category === 'chemical' ? undefined : gsm,
          widthMm: category === 'chemical' ? undefined : widthMm,
          shadeLot: category === 'design_roll' ? shadeLot : undefined,
          lengthMeters: category === 'chemical' ? undefined : Number(lengthMeters) || undefined,
          chemicalType: category === 'chemical' ? chemicalType : undefined,
          packaging: category === 'chemical' || category === 'other_rm' ? packaging : undefined,
          billNo: billNo || undefined,
          notes,
          operatorName,
        });
        onNotify(`Added ${name.trim()} (${openingQty} ${unit}) to Raw Material Stock.`);
      }
      setShowFormModal(false);
      setEditingItem(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save raw material.');
    } finally {
      setSubmitting(false);
    }
  };

  const openInwardModal = (item: RawMaterialItem) => {
    setInwardTarget(item);
    setInwardQty('250');
    setInwardRate(String(item.ratePerUnit));
    setInwardSupplier(item.supplierName);
    setInwardBillNo('');
    setInwardDate(new Date().toISOString().slice(0, 10));
    setInwardTime(getCurrentTimeHHMM());
    setInwardNotes('');
    setFormError(null);
  };

  const handleSaveInward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inwardTarget) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await inwardRawMaterial(uid, inwardTarget, {
        quantity: Number(inwardQty) || 0,
        ratePerUnit: inwardRate !== '' ? Number(inwardRate) : inwardTarget.ratePerUnit,
        supplierName: inwardSupplier,
        billNo: inwardBillNo,
        txDate: inwardDate,
        txTime: inwardTime,
        notes: inwardNotes,
        operatorName,
      });
      onNotify(`Added +${inwardQty} ${inwardTarget.unit} to ${inwardTarget.name}.`);
      setInwardTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record stock inward.');
    } finally {
      setSubmitting(false);
    }
  };

  const openUsageModal = (item: RawMaterialItem) => {
    setUsageTarget(item);
    setUseQty(String(Math.min(50, Math.max(1, item.availableQty))));
    setUseDate(new Date().toISOString().slice(0, 10));
    setUseTime(getCurrentTimeHHMM());
    setUseDepartment(
      item.category === 'chemical' ? 'Resin Kettle Plant' : 'Impregnation / Treater #1'
    );
    setUseShift('Day');
    setUsePressPlanNo('');
    setUseSlipNo('');
    setUseNotes('');
    setFormError(null);
  };

  const handleSaveUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usageTarget) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await recordRawMaterialUsage(uid, usageTarget, {
        quantity: Number(useQty) || 0,
        txDate: useDate,
        txTime: useTime,
        department: useDepartment,
        shift: useShift,
        pressPlanNo: usePressPlanNo,
        operatorName,
        slipNo: useSlipNo,
        notes: useNotes,
      });
      onNotify(`Used ${useQty} ${usageTarget.unit} of ${usageTarget.name} (${useDepartment}).`);
      setUsageTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record usage.');
    } finally {
      setSubmitting(false);
    }
  };

  const openDryerModal = (item: RawMaterialItem) => {
    const isKraft = item.category === 'kraft_roll';
    const suffix = Date.now().toString().slice(-4);
    setDryerTarget(item);
    setDryerRollQty(String(Math.min(isKraft ? 250 : 100, Math.max(1, item.availableQty))));
    setDryerOutputSheets(isKraft ? '450' : '300');
    setDryerMachine(isKraft ? 'Dryer / Treater #2 (Kraft)' : 'Dryer / Treater #1 (Design)');
    setDryerShift('Day');
    setDryerDate(new Date().toISOString().slice(0, 10));
    setDryerTime(getCurrentTimeHHMM());
    setDryerTargetLotId('__new__');
    setDryerNewLotNo(isKraft ? `KHD-${suffix}` : `ACT-${suffix}`);
    setDryerSheetSize('8x4 ft');
    setDryerResinPct(isKraft ? '34%' : '52%');
    setDryerVolatilePct(isKraft ? '5.8%' : '6.2%');
    setDryerLocation(isKraft ? 'Sada Khoda #1 · Stack K-01' : 'AC Room #1 · Rack D-01');
    setDryerChemId('');
    setDryerChemQty('0');
    setDryerNotes('');
    setFormError(null);
  };

  const handleConfirmDryerRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dryerTarget) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const targetExisting =
        dryerTargetLotId !== '__new__'
          ? rawMaterials.find((r) => r.id === dryerTargetLotId) || null
          : null;
      const chemItem = dryerChemId
        ? rawMaterials.find((r) => r.id === dryerChemId) || null
        : null;
      const res = await runDryerBatch(uid, dryerTarget, {
        rollUsedQty: Number(dryerRollQty) || 0,
        outputSheets: Number(dryerOutputSheets) || 0,
        dryerMachine,
        shift: dryerShift,
        txDate: dryerDate,
        txTime: dryerTime,
        operatorName,
        targetExistingItem: targetExisting,
        newLotNo: dryerNewLotNo,
        sheetSize: dryerSheetSize,
        resinPercent: dryerResinPct,
        volatilePercent: dryerVolatilePct,
        storageLocation: dryerLocation,
        roomTemp: resOrDefaultTemp(dryerTarget.category),
        chemicalItem: chemItem,
        chemicalUsedQty: Number(dryerChemQty) || 0,
        notes: dryerNotes,
      });
      onNotify(
        `Dryer run saved: -${dryerRollQty} ${dryerTarget.unit} from ${dryerTarget.rollOrBatchNo} → +${dryerOutputSheets} treated sheets sent to ${
          res.destination === 'sada_khoda' ? 'Sada Khoda (Kraft)' : 'AC Room (Design Paper)'
        }.`
      );
      setDryerTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to complete Dryer run.');
    } finally {
      setSubmitting(false);
    }
  };

  const resOrDefaultTemp = (cat: RawMaterialCategory) =>
    cat === 'kraft_roll' ? '' : '21°C / 45% RH';

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setSubmitting(true);
    try {
      await deleteRawMaterial(deletingItem.id);
      if (viewingId === deletingItem.id) setViewingId(null);
      onNotify(`Deleted ${deletingItem.name}.`);
      setDeletingItem(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete raw material.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    try {
      await seedSampleRawMaterialData(uid, operatorName);
      onNotify('Loaded sample Design Rolls, Kraft Rolls, Chemicals, and AC Room Design Paper stock.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load sample raw materials.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Design Roll Stock</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-indigo-700 tabular-nums">
            {kpis.designQty.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {kpis.designCount} decor paper rolls active
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Kraft Roll Stock</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-800 tabular-nums">
            {kpis.kraftQty.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {kpis.kraftCount} absorbent kraft reels
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Chemical &amp; Resin Stock</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {kpis.chemQty.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {kpis.chemCount} tanks / drums / bags
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total RM Valuation</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(kpis.totalValue)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {kpis.lowCount > 0 ? (
              <span className="text-amber-700 font-medium">{kpis.lowCount} low-stock alerts</span>
            ) : (
              'All RM levels healthy'
            )}
          </div>
        </div>
      </div>

      {/* Empty State Banner with Sample Loader */}
      {rawMaterials.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Start tracking Somya Touch Raw Material ERP Stock
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Add Design Paper Rolls, Kraft Paper Reels, and Chemicals (Phenol, Formaldehyde,
              Melamine), or load realistic factory sample stock to explore immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal('design_roll')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Raw Material
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedSamples()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {seeding ? 'Loading Sample RM...' : 'Load Sample RM & AC Room Data'}
            </button>
          </div>
        </div>
      )}

      {/* Search, Category Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Roll No, Design Code, Kraft GSM, Chemical, Supplier..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-700"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToAcRoom}
              className="px-3 py-2 text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg cursor-pointer"
            >
              AC Room Stock →
            </button>
            <button
              type="button"
              onClick={onGoToUsage}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Usage Log (Using)
            </button>
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Raw Material
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          {(
            [
              { id: 'all', label: 'All Raw Material', count: rmItems.length },
              {
                id: 'design_roll',
                label: 'Design Roll Stock',
                count: rmItems.filter((r) => r.category === 'design_roll').length,
              },
              {
                id: 'kraft_roll',
                label: 'Kraft Roll Stock',
                count: rmItems.filter((r) => r.category === 'kraft_roll').length,
              },
              {
                id: 'chemical',
                label: 'Chemical Stock',
                count: rmItems.filter((r) => r.category === 'chemical').length,
              },
              {
                id: 'other_rm',
                label: 'Overlay / Other',
                count: rmItems.filter((r) => r.category === 'other_rm').length,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                categoryTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  categoryTab === tab.id ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Raw Material Stock Register Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {categoryTab === 'all'
                ? 'Raw Material Stock Register'
                : RAW_MATERIAL_CATEGORY_META[categoryTab].label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any entry to view details &amp; usage history, add inward stock, edit specs, or
              issue to production
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {filteredItems.length} items
          </span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No raw material entries match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Category &amp; Code</th>
                  <th className="py-2.5 px-4 font-medium">Material &amp; Roll / Batch No</th>
                  <th className="py-2.5 px-4 font-medium">Specs / Supplier</th>
                  <th className="py-2.5 px-4 font-medium text-right">Used</th>
                  <th className="py-2.5 px-4 font-medium text-right">Available</th>
                  <th className="py-2.5 px-4 font-medium text-right">Value (₹)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((item) => {
                  const meta = RAW_MATERIAL_CATEGORY_META[item.category];
                  const val = item.availableQty * item.ratePerUnit;
                  const specs = [
                    item.designCode ? `Design: ${item.designCode}` : '',
                    item.gsm || '',
                    item.widthMm || '',
                    item.chemicalType || '',
                    item.packaging || '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setViewingId(item.id)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-semibold border rounded ${meta.badgeBg}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <div className="font-mono font-semibold text-slate-900 mt-1">
                          {item.itemCode}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          Roll/Batch: {item.rollOrBatchNo} · {item.storageLocation}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-700">{specs || '—'}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.supplierName || 'No supplier'} · {formatMfgDate(item.receivedDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {item.usedQty.toLocaleString('en-IN')} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                        <div
                          className={`font-bold tabular-nums ${
                            item.status === 'out_of_stock'
                              ? 'text-red-700'
                              : item.status === 'low_stock'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {item.availableQty.toLocaleString('en-IN')} {item.unit}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Min: {item.reorderLevel} {item.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        <div>{formatCurrency(val)}</div>
                        {item.ratePerUnit > 0 && (
                          <div className="text-[10px] text-slate-400">
                            ₹{item.ratePerUnit}/{item.unit}
                          </div>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {(item.category === 'design_roll' || item.category === 'kraft_roll') && (
                            <button
                              type="button"
                              onClick={() => openDryerModal(item)}
                              disabled={item.availableQty <= 0}
                              title={
                                item.category === 'kraft_roll'
                                  ? 'Load on Dryer → Output to Sada Khoda Stock'
                                  : 'Load on Dryer → Output to AC Room Stock'
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-40 rounded-lg cursor-pointer"
                            >
                              <Wind className="w-3.5 h-3.5" />
                              To Dryer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openUsageModal(item)}
                            disabled={item.availableQty <= 0}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-40 rounded-lg cursor-pointer"
                          >
                            <Flame className="w-3.5 h-3.5" />
                            Use
                          </button>
                          <button
                            type="button"
                            onClick={() => openInwardModal(item)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                            title="Add Inward Stock"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            In
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingId(item.id)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                            title="View Entry"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                            title="Edit Entry"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ENTRY VIEW MODAL */}
      {viewingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewingId(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden shadow-xl flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${RAW_MATERIAL_CATEGORY_META[viewingItem.category].badgeBg}`}
                  >
                    {RAW_MATERIAL_CATEGORY_META[viewingItem.category].label}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {viewingItem.itemCode}
                  </span>
                </div>
                <h3 className="text-base font-display font-semibold text-slate-900 mt-1">
                  {viewingItem.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingId(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <div className="text-slate-500">Opening + Inward</div>
                  <div className="font-mono font-semibold text-slate-900 mt-1">
                    {(viewingItem.openingQty + viewingItem.inwardQty).toLocaleString('en-IN')}{' '}
                    {viewingItem.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Total Used (Using)</div>
                  <div className="font-mono font-semibold text-amber-700 mt-1">
                    {viewingItem.usedQty.toLocaleString('en-IN')} {viewingItem.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Available Stock</div>
                  <div className="font-mono font-bold text-emerald-700 text-sm mt-0.5">
                    {viewingItem.availableQty.toLocaleString('en-IN')} {viewingItem.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Stock Value</div>
                  <div className="font-mono font-bold text-slate-900 text-sm mt-0.5">
                    {formatCurrency(viewingItem.availableQty * viewingItem.ratePerUnit)}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 border border-slate-200 rounded-xl p-4">
                <div>
                  <span className="text-slate-500">Roll / Batch No:</span>{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {viewingItem.rollOrBatchNo}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Storage Location:</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {viewingItem.storageLocation}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Supplier:</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {viewingItem.supplierName || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Received Date &amp; Time:</span>{' '}
                  <span className="font-mono text-slate-900">
                    {formatMfgDate(viewingItem.receivedDate)}{' '}
                    {viewingItem.receivedTime ? `· ${viewingItem.receivedTime}` : ''}
                  </span>
                </div>
                {viewingItem.designCode && (
                  <div>
                    <span className="text-slate-500">Design Code:</span>{' '}
                    <span className="font-semibold text-indigo-700">{viewingItem.designCode}</span>
                  </div>
                )}
                {viewingItem.gsm && (
                  <div>
                    <span className="text-slate-500">GSM / Width:</span>{' '}
                    <span className="font-mono text-slate-900">
                      {viewingItem.gsm} {viewingItem.widthMm ? `· ${viewingItem.widthMm}` : ''}
                    </span>
                  </div>
                )}
                {viewingItem.shadeLot && (
                  <div>
                    <span className="text-slate-500">Shade / Lot:</span>{' '}
                    <span className="font-mono text-slate-900">{viewingItem.shadeLot}</span>
                  </div>
                )}
                {viewingItem.chemicalType && (
                  <div>
                    <span className="text-slate-500">Chemical Type:</span>{' '}
                    <span className="font-semibold text-emerald-700">
                      {viewingItem.chemicalType}
                    </span>
                  </div>
                )}
                {viewingItem.packaging && (
                  <div>
                    <span className="text-slate-500">Packaging:</span>{' '}
                    <span className="text-slate-900">{viewingItem.packaging}</span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">Rate / Reorder Level:</span>{' '}
                  <span className="font-mono text-slate-900">
                    ₹{viewingItem.ratePerUnit}/{viewingItem.unit} · Min {viewingItem.reorderLevel}{' '}
                    {viewingItem.unit}
                  </span>
                </div>
                {viewingItem.notes && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                    <span className="text-slate-500">Notes:</span>{' '}
                    <span className="text-slate-800">{viewingItem.notes}</span>
                  </div>
                )}
              </div>

              {/* Recent Inward & Usage Transactions */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-semibold text-slate-900">
                  Inward &amp; Usage (Using) Ledger ({viewingHistory.length})
                </div>
                {viewingHistory.length === 0 ? (
                  <div className="p-4 text-slate-500 text-center">No transactions logged yet.</div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {viewingHistory.map((tx) => (
                      <div key={tx.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {tx.type === 'usage' ? 'Used (Production)' : 'Stock Inward'} ·{' '}
                            <span className="font-normal text-slate-600">
                              {tx.department || tx.supplierOrOperator}
                            </span>
                            {tx.pressPlanNo ? (
                              <span className="font-mono text-blue-700 ml-1.5">
                                ({tx.pressPlanNo})
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatMfgDate(tx.txDate)} {tx.txTime ? `· ${tx.txTime}` : ''} ·{' '}
                            {tx.notes || tx.supplierOrOperator}
                          </div>
                        </div>
                        <div
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            tx.type === 'usage' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {tx.type === 'usage' ? '-' : '+'}
                          {tx.quantity} {tx.unit}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={viewingItem.availableQty <= 0}
                  onClick={() => openUsageModal(viewingItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-40 rounded-lg cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Record Usage (Using)
                </button>
                <button
                  type="button"
                  onClick={() => openInwardModal(viewingItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  Add Inward
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(viewingItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Entry
                </button>
              </div>
              <button
                type="button"
                onClick={() => setViewingId(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT RAW MATERIAL MODAL */}
      {showFormModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingItem ? `Edit Raw Material — ${editingItem.itemCode}` : 'Add Raw Material Stock'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Design Paper Roll, Kraft Paper Reel, Chemical / Resin, or Overlay Stock
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowFormModal(false);
                  setEditingItem(null);
                }}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Category Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['design_roll', 'kraft_roll', 'chemical', 'other_rm'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      if (editingItem) {
                        setCategory(cat);
                      } else {
                        applyCategoryDefaults(cat);
                      }
                    }}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      category === cat
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {RAW_MATERIAL_CATEGORY_META[cat].shortLabel}
                  </button>
                ))}
              </div>

              {/* Quick Design Master picker for Design Roll */}
              {category === 'design_roll' && designMasters.length > 0 && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg">
                  <label className="block text-xs font-semibold text-indigo-900 mb-1">
                    Quick Pick from Design Master (Optional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => handleSelectDesignMaster(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-indigo-200 rounded-lg"
                  >
                    <option value="">Select Design Master to auto-fill...</option>
                    {designMasters.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.designCode} — {d.designName} ({d.finish})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Item Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={itemCode}
                    onChange={(e) => setItemCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Material / Paper / Chemical Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      category === 'design_roll'
                        ? 'e.g. 1042 SF Burma Teak Decor Paper Roll'
                        : category === 'kraft_roll'
                          ? 'e.g. 180 GSM Absorbent Kraft Paper Reel'
                          : 'e.g. Liquid Phenol 99% / Melamine Powder'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {category === 'chemical' ? 'Batch / Tank No *' : 'Roll / Reel No *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={rollOrBatchNo}
                    onChange={(e) => setRollOrBatchNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier / Mill Name
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g. Shree Decor Mills"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Godown / Bay / Tank Location *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={storageLocation}
                    onChange={(e) => setStorageLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Category-Specific Specs */}
              {category === 'design_roll' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Design Code
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={designCode}
                      onChange={(e) => setDesignCode(e.target.value.toUpperCase())}
                      placeholder="e.g. 1042 SF"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">GSM</label>
                    <input
                      type="text"
                      maxLength={25}
                      value={gsm}
                      onChange={(e) => setGsm(e.target.value)}
                      placeholder="80 GSM"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Width</label>
                    <input
                      type="text"
                      maxLength={25}
                      value={widthMm}
                      onChange={(e) => setWidthMm(e.target.value)}
                      placeholder="1250mm"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Shade / Lot No
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={shadeLot}
                      onChange={(e) => setShadeLot(e.target.value)}
                      placeholder="SH-402A"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {category === 'kraft_roll' && (
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kraft GSM
                    </label>
                    <input
                      type="text"
                      maxLength={25}
                      value={gsm}
                      onChange={(e) => setGsm(e.target.value)}
                      placeholder="180 GSM"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Reel Width
                    </label>
                    <input
                      type="text"
                      maxLength={25}
                      value={widthMm}
                      onChange={(e) => setWidthMm(e.target.value)}
                      placeholder="1260mm"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Length (Meters)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={lengthMeters}
                      onChange={(e) => setLengthMeters(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {category === 'chemical' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Chemical Type
                    </label>
                    <select
                      value={chemicalType}
                      onChange={(e) => setChemicalType(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {CHEMICAL_TYPE_PRESETS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Packaging (Tanker / Drum / Bag)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={packaging}
                      onChange={(e) => setPackaging(e.target.value)}
                      placeholder="e.g. 200L Drum / 25Kg Bag / Tanker"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Quantity, Unit, Rate, Reorder */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {!editingItem && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Opening / Inward Qty *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step="any"
                      value={openingQty}
                      onChange={(e) => setOpeningQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as RawMaterialUnit)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rate (₹ / {unit})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={ratePerUnit}
                    onChange={(e) => setRatePerUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Reorder Level
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Received Date
                  </label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={receivedTime}
                    onChange={(e) => setReceivedTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                {!editingItem && (
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Bill / Challan No
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={billNo}
                      onChange={(e) => setBillNo(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional quality or supplier remarks"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowFormModal(false);
                    setEditingItem(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Saving...'
                    : editingItem
                      ? 'Save Changes'
                      : 'Add Raw Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INWARD STOCK-IN MODAL */}
      {inwardTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Add Inward Raw Material</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {inwardTarget.name} ({inwardTarget.rollOrBatchNo})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInwardTarget(null)}
                className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInward} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Add Qty ({inwardTarget.unit}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="any"
                    value={inwardQty}
                    onChange={(e) => setInwardQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Rate (₹/{inwardTarget.unit})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={inwardRate}
                    onChange={(e) => setInwardRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={inwardDate}
                    onChange={(e) => setInwardDate(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={inwardTime}
                    onChange={(e) => setInwardTime(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Supplier</label>
                  <input
                    type="text"
                    value={inwardSupplier}
                    onChange={(e) => setInwardSupplier(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bill / Challan No</label>
                  <input
                    type="text"
                    value={inwardBillNo}
                    onChange={(e) => setInwardBillNo(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={inwardNotes}
                  onChange={(e) => setInwardNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              {formError && <p className="text-red-700">{formError}</p>}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInwardTarget(null)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Adding...' : 'Add Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK USAGE (USING) MODAL */}
      {usageTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Record Raw Material Usage (Using)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {usageTarget.name} · Avail: {usageTarget.availableQty} {usageTarget.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUsageTarget(null)}
                className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUsage} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Used Qty ({usageTarget.unit}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    max={usageTarget.availableQty}
                    step="any"
                    value={useQty}
                    onChange={(e) => setUseQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Shift</label>
                  <select
                    value={useShift}
                    onChange={(e) => setUseShift(e.target.value as PressShift)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Day">Day Shift</option>
                    <option value="Night">Night Shift</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Machine / Plant Department *
                </label>
                <select
                  value={useDepartment}
                  onChange={(e) => setUseDepartment(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {USAGE_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={useDate}
                    onChange={(e) => setUseDate(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={useTime}
                    onChange={(e) => setUseTime(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Press Plan / Load No
                  </label>
                  <input
                    type="text"
                    list="rm-press-plans-list"
                    value={usePressPlanNo}
                    onChange={(e) => setUsePressPlanNo(e.target.value.toUpperCase())}
                    placeholder="Optional"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                  <datalist id="rm-press-plans-list">
                    {pressPlans.slice(0, 20).map((p) => (
                      <option key={p.id} value={p.loadNo}>
                        {p.planNo} · {p.designCode}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Issue Slip No</label>
                  <input
                    type="text"
                    value={useSlipNo}
                    onChange={(e) => setUseSlipNo(e.target.value.toUpperCase())}
                    placeholder="Optional"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Usage Notes</label>
                <input
                  type="text"
                  value={useNotes}
                  onChange={(e) => setUseNotes(e.target.value)}
                  placeholder="e.g. Kettle Batch #4 / Treater Line run"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {formError && <p className="text-red-700">{formError}</p>}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUsageTarget(null)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Recording...' : 'Confirm Usage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DRYER / TREATER TRANSFER MODAL (Design Roll -> AC Room | Kraft Roll -> Sada Khoda) */}
      {dryerTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Load Roll on Dryer / Treater Machine
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {dryerTarget.name} ({dryerTarget.rollOrBatchNo}) · Avail:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {dryerTarget.availableQty} {dryerTarget.unit}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDryerTarget(null)}
                className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmDryerRun}
              className="p-5 space-y-3.5 text-xs max-h-[82vh] overflow-y-auto"
            >
              <div
                className={`p-3 rounded-lg border font-medium ${
                  dryerTarget.category === 'kraft_roll'
                    ? 'bg-orange-50 border-orange-200 text-orange-900'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
                }`}
              >
                {dryerTarget.category === 'kraft_roll'
                  ? 'Kraft Roll → Dryer / Treater → Output goes directly to Sada Khoda Stock (Treated Kraft Sheets)'
                  : 'Design Roll → Dryer / Treater → Output goes directly to AC Room Stock (Conditioned Design Paper Sheets)'}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Roll Qty Loaded on Dryer ({dryerTarget.unit}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0.1}
                    max={dryerTarget.availableQty}
                    step="any"
                    value={dryerRollQty}
                    onChange={(e) => setDryerRollQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Treated Output Sheets Produced *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step={1}
                    value={dryerOutputSheets}
                    onChange={(e) => setDryerOutputSheets(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Dryer / Treater</label>
                  <select
                    value={dryerMachine}
                    onChange={(e) => setDryerMachine(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Dryer / Treater #1 (Design)">Dryer / Treater #1 (Design)</option>
                    <option value="Dryer / Treater #2 (Kraft)">Dryer / Treater #2 (Kraft)</option>
                    <option value="Dryer / Treater #3">Dryer / Treater #3</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={dryerDate}
                    onChange={(e) => setDryerDate(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={dryerTime}
                    onChange={(e) => setDryerTime(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Destination Lot (Existing or New AC Room / Sada Khoda lot) */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {dryerTarget.category === 'kraft_roll'
                      ? 'Sada Khoda Destination Stack'
                      : 'AC Room Destination Lot'}
                  </label>
                  <select
                    value={dryerTargetLotId}
                    onChange={(e) => setDryerTargetLotId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="__new__">
                      + Create New{' '}
                      {dryerTarget.category === 'kraft_roll'
                        ? 'Sada Khoda Treated Kraft Lot'
                        : 'AC Room Design Paper Lot'}
                    </option>
                    {rawMaterials
                      .filter(
                        (r) =>
                          r.category ===
                          (dryerTarget.category === 'kraft_roll' ? 'sada_khoda' : 'ac_room')
                      )
                      .map((lot) => (
                        <option key={lot.id} value={lot.id}>
                          Add to existing: {lot.rollOrBatchNo} — {lot.name} (Avail:{' '}
                          {lot.availableQty} {lot.unit})
                        </option>
                      ))}
                  </select>
                </div>

                {dryerTargetLotId === '__new__' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">New Lot No</label>
                      <input
                        type="text"
                        value={dryerNewLotNo}
                        onChange={(e) => setDryerNewLotNo(e.target.value.toUpperCase())}
                        className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Sheet Size</label>
                      <input
                        type="text"
                        value={dryerSheetSize}
                        onChange={(e) => setDryerSheetSize(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Resin %</label>
                      <input
                        type="text"
                        value={dryerResinPct}
                        onChange={(e) => setDryerResinPct(e.target.value)}
                        className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Rack / Stack</label>
                      <input
                        type="text"
                        value={dryerLocation}
                        onChange={(e) => setDryerLocation(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Chemical Used in Dryer */}
              {chemicalItems.length > 0 && (
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">
                      Optional: Chemical / Resin Used in Dryer
                    </label>
                    <select
                      value={dryerChemId}
                      onChange={(e) => setDryerChemId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">None / Record chemical separately</option>
                      {chemicalItems.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Avail: {c.availableQty} {c.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Chem Qty (kg)</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={!dryerChemId}
                      value={dryerChemQty}
                      onChange={(e) => setDryerChemQty(e.target.value)}
                      className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Shift</label>
                  <select
                    value={dryerShift}
                    onChange={(e) => setDryerShift(e.target.value as PressShift)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Day">Day Shift</option>
                    <option value="Night">Night Shift</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Dryer Notes</label>
                  <input
                    type="text"
                    value={dryerNotes}
                    onChange={(e) => setDryerNotes(e.target.value)}
                    placeholder="Optional speed, resin viscosity, or batch note"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDryerTarget(null)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Saving Dryer Run...'
                    : dryerTarget.category === 'kraft_roll'
                      ? 'Send to Sada Khoda'
                      : 'Send to AC Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Delete Raw Material Entry?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Delete <span className="font-semibold text-slate-900">{deletingItem.name}</span> (
              <span className="font-mono">{deletingItem.rollOrBatchNo}</span>)? This action cannot
              be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
