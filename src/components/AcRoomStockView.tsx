import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Eye,
  Factory,
  Layers,
  Pencil,
  Plus,
  Search,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import {
  addRawMaterial,
  deleteRawMaterial,
  inwardRawMaterial,
  sendAcRoomToPressPlan,
  suggestKraftSheetsPerLaminate,
  updateRawMaterial,
} from '../lib/rawMaterialService';
import { formatMfgDate, getCurrentTimeHHMM } from '../lib/stockService';
import type { MasterLists } from './MasterAttributesPanel';
import {
  AC_ROOM_PAPER_TYPES,
  type AcRoomPaperType,
  type DesignMaster,
  type PressPlan,
  type PressShift,
  type RawMaterialItem,
  type RawMaterialTransaction,
  type RawMaterialUnit,
} from '../types/inventory';

interface AcRoomStockViewProps {
  uid: string;
  rawMaterials: RawMaterialItem[];
  rmTransactions: RawMaterialTransaction[];
  designMasters: DesignMaster[];
  masterLists: MasterLists;
  pressPlans: PressPlan[];
  operatorName: string;
  onGoToRawMaterial: () => void;
  onGoToPressPlanning: () => void;
  onNotify: (msg: string) => void;
}

type RoomTab = 'ac_room' | 'sada_khoda';

