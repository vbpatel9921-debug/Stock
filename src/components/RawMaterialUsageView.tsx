import { useMemo, useState } from 'react';
import { Eye, Flame, Plus, Search, X } from 'lucide-react';
import { recordRawMaterialUsage } from '../lib/rawMaterialService';
import { formatMfgDate, getCurrentTimeHHMM } from '../lib/stockService';
import {
  RAW_MATERIAL_CATEGORY_META,
  USAGE_DEPARTMENTS,
  type PressPlan,
  type PressShift,
  type RawMaterialCategory,
  type RawMaterialItem,
  type RawMaterialTransaction,
} from '../types/inventory';

interface RawMaterialUsageViewProps {
  uid: string;
  rawMaterials: RawMaterialItem[];
  rmTransactions: RawMaterialTransaction[];
  pressPlans: PressPlan[];
  operatorName: string;
  onNotify: (msg: string) => void;
}

export function RawMaterialUsageView({
  uid,
  rawMaterials,
  rmTransactions,
  pressPlans,
  operatorName,
  onNotify,
}: RawMaterialUsageViewProps) {
  const [txTypeFilter, setTxTypeFilter] = useState<'usage' | 'all' | 'inward'>('usage');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RawMaterialCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewingTx, setViewingTx] = useState<RawMaterialTransaction | null>(null);

  // Record Usage Modal state
  const [showModal, setShowModal] = useState(false);
  const [modalCategory, setModalCategory] = useState<'all' | RawMaterialCategory>('all');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [quantity, setQuantity] = useState('50');
  const [department, setDepartment] = useState(USAGE_DEPARTMENTS[0]);
  const [shift, setShift] = useState<PressShift>('Day');
  const [pressPlanNo, setPressPlanNo] = useState('');
  const [slipNo, setSlipNo] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txTime, setTxTime] = useState(getCurrentTimeHHMM());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const availableItems = useMemo(
    () =>
      rawMaterials.filter(
        (r) =>
          r.availableQty > 0 &&
          (modalCategory === 'all' ? true : r.category === modalCategory)
      ),
    [rawMaterials, modalCategory]
  );

  const selectedItem = useMemo(
    () => rawMaterials.find((r) => r.id === selectedItemId) || null,
    [rawMaterials, selectedItemId]
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const kpis = useMemo(() => {
    let todayUsageCount = 0;
    let todayUsageValue = 0;
    let rollsUsedQty = 0;
    let chemUsedQty = 0;
    let acRoomUsedQty = 0;

    for (const tx of rmTransactions) {
      if (tx.type !== 'usage') continue;
      if (tx.txDate === todayStr) {
        todayUsageCount += 1;
        todayUsageValue += tx.totalValue || 0;
      }
      if (tx.category === 'design_roll' || tx.category === 'kraft_roll') {
        rollsUsedQty += tx.quantity;
      } else if (tx.category === 'chemical') {
        chemUsedQty += tx.quantity;
      } else if (tx.category === 'ac_room' || tx.category === 'sada_khoda') {
        acRoomUsedQty += tx.quantity;
      }
    }
    return { todayUsageCount, todayUsageValue, rollsUsedQty, chemUsedQty, acRoomUsedQty };
  }, [rmTransactions, todayStr]);

  const filteredTx = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rmTransactions.filter((tx) => {
      if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tx.itemCode.toLowerCase().includes(q) ||
        tx.itemName.toLowerCase().includes(q) ||
        tx.rollOrBatchNo.toLowerCase().includes(q) ||
        (tx.department || '').toLowerCase().includes(q) ||
        (tx.pressPlanNo || '').toLowerCase().includes(q) ||
        tx.supplierOrOperator.toLowerCase().includes(q) ||
        (tx.notes || '').toLowerCase().includes(q)
      );
    });
  }, [rmTransactions, txTypeFilter, categoryFilter, searchTerm]);

  const openUsageModal = () => {
    setModalCategory('all');
    const firstAvail = rawMaterials.find((r) => r.availableQty > 0);
    setSelectedItemId(firstAvail?.id || '');
    setQuantity(firstAvail ? String(Math.min(50, firstAvail.availableQty)) : '50');
    setDepartment(
      firstAvail?.category === 'ac_room' || firstAvail?.category === 'sada_khoda'
        ? 'Hot Press #1'
        : firstAvail?.category === 'chemical'
          ? 'Resin Kettle Plant'
          : 'Impregnation / Treater #1'
    );
    setShift('Day');
    setPressPlanNo('');
    setSlipNo(`USG-${Date.now().toString().slice(-4)}`);
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxTime(getCurrentTimeHHMM());
    setNotes('');
    setFormError(null);
    setShowModal(true);
  };

  const handleSelectItem = (id: string) => {
    setSelectedItemId(id);
    const item = rawMaterials.find((r) => r.id === id);
    if (!item) return;
    setQuantity(String(Math.min(50, Math.max(1, item.availableQty))));
    if (item.category === 'ac_room' || item.category === 'sada_khoda') setDepartment('Hot Press #1');
    else if (item.category === 'chemical') setDepartment('Resin Kettle Plant');
    else setDepartment('Impregnation / Treater #1');
  };

  const handleSubmitUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedItem) {
      setFormError('Please select a Raw Material Roll, Chemical, or AC Room Design Paper.');
      return;
    }
    setSubmitting(true);
    try {
      await recordRawMaterialUsage(uid, selectedItem, {
        quantity: Number(quantity) || 0,
        txDate,
        txTime,
        department,
        shift,
        pressPlanNo,
        operatorName,
        slipNo,
        notes,
      });
      onNotify(
        `Recorded usage of ${quantity} ${selectedItem.unit} (${selectedItem.name}) for ${department}.`
      );
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save usage entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Today&apos;s Material Usage</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {kpis.todayUsageCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Cost: ₹{Math.round(kpis.todayUsageValue).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Design &amp; Kraft Rolls Used</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-indigo-700 tabular-nums">
            {kpis.rollsUsedQty.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Total Kg issued to Treater</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Chemicals Used</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {kpis.chemUsedQty.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Phenol / Formalin / Melamine</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">AC Room Paper Used</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-sky-700 tabular-nums">
            {kpis.acRoomUsedQty.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Design paper issued to Hot Press</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Material, Roll/Batch, Press Load No, Machine, Operator..."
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

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'usage', label: 'Usage (Using)' },
                  { id: 'inward', label: 'Inward' },
                  { id: 'all', label: 'All Entries' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTxTypeFilter(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    txTypeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openUsageModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Record Usage (Using)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          {(
            [
              { id: 'all', label: 'All Categories' },
              { id: 'design_roll', label: 'Design Roll' },
              { id: 'kraft_roll', label: 'Kraft Roll' },
              { id: 'chemical', label: 'Chemical' },
              { id: 'ac_room', label: 'AC Room Design Paper' },
              { id: 'sada_khoda', label: 'Sada Khoda Kraft' },
              { id: 'other_rm', label: 'Overlay / Other' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Daily Raw Material &amp; AC Room Usage Register
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every consumption entry automatically deducts from live Roll, Chemical, or AC Room
              stock
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {filteredTx.length} entries
          </span>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">No usage entries found</p>
            <p className="text-xs text-slate-500">
              Record Design Roll, Kraft Roll, Chemical, or AC Room Design Paper consumption for
              daily production.
            </p>
            <button
              type="button"
              onClick={openUsageModal}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" />
              Record First Usage Entry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Date &amp; Time</th>
                  <th className="py-2.5 px-4 font-medium">Type &amp; Category</th>
                  <th className="py-2.5 px-4 font-medium">Material &amp; Roll / Batch</th>
                  <th className="py-2.5 px-4 font-medium">Machine / Press Load</th>
                  <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                  <th className="py-2.5 px-4 font-medium text-right">Cost (₹)</th>
                  <th className="py-2.5 px-4 font-medium text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTx.map((tx) => {
                  const catMeta = RAW_MATERIAL_CATEGORY_META[tx.category];
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => setViewingTx(tx)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatMfgDate(tx.txDate)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {tx.txTime || '—'} {tx.shift ? `· ${tx.shift}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div
                          className={`text-[11px] font-semibold ${
                            tx.type === 'usage' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {tx.type === 'usage' ? 'USING (OUT)' : 'INWARD (IN)'}
                        </div>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold border rounded ${catMeta.badgeBg}`}
                        >
                          {catMeta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{tx.itemName}</div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {tx.itemCode} · {tx.rollOrBatchNo}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">
                          {tx.department || tx.supplierOrOperator}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {tx.pressPlanNo ? `Load: ${tx.pressPlanNo} · ` : ''}
                          {tx.supplierOrOperator}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          tx.type === 'usage' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {tx.type === 'usage' ? '-' : '+'}
                        {tx.quantity.toLocaleString('en-IN')} {tx.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        ₹{Math.round(tx.totalValue || 0).toLocaleString('en-IN')}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setViewingTx(tx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* USAGE ENTRY DETAIL MODAL */}
      {viewingTx && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewingTx(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {viewingTx.type === 'usage' ? 'Material Usage Entry' : 'Material Inward Entry'}
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {viewingTx.billOrSlipNo || viewingTx.itemCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingTx(null)}
                className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <div className="font-semibold text-slate-900">{viewingTx.itemName}</div>
                  <div className="font-mono text-slate-500 mt-0.5">
                    {viewingTx.itemCode} · {viewingTx.rollOrBatchNo}
                  </div>
                </div>
                <div
                  className={`font-mono text-base font-bold ${
                    viewingTx.type === 'usage' ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {viewingTx.type === 'usage' ? '-' : '+'}
                  {viewingTx.quantity} {viewingTx.unit}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500 block">Category</span>
                  <span className="font-semibold text-slate-900">
                    {RAW_MATERIAL_CATEGORY_META[viewingTx.category].label}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Date &amp; Time</span>
                  <span className="font-mono text-slate-900">
                    {formatMfgDate(viewingTx.txDate)} {viewingTx.txTime ? `· ${viewingTx.txTime}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Department / Machine</span>
                  <span className="font-semibold text-slate-900">
                    {viewingTx.department || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Operator / Supplier</span>
                  <span className="font-semibold text-slate-900">
                    {viewingTx.supplierOrOperator}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Press Load / Plan</span>
                  <span className="font-mono text-slate-900">{viewingTx.pressPlanNo || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Estimated Value</span>
                  <span className="font-mono font-semibold text-slate-900">
                    ₹{Math.round(viewingTx.totalValue || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
              {viewingTx.notes && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-500 block">Notes</span>
                  <span className="text-slate-800">{viewingTx.notes}</span>
                </div>
              )}
              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewingTx(null)}
                  className="px-4 py-2 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RECORD MATERIAL USAGE MODAL */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Record Material Usage (Using)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Deduct Design Roll, Kraft Roll, Chemical, or AC Room Design Paper used in
                  production
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitUsage} className="p-6 space-y-4 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Stock' },
                    { id: 'design_roll', label: 'Design Roll' },
                    { id: 'kraft_roll', label: 'Kraft Roll' },
                    { id: 'chemical', label: 'Chemical' },
                    { id: 'ac_room', label: 'AC Room Paper' },
                    { id: 'sada_khoda', label: 'Sada Khoda Kraft' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setModalCategory(cat.id)}
                    className={`px-2.5 py-1.5 font-medium rounded-lg border cursor-pointer ${
                      modalCategory === cat.id
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Select Roll / Chemical / AC Room Design Paper *
                </label>
                <select
                  required
                  value={selectedItemId}
                  onChange={(e) => handleSelectItem(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Choose available stock item...</option>
                  {availableItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      [{RAW_MATERIAL_CATEGORY_META[item.category].shortLabel}] {item.name} ·{' '}
                      {item.rollOrBatchNo} ({item.availableQty} {item.unit} avail)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Qty Used {selectedItem ? `(${selectedItem.unit})` : ''} *
                  </label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    max={selectedItem?.availableQty || 1000000}
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Shift</label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as PressShift)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Day">Day Shift</option>
                    <option value="Night">Night Shift</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-medium text-slate-700 mb-1">Issue Slip No</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={slipNo}
                    onChange={(e) => setSlipNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Machine / Plant Department *
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {USAGE_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Press Plan / Load No (Optional)
                  </label>
                  <input
                    type="text"
                    list="usage-press-plans"
                    maxLength={40}
                    value={pressPlanNo}
                    onChange={(e) => setPressPlanNo(e.target.value.toUpperCase())}
                    placeholder="e.g. LD-2612-01"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                  <datalist id="usage-press-plans">
                    {pressPlans.slice(0, 20).map((p) => (
                      <option key={p.id} value={p.loadNo}>
                        {p.planNo} · {p.designCode}
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Usage Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={txTime}
                    onChange={(e) => setTxTime(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Treater run for 1042 SF / PF Resin Kettle #2"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedItem}
                  className="px-5 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Usage Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
