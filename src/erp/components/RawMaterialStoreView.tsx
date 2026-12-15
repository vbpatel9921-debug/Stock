import React, { useMemo, useState } from 'react';
import { Download, PackagePlus, Search, X } from 'lucide-react';
import {
  DESIGN_CATEGORIES,
  FINISHES,
  KRAFT_GSM_OPTIONS,
  type DesignCategory,
  type LaminateFinish,
  type PaperRollSubType,
  type RawMaterialCategory,
} from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadCsv, formatDateShort, formatInr } from '../exportUtils';

interface RawMaterialStoreViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

type FilterTab = 'all' | RawMaterialCategory;

export const RawMaterialStoreView: React.FC<RawMaterialStoreViewProps> = ({
  store,
  onNotify,
}) => {
  const { state, recordGrn, addRawMaterial } = store;
  const today = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [showInwardModal, setShowInwardModal] = useState(false);
  const [modalMode, setModalMode] = useState<'grn' | 'new_sku'>('grn');

  const activeDesigns = useMemo(
    () => state.designs.filter((d) => d.status === 'Active'),
    [state.designs]
  );

  const [grnForm, setGrnForm] = useState({
    poNumber: `PO-${today.slice(2, 7).replace('-', '')}-${String(state.grns.length + 86)}`,
    grnNumber: `GRN-${today.slice(2, 7).replace('-', '')}-${String(state.grns.length + 106)}`,
    date: today,
    materialId: state.rawMaterials[0]?.id || '',
    supplierName: state.rawMaterials[0]?.supplier || '',
    quantity: 500,
    rate: state.rawMaterials[0]?.ratePerUnit || 0,
    invoiceNo: '',
    remarks: '',
  });

  const [newMatForm, setNewMatForm] = useState({
    sku: '',
    name: '',
    category: 'kraft_rolls' as RawMaterialCategory,
    unit: 'KG' as 'KG' | 'Litres' | 'Pieces' | 'Rolls',
    stockQty: 1500,
    reorderLevel: 500,
    ratePerUnit: 58,
    supplier: 'Morbi Kraft Paper Mills',
    paperSubType: 'kraft' as PaperRollSubType,
    rollBatchNo: `KRL-${Date.now().toString().slice(-4)}`,
    gsm: 170,
    rollWidthMm: 1260,
    designCode: activeDesigns[0]?.designCode || '',
    folder: activeDesigns[0]?.folder || state.folders[0]?.name || 'Senzo Fab',
    designCategory: (activeDesigns[0]?.category || 'Fabric') as DesignCategory,
    moldFinish: 'SF' as LaminateFinish,
    notes: '',
  });

  const filteredMaterials = useMemo(() => {
    return state.rawMaterials.filter((m) => {
      if (activeTab !== 'all' && m.category !== activeTab) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.storageZone.toLowerCase().includes(q) ||
        m.supplier.toLowerCase().includes(q) ||
        (m.rollBatchNo && m.rollBatchNo.toLowerCase().includes(q)) ||
        (m.designCode && m.designCode.toLowerCase().includes(q)) ||
        (m.folder && m.folder.toLowerCase().includes(q))
      );
    });
  }, [state.rawMaterials, activeTab, search]);

  const summary = useMemo(() => {
    const totalValuation = state.rawMaterials.reduce(
      (sum, m) => sum + m.stockQty * m.ratePerUnit,
      0
    );
    const chemKg = state.rawMaterials
      .filter((m) => m.category === 'chemicals')
      .reduce((s, m) => s + m.stockQty, 0);
    const kraftKg = state.rawMaterials
      .filter((m) => m.category === 'kraft_rolls')
      .reduce((s, m) => s + m.stockQty, 0);
    const designTissueKg = state.rawMaterials
      .filter((m) => m.category === 'design_tissue_rolls')
      .reduce((s, m) => s + m.stockQty, 0);
    const lowCount = state.rawMaterials.filter((m) => m.stockQty <= m.reorderLevel).length;
    return { totalValuation, chemKg, kraftKg, designTissueKg, lowCount };
  }, [state.rawMaterials]);

  const openGrnModal = (materialId?: string, initialMode: 'grn' | 'new_sku' = 'grn') => {
    const mat =
      state.rawMaterials.find((m) => m.id === materialId) || state.rawMaterials[0];
    setGrnForm({
      poNumber: `PO-${today.slice(2, 7).replace('-', '')}-${String(state.grns.length + 86)}`,
      grnNumber: `GRN-${today.slice(2, 7).replace('-', '')}-${String(state.grns.length + 106)}`,
      date: today,
      materialId: mat?.id || '',
      supplierName: mat?.supplier || '',
      quantity: mat?.category === 'accessories' ? 10 : 500,
      rate: mat?.ratePerUnit || 0,
      invoiceNo: '',
      remarks: '',
    });
    setModalMode(initialMode);
    setShowInwardModal(true);
  };

  const handleSelectDesignForNewRoll = (designId: string) => {
    const d = activeDesigns.find((x) => x.id === designId);
    if (!d) return;
    setNewMatForm((prev) => ({
      ...prev,
      designCode: d.designCode,
      folder: d.folder,
      designCategory: d.category,
      sku: `DP-${d.designCode.replace('ST-', '')}`,
      name: `${d.designCode} ${d.designName} Decor Roll`,
      rollBatchNo: `DRL-${d.designCode.replace('ST-', '')}-${Date.now().toString().slice(-2)}`,
    }));
  };

  const handleSubmitGrn = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordGrn(grnForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not post GRN.', 'error');
      return;
    }
    onNotify(res.message || 'Stock Inward GRN posted.', 'success');
    setShowInwardModal(false);
  };

  const handleSubmitNewSku = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addRawMaterial(newMatForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not add raw material.', 'error');
      return;
    }
    onNotify(res.message || 'New raw material registered.', 'success');
    setShowInwardModal(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `SomyaTouch_RawMaterialStore_${today}.csv`,
      [
        'SKU',
        'Material Name',
        'Storage Zone',
        'Roll Batch / Spec',
        'Stock Qty',
        'Unit',
        'Reorder Level',
        'Rate (INR)',
        'Value (INR)',
        'Supplier',
      ],
      filteredMaterials.map((m) => [
        m.sku,
        m.name,
        m.storageZone,
        m.rollBatchNo || m.moldFinish || '-',
        m.stockQty,
        m.unit,
        m.reorderLevel,
        m.ratePerUnit,
        Math.round(m.stockQty * m.ratePerUnit),
        m.supplier,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 03 · Strict Zone-Segregated Raw Store
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Raw Material &amp; Purchase Store (GRN)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Chemicals in Chemical Tank/Store · Kraft Rolls (145/155/170 GSM) in Ambient Godown · Design &amp; Tissue Rolls in Dry Paper Store.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => openGrnModal(undefined, 'grn')}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <PackagePlus className="h-4 w-4 text-amber-400" />
            + Add Raw Material / Stock Inward (GRN)
          </button>
        </div>
      </div>

      {/* Strict Storage Zone KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Chemical Tank / Store
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary.chemKg.toLocaleString('en-IN')} <span className="text-xs text-slate-500">KG</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Phenol, Formalin, Melamine, Caustic</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Ambient Kraft Godown
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary.kraftKg.toLocaleString('en-IN')} <span className="text-xs text-slate-500">KG</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">145 / 155 / 170 GSM Kraft Rolls</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Dry Paper Store
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary.designTissueKg.toLocaleString('en-IN')} <span className="text-xs text-slate-500">KG</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Design Decor &amp; 28 GSM Tissue Rolls</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Total Store Valuation
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-400">
            {formatInr(summary.totalValuation)}
          </div>
          <div className="mt-1 text-xs text-slate-300">
            {summary.lowCount} SKU{summary.lowCount === 1 ? '' : 's'} below reorder
          </div>
        </div>
      </div>

      {/* Filter Bar & Inventory Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Zones' },
                { id: 'chemicals', label: 'Chemicals (Tank/Store)' },
                { id: 'kraft_rolls', label: 'Kraft Rolls (Ambient)' },
                { id: 'design_tissue_rolls', label: 'Design & Tissue (Dry Store)' },
                { id: 'accessories', label: 'Plates & Guard Film' },
              ] as { id: FilterTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, batch, design..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs focus:border-amber-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Material &amp; SKU</th>
                <th className="px-4 py-3">Storage Zone</th>
                <th className="px-4 py-3">Roll Batch / Specs</th>
                <th className="px-4 py-3 text-right">Available Stock</th>
                <th className="px-4 py-3 text-right">Rate</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMaterials.map((item) => {
                const isLow = item.stockQty <= item.reorderLevel;
                const isFinishedRoll =
                  (item.category === 'kraft_rolls' || item.category === 'design_tissue_rolls') &&
                  item.stockQty <= 0.01;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {item.sku} · {item.supplier}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                      {item.storageZone}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {item.rollBatchNo && (
                        <div className="font-mono font-semibold text-slate-900">
                          Batch: {item.rollBatchNo}
                        </div>
                      )}
                      <div>
                        {item.gsm && `${item.gsm} GSM`}
                        {item.rollWidthMm && ` · ${item.rollWidthMm}mm`}
                        {item.designCode && ` · ${item.designCode} (${item.folder || ''})`}
                        {item.moldFinish && `Mold Plate: ${item.moldFinish}`}
                        {!item.gsm && !item.moldFinish && (item.notes || 'Standard Store')}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div
                        className={`font-mono font-bold tabular-nums ${
                          isFinishedRoll
                            ? 'text-slate-400'
                            : isLow
                            ? 'text-rose-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {item.stockQty.toLocaleString('en-IN')} {item.unit}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isFinishedRoll
                          ? 'Roll Finished'
                          : isLow
                          ? `Low (Min ${item.reorderLevel})`
                          : `Min ${item.reorderLevel}`}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700">
                      {formatInr(item.ratePerUnit)}/{item.unit}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openGrnModal(item.id, 'grn')}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:border-amber-500 hover:bg-amber-50 whitespace-nowrap shrink-0"
                      >
                        + Add Stock (GRN)
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Inward (GRN) History Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Stock Inward History (PO / GRN Register)
          </h2>
          <p className="text-xs text-slate-500">
            Complete audit trail of all inward receipts across Chemical Store, Ambient Paper Godown, and Dry Paper Store.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-2.5">GRN / PO No.</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Material &amp; Storage Zone</th>
                <th className="px-4 py-2.5">Supplier &amp; Invoice</th>
                <th className="px-4 py-2.5 text-right">Inward Qty</th>
                <th className="px-5 py-2.5 text-right">Total Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.grns.map((grn) => (
                <tr key={grn.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono text-xs">
                    <div className="font-semibold text-slate-900">{grn.grnNumber}</div>
                    <div className="text-slate-500">{grn.poNumber}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDateShort(grn.date)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{grn.materialName}</div>
                    <div className="text-xs text-slate-500">{grn.storageZone}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{grn.supplierName}</div>
                    <div className="font-mono text-slate-400">Inv: {grn.invoiceNo}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700">
                    +{grn.quantity.toLocaleString('en-IN')} {grn.unit}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900">
                    {formatInr(grn.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unified "+ Add Raw Material / Stock Inward (GRN)" Modal */}
      {showInwardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Add Raw Material / Stock Inward (GRN)
                </h3>
                <p className="text-xs text-slate-500">
                  Add inward stock to an existing item or register a new raw material / roll
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInwardModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher inside Modal */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => setModalMode('grn')}
                className={`rounded-lg py-2 text-xs font-semibold ${
                  modalMode === 'grn'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                1. Stock Inward to Existing SKU (GRN)
              </button>
              <button
                type="button"
                onClick={() => setModalMode('new_sku')}
                className={`rounded-lg py-2 text-xs font-semibold ${
                  modalMode === 'new_sku'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                2. Register New Raw Material / Roll
              </button>
            </div>

            {modalMode === 'grn' ? (
              <form onSubmit={handleSubmitGrn} className="space-y-4 p-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">PO Number</label>
                    <input
                      type="text"
                      required
                      value={grnForm.poNumber}
                      onChange={(e) => setGrnForm({ ...grnForm, poNumber: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">GRN Number</label>
                    <input
                      type="text"
                      required
                      value={grnForm.grnNumber}
                      onChange={(e) => setGrnForm({ ...grnForm, grnNumber: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Existing Raw Material
                  </label>
                  <select
                    value={grnForm.materialId}
                    onChange={(e) => {
                      const mat = state.rawMaterials.find((m) => m.id === e.target.value);
                      setGrnForm({
                        ...grnForm,
                        materialId: e.target.value,
                        supplierName: mat?.supplier || grnForm.supplierName,
                        rate: mat?.ratePerUnit || grnForm.rate,
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {state.rawMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.storageZone}] {m.name} (Stock: {m.stockQty} {m.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Date</label>
                    <input
                      type="date"
                      required
                      value={grnForm.date}
                      onChange={(e) => setGrnForm({ ...grnForm, date: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Supplier Invoice No.
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. MKPM/2026/940"
                      value={grnForm.invoiceNo}
                      onChange={(e) => setGrnForm({ ...grnForm, invoiceNo: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Supplier Name</label>
                  <input
                    type="text"
                    required
                    value={grnForm.supplierName}
                    onChange={(e) => setGrnForm({ ...grnForm, supplierName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Inward Quantity
                    </label>
                    <input
                      type="number"
                      min="0.1"
                      step="any"
                      required
                      value={grnForm.quantity}
                      onChange={(e) =>
                        setGrnForm({ ...grnForm, quantity: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Rate per Unit (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={grnForm.rate}
                      onChange={(e) => setGrnForm({ ...grnForm, rate: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-lg bg-slate-900 px-4 py-3 text-white flex items-center justify-between text-xs">
                  <span className="uppercase tracking-wider text-slate-300">Total GRN Amount</span>
                  <span className="font-mono text-base font-bold text-amber-400">
                    {formatInr(grnForm.quantity * grnForm.rate)}
                  </span>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInwardModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Post GRN &amp; Increase Stock
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSubmitNewSku} className="space-y-4 p-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Category &amp; Storage Zone
                    </label>
                    <select
                      value={newMatForm.category}
                      onChange={(e) => {
                        const cat = e.target.value as RawMaterialCategory;
                        setNewMatForm({
                          ...newMatForm,
                          category: cat,
                          unit: cat === 'accessories' ? 'Pieces' : 'KG',
                          paperSubType: cat === 'kraft_rolls' ? 'kraft' : 'design',
                        });
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="chemicals">Chemicals (Chemical Tank / Store)</option>
                      <option value="kraft_rolls">Kraft Paper Roll (Ambient Paper Godown)</option>
                      <option value="design_tissue_rolls">
                        Design / Tissue Roll (Dry Paper Store)
                      </option>
                      <option value="accessories">Accessories (Mold Plates / Guard Film)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">SKU Code *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. KP-170-B2"
                      value={newMatForm.sku}
                      onChange={(e) => setNewMatForm({ ...newMatForm, sku: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                </div>

                {newMatForm.category === 'design_tissue_rolls' && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Paper Roll Sub-Type
                        </label>
                        <select
                          value={newMatForm.paperSubType}
                          onChange={(e) =>
                            setNewMatForm({
                              ...newMatForm,
                              paperSubType: e.target.value as PaperRollSubType,
                              gsm: e.target.value === 'tissue' ? 28 : 80,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="design">Decorative Design Paper Roll</option>
                          <option value="tissue">Tissue / Overlay Paper Roll</option>
                        </select>
                      </div>
                      {newMatForm.paperSubType === 'design' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Sync from Design Master
                          </label>
                          <select
                            defaultValue=""
                            onChange={(e) => handleSelectDesignForNewRoll(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                          >
                            <option value="">Pick Design from Master...</option>
                            {activeDesigns.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.folder} · {d.designCode} — {d.designName}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Material / Roll Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Absorbent Kraft Paper Roll (170 GSM)"
                    value={newMatForm.name}
                    onChange={(e) => setNewMatForm({ ...newMatForm, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                {(newMatForm.category === 'kraft_rolls' ||
                  newMatForm.category === 'design_tissue_rolls') && (
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Roll Batch No.
                      </label>
                      <input
                        type="text"
                        required
                        value={newMatForm.rollBatchNo}
                        onChange={(e) =>
                          setNewMatForm({ ...newMatForm, rollBatchNo: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">GSM</label>
                      {newMatForm.category === 'kraft_rolls' ? (
                        <select
                          value={newMatForm.gsm}
                          onChange={(e) =>
                            setNewMatForm({ ...newMatForm, gsm: Number(e.target.value) })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                        >
                          {KRAFT_GSM_OPTIONS.map((g) => (
                            <option key={g} value={g}>
                              {g} GSM
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="number"
                          value={newMatForm.gsm}
                          onChange={(e) =>
                            setNewMatForm({ ...newMatForm, gsm: Number(e.target.value) })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Roll Width (mm)
                      </label>
                      <input
                        type="number"
                        value={newMatForm.rollWidthMm}
                        onChange={(e) =>
                          setNewMatForm({ ...newMatForm, rollWidthMm: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                )}

                {newMatForm.category === 'accessories' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Mold Plate Finish
                    </label>
                    <select
                      value={newMatForm.moldFinish}
                      onChange={(e) =>
                        setNewMatForm({
                          ...newMatForm,
                          moldFinish: e.target.value as LaminateFinish,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {FINISHES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Opening Weight / Qty
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={newMatForm.stockQty}
                      onChange={(e) =>
                        setNewMatForm({ ...newMatForm, stockQty: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Unit</label>
                    <select
                      value={newMatForm.unit}
                      onChange={(e) =>
                        setNewMatForm({
                          ...newMatForm,
                          unit: e.target.value as 'KG' | 'Litres' | 'Pieces' | 'Rolls',
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="KG">KG</option>
                      <option value="Litres">Litres</option>
                      <option value="Pieces">Pieces</option>
                      <option value="Rolls">Rolls</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Reorder Level
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newMatForm.reorderLevel}
                      onChange={(e) =>
                        setNewMatForm({ ...newMatForm, reorderLevel: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Rate (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={newMatForm.ratePerUnit}
                      onChange={(e) =>
                        setNewMatForm({ ...newMatForm, ratePerUnit: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Supplier</label>
                    <input
                      type="text"
                      required
                      value={newMatForm.supplier}
                      onChange={(e) => setNewMatForm({ ...newMatForm, supplier: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {newMatForm.category === 'design_tissue_rolls' &&
                  newMatForm.paperSubType === 'design' && (
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Design Code
                        </label>
                        <input
                          type="text"
                          value={newMatForm.designCode}
                          onChange={(e) =>
                            setNewMatForm({ ...newMatForm, designCode: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Folder</label>
                        <select
                          value={newMatForm.folder}
                          onChange={(e) => setNewMatForm({ ...newMatForm, folder: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {state.folders.map((f) => (
                            <option key={f.id} value={f.name}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Category
                        </label>
                        <select
                          value={newMatForm.designCategory}
                          onChange={(e) =>
                            setNewMatForm({
                              ...newMatForm,
                              designCategory: e.target.value as DesignCategory,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {DESIGN_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInwardModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Register &amp; Save to Store
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
