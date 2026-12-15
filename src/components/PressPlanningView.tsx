import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Download,
  Factory,
  Plus,
  Printer,
  Search,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import { downloadBartenderCsv, type BartenderLabelRow } from '../lib/bartenderExport';
import {
  sendAcRoomToPressPlan,
  suggestKraftSheetsPerLaminate,
} from '../lib/rawMaterialService';
import { downloadSticker50x25Pdf } from '../lib/stickerPdfExport';
import {
  createPressPlan,
  deletePressPlan,
  formatMfgDate,
  generateBarcodeValue,
  getCurrentTimeHHMM,
  recordPressStickersPrinted,
} from '../lib/stockService';
import type {
  DesignMaster,
  LaminateFinish,
  LaminateThickness,
  PressPlan,
  PressPlanStatus,
  PressShift,
  RawMaterialItem,
  SheetSize,
} from '../types/inventory';
import type { MasterLists } from './MasterAttributesPanel';

interface PressPlanningViewProps {
  uid: string;
  pressPlans: PressPlan[];
  designMasters: DesignMaster[];
  masterLists: MasterLists;
  rawMaterials?: RawMaterialItem[];
  defaultOperatorName?: string;
  onPrintPlanStickers: (plan: PressPlan) => void;
  onSendToSorting: (plan: PressPlan) => void;
  onOpenDesignMaster: () => void;
  onGoToAcRoom?: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_META: Record<PressPlanStatus, { label: string; color: string }> = {
  planned: { label: 'Planned', color: 'text-slate-600' },
  sticker_printed: { label: 'Stickers Printed', color: 'text-blue-700' },
  sorting: { label: 'In QC Sorting', color: 'text-amber-700' },
  sorted: { label: 'Sorted & Stocked', color: 'text-emerald-700' },
};

function withCurrentOption(list: string[], current: string): string[] {
  if (!current || list.includes(current)) return list;
  return [current, ...list];
}

export function PressPlanningView({
  uid,
  pressPlans,
  designMasters,
  masterLists,
  rawMaterials = [],
  defaultOperatorName = '',
  onPrintPlanStickers,
  onSendToSorting,
  onOpenDesignMaster,
  onGoToAcRoom,
  onNotify,
}: PressPlanningViewProps) {
  const acRoomDesignLots = useMemo(
    () => rawMaterials.filter((r) => r.category === 'ac_room' && r.availableQty > 0),
    [rawMaterials]
  );
  const sadaKhodaKraftLots = useMemo(
    () => rawMaterials.filter((r) => r.category === 'sada_khoda' && r.availableQty > 0),
    [rawMaterials]
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'planned' | 'sticker_printed' | 'sorted'>(
    'all'
  );
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create Press Plan form state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedAcLotId, setSelectedAcLotId] = useState('');
  const [selectedKhodaLotId, setSelectedKhodaLotId] = useState('');
  const [kraftPerSheet, setKraftPerSheet] = useState(4);
  const [selectedMasterId, setSelectedMasterId] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [planNo, setPlanNo] = useState(`PP-${todayIso.slice(2, 4)}${todayIso.slice(5, 7)}-01`);
  const [loadNo, setLoadNo] = useState(`LD-${todayIso.slice(2, 4)}${todayIso.slice(5, 7)}-01`);
  const [pressMachine, setPressMachine] = useState('Press #1');
  const [shift, setShift] = useState<PressShift>('Day');
  const [mfgDate, setMfgDate] = useState(todayIso);
  const [pressTime, setPressTime] = useState(getCurrentTimeHHMM());
  const [operatorName, setOperatorName] = useState(defaultOperatorName);
  const [designCode, setDesignCode] = useState('');
  const [designName, setDesignName] = useState('');
  const [finish, setFinish] = useState<LaminateFinish>(masterLists.finishes[0] || 'Suede (SF)');
  const [thickness, setThickness] = useState<LaminateThickness>(
    masterLists.thicknesses[0] || '1.0mm'
  );
  const [sheetSize, setSheetSize] = useState<SheetSize>(masterLists.sheetSizes[0] || '8x4 ft');
  const [plannedSheets, setPlannedSheets] = useState(120);
  const [rackLocationA, setRackLocationA] = useState('Rack A-01');
  const [planNotes, setPlanNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedAcLot = useMemo(
    () => acRoomDesignLots.find((a) => a.id === selectedAcLotId) || null,
    [acRoomDesignLots, selectedAcLotId]
  );
  const selectedKhodaLot = useMemo(
    () => sadaKhodaKraftLots.find((k) => k.id === selectedKhodaLotId) || null,
    [sadaKhodaKraftLots, selectedKhodaLotId]
  );

  const applyDesign = (d: DesignMaster) => {
    setSelectedMasterId(d.id);
    setManualMode(false);
    setDesignCode(d.designCode);
    setDesignName(d.designName);
    setFinish(d.finish);
    setThickness(d.thickness);
    setSheetSize(d.sheetSize);
    setKraftPerSheet(suggestKraftSheetsPerLaminate(d.thickness));
    if (d.defaultRack) setRackLocationA(d.defaultRack);
  };

  const applyAcLot = (lotId: string) => {
    setSelectedAcLotId(lotId);
    const lot = acRoomDesignLots.find((a) => a.id === lotId);
    if (!lot) return;
    const matched = lot.designCode
      ? designMasters.find((d) => d.designCode.toLowerCase() === lot.designCode!.toLowerCase())
      : undefined;
    if (matched) {
      applyDesign(matched);
    } else {
      setManualMode(true);
      setDesignCode(lot.designCode || lot.itemCode);
      setDesignName(lot.name);
      if (lot.sheetSize) setSheetSize(lot.sheetSize);
    }
    if (plannedSheets > lot.availableQty) {
      setPlannedSheets(Math.max(1, Math.floor(lot.availableQty)));
    }
  };

  useEffect(() => {
    if (showPlanModal) {
      const nextNum = String(pressPlans.length + 1).padStart(2, '0');
      const ym = `${todayIso.slice(2, 4)}${todayIso.slice(5, 7)}`;
      setPlanNo(`PP-${ym}-${nextNum}`);
      setLoadNo(`LD-${ym}-${nextNum}`);
      setPressTime(getCurrentTimeHHMM());
      setSelectedAcLotId('');
      setSelectedKhodaLotId(sadaKhodaKraftLots[0]?.id || '');
      if (defaultOperatorName && !operatorName) {
        setOperatorName(defaultOperatorName);
      }
      if (designMasters.length > 0 && !manualMode) {
        applyDesign(designMasters[0]);
      } else if (designMasters.length === 0) {
        setManualMode(true);
      }
    }
  }, [showPlanModal]);

  const kpis = useMemo(() => {
    let totalPlannedSheets = 0;
    let totalStickersPrinted = 0;
    let todayLoads = 0;
    let readyForSorting = 0;
    for (const p of pressPlans) {
      totalPlannedSheets += p.plannedSheets;
      totalStickersPrinted += p.stickersPrinted || 0;
      if (p.mfgDate === todayIso) todayLoads += 1;
      if (p.status !== 'sorted') readyForSorting += 1;
    }
    return { totalPlannedSheets, totalStickersPrinted, todayLoads, readyForSorting };
  }, [pressPlans, todayIso]);

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pressPlans.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.planNo.toLowerCase().includes(q) ||
        p.loadNo.toLowerCase().includes(q) ||
        p.designCode.toLowerCase().includes(q) ||
        p.designName.toLowerCase().includes(q) ||
        p.pressMachine.toLowerCase().includes(q) ||
        (p.operatorName || '').toLowerCase().includes(q)
      );
    });
  }, [pressPlans, search, statusFilter]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!designCode.trim() || !designName.trim() || !loadNo.trim() || !planNo.trim()) {
      setFormError('Plan No, Load No, Design Code, and Design Name are required.');
      return;
    }
    setSubmitting(true);
    try {
      if (selectedAcLot || selectedKhodaLot) {
        await sendAcRoomToPressPlan(uid, selectedAcLot, {
          planNo,
          loadNo,
          pressMachine,
          shift,
          mfgDate,
          pressTime,
          operatorName,
          designCode,
          designName,
          finish,
          thickness,
          sheetSize,
          plannedSheets,
          designPaperSheets: plannedSheets,
          kraftItem: selectedKhodaLot,
          kraftPerSheet,
          kraftSheetsUsed: plannedSheets * kraftPerSheet,
          rackLocationA,
          notes: planNotes,
        });
        const deducted: string[] = [];
        if (selectedAcLot) deducted.push(`AC Room -${plannedSheets} sh`);
        if (selectedKhodaLot) deducted.push(`Sada Khoda -${plannedSheets * kraftPerSheet} sh`);
        onNotify(
          `Press Plan ${planNo.toUpperCase()} (${plannedSheets} sh) created · Deducted ${deducted.join(' & ')}.`
        );
      } else {
        await createPressPlan(uid, {
          planNo,
          loadNo,
          pressMachine,
          shift,
          mfgDate,
          pressTime,
          operatorName,
          designCode,
          designName,
          finish,
          thickness,
          sheetSize,
          plannedSheets,
          rackLocationA,
          notes: planNotes,
        });
        onNotify(
          `Press Plan ${planNo.toUpperCase()} (${plannedSheets} sh at ${pressTime}) created — ready for 50×25 stickers.`
        );
      }
      setShowPlanModal(false);
      setPlanNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create Press Plan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickExportStickers = async (plan: PressPlan, format: 'pdf' | 'csv') => {
    const row: BartenderLabelRow = {
      designCode: plan.designCode,
      designName: plan.designName,
      finish: plan.finish,
      thickness: plan.thickness,
      sheetSize: plan.sheetSize,
      mfgDate: formatMfgDate(plan.mfgDate),
      loadNo: plan.loadNo,
      pressMachine: plan.pressMachine,
      barcode: plan.barcode,
      grade: plan.status === 'sorted' ? 'A-GRADE' : 'PRESS-UNSORTED',
      rackLocation: plan.rackLocationA || 'Press Floor',
      sheetQty: plan.plannedSheets,
      copies: plan.plannedSheets,
      factoryHeader: 'SOMYA TOUCH LAMINATE Pvt. Ltd.',
    };

    if (format === 'pdf') {
      downloadSticker50x25Pdf([row], {
        twoUp: false,
        widthMm: 46.7,
        heightMm: 23,
        singleMasterPage: true,
        filename: `${plan.loadNo}_46.7x23_1Sticker.pdf`,
      });
    } else {
      downloadBartenderCsv([row], {
        expandCopies: false,
        filename: 'SomyaTouch_Sticker_Data.csv',
      });
    }

    try {
      await recordPressStickersPrinted(plan, plan.plannedSheets);
      onNotify(
        format === 'pdf'
          ? `Downloaded 1-Sticker Master PDF (46.7×23 mm) for ${plan.loadNo} — print ${plan.plannedSheets} copies on TSC TTP-244 Pro.`
          : `Downloaded SomyaTouch_Sticker_Data.csv (1 row, Copies=${plan.plannedSheets}) for BarTender SHEET STKAR.btw.`
      );
    } catch {
      onNotify(`Downloaded 1-Sticker ${format.toUpperCase()} for ${plan.loadNo}.`);
    }
  };

  const handleDeletePlan = async (plan: PressPlan) => {
    try {
      await deletePressPlan(plan.id);
      setConfirmDeleteId(null);
      onNotify(`Removed press plan ${plan.planNo}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Press Department KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Planned Press Sheets</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalPlannedSheets.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Across {pressPlans.length} press loads
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-blue-700">Today&apos;s Press Loads</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-blue-700 tabular-nums">
            {kpis.todayLoads}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Scheduled for {formatMfgDate(todayIso)}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">50×25 Stickers Printed</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalStickersPrinted.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">PDF / BarTender / Thermal</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-700">Pending for QC Sorting</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {kpis.readyForSorting}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Loads sent to Sorting floor</div>
        </div>
      </div>

      {/* Press Department Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Plan No, Load No, Design, Press, Operator..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'planned', label: 'Planned' },
                { id: 'sticker_printed', label: 'Stickers Done' },
                { id: 'sorted', label: 'Sorted' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onGoToAcRoom && (
            <button
              type="button"
              onClick={onGoToAcRoom}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Snowflake className="w-3.5 h-3.5" />
              AC Room &amp; Khoda
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowPlanModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Press Plan
          </button>
        </div>
      </div>

      {/* Press Production Loads Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredPlans.length === 0 ? (
          <div className="p-10 text-center">
            <Factory className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              {pressPlans.length === 0
                ? 'No Press Planning loads created yet'
                : 'No press loads match your filter'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
              Create a Press Plan with Date &amp; Time, print 50×25 mm stickers right here, and
              send finished loads to the separate QC Sorting department.
            </p>
            {pressPlans.length === 0 && (
              <button
                type="button"
                onClick={() => setShowPlanModal(true)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First Press Plan
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Press Plan · Load No</th>
                  <th className="py-3 px-4 font-medium">Date, Time &amp; Machine</th>
                  <th className="py-3 px-4 font-medium">Design &amp; Spec</th>
                  <th className="py-3 px-4 font-medium text-right">Planned Qty</th>
                  <th className="py-3 px-4 font-medium text-right">Stickers</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">50×25 Print &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPlans.map((plan) => {
                  const meta = STATUS_META[plan.status];
                  return (
                    <tr key={plan.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-slate-900">
                          {plan.loadNo}{' '}
                          <span className="font-normal text-slate-400">({plan.planNo})</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {plan.barcode}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-800 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {formatMfgDate(plan.mfgDate)}
                          {plan.pressTime ? ` · ${plan.pressTime}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {plan.pressMachine} · {plan.shift}
                          {plan.operatorName ? ` · ${plan.operatorName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {plan.designCode} · {plan.designName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {plan.finish} · {plan.thickness} · {plan.sheetSize}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {plan.plannedSheets}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        {plan.stickersPrinted > 0 ? plan.stickersPrinted : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`font-medium ${meta.color}`}>{meta.label}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="Open 50×25 mm sticker printer & layout options"
                            onClick={() => onPrintPlanStickers(plan)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            50×25
                          </button>
                          <button
                            type="button"
                            title="Download ready-to-print 50×25 mm PDF stickers"
                            onClick={() => void handleQuickExportStickers(plan, 'pdf')}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            title="Download BarTender (.btw) CSV data file"
                            onClick={() => void handleQuickExportStickers(plan, 'csv')}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            CSV
                          </button>
                          <button
                            type="button"
                            title="Open this load in the QC Sorting department"
                            onClick={() => onSendToSorting(plan)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            Sorting
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          {!plan.postedToStock &&
                            (confirmDeleteId === plan.id ? (
                              <button
                                type="button"
                                onClick={() => void handleDeletePlan(plan)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Delete press plan"
                                onClick={() => setConfirmDeleteId(plan.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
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

      {/* Create Press Plan Modal */}
      {showPlanModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  New Hot-Press Production Plan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Schedule Press Load with Date &amp; Time → Print 50×25 mm stickers → Send to QC
                  Sorting
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* AC Room Design Paper & Sada Khoda Kraft Sheet-Wise Picker */}
              {(acRoomDesignLots.length > 0 || sadaKhodaKraftLots.length > 0) && (
                <div className="p-4 rounded-lg border border-sky-200 bg-sky-50/60 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Snowflake className="w-4 h-4 text-sky-700" />
                      <span className="text-xs font-semibold text-slate-900">
                        Issue from AC Room &amp; Sada Khoda (Sheet-Wise Auto-Deduct)
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-sky-800">
                      {plannedSheets} sh → {selectedAcLot ? `-${plannedSheets} AC` : '0 AC'} ·{' '}
                      {selectedKhodaLot ? `-${plannedSheets * kraftPerSheet} Kraft` : '0 Kraft'}
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-sky-900 mb-1">
                        AC Room Design Paper
                      </label>
                      <select
                        value={selectedAcLotId}
                        onChange={(e) => applyAcLot(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-white border border-sky-200 rounded-lg"
                      >
                        <option value="">Optional — Skip AC Room deduction</option>
                        {acRoomDesignLots.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.designCode || a.rollOrBatchNo} ({a.availableQty} sh avail)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-orange-900 mb-1">
                        Sada Khoda Treated Kraft
                      </label>
                      <select
                        value={selectedKhodaLotId}
                        onChange={(e) => setSelectedKhodaLotId(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-white border border-orange-200 rounded-lg"
                      >
                        <option value="">Optional — Skip Sada Khoda deduction</option>
                        {sadaKhodaKraftLots.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.rollOrBatchNo} · {k.gsm || 'Kraft'} ({k.availableQty} sh avail)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-orange-900 mb-1">
                        Kraft/Sh
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        disabled={!selectedKhodaLot}
                        value={kraftPerSheet}
                        onChange={(e) => setKraftPerSheet(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-2 py-2 text-xs font-mono bg-white border border-orange-200 rounded-lg disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Design Master Auto-Fill */}
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-blue-700" />
                    <span className="text-xs font-semibold text-slate-900">
                      Select Design from Design Master
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {designMasters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !manualMode;
                          setManualMode(next);
                          if (!next && designMasters[0]) applyDesign(designMasters[0]);
                        }}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        {manualMode ? 'Use Design Master' : 'Manual Entry'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlanModal(false);
                        onOpenDesignMaster();
                      }}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Manage Designs
                    </button>
                  </div>
                </div>

                {designMasters.length > 0 && !manualMode && (
                  <select
                    value={selectedMasterId}
                    onChange={(e) => {
                      const found = designMasters.find((d) => d.id === e.target.value);
                      if (found) applyDesign(found);
                    }}
                    className="w-full px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                  >
                    {designMasters.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.designCode} — {d.designName} ({d.finish} · {d.thickness} · {d.sheetSize})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {(manualMode || designMasters.length === 0) && (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Design Code *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        value={designCode}
                        onChange={(e) => setDesignCode(e.target.value.toUpperCase())}
                        placeholder="e.g. 1042 SF"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Design Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={designName}
                        onChange={(e) => setDesignName(e.target.value)}
                        placeholder="e.g. Burma Teak Natural"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Finish</label>
                      <select
                        value={finish}
                        onChange={(e) => setFinish(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {withCurrentOption(masterLists.finishes, finish).map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Thickness
                      </label>
                      <select
                        value={thickness}
                        onChange={(e) => {
                          setThickness(e.target.value);
                          setKraftPerSheet(suggestKraftSheetsPerLaminate(e.target.value));
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {withCurrentOption(masterLists.thicknesses, thickness).map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Sheet Size
                      </label>
                      <select
                        value={sheetSize}
                        onChange={(e) => setSheetSize(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {withCurrentOption(masterLists.sheetSizes, sheetSize).map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Press Plan No *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={planNo}
                    onChange={(e) => setPlanNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Press Load No *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={loadNo}
                    onChange={(e) => setLoadNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Sheet Mfg Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={mfgDate}
                    onChange={(e) => setMfgDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Press Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={pressTime}
                    onChange={(e) => setPressTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Press Machine
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={pressMachine}
                    onChange={(e) => setPressMachine(e.target.value)}
                    placeholder="Press #1"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shift</label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as PressShift)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Day">Day Shift</option>
                    <option value="Night">Night Shift</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Press Operator / Team
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="e.g. Mahesh Team"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Planned Sheets *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    value={plannedSheets}
                    onChange={(e) => setPlannedSheets(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Target Rack
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={rackLocationA}
                    onChange={(e) => setRackLocationA(e.target.value)}
                    placeholder="Rack A-01"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Press / Kraft Paper Notes
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={planNotes}
                    onChange={(e) => setPlanNotes(e.target.value)}
                    placeholder="Optional daylight count, plate texture, or resin batch note"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
                <span className="text-xs font-mono text-slate-500">
                  Barcode:{' '}
                  <strong className="text-slate-900">
                    {designCode && loadNo
                      ? generateBarcodeValue(designCode, loadNo)
                      : 'LM-DESIGN-LOAD'}
                  </strong>
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowPlanModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Saving Plan...' : 'Save Press Plan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
