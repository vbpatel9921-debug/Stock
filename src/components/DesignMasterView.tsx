import { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Edit3,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  addDesignMaster,
  addDesignMastersBulk,
  deleteDesignMaster,
  updateDesignMaster,
  type DesignMasterInput,
} from '../lib/stockService';
import type {
  DesignMaster,
  LaminateFinish,
  LaminateThickness,
  MasterListKey,
  SheetSize,
  StockItem,
} from '../types/inventory';
import { MasterAttributesPanel, type MasterLists } from './MasterAttributesPanel';

interface DesignMasterViewProps {
  uid: string;
  designMasters: DesignMaster[];
  stockItems: StockItem[];
  masterLists: MasterLists;
  savingMasters: boolean;
  activeSubTab: 'catalog' | 'attributes';
  onSubTabChange: (tab: 'catalog' | 'attributes') => void;
  onSaveMasterLists: (next: MasterLists, message: string) => Promise<void>;
  onQuickAddMasterOption: (key: MasterListKey, value: string) => Promise<string | null>;
  onAddStockFromDesign: (design: DesignMaster) => void;
  onNotify: (msg: string) => void;
}

function withCurrentOption(list: string[], current: string): string[] {
  if (!current || list.includes(current)) return list;
  return [current, ...list];
}

function matchFromList(raw: string, list: string[], maxLen: number, fallback: string): string {
  const cleaned = raw.trim().slice(0, maxLen);
  if (!cleaned) return fallback;
  const lower = cleaned.toLowerCase();
  const exact = list.find((item) => item.toLowerCase() === lower);
  if (exact) return exact;
  const partial = list.find((item) => item.toLowerCase().includes(lower));
  if (partial) return partial;
  return cleaned;
}

