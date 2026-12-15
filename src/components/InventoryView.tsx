import { useEffect, useMemo, useState } from 'react';
import { BookOpen, PackageCheck, Plus, Printer, Search, Trash2, Truck, X } from 'lucide-react';
import {
  addStockLoad,
  deleteStockLoad,
  formatMfgDate,
  generateBarcodeValue,
  getCurrentTimeHHMM,
  topUpStockLoad,
} from '../lib/stockService';
import {
  getSheetGradeMeta,
  SHEET_GRADE_OPTIONS,
  type DesignMaster,
  type LaminateFinish,
  type LaminateThickness,
  type MasterListKey,
  type SheetGrade,
  type SheetSize,
  type StockItem,
} from '../types/inventory';
import type { MasterLists } from './MasterAttributesPanel';

interface InventoryViewProps {
  uid: string;
  stockItems: StockItem[];
  designMasters: DesignMaster[];
  masterLists: MasterLists;
  showAddModal: boolean;
  initialBarcode?: string;
  preselectedDesign?: DesignMaster | null;
  topUpItem: StockItem | null;
  onCloseAddModal: () => void;
  onOpenAddModal: () => void;
  onOpenDesignMaster: () => void;
  onOpenMasterAttributes: () => void;
  onQuickAddMasterOption: (key: MasterListKey, value: string) => Promise<string | null>;
  onCloseTopUp: () => void;
  onSelectTopUp: (item: StockItem) => void;
  onPrintBarcode: (item: StockItem) => void;
  onStageReady: (item: StockItem) => void;
  onDirectDispatch: (item: StockItem) => void;
  onNotify: (msg: string) => void;
}

const STATUS_TEXT: Record<StockItem['status'], { label: string; color: string }> = {
  in_stock: { label: 'In Stock', color: 'text-emerald-700' },
  low_stock: { label: 'Low Stock', color: 'text-amber-700' },
  out_of_stock: { label: 'Out of Stock', color: 'text-red-700' },
};

function withCurrentOption(list: string[], current: string): string[] {
  if (!current || list.includes(current)) return list;
  return [current, ...list];
}

