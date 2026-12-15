import React, { useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, Plus, Search, ShoppingCart } from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import type { PurchaseOrderCategory } from '../types';
import { tx, type UiLanguage } from '../i18n';

interface PurchaseManagementViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

const CATEGORIES: PurchaseOrderCategory[] = [
  'Chemical Purchase',
  'Design Roll Purchase',
  'Control Purchase',
  'Raw Material Purchase',
];

export const PurchaseManagementView: React.FC<PurchaseManagementViewProps> = ({
  store,
  operatorName,
  onNotify,
  lang,
}) => {
  const suppliers = useMemo(
    () => store.state.parties.filter((p) => p.partyType === 'Supplier'),
    [store.state.parties]
  );

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | PurchaseOrderCategory>('ALL');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [purchaseCategory, setPurchaseCategory] = useState<PurchaseOrderCategory>('Chemical Purchase');
  const [materialName, setMaterialName] = useState('');
  const [qty, setQty] = useState('1000');
  const [unit, setUnit] = useState('KG');
  const [expectedDelivery, setExpectedDelivery] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [remarks, setRemarks] = useState('');

  const filteredPos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.state.purchaseOrders.filter((po) => {
      if (categoryFilter !== 'ALL' && po.purchaseCategory !== categoryFilter) return false;
      if (q) {
        return (
          po.poNo.toLowerCase().includes(q) ||
          po.supplierName.toLowerCase().includes(q) ||
          po.materialName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [store.state.purchaseOrders, categoryFilter, search]);

  const totals = useMemo(() => {
    const totalCount = store.state.purchaseOrders.length;
    const pending = store.state.purchaseOrders.filter((p) => p.status === 'Pending Approval').length;
    const approved = store.state.purchaseOrders.filter((p) => p.status === 'Approved').length;
    const received = store.state.purchaseOrders.filter((p) => p.status === 'Received').length;
    return { totalCount, pending, approved, received };
  }, [store.state.purchaseOrders]);

  const handleCreatePo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.createPurchaseOrder({
      supplierId: supplierId || suppliers[0]?.id || '',
      purchaseCategory,
      materialName,
      qty: Number(qty),
      unit,
      rate: 0,
      gstPercent: 0,
      expectedDelivery,
      paymentMode: 'BILLING',
      remarks,
    });
    if (!res.ok) {
      onNotify(res.error || 'Failed to create PO', 'error');
      return;
    }
    onNotify(res.message || 'Purchase Order created', 'success');
    setMaterialName('');
    setRemarks('');
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'खरीद व सप्लायर प्रबंधन', 'Purchase & Procurement')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'खरीद प्रबंधन (केमिकल, डिज़ाइन रोल, कंट्रोल, रॉ मटेरियल)', 'Purchase Management & PO Approval')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 text-amber-400" />
          {tx(lang, 'नया परचेज ऑर्डर (PO)', 'New Purchase Order')}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {tx(lang, 'कुल परचेज ऑर्डर (PO)', 'Total Purchase Orders')}
          </div>
          <div className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums">
            {totals.totalCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {tx(lang, 'स्वीकृति लंबित', 'Pending Approval')}
          </div>
          <div className="mt-1.5 font-display text-xl font-bold text-amber-700 tabular-nums">
            {totals.pending}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {tx(lang, 'स्वीकृत (आगमन प्रतीक्षा)', 'Approved (In Transit)')}
          </div>
          <div className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums">
            {totals.approved}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {tx(lang, 'प्राप्त (गोदाम में जमा)', 'Received in Godown')}
          </div>
          <div className="mt-1.5 font-display text-xl font-bold text-emerald-700 tabular-nums">
            {totals.received}
          </div>
        </div>
      </div>

      {/* Category Filter & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat === 'ALL' ? tx(lang, 'सभी श्रेणियां', 'All Categories') : cat}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tx(lang, 'PO नं., सप्लायर या मटेरियल खोजें...', 'Search PO, supplier, material...')}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-amber-500 focus:outline-none"
          />
        </div>
      </div>

      {/* PO Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">PO No. / Date</th>
              <th className="px-4 py-3">{tx(lang, 'श्रेणी व सप्लायर', 'Category & Supplier')}</th>
              <th className="px-4 py-3">{tx(lang, 'सामग्री विवरण', 'Material')}</th>
              <th className="px-4 py-3 text-right">{tx(lang, 'मात्रा (Qty)', 'Quantity')}</th>
              <th className="px-4 py-3">{tx(lang, 'अपेक्षित डिलीवरी', 'Expected Delivery')}</th>
              <th className="px-4 py-3">{tx(lang, 'स्थिति व कार्यवाही', 'Status & Action')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPos.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {tx(lang, 'कोई परचेज ऑर्डर दर्ज नहीं है।', 'No purchase orders recorded yet.')}
                </td>
              </tr>
            ) : (
              filteredPos.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-slate-900">{po.poNo}</div>
                    <div className="font-mono text-[11px] text-slate-500">{po.date}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{po.supplierName}</div>
                    <div className="text-[11px] text-amber-700">{po.purchaseCategory}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{po.materialName}</div>
                    {po.remarks && <div className="text-[11px] text-slate-500">{po.remarks}</div>}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {po.qty.toLocaleString('en-IN')} {po.unit}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {po.expectedDelivery}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          po.status === 'Received'
                            ? 'text-emerald-700'
                            : po.status === 'Approved'
                            ? 'text-blue-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {po.status}
                      </span>
                      {po.status === 'Pending Approval' && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = store.approvePurchaseOrder(po.id, operatorName);
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-500"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {tx(lang, 'स्वीकृत करें', 'Approve')}
                        </button>
                      )}
                      {po.status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = store.receivePurchaseOrder(po.id, operatorName);
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                        >
                          <PackageCheck className="h-3 w-3" />
                          {tx(lang, 'गोदाम में प्राप्त करें', 'Receive Stock')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create PO Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                <ShoppingCart className="h-4 w-4 text-amber-600" />
                {tx(lang, 'नया परचेज ऑर्डर बनाएं', 'Create Purchase Order')}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                {tx(lang, 'बंद करें', 'Close')}
              </button>
            </div>
            <form onSubmit={handleCreatePo} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">{tx(lang, 'सप्लायर चुनें', 'Supplier')}</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">{tx(lang, 'खरीद श्रेणी', 'Purchase Category')}</label>
                <select
                  value={purchaseCategory}
                  onChange={(e) => setPurchaseCategory(e.target.value as PurchaseOrderCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">{tx(lang, 'मटेरियल नाम', 'Material Name')}</label>
                <input
                  required
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  placeholder="e.g. Melamine Powder 99.8% / ST-1042 Decor Roll"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'मात्रा (Qty)', 'Quantity')}</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'यूनिट (Unit)', 'Unit')}</label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="KG">KG</option>
                  <option value="Litres">Litres</option>
                  <option value="Rolls">Rolls</option>
                  <option value="Pieces">Pieces</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'अपेक्षित डिलीवरी तिथि', 'Expected Delivery')}</label>
                <input
                  type="date"
                  value={expectedDelivery}
                  onChange={(e) => setExpectedDelivery(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'टिप्पणी', 'Remarks')}</label>
                <input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional delivery or batch note"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  {tx(lang, 'रद्द करें', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F172A] px-5 py-2 font-semibold text-white hover:bg-slate-800"
                >
                  {tx(lang, 'PO सुरक्षित करें', 'Save Purchase Order')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