export function DesignMasterView({
  uid,
  designMasters,
  stockItems,
  masterLists,
  savingMasters,
  activeSubTab,
  onSubTabChange,
  onSaveMasterLists,
  onQuickAddMasterOption,
  onAddStockFromDesign,
  onNotify,
}: DesignMasterViewProps) {
  const [search, setSearch] = useState('');
  const [finishFilter, setFinishFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [editingDesign, setEditingDesign] = useState<DesignMaster | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Single Design Form state
  const [designCode, setDesignCode] = useState('');
  const [designName, setDesignName] = useState('');
  const [finish, setFinish] = useState<LaminateFinish>(masterLists.finishes[0] || 'Suede (SF)');
  const [thickness, setThickness] = useState<LaminateThickness>(
    masterLists.thicknesses[0] || '1.0mm'
  );
  const [sheetSize, setSheetSize] = useState<SheetSize>(masterLists.sheetSizes[0] || '8x4 ft');
  const [defaultRack, setDefaultRack] = useState('Rack A-01');
  const [defaultReorderLevel, setDefaultReorderLevel] = useState(30);
  const [category, setCategory] = useState(masterLists.categories[0] || 'Woodgrain');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline quick-add state for single design modal
  const [quickAddField, setQuickAddField] = useState<MasterListKey | null>(null);
  const [quickAddValue, setQuickAddValue] = useState('');
  const [quickAdding, setQuickAdding] = useState(false);

  // Bulk Paste state
  const [bulkText, setBulkText] = useState('');
  const [bulkFinish, setBulkFinish] = useState<LaminateFinish>(
    masterLists.finishes[0] || 'Suede (SF)'
  );
  const [bulkThickness, setBulkThickness] = useState<LaminateThickness>(
    masterLists.thicknesses[0] || '1.0mm'
  );
  const [bulkSize, setBulkSize] = useState<SheetSize>(masterLists.sheetSizes[0] || '8x4 ft');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [importingStock, setImportingStock] = useState(false);

  const finishFilterOptions = useMemo(() => {
    const set = new Set<string>(masterLists.finishes);
    for (const d of designMasters) {
      if (d.finish) set.add(d.finish);
    }
    return Array.from(set);
  }, [masterLists.finishes, designMasters]);

  // Count how many existing stock items have designs not yet in Design Master
  const missingStockDesigns = useMemo(() => {
    const existingCodes = new Set(designMasters.map((d) => d.designCode.toUpperCase()));
    const map = new Map<string, StockItem>();
    for (const s of stockItems) {
      const key = s.designCode.toUpperCase();
      if (!existingCodes.has(key) && !map.has(key)) {
        map.set(key, s);
      }
    }
    return Array.from(map.values());
  }, [designMasters, stockItems]);

  // Live stock total per design code
  const stockCountByDesign = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of stockItems) {
      const key = item.designCode.toUpperCase();
      counts.set(key, (counts.get(key) || 0) + item.availableSheets);
    }
    return counts;
  }, [stockItems]);

  const filteredDesigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return designMasters.filter((d) => {
      if (finishFilter !== 'all' && d.finish !== finishFilter) return false;
      if (!q) return true;
      return (
        d.designCode.toLowerCase().includes(q) ||
        d.designName.toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q) ||
        (d.defaultRack || '').toLowerCase().includes(q)
      );
    });
  }, [designMasters, search, finishFilter]);

  const openNewModal = () => {
    setEditingDesign(null);
    setDesignCode('');
    setDesignName('');
    setFinish(masterLists.finishes[0] || 'Suede (SF)');
    setThickness(masterLists.thicknesses[0] || '1.0mm');
    setSheetSize(masterLists.sheetSizes[0] || '8x4 ft');
    setDefaultRack('Rack A-01');
    setDefaultReorderLevel(30);
    setCategory(masterLists.categories[0] || 'Woodgrain');
    setNotes('');
    setQuickAddField(null);
    setQuickAddValue('');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (design: DesignMaster) => {
    setEditingDesign(design);
    setDesignCode(design.designCode);
    setDesignName(design.designName);
    setFinish(design.finish);
    setThickness(design.thickness);
    setSheetSize(design.sheetSize);
    setDefaultRack(design.defaultRack || '');
    setDefaultReorderLevel(design.defaultReorderLevel);
    setCategory(design.category || masterLists.categories[0] || 'Woodgrain');
    setNotes(design.notes || '');
    setQuickAddField(null);
    setQuickAddValue('');
    setFormError(null);
    setShowModal(true);
  };

  const handleConfirmQuickAdd = async (key: MasterListKey) => {
    if (!quickAddValue.trim()) return;
    setQuickAdding(true);
    try {
      const saved = await onQuickAddMasterOption(key, quickAddValue);
      if (saved) {
        if (key === 'finishes') setFinish(saved);
        if (key === 'thicknesses') setThickness(saved);
        if (key === 'sheetSizes') setSheetSize(saved);
        if (key === 'categories') setCategory(saved);
        setQuickAddField(null);
        setQuickAddValue('');
      }
    } finally {
      setQuickAdding(false);
    }
  };

  const handleSaveDesign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedCode = designCode.trim().toUpperCase();
    if (!trimmedCode || !designName.trim()) {
      setFormError('Design Code and Design Name are required.');
      return;
    }

    const duplicate = designMasters.find(
      (d) =>
        d.designCode.toUpperCase() === trimmedCode &&
        (!editingDesign || d.id !== editingDesign.id)
    );
    if (duplicate) {
      setFormError(`Design code "${trimmedCode}" already exists in Design Master.`);
      return;
    }

    setSubmitting(true);
    try {
      const payload: DesignMasterInput = {
        designCode: trimmedCode,
        designName,
        finish,
        thickness,
        sheetSize,
        defaultRack,
        defaultReorderLevel,
        category,
        notes,
      };
      if (editingDesign) {
        await updateDesignMaster(editingDesign.id, payload);
        onNotify(`Updated design ${trimmedCode} in Design Master.`);
      } else {
        await addDesignMaster(uid, payload);
        onNotify(`Saved ${trimmedCode} to Design Master — now available in Add Stock.`);
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save design.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const rawLines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      setFormError('Paste at least one design line.');
      return;
    }

    const existingCodes = new Set(designMasters.map((d) => d.designCode.toUpperCase()));
    const entries: DesignMasterInput[] = [];

    for (const line of rawLines) {
      // Format: DesignCode, DesignName, [Finish], [Thickness], [Rack], [Size]
      const parts = line.split(/[,\t|]/).map((p) => p.trim());
      const code = (parts[0] || '').toUpperCase();
      const name = parts[1] || code;
      if (!code || existingCodes.has(code)) continue;
      existingCodes.add(code);
      entries.push({
        designCode: code,
        designName: name,
        finish: parts[2]
          ? matchFromList(parts[2], masterLists.finishes, 40, bulkFinish)
          : bulkFinish,
        thickness: parts[3]
          ? matchFromList(parts[3], masterLists.thicknesses, 25, bulkThickness)
          : bulkThickness,
        defaultRack: parts[4] || 'Rack A-01',
        sheetSize: parts[5]
          ? matchFromList(parts[5], masterLists.sheetSizes, 30, bulkSize)
          : bulkSize,
        defaultReorderLevel: 30,
      });
    }

    if (entries.length === 0) {
      setFormError('All entered design codes already exist or were empty.');
      return;
    }

    setBulkSubmitting(true);
    try {
      const count = await addDesignMastersBulk(uid, entries);
      onNotify(`Added ${count} designs to Design Master — ready in Add Stock.`);
      setBulkText('');
      setShowBulkModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Bulk add failed.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleImportFromStock = async () => {
    if (missingStockDesigns.length === 0) return;
    setImportingStock(true);
    try {
      const entries: DesignMasterInput[] = missingStockDesigns.map((s) => ({
        designCode: s.designCode,
        designName: s.designName,
        finish: s.finish,
        thickness: s.thickness,
        sheetSize: s.sheetSize,
        defaultRack: s.rackLocation,
        defaultReorderLevel: s.reorderLevel,
        notes: s.notes,
      }));
      const count = await addDesignMastersBulk(uid, entries);
      onNotify(`Imported ${count} designs from existing stock into Design Master.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportingStock(false);
    }
  };

  const handleDelete = async (design: DesignMaster) => {
    try {
      await deleteDesignMaster(design.id);
      setConfirmDeleteId(null);
      onNotify(`Deleted ${design.designCode} from Design Master.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation between Design Catalog and Master Attributes */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => onSubTabChange('catalog')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeSubTab === 'catalog'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Design Catalog ({designMasters.length})
          </button>
          <button
            type="button"
            onClick={() => onSubTabChange('attributes')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeSubTab === 'attributes'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Thickness · Finish · Size · Category
          </button>
        </div>
      </div>

      {activeSubTab === 'attributes' ? (
        <MasterAttributesPanel
          lists={masterLists}
          saving={savingMasters}
          onSaveLists={onSaveMasterLists}
        />
      ) : (
        <>
          {/* Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search design code, name, rack, category..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
                />
              </div>

              <select
                value={finishFilter}
                onChange={(e) => setFinishFilter(e.target.value)}
                aria-label="Filter designs by finish"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-blue-700"
              >
                <option value="all">All Finishes</option>
                {finishFilterOptions.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <span className="text-xs text-slate-500 tabular-nums">
                <strong className="font-mono text-slate-900">{designMasters.length}</strong> saved
                designs
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {missingStockDesigns.length > 0 && (
                <button
                  type="button"
                  disabled={importingStock}
                  onClick={() => void handleImportFromStock()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {importingStock
                    ? 'Importing...'
                    : `Import ${missingStockDesigns.length} from Stock`}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setBulkFinish(masterLists.finishes[0] || 'Suede (SF)');
                  setBulkThickness(masterLists.thicknesses[0] || '1.0mm');
                  setBulkSize(masterLists.sheetSizes[0] || '8x4 ft');
                  setShowBulkModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk Add
              </button>
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Design
              </button>
            </div>
          </div>

      {/* Design Master Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredDesigns.length === 0 ? (
          <div className="p-10 text-center">
            <BookOpen className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              {designMasters.length === 0
                ? 'Your Design Master catalog is empty'
                : 'No matching designs found'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Save all your laminate designs once here — they will automatically show up in Add
              Stock with Finish, Thickness, Size, and Default Rack pre-filled.
            </p>
            {designMasters.length === 0 && (
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={openNewModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Design
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Bulk Paste Designs
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Design Code &amp; Name</th>
                  <th className="py-3 px-4 font-medium">Finish · Thickness · Size</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Default Rack</th>
                  <th className="py-3 px-4 font-medium text-right">Reorder At</th>
                  <th className="py-3 px-4 font-medium text-right">Live Stock</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDesigns.map((design) => {
                  const liveQty = stockCountByDesign.get(design.designCode.toUpperCase()) || 0;
                  return (
                    <tr key={design.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-slate-900">
                          {design.designCode}
                        </div>
                        <div className="text-slate-600 mt-0.5">{design.designName}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {design.finish} · {design.thickness} · {design.sheetSize}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{design.category || '—'}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {design.defaultRack || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        {design.defaultReorderLevel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {liveQty} sh
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAddStockFromDesign(design)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Stock
                          </button>
                          <button
                            type="button"
                            title="Edit design"
                            onClick={() => openEditModal(design)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === design.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(design)}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              title="Delete design"
                              onClick={() => setConfirmDeleteId(design.id)}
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
        </>
      )}

      {/* Add / Edit Single Design Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingDesign ? 'Edit Design Master' : 'Add New Laminate Design'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Saved designs appear automatically in Add Stock for fast press load entry
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDesign} className="p-6 space-y-4">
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
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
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
                    <label className="block text-xs font-medium text-slate-700">Thickness</label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddField(quickAddField === 'thicknesses' ? null : 'thicknesses');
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
                    <label className="block text-xs font-medium text-slate-700">Sheet Size</label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddField(quickAddField === 'sheetSizes' ? null : 'sheetSizes');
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

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">Category</label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddField(quickAddField === 'categories' ? null : 'categories');
                        setQuickAddValue('');
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      {quickAddField === 'categories' ? 'Cancel' : '+ Add'}
                    </button>
                  </div>
                  {quickAddField === 'categories' ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        maxLength={60}
                        value={quickAddValue}
                        onChange={(e) => setQuickAddValue(e.target.value)}
                        placeholder="e.g. Acrylic"
                        className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-400 rounded-lg focus:outline-none focus:border-blue-700"
                      />
                      <button
                        type="button"
                        disabled={quickAdding || !quickAddValue.trim()}
                        onClick={() => void handleConfirmQuickAdd('categories')}
                        className="px-2.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {withCurrentOption(masterLists.categories, category).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Rack Location
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={defaultRack}
                    onChange={(e) => setDefaultRack(e.target.value)}
                    placeholder="e.g. Rack A-01"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low-Stock Alert At
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={defaultReorderLevel}
                    onChange={(e) => setDefaultReorderLevel(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catalog / Folder Notes
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional folder name or shade note"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Saving...'
                    : editingDesign
                      ? 'Update Design'
                      : 'Save to Design Master'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Paste Add Designs Modal */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Bulk Add Laminate Designs
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste one design per line (up to 50 at a time):{' '}
                  <span className="font-mono">Code, Name, Finish, Thickness, Rack</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBulkSave} className="p-6 space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Finish
                  </label>
                  <select
                    value={bulkFinish}
                    onChange={(e) => setBulkFinish(e.target.value as LaminateFinish)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {withCurrentOption(masterLists.finishes, bulkFinish).map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Thickness
                  </label>
                  <select
                    value={bulkThickness}
                    onChange={(e) => setBulkThickness(e.target.value as LaminateThickness)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {withCurrentOption(masterLists.thicknesses, bulkThickness).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Size
                  </label>
                  <select
                    value={bulkSize}
                    onChange={(e) => setBulkSize(e.target.value as SheetSize)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {withCurrentOption(masterLists.sheetSizes, bulkSize).map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Design List (one per line)
                </label>
                <textarea
                  rows={7}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`1045 SF, Golden Oak Teak, Suede, 1.0mm, Rack A-02\n2110 HG, Ivory High Gloss, High Gloss, 1.0mm, Rack A-05\n3088 TX, Concrete Grey, Texture, 1.25mm, Rack B-01`}
                  className="w-full p-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {bulkSubmitting ? 'Saving Designs...' : 'Import All Designs'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