export function InventoryView({
  uid,
  stockItems,
  designMasters,
  masterLists,
  showAddModal,
  initialBarcode,
  preselectedDesign,
  topUpItem,
  onCloseAddModal,
  onOpenAddModal,
  onOpenDesignMaster,
  onOpenMasterAttributes,
  onQuickAddMasterOption,
  onCloseTopUp,
  onSelectTopUp,
  onPrintBarcode,
  onStageReady,
  onDirectDispatch,
  onNotify,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StockItem['status']>('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | SheetGrade>('all');
  const [finishFilter, setFinishFilter] = useState<string>('all');

  // Add Stock Load form state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedMasterId, setSelectedMasterId] = useState('');
  const [designSearch, setDesignSearch] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [designCode, setDesignCode] = useState('');
  const [designName, setDesignName] = useState('');
  const [finish, setFinish] = useState<LaminateFinish>(masterLists.finishes[0] || 'Suede (SF)');
  const [thickness, setThickness] = useState<LaminateThickness>(
    masterLists.thicknesses[0] || '1.0mm'
  );
  const [sheetSize, setSheetSize] = useState<SheetSize>(masterLists.sheetSizes[0] || '8x4 ft');
  const [grade, setGrade] = useState<SheetGrade>('A');
  const [mfgDate, setMfgDate] = useState(todayIso);
  const [mfgTime, setMfgTime] = useState(getCurrentTimeHHMM());
  const [loadNo, setLoadNo] = useState(`LD-${todayIso.slice(2, 4)}${todayIso.slice(5, 7)}-01`);
  const [rackLocation, setRackLocation] = useState('Rack A-01');
  const [quantity, setQuantity] = useState(100);
  const [reorderLevel, setReorderLevel] = useState(30);
  const [customBarcode, setCustomBarcode] = useState(initialBarcode || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline quick-add state for Manual Override dropdowns
  const [quickAddField, setQuickAddField] = useState<MasterListKey | null>(null);
  const [quickAddValue, setQuickAddValue] = useState('');
  const [quickAdding, setQuickAdding] = useState(false);

  const finishFilterOptions = useMemo(() => {
    const set = new Set<string>(masterLists.finishes);
    for (const item of stockItems) {
      if (item.finish) set.add(item.finish);
    }
    return Array.from(set);
  }, [masterLists.finishes, stockItems]);

  const handleConfirmQuickAdd = async (key: MasterListKey) => {
    if (!quickAddValue.trim()) return;
    setQuickAdding(true);
    try {
      const saved = await onQuickAddMasterOption(key, quickAddValue);
      if (saved) {
        if (key === 'finishes') setFinish(saved);
        if (key === 'thicknesses') setThickness(saved);
        if (key === 'sheetSizes') setSheetSize(saved);
        setQuickAddField(null);
        setQuickAddValue('');
      }
    } finally {
      setQuickAdding(false);
    }
  };

  const applyDesignMaster = (design: DesignMaster) => {
    setSelectedMasterId(design.id);
    setManualMode(false);
    setDesignCode(design.designCode);
    setDesignName(design.designName);
    setFinish(design.finish);
    setThickness(design.thickness);
    setSheetSize(design.sheetSize);
    if (design.defaultRack) setRackLocation(design.defaultRack);
    setReorderLevel(design.defaultReorderLevel);
    if (design.notes) setNotes(design.notes);
  };

  useEffect(() => {
    if (initialBarcode) {
      setCustomBarcode(initialBarcode);
    }
  }, [initialBarcode]);

  useEffect(() => {
    if (showAddModal) {
      setMfgTime(getCurrentTimeHHMM());
      if (preselectedDesign) {
        applyDesignMaster(preselectedDesign);
      } else if (designMasters.length > 0 && !selectedMasterId && !manualMode) {
        applyDesignMaster(designMasters[0]);
      } else if (designMasters.length === 0) {
        setManualMode(true);
      }
    }
  }, [showAddModal, preselectedDesign, designMasters]);

  const filteredMasterOptions = useMemo(() => {
    const q = designSearch.trim().toLowerCase();
    if (!q) return designMasters;
    return designMasters.filter(
      (d) =>
        d.designCode.toLowerCase().includes(q) ||
        d.designName.toLowerCase().includes(q) ||
        d.finish.toLowerCase().includes(q)
    );
  }, [designMasters, designSearch]);

  useEffect(() => {
    if (showAddModal && !manualMode && designSearch.trim() && filteredMasterOptions.length > 0) {
      const stillVisible = filteredMasterOptions.some((d) => d.id === selectedMasterId);
      if (!stillVisible) {
        applyDesignMaster(filteredMasterOptions[0]);
      }
    }
  }, [designSearch, filteredMasterOptions, manualMode, selectedMasterId, showAddModal]);

  const selectedMaster = designMasters.find((d) => d.id === selectedMasterId) || null;

  // Top-up modal state
  const [topUpQty, setTopUpQty] = useState(25);
  const [topUpNote, setTopUpNote] = useState('');
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      const itemGrade: SheetGrade = getSheetGradeMeta(item.grade).id;
      if (gradeFilter !== 'all' && itemGrade !== gradeFilter) return false;
      if (finishFilter !== 'all' && item.finish !== finishFilter) return false;
      if (!q) return true;
      return (
        item.designCode.toLowerCase().includes(q) ||
        item.designName.toLowerCase().includes(q) ||
        item.loadNo.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        item.rackLocation.toLowerCase().includes(q) ||
        item.mfgDate.includes(q)
      );
    });
  }, [stockItems, search, statusFilter, gradeFilter, finishFilter]);

  const previewBarcode =
    customBarcode.trim() ||
    (initialBarcode?.trim() ? initialBarcode.trim() : '') ||
    (designCode && loadNo ? generateBarcodeValue(designCode, loadNo) : 'LM-DESIGN-LOAD');

  const handleCreateStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!designCode.trim() || !designName.trim() || !loadNo.trim() || !mfgDate) {
      setFormError('Design Code, Design Name, Sheet Mfg Date, and Load No are required.');
      return;
    }

    setSubmitting(true);
    try {
      await addStockLoad(uid, {
        barcode: customBarcode.trim() || initialBarcode?.trim() || undefined,
        designCode,
        designName,
        finish,
        thickness,
        sheetSize,
        mfgDate,
        mfgTime,
        loadNo,
        rackLocation: rackLocation || 'Rack A-01',
        quantity,
        reorderLevel,
        grade,
        notes,
      });
      onNotify(`Added ${quantity} sheets of ${designCode} (Load ${loadNo.toUpperCase()}).`);
      setCustomBarcode('');
      setDesignSearch('');
      if (manualMode) {
        setDesignCode('');
        setDesignName('');
        setNotes('');
      }
      onCloseAddModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save stock load.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topUpItem) return;
    setTopUpBusy(true);
    try {
      await topUpStockLoad(uid, topUpItem, topUpQty, topUpNote);
      onNotify(`Added +${topUpQty} sheets to ${topUpItem.designCode} (${topUpItem.loadNo}).`);
      setTopUpQty(25);
      setTopUpNote('');
      onCloseTopUp();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add stock quantity.');
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleDelete = async (item: StockItem) => {
    try {
      await deleteStockLoad(item.id);
      setConfirmDeleteId(null);
      onNotify(`Removed load ${item.loadNo} (${item.designCode}) from stock.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search design code, Load No, barcode, rack..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'in_stock', label: 'In Stock' },
                { id: 'low_stock', label: 'Low' },
                { id: 'out_of_stock', label: 'Out' },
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

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value as 'all' | SheetGrade)}
            aria-label="Filter by sheet grade"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-blue-700"
          >
            <option value="all">All Grades</option>
            {SHEET_GRADE_OPTIONS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>

          <select
            value={finishFilter}
            onChange={(e) => setFinishFilter(e.target.value)}
            aria-label="Filter by laminate finish"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-blue-700"
          >
            <option value="all">All Finishes</option>
            {finishFilterOptions.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Stock Load
        </button>
      </div>

      {/* Stock Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900">No matching laminate stock loads</h3>
            <p className="text-xs text-slate-500 mt-1">
              {stockItems.length === 0
                ? 'Add a new mica laminate press load to begin real-time stock tracking.'
                : 'Adjust your search or finish filter to view other loads.'}
            </p>
            {stockItems.length === 0 && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Stock Load
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Design &amp; Spec</th>
                  <th className="py-3 px-4 font-medium">Sheet Mfg Date · Load No</th>
                  <th className="py-3 px-4 font-medium">Barcode &amp; Rack</th>
                  <th className="py-3 px-4 font-medium text-right">Available</th>
                  <th className="py-3 px-4 font-medium text-right">Ready</th>
                  <th className="py-3 px-4 font-medium text-right">Dispatched</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((item) => {
                  const statusMeta = STATUS_TEXT[item.status];
                  const gradeMeta = getSheetGradeMeta(item.grade);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{item.designCode}</span>
                          <span
                            className={`text-[11px] font-mono font-semibold ${gradeMeta.textColor}`}
                          >
                            {gradeMeta.label}
                          </span>
                        </div>
                        <div className="text-slate-600">{item.designName}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {item.finish} · {item.thickness} · {item.sheetSize}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className="font-semibold text-slate-900">{item.loadNo}</div>
                        <div className="text-slate-600 tabular-nums mt-0.5">
                          Mfg: {formatMfgDate(item.mfgDate)}
                          {item.mfgTime ? ` · ${item.mfgTime}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-800">{item.barcode}</div>
                        <div className="text-slate-500 mt-0.5">{item.rackLocation}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {item.availableSheets}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-blue-700 tabular-nums">
                        {item.readySheets}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        {item.dispatchedSheets}
                      </td>
                      <td className={`py-3 px-4 font-medium ${statusMeta.color}`}>
                        {statusMeta.label}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="Add quantity to load"
                            onClick={() => onSelectTopUp(item)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Print barcode sticker sheet"
                            onClick={() => onPrintBarcode(item)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Stage to Ready Material"
                            disabled={item.availableSheets <= 0}
                            onClick={() => onStageReady(item)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-40 rounded transition-colors cursor-pointer"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Direct Dispatch"
                            disabled={item.availableSheets <= 0}
                            onClick={() => onDirectDispatch(item)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 rounded transition-colors cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === item.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(item)}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              title="Delete load"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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

      {/* Add Stock Load Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Add Mica Laminate Stock Load
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Record Sheet Manufacturing Date (Sheet Banne Ki Date), Load No, and auto-generate
                  scannable barcode
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseAddModal}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStock} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Design Master Auto-Fill Selector */}
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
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
                          const nextManual = !manualMode;
                          setManualMode(nextManual);
                          if (!nextManual && designMasters[0]) {
                            applyDesignMaster(selectedMaster || designMasters[0]);
                          }
                        }}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        {manualMode ? 'Use Design Master' : 'Manual Override'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onCloseAddModal();
                        onOpenDesignMaster();
                      }}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Manage Designs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCloseAddModal();
                        onOpenMasterAttributes();
                      }}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Manage Thickness &amp; Finish
                    </button>
                  </div>
                </div>

                {designMasters.length === 0 ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      No designs saved yet. Add your designs once in Design Master to auto-fill here
                      without typing.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onCloseAddModal();
                        onOpenDesignMaster();
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open Design Master
                    </button>
                  </div>
                ) : !manualMode ? (
                  <div className="space-y-2.5">
                    {designMasters.length > 6 && (
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={designSearch}
                          onChange={(e) => setDesignSearch(e.target.value)}
                          placeholder="Filter Design Master by code or name..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                        />
                      </div>
                    )}
                    <select
                      value={selectedMasterId}
                      onChange={(e) => {
                        const found = designMasters.find((d) => d.id === e.target.value);
                        if (found) applyDesignMaster(found);
                      }}
                      className="w-full px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      {filteredMasterOptions.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.designCode} — {d.designName} ({d.finish} · {d.thickness} · {d.sheetSize})
                        </option>
                      ))}
                    </select>
                    {selectedMaster && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="font-mono font-semibold text-slate-900">
                          {selectedMaster.designCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedMaster.designName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedMaster.finish}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedMaster.thickness}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedMaster.sheetSize}</span>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Manual Design Fields (shown when Manual Override is enabled or Design Master is empty) */}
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
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Design / Shade Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={designName}
                        onChange={(e) => setDesignName(e.target.value)}
                        placeholder="e.g. Burma Teak Natural"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-slate-700">Finish</label>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddField(quickAddField === 'finishes' ? null : 'finishes');
                            setQuickAddValue('');
                          }}
                          className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          {quickAddField === 'finishes' ? 'Cancel' : '+ Add'}
                        </button>
                      </div>
                      {quickAddField === 'finishes' ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            maxLength={40}
                            value={quickAddValue}
                            onChange={(e) => setQuickAddValue(e.target.value)}
                            placeholder="e.g. Zero Finish"
                            className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-400 rounded-lg focus:outline-none focus:border-blue-700"
                          />
                          <button
                            type="button"
                            disabled={quickAdding || !quickAddValue.trim()}
                            onClick={() => void handleConfirmQuickAdd('finishes')}
                            className="px-2.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      ) : (
                        <select
                          value={finish}
                          onChange={(e) => setFinish(e.target.value as LaminateFinish)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {withCurrentOption(masterLists.finishes, finish).map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-slate-700">
                          Thickness
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddField(
                              quickAddField === 'thicknesses' ? null : 'thicknesses'
                            );
                            setQuickAddValue('');
                          }}
                          className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          {quickAddField === 'thicknesses' ? 'Cancel' : '+ Add'}
                        </button>
                      </div>
                      {quickAddField === 'thicknesses' ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            maxLength={25}
                            value={quickAddValue}
                            onChange={(e) => setQuickAddValue(e.target.value)}
                            placeholder="e.g. 0.92mm"
                            className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-400 rounded-lg focus:outline-none focus:border-blue-700"
                          />
                          <button
                            type="button"
                            disabled={quickAdding || !quickAddValue.trim()}
                            onClick={() => void handleConfirmQuickAdd('thicknesses')}
                            className="px-2.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      ) : (
                        <select
                          value={thickness}
                          onChange={(e) => setThickness(e.target.value as LaminateThickness)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {withCurrentOption(masterLists.thicknesses, thickness).map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-slate-700">
                          Sheet Size
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddField(
                              quickAddField === 'sheetSizes' ? null : 'sheetSizes'
                            );
                            setQuickAddValue('');
                          }}
                          className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          {quickAddField === 'sheetSizes' ? 'Cancel' : '+ Add'}
                        </button>
                      </div>
                      {quickAddField === 'sheetSizes' ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            maxLength={30}
                            value={quickAddValue}
                            onChange={(e) => setQuickAddValue(e.target.value)}
                            placeholder="e.g. 9x4 ft"
                            className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-400 rounded-lg focus:outline-none focus:border-blue-700"
                          />
                          <button
                            type="button"
                            disabled={quickAdding || !quickAddValue.trim()}
                            onClick={() => void handleConfirmQuickAdd('sheetSizes')}
                            className="px-2.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      ) : (
                        <select
                          value={sheetSize}
                          onChange={(e) => setSheetSize(e.target.value as SheetSize)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {withCurrentOption(masterLists.sheetSizes, sheetSize).map((sz) => (
                            <option key={sz} value={sz}>
                              {sz}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Sheet Banne Ki Date, Time, Load No & Grade */}
              <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Sheet Mfg Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={mfgDate}
                    onChange={(e) => setMfgDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Entry Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={mfgTime}
                    onChange={(e) => setMfgTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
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
                    placeholder="e.g. LD-2612-08"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-900 mb-1">
                    Sheet Grade
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value as SheetGrade)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {SHEET_GRADE_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Sheets *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low-Stock Alert At
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rack / Bay Location *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={rackLocation}
                    onChange={(e) => setRackLocation(e.target.value)}
                    placeholder="e.g. Rack A-04"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Custom Barcode (optional — auto-generated if empty)
                  </label>
                  <input
                    type="text"
                    maxLength={64}
                    value={customBarcode}
                    onChange={(e) => setCustomBarcode(e.target.value.toUpperCase())}
                    placeholder={previewBarcode}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Batch / Shade Notes
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Press #2, matched kraft batch"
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
                  Barcode: <strong className="text-slate-900">{previewBarcode}</strong>
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onCloseAddModal}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Saving Load...' : 'Save Stock Load'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Top-Up Existing Load Modal */}
      {topUpItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Add Sheets to Existing Load</h2>
              <button
                type="button"
                onClick={onCloseTopUp}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTopUpSubmit} className="p-6 space-y-4">
              <div className="text-xs text-slate-600 space-y-1">
                <div className="text-sm font-semibold text-slate-900">
                  {topUpItem.designCode} — {topUpItem.designName}
                </div>
                <div className="font-mono">
                  Load {topUpItem.loadNo} · Mfg {formatMfgDate(topUpItem.mfgDate)} · Current Available:{' '}
                  {topUpItem.availableSheets}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sheets to Add *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={50000}
                  value={topUpQty}
                  onChange={(e) => setTopUpQty(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  maxLength={200}
                  value={topUpNote}
                  onChange={(e) => setTopUpNote(e.target.value)}
                  placeholder="e.g. Second press shift inward"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseTopUp}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={topUpBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {topUpBusy ? 'Updating...' : 'Add Sheets'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