function getDaysUntilExpiry(expiryDate?: string): number | null {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiryDate}T00:00:00`);
  return Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function AcRoomStockView({
  uid,
  rawMaterials,
  rmTransactions,
  designMasters,
  masterLists,
  pressPlans,
  operatorName,
  onGoToRawMaterial,
  onGoToPressPlanning,
  onNotify,
}: AcRoomStockViewProps) {
  const acItems = useMemo(
    () => rawMaterials.filter((r) => r.category === 'ac_room'),
    [rawMaterials]
  );
  const khodaItems = useMemo(
    () => rawMaterials.filter((r) => r.category === 'sada_khoda'),
    [rawMaterials]
  );

  const [roomTab, setRoomTab] = useState<RoomTab>('ac_room');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState<RawMaterialItem | null>(null);
  const [inwardTarget, setInwardTarget] = useState<RawMaterialItem | null>(null);
  const [pressModalOpen, setPressModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<RawMaterialItem | null>(null);

  // Add / Edit Room Stock form state
  const [formRoom, setFormRoom] = useState<RoomTab>('ac_room');
  const [acPaperType, setAcPaperType] = useState<AcRoomPaperType>('treated_design');
  const [itemCode, setItemCode] = useState('');
  const [designCode, setDesignCode] = useState('');
  const [name, setName] = useState('');
  const [rollOrBatchNo, setRollOrBatchNo] = useState('');
  const [dryerSource, setDryerSource] = useState('Dryer / Treater #1');
  const [sheetSize, setSheetSize] = useState(masterLists.sheetSizes[0] || '8x4 ft');
  const [gsm, setGsm] = useState('80 GSM');
  const [shadeLot, setShadeLot] = useState('');
  const [resinPercent, setResinPercent] = useState('52%');
  const [volatilePercent, setVolatilePercent] = useState('6.2%');
  const [roomTemp, setRoomTemp] = useState('21°C / 45% RH');
  const [storageLocation, setStorageLocation] = useState('AC Room #1 · Rack D-01');
  const [unit, setUnit] = useState<RawMaterialUnit>('sheet');
  const [openingQty, setOpeningQty] = useState('500');
  const [reorderLevel, setReorderLevel] = useState('150');
  const [ratePerUnit, setRatePerUnit] = useState('65');
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [receivedTime, setReceivedTime] = useState(getCurrentTimeHHMM());
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Dryer Inward state
  const [inwardQty, setInwardQty] = useState('300');
  const [inwardDate, setInwardDate] = useState(new Date().toISOString().slice(0, 10));
  const [inwardTime, setInwardTime] = useState(getCurrentTimeHHMM());
  const [inwardNotes, setInwardNotes] = useState('');

  // Send to Press Plan (AC Room Design Paper + Sada Khoda Kraft sheet-wise)
  const [selectedAcId, setSelectedAcId] = useState('');
  const [selectedKhodaId, setSelectedKhodaId] = useState('');
  const [planNo, setPlanNo] = useState('');
  const [loadNo, setLoadNo] = useState('');
  const [pressMachine, setPressMachine] = useState('Press #1');
  const [pressShift, setPressShift] = useState<PressShift>('Day');
  const [pressDate, setPressDate] = useState(new Date().toISOString().slice(0, 10));
  const [pressTime, setPressTime] = useState(getCurrentTimeHHMM());
  const [pressDesignCode, setPressDesignCode] = useState('');
  const [pressDesignName, setPressDesignName] = useState('');
  const [pressFinish, setPressFinish] = useState(masterLists.finishes[0] || 'Suede (SF)');
  const [pressThickness, setPressThickness] = useState(masterLists.thicknesses[0] || '1.0mm');
  const [pressSheetSize, setPressSheetSize] = useState(masterLists.sheetSizes[0] || '8x4 ft');
  const [pressPlannedSheets, setPressPlannedSheets] = useState('120');
  const [kraftPerSheet, setKraftPerSheet] = useState('4');
  const [pressRack, setPressRack] = useState('Rack A-01');
  const [pressNotes, setPressNotes] = useState('');

  const allConditioned = useMemo(() => [...acItems, ...khodaItems], [acItems, khodaItems]);

  const viewingItem = useMemo(
    () => (viewingId ? allConditioned.find((i) => i.id === viewingId) || null : null),
    [allConditioned, viewingId]
  );

  const viewingHistory = useMemo(
    () =>
      viewingItem
        ? rmTransactions.filter((t) => t.rawMaterialId === viewingItem.id).slice(0, 20)
        : [],
    [viewingItem, rmTransactions]
  );

  const kpis = useMemo(() => {
    const acDesignSheets = acItems.reduce((s, i) => s + i.availableQty, 0);
    const khodaKraftSheets = khodaItems.reduce((s, i) => s + i.availableQty, 0);
    const totalUsedPress = allConditioned.reduce((s, i) => s + i.usedQty, 0);
    let alerts = 0;
    for (const item of allConditioned) {
      const daysLeft = item.category === 'ac_room' ? getDaysUntilExpiry(item.expiryDate) : null;
      if (
        item.status === 'low_stock' ||
        item.status === 'out_of_stock' ||
        (daysLeft !== null && daysLeft <= 7)
      ) {
        alerts += 1;
      }
    }
    return { acDesignSheets, khodaKraftSheets, totalUsedPress, alerts };
  }, [acItems, khodaItems, allConditioned]);

  const activeList = roomTab === 'ac_room' ? acItems : khodaItems;

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(
      (item) =>
        item.itemCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.rollOrBatchNo.toLowerCase().includes(q) ||
        (item.designCode || '').toLowerCase().includes(q) ||
        (item.gsm || '').toLowerCase().includes(q) ||
        (item.shadeLot || '').toLowerCase().includes(q) ||
        item.storageLocation.toLowerCase().includes(q)
    );
  }, [activeList, searchTerm]);

  const selectedAcLot = useMemo(
    () => acItems.find((i) => i.id === selectedAcId) || null,
    [acItems, selectedAcId]
  );
  const selectedKhodaLot = useMemo(
    () => khodaItems.find((i) => i.id === selectedKhodaId) || null,
    [khodaItems, selectedKhodaId]
  );

  const openCreateModal = (targetRoom: RoomTab = roomTab) => {
    const suffix = Date.now().toString().slice(-4);
    const isKhoda = targetRoom === 'sada_khoda';
    const defaultExpiry = new Date();
    defaultExpiry.setDate(defaultExpiry.getDate() + 30);

    setEditingItem(null);
    setFormRoom(targetRoom);
    setAcPaperType(isKhoda ? 'treated_kraft' : 'treated_design');
    setItemCode(isKhoda ? `SK-${suffix}` : `AC-${suffix}`);
    setDesignCode('');
    setName(isKhoda ? '180 GSM Treated Kraft Core Paper' : '');
    setRollOrBatchNo(isKhoda ? `KHD-${suffix}` : `ACT-${suffix}`);
    setDryerSource(isKhoda ? 'Dryer / Treater #2 (Kraft)' : 'Dryer / Treater #1 (Design)');
    setSheetSize(masterLists.sheetSizes[0] || '8x4 ft');
    setGsm(isKhoda ? '180 GSM' : '80 GSM');
    setShadeLot('');
    setResinPercent(isKhoda ? '34%' : '52%');
    setVolatilePercent(isKhoda ? '5.8%' : '6.2%');
    setRoomTemp(isKhoda ? 'Normal Room' : '21°C / 45% RH');
    setStorageLocation(isKhoda ? 'Sada Khoda #1 · Stack K-01' : 'AC Room #1 · Rack D-01');
    setUnit('sheet');
    setOpeningQty(isKhoda ? '2000' : '500');
    setReorderLevel(isKhoda ? '600' : '150');
    setRatePerUnit(isKhoda ? '24' : '65');
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setReceivedTime(getCurrentTimeHHMM());
    setExpiryDate(isKhoda ? '' : defaultExpiry.toISOString().slice(0, 10));
    setNotes('');
    setFormError(null);
    setShowFormModal(true);
  };

  const openEditModal = (item: RawMaterialItem) => {
    const isKhoda = item.category === 'sada_khoda';
    setEditingItem(item);
    setFormRoom(isKhoda ? 'sada_khoda' : 'ac_room');
    setAcPaperType(item.acPaperType || (isKhoda ? 'treated_kraft' : 'treated_design'));
    setItemCode(item.itemCode);
    setDesignCode(item.designCode || '');
    setName(item.name);
    setRollOrBatchNo(item.rollOrBatchNo);
    setDryerSource(item.supplierName || 'Dryer / Treater #1');
    setSheetSize(item.sheetSize || masterLists.sheetSizes[0] || '8x4 ft');
    setGsm(item.gsm || '');
    setShadeLot(item.shadeLot || '');
    setResinPercent(item.resinPercent || '');
    setVolatilePercent(item.volatilePercent || '');
    setRoomTemp(item.roomTemp || (isKhoda ? 'Normal Room' : '21°C / 45% RH'));
    setStorageLocation(item.storageLocation);
    setUnit(item.unit);
    setOpeningQty(String(item.availableQty));
    setReorderLevel(String(item.reorderLevel));
    setRatePerUnit(String(item.ratePerUnit));
    setReceivedDate(item.receivedDate);
    setReceivedTime(item.receivedTime || getCurrentTimeHHMM());
    setExpiryDate(item.expiryDate || '');
    setNotes(item.notes || '');
    setFormError(null);
    setShowFormModal(true);
  };

  const applyAcLotToPressForm = (lot: RawMaterialItem) => {
    setSelectedAcId(lot.id);
    const matchedDesign = lot.designCode
      ? designMasters.find((d) => d.designCode.toLowerCase() === lot.designCode!.toLowerCase())
      : undefined;
    setPressDesignCode(lot.designCode || matchedDesign?.designCode || lot.itemCode);
    setPressDesignName(
      matchedDesign?.designName ||
        lot.name.replace(/\s*\(?(Melamine|Treated|Design Paper).*$/i, '').trim() ||
        lot.name
    );
    if (matchedDesign) {
      setPressFinish(matchedDesign.finish);
      setPressThickness(matchedDesign.thickness);
      setPressSheetSize(matchedDesign.sheetSize);
      setKraftPerSheet(String(suggestKraftSheetsPerLaminate(matchedDesign.thickness)));
      if (matchedDesign.defaultRack) setPressRack(matchedDesign.defaultRack);
    } else if (lot.sheetSize) {
      setPressSheetSize(lot.sheetSize);
    }
    const maxCap = Math.min(120, Math.max(1, Math.floor(lot.availableQty)));
    setPressPlannedSheets(String(maxCap));
  };

  const openSendToPressModal = (sourceItem: RawMaterialItem) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextNum = String(pressPlans.length + 1).padStart(2, '0');
    const ym = `${todayIso.slice(2, 4)}${todayIso.slice(5, 7)}`;

    setPlanNo(`PP-${ym}-${nextNum}`);
    setLoadNo(`LD-${ym}-${nextNum}`);
    setPressMachine('Press #1');
    setPressShift('Day');
    setPressDate(todayIso);
    setPressTime(getCurrentTimeHHMM());
    setPressNotes('');
    setFormError(null);

    const defaultAc =
      sourceItem.category === 'ac_room'
        ? sourceItem
        : acItems.find((a) => a.availableQty > 0) || null;
    const defaultKhoda =
      sourceItem.category === 'sada_khoda'
        ? sourceItem
        : khodaItems.find((k) => k.availableQty > 0) || null;

    setSelectedKhodaId(defaultKhoda?.id || '');
    if (defaultAc) {
      applyAcLotToPressForm(defaultAc);
    } else {
      setSelectedAcId('');
      const fallbackDesign = designMasters[0];
      setPressDesignCode(fallbackDesign?.designCode || '');
      setPressDesignName(fallbackDesign?.designName || '');
      const th = fallbackDesign?.thickness || masterLists.thicknesses[0] || '1.0mm';
      setPressThickness(th);
      setKraftPerSheet(String(suggestKraftSheetsPerLaminate(th)));
      setPressPlannedSheets('120');
    }
    setPressModalOpen(true);
  };

  const handlePickDesignMaster = (designId: string) => {
    const d = designMasters.find((m) => m.id === designId);
    if (!d) return;
    setDesignCode(d.designCode);
    setName(`${d.designCode} ${d.designName} Design Paper`);
    setSheetSize(d.sheetSize || masterLists.sheetSizes[0] || '8x4 ft');
    setItemCode(`AC-${d.designCode.replace(/[^A-Z0-9]/gi, '').slice(0, 10).toUpperCase()}`);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingItem) {
        await updateRawMaterial(editingItem, {
          category: formRoom,
          itemCode,
          name,
          rollOrBatchNo,
          supplierName: dryerSource,
          unit,
          reorderLevel: Number(reorderLevel) || 0,
          ratePerUnit: Number(ratePerUnit) || 0,
          receivedDate,
          receivedTime,
          storageLocation,
          designCode: formRoom === 'ac_room' ? designCode : '',
          gsm,
          shadeLot: formRoom === 'ac_room' ? shadeLot : '',
          acPaperType,
          sheetSize,
          resinPercent,
          volatilePercent,
          expiryDate: formRoom === 'ac_room' ? expiryDate : '',
          roomTemp: formRoom === 'ac_room' ? roomTemp : '',
          notes,
        });
        onNotify(`Updated ${name.trim()}.`);
      } else {
        await addRawMaterial(uid, {
          category: formRoom,
          itemCode,
          name,
          rollOrBatchNo,
          supplierName: dryerSource,
          unit,
          openingQty: Number(openingQty) || 0,
          reorderLevel: Number(reorderLevel) || 0,
          ratePerUnit: Number(ratePerUnit) || 0,
          receivedDate,
          receivedTime,
          storageLocation,
          designCode: formRoom === 'ac_room' && designCode ? designCode : undefined,
          gsm: gsm || undefined,
          shadeLot: formRoom === 'ac_room' && shadeLot ? shadeLot : undefined,
          acPaperType,
          sheetSize: sheetSize || undefined,
          resinPercent: resinPercent || undefined,
          volatilePercent: volatilePercent || undefined,
          expiryDate: formRoom === 'ac_room' && expiryDate ? expiryDate : undefined,
          roomTemp: formRoom === 'ac_room' && roomTemp ? roomTemp : undefined,
          notes,
          operatorName,
        });
        onNotify(
          `Added ${openingQty} ${unit} of ${name.trim()} to ${
            formRoom === 'sada_khoda' ? 'Sada Khoda Stock' : 'AC Room Stock'
          }.`
        );
      }
      setShowFormModal(false);
      setEditingItem(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save stock entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveInward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inwardTarget) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await inwardRawMaterial(uid, inwardTarget, {
        quantity: Number(inwardQty) || 0,
        txDate: inwardDate,
        txTime: inwardTime,
        supplierName: inwardTarget.supplierName || 'Dryer / Treater',
        notes:
          inwardNotes ||
          `Treated sheets received from Dryer into ${
            inwardTarget.category === 'sada_khoda' ? 'Sada Khoda' : 'AC Room'
          }`,
        operatorName,
      });
      onNotify(`Added +${inwardQty} ${inwardTarget.unit} to ${inwardTarget.name}.`);
      setInwardTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add Dryer inward.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePressPlanFromRooms = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const qty = Math.max(1, Math.floor(Number(pressPlannedSheets) || 0));
    const kps = Math.max(1, Math.round(Number(kraftPerSheet) || 3));
    if (!selectedAcLot && !selectedKhodaLot) {
      setFormError('Select at least an AC Room Design Paper lot or Sada Khoda Treated Kraft lot.');
      return;
    }
    setSubmitting(true);
    try {
      await sendAcRoomToPressPlan(uid, selectedAcLot, {
        planNo,
        loadNo,
        pressMachine,
        shift: pressShift,
        mfgDate: pressDate,
        pressTime,
        operatorName,
        designCode: pressDesignCode,
        designName: pressDesignName,
        finish: pressFinish,
        thickness: pressThickness,
        sheetSize: pressSheetSize,
        plannedSheets: qty,
        designPaperSheets: qty,
        kraftItem: selectedKhodaLot,
        kraftPerSheet: kps,
        kraftSheetsUsed: qty * kps,
        rackLocationA: pressRack,
        notes: pressNotes,
      });
      const deductedParts: string[] = [];
      if (selectedAcLot) deductedParts.push(`AC Room -${qty} sh`);
      if (selectedKhodaLot) deductedParts.push(`Sada Khoda -${qty * kps} sh`);
      onNotify(
        `Press Plan ${planNo.toUpperCase()} (${loadNo.toUpperCase()}) created! Deducted ${deductedParts.join(' & ')}.`
      );
      setPressModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to send to Press Planning.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setSubmitting(true);
    try {
      await deleteRawMaterial(deletingItem.id);
      if (viewingId === deletingItem.id) setViewingId(null);
      onNotify(`Deleted ${deletingItem.name}.`);
      setDeletingItem(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const plannedNum = Math.max(0, Math.floor(Number(pressPlannedSheets) || 0));
  const kpsNum = Math.max(1, Math.round(Number(kraftPerSheet) || 3));
  const totalKraftNeeded = plannedNum * kpsNum;

  return (
    <div className="space-y-5">
      {/* 4-Column Flat KPI Strip: AC Room Design Paper + Sada Khoda Kraft + Press Used + Alerts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">AC Room — Design Paper</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-sky-700 tabular-nums">
            {kpis.acDesignSheets.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Treated sheets across {acItems.length} AC Room lots
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Sada Khoda — Treated Kraft</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-orange-800 tabular-nums">
            {kpis.khodaKraftSheets.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Treated sheets across {khodaItems.length} Khoda stacks
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Issued to Press Loads</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {kpis.totalUsedPress.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Sheet-wise deducted into Press Planning
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Low / Shelf-Life Alerts</div>
          <div
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              kpis.alerts > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.alerts}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {kpis.alerts > 0 ? 'Check low stock or expiry' : 'All rooms stocked & ready'}
          </div>
        </div>
      </div>

      {/* Room Selector & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Primary Room Switcher: AC Room (Design Paper) vs Sada Khoda (Treated Kraft) */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setRoomTab('ac_room')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                roomTab === 'ac_room'
                  ? 'bg-sky-700 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Snowflake className="w-3.5 h-3.5" />
              AC Room (Design Paper)
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  roomTab === 'ac_room' ? 'text-sky-200' : 'text-slate-400'
                }`}
              >
                {acItems.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setRoomTab('sada_khoda')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                roomTab === 'sada_khoda'
                  ? 'bg-orange-700 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Sada Khoda (Treated Kraft)
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  roomTab === 'sada_khoda' ? 'text-orange-200' : 'text-slate-400'
                }`}
              >
                {khodaItems.length}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToRawMaterial}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              ← Raw Rolls / Dryer
            </button>
            <button
              type="button"
              onClick={onGoToPressPlanning}
              className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
            >
              Press Planning →
            </button>
            <button
              type="button"
              onClick={() => openCreateModal(roomTab)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {roomTab === 'ac_room' ? 'Add AC Room Design Paper' : 'Add Sada Khoda Kraft'}
            </button>
          </div>
        </div>

        <div className="relative max-w-md pt-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-[55%] -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              roomTab === 'ac_room'
                ? 'Search Design Code, Paper Name, AC Lot, Shade, Rack...'
                : 'Search Kraft GSM, Khoda Lot No, Stack Location...'
            }
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-700"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-[55%] -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Register Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {roomTab === 'ac_room' ? (
              <Snowflake className="w-4 h-4 text-sky-600" />
            ) : (
              <Layers className="w-4 h-4 text-orange-700" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {roomTab === 'ac_room'
                  ? 'AC Room Stock — Dryer-Treated Design Paper (Ready for Press Plan)'
                  : 'Sada Khoda Stock — Dryer-Treated Kraft Paper (Sheet-Wise Press Core)'}
              </h2>
              <p className="text-xs text-slate-500">
                {roomTab === 'ac_room'
                  ? 'Design paper from Dryer stored in AC Room · Click "To Press Plan" to create a Press Load & deduct both Design Paper + Sada Khoda Kraft sheet-wise'
                  : 'Phenolic treated kraft from Dryer stored in Sada Khoda · Deducted sheet-wise (3–4 sheets per laminate) when a Press Load is planned'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
            {filteredItems.length} lots
          </span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              {roomTab === 'ac_room'
                ? 'No AC Room Design Paper lots yet'
                : 'No Sada Khoda Treated Kraft stacks yet'}
            </p>
            <p className="text-xs text-slate-500">
              {roomTab === 'ac_room'
                ? 'Run a Design Paper Roll through Dryer (in Raw Material Stock) or add treated Design Paper directly here.'
                : 'Run a Kraft Paper Roll through Dryer (in Raw Material Stock) or add treated Kraft sheets directly here.'}
            </p>
            <button
              type="button"
              onClick={() => openCreateModal(roomTab)}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {roomTab === 'ac_room' ? 'Add AC Room Design Paper' : 'Add Sada Khoda Kraft'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Lot No &amp; Type</th>
                  <th className="py-2.5 px-4 font-medium">
                    {roomTab === 'ac_room' ? 'Design Paper & Shade' : 'Treated Kraft Spec'}
                  </th>
                  <th className="py-2.5 px-4 font-medium">Resin / GSM / Size</th>
                  <th className="py-2.5 px-4 font-medium">
                    {roomTab === 'ac_room' ? 'AC Room Rack & Expiry' : 'Sada Khoda Stack'}
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">Used (Press)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Available</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((item) => {
                  const pMeta =
                    AC_ROOM_PAPER_TYPES[
                      item.acPaperType ||
                        (item.category === 'sada_khoda' ? 'treated_kraft' : 'treated_design')
                    ];
                  const daysLeft =
                    item.category === 'ac_room' ? getDaysUntilExpiry(item.expiryDate) : null;

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setViewingId(item.id)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-semibold border rounded ${pMeta.badgeBg}`}
                        >
                          {pMeta.shortLabel}
                        </span>
                        <div className="font-mono font-semibold text-slate-900 mt-1">
                          {item.rollOrBatchNo}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {formatMfgDate(item.receivedDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {item.designCode ? (
                            <span className="text-indigo-700 mr-1.5">{item.designCode}</span>
                          ) : null}
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {[
                            item.shadeLot ? `Shade: ${item.shadeLot}` : '',
                            item.supplierName || '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        <div>{[item.gsm, item.sheetSize].filter(Boolean).join(' · ') || '—'}</div>
                        {(item.resinPercent || item.volatilePercent) && (
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            RC: {item.resinPercent || '—'} · VC: {item.volatilePercent || '—'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-800">{item.storageLocation}</div>
                        <div className="text-[11px] font-mono mt-0.5">
                          {item.category === 'ac_room' && item.expiryDate ? (
                            <span
                              className={
                                daysLeft !== null && daysLeft <= 0
                                  ? 'text-red-700 font-semibold'
                                  : daysLeft !== null && daysLeft <= 7
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-slate-500'
                              }
                            >
                              Exp: {formatMfgDate(item.expiryDate)}
                              {daysLeft !== null && daysLeft <= 7
                                ? daysLeft <= 0
                                  ? ' (Expired)'
                                  : ` (${daysLeft}d left)`
                                : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              {item.category === 'sada_khoda'
                                ? 'Normal Kraft Khoda'
                                : item.roomTemp || '21°C / 45% RH'}
                            </span>
                          )}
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
                                : item.category === 'sada_khoda'
                                  ? 'text-orange-800'
                                  : 'text-sky-700'
                          }`}
                        >
                          {item.availableQty.toLocaleString('en-IN')} {item.unit}
                        </div>
                        <div className="text-[10px] text-slate-400">Min: {item.reorderLevel}</div>
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={item.availableQty <= 0}
                            onClick={() => openSendToPressModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-40 rounded-lg cursor-pointer"
                            title="Create Press Plan & deduct sheet-wise from AC Room + Sada Khoda"
                          >
                            <Factory className="w-3.5 h-3.5" />
                            To Press Plan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInwardTarget(item);
                              setInwardQty(item.category === 'sada_khoda' ? '500' : '300');
                              setInwardDate(new Date().toISOString().slice(0, 10));
                              setInwardTime(getCurrentTimeHHMM());
                              setInwardNotes('');
                              setFormError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                            title="Receive Treated Batch from Dryer"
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
            <div
              className={`px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 ${
                viewingItem.category === 'sada_khoda' ? 'bg-orange-50/70' : 'bg-sky-50/70'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${
                      viewingItem.category === 'sada_khoda'
                        ? 'bg-orange-100 border-orange-200 text-orange-900'
                        : 'bg-sky-100 border-sky-200 text-sky-900'
                    }`}
                  >
                    {viewingItem.category === 'sada_khoda'
                      ? 'Sada Khoda — Treated Kraft'
                      : 'AC Room — Design Paper'}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {viewingItem.rollOrBatchNo}
                  </span>
                </div>
                <h3 className="text-base font-display font-semibold text-slate-900 mt-1">
                  {viewingItem.designCode ? `${viewingItem.designCode} — ` : ''}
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
                  <div className="text-slate-500">Total from Dryer</div>
                  <div className="font-mono font-semibold text-slate-900 mt-1">
                    {(viewingItem.openingQty + viewingItem.inwardQty).toLocaleString('en-IN')}{' '}
                    {viewingItem.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Used in Press Loads</div>
                  <div className="font-mono font-semibold text-amber-700 mt-1">
                    {viewingItem.usedQty.toLocaleString('en-IN')} {viewingItem.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Available Stock</div>
                  <div className="font-mono font-bold text-sky-700 text-sm mt-0.5">
                    {viewingItem.availableQty.toLocaleString('en-IN')} {viewingItem.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Storage Location</div>
                  <div className="font-semibold text-slate-900 mt-1">
                    {viewingItem.storageLocation}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 border border-slate-200 rounded-xl p-4">
                <div>
                  <span className="text-slate-500">Dryer / Treater Source:</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {viewingItem.supplierName || 'Dryer / Treater'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Size / GSM:</span>{' '}
                  <span className="font-mono text-slate-900">
                    {viewingItem.sheetSize || '8x4 ft'} · {viewingItem.gsm || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Resin % / Volatile %:</span>{' '}
                  <span className="font-mono text-slate-900">
                    {viewingItem.resinPercent || '—'} / {viewingItem.volatilePercent || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Treated Date &amp; Time:</span>{' '}
                  <span className="font-mono text-slate-900">
                    {formatMfgDate(viewingItem.receivedDate)}{' '}
                    {viewingItem.receivedTime ? `· ${viewingItem.receivedTime}` : ''}
                  </span>
                </div>
                {viewingItem.category === 'ac_room' && (
                  <>
                    <div>
                      <span className="text-slate-500">AC Room Temp / RH:</span>{' '}
                      <span className="font-mono text-slate-900">
                        {viewingItem.roomTemp || '21°C / 45% RH'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Shelf Life / Expiry:</span>{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {viewingItem.expiryDate ? formatMfgDate(viewingItem.expiryDate) : 'Not set'}
                      </span>
                    </div>
                  </>
                )}
                {viewingItem.notes && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                    <span className="text-slate-500">Notes:</span>{' '}
                    <span className="text-slate-800">{viewingItem.notes}</span>
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-semibold text-slate-900">
                  Dryer Inward &amp; Press Load Issue History ({viewingHistory.length})
                </div>
                {viewingHistory.length === 0 ? (
                  <div className="p-4 text-slate-500 text-center">No movements logged yet.</div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {viewingHistory.map((tx) => (
                      <div key={tx.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {tx.type === 'usage' ? 'Issued to Press Plan' : 'Received from Dryer'} ·{' '}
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
                  onClick={() => openSendToPressModal(viewingItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-40 rounded-lg cursor-pointer"
                >
                  <Factory className="w-3.5 h-3.5" />
                  Send to Press Planning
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

      {/* SEND TO PRESS PLANNING MODAL (AC Room Design Paper + Sada Khoda Kraft Sheet-Wise!) */}
      {pressModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Send to Press Planning (AC Room + Sada Khoda Sheet-Wise)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Creates a new Press Load and automatically deducts Design Paper from AC Room &amp;
                  Treated Kraft from Sada Khoda sheet-wise
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPressModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreatePressPlanFromRooms}
              className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto"
            >
              {/* Source Pickers: AC Room + Sada Khoda */}
              <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block font-semibold text-sky-900 mb-1">
                    1. AC Room Design Paper Lot
                  </label>
                  <select
                    value={selectedAcId}
                    onChange={(e) => {
                      const found = acItems.find((a) => a.id === e.target.value);
                      if (found) applyAcLotToPressForm(found);
                      else setSelectedAcId('');
                    }}
                    className="w-full px-3 py-2 bg-white border border-sky-200 rounded-lg"
                  >
                    <option value="">-- Select AC Room Design Paper --</option>
                    {acItems
                      .filter((a) => a.availableQty > 0)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.designCode || a.rollOrBatchNo} — {a.name} (Avail: {a.availableQty} sh)
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-orange-900 mb-1">
                    2. Sada Khoda Treated Kraft Stack
                  </label>
                  <select
                    value={selectedKhodaId}
                    onChange={(e) => setSelectedKhodaId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-orange-200 rounded-lg"
                  >
                    <option value="">-- Optional / Pick Sada Khoda Kraft --</option>
                    {khodaItems
                      .filter((k) => k.availableQty > 0)
                      .map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.rollOrBatchNo} — {k.gsm || k.name} (Avail: {k.availableQty} sh)
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Plan No *</label>
                  <input
                    type="text"
                    required
                    value={planNo}
                    onChange={(e) => setPlanNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Press Load No *</label>
                  <input
                    type="text"
                    required
                    value={loadNo}
                    onChange={(e) => setLoadNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Press Date *</label>
                  <input
                    type="date"
                    required
                    value={pressDate}
                    onChange={(e) => setPressDate(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Press Time *</label>
                  <input
                    type="time"
                    required
                    value={pressTime}
                    onChange={(e) => setPressTime(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Design Code *</label>
                  <input
                    type="text"
                    required
                    value={pressDesignCode}
                    onChange={(e) => setPressDesignCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-800 mb-1">Design Name *</label>
                  <input
                    type="text"
                    required
                    value={pressDesignName}
                    onChange={(e) => setPressDesignName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Thickness</label>
                  <select
                    value={pressThickness}
                    onChange={(e) => {
                      setPressThickness(e.target.value);
                      setKraftPerSheet(String(suggestKraftSheetsPerLaminate(e.target.value)));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {masterLists.thicknesses.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Finish</label>
                  <select
                    value={pressFinish}
                    onChange={(e) => setPressFinish(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {masterLists.finishes.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Press Machine</label>
                  <select
                    value={pressMachine}
                    onChange={(e) => setPressMachine(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Press #1">Press #1</option>
                    <option value="Press #2">Press #2</option>
                    <option value="Press #3">Press #3</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Shift</label>
                  <select
                    value={pressShift}
                    onChange={(e) => setPressShift(e.target.value as PressShift)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Day">Day Shift</option>
                    <option value="Night">Night Shift</option>
                  </select>
                </div>
              </div>

              {/* Sheet-wise Press Load Quantity & Kraft Multiplier */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-900 mb-1">
                    Press Load Sheets *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={selectedAcLot ? Math.floor(selectedAcLot.availableQty) : 100000}
                    value={pressPlannedSheets}
                    onChange={(e) => setPressPlannedSheets(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono font-semibold border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-orange-900 mb-1">
                    Kraft Sheets / Laminate Sheet
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    disabled={!selectedKhodaLot}
                    value={kraftPerSheet}
                    onChange={(e) => setKraftPerSheet(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Target Rack</label>
                  <input
                    type="text"
                    value={pressRack}
                    onChange={(e) => setPressRack(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Live Sheet-Wise Stock Deduction Preview */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 grid sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="text-[11px] font-medium text-sky-900">
                    AC Room Design Paper Deduction (1 per sheet)
                  </div>
                  <div className="font-mono text-sm font-bold text-sky-800 mt-0.5 tabular-nums">
                    {selectedAcLot
                      ? `-${plannedNum} sheets (Remaining: ${Math.max(0, selectedAcLot.availableQty - plannedNum)} sh)`
                      : 'Not selected'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-orange-900">
                    Sada Khoda Kraft Deduction ({kpsNum} kraft/sheet)
                  </div>
                  <div
                    className={`font-mono text-sm font-bold mt-0.5 tabular-nums ${
                      selectedKhodaLot && totalKraftNeeded > selectedKhodaLot.availableQty
                        ? 'text-red-700'
                        : 'text-orange-800'
                    }`}
                  >
                    {selectedKhodaLot
                      ? `-${totalKraftNeeded} sheets (Remaining: ${selectedKhodaLot.availableQty - totalKraftNeeded} sh)`
                      : 'Not selected'}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Press Load Notes</label>
                <input
                  type="text"
                  maxLength={250}
                  value={pressNotes}
                  onChange={(e) => setPressNotes(e.target.value)}
                  placeholder="Optional daylight count, plate texture, or resin batch note"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPressModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Creating Press Plan...' : 'Create Press Plan & Deduct Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT AC ROOM OR SADA KHODA ENTRY MODAL */}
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
                  {editingItem
                    ? `Edit ${formRoom === 'sada_khoda' ? 'Sada Khoda' : 'AC Room'} Entry — ${editingItem.rollOrBatchNo}`
                    : formRoom === 'sada_khoda'
                      ? 'Add Sada Khoda Treated Kraft Stock'
                      : 'Add AC Room Design Paper Stock'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formRoom === 'sada_khoda'
                    ? 'Dryer-treated Kraft sheets stored in Sada Khoda for sheet-wise Press Loading'
                    : 'Dryer-treated Design Paper stored in AC Room ready for Press Planning'}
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
              {formRoom === 'ac_room' && designMasters.length > 0 && (
                <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-lg">
                  <label className="block text-xs font-semibold text-sky-900 mb-1">
                    Quick Pick Design Paper from Design Master
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => handlePickDesignMaster(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-sky-200 rounded-lg"
                  >
                    <option value="">Choose Design Code to auto-fill...</option>
                    {designMasters.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.designCode} — {d.designName} ({d.sheetSize})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Storage Room
                  </label>
                  <select
                    value={formRoom}
                    onChange={(e) => {
                      const next = e.target.value as RoomTab;
                      setFormRoom(next);
                      setAcPaperType(next === 'sada_khoda' ? 'treated_kraft' : 'treated_design');
                      if (!editingItem) {
                        setStorageLocation(
                          next === 'sada_khoda'
                            ? 'Sada Khoda #1 · Stack K-01'
                            : 'AC Room #1 · Rack D-01'
                        );
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="ac_room">AC Room (Design Paper)</option>
                    <option value="sada_khoda">Sada Khoda (Treated Kraft)</option>
                  </select>
                </div>
                {formRoom === 'ac_room' ? (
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
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kraft GSM *
                    </label>
                    <input
                      type="text"
                      maxLength={25}
                      value={gsm}
                      onChange={(e) => setGsm(e.target.value)}
                      placeholder="180 GSM"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lot / Batch No *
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
              </div>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {formRoom === 'sada_khoda'
                      ? 'Treated Kraft Description *'
                      : 'Design Paper Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      formRoom === 'sada_khoda'
                        ? 'e.g. 180 GSM Treated Kraft Core Paper (PF)'
                        : 'e.g. 1042 SF Burma Teak Treated Design Paper'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {formRoom === 'sada_khoda' ? 'Sada Khoda Stack *' : 'AC Room Rack *'}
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sheet Size</label>
                  <select
                    value={sheetSize}
                    onChange={(e) => setSheetSize(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {masterLists.sheetSizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">GSM</label>
                  <input
                    type="text"
                    maxLength={25}
                    value={gsm}
                    onChange={(e) => setGsm(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Resin %</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={resinPercent}
                    onChange={(e) => setResinPercent(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Volatile %</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={volatilePercent}
                    onChange={(e) => setVolatilePercent(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {!editingItem && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Quantity (Sheets) *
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
                    <option value="sheet">SHEET</option>
                    <option value="kg">KG</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Stock Alert
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rate (₹/{unit})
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
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Dryer Date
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
                {formRoom === 'ac_room' ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        AC Temp / RH
                      </label>
                      <input
                        type="text"
                        maxLength={30}
                        value={roomTemp}
                        onChange={(e) => setRoomTemp(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </>
                ) : (
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Dryer Machine Source
                    </label>
                    <input
                      type="text"
                      value={dryerSource}
                      onChange={(e) => setDryerSource(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                {formRoom === 'ac_room' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Shade / Lot No
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={shadeLot}
                      onChange={(e) => setShadeLot(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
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
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className={formRoom === 'ac_room' ? '' : 'sm:col-span-2'}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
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
                      : formRoom === 'sada_khoda'
                        ? 'Add to Sada Khoda'
                        : 'Add to AC Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEIVE MORE FROM DRYER MODAL */}
      {inwardTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Add Treated Sheets from Dryer
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{inwardTarget.name}</p>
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
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Received Qty ({inwardTarget.unit}) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={inwardQty}
                  onChange={(e) => setInwardQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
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
              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={inwardNotes}
                  onChange={(e) => setInwardNotes(e.target.value)}
                  placeholder="e.g. Dryer Night shift treated batch"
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

      {/* DELETE MODAL */}
      {deletingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Delete Entry?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Delete <span className="font-semibold text-slate-900">{deletingItem.name}</span> (
              <span className="font-mono">{deletingItem.rollOrBatchNo}</span>)? This cannot be
              undone.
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
