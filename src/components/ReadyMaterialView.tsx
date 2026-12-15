import { useEffect, useState } from 'react';
import { PackageCheck, Plus, RotateCcw, Truck, X } from 'lucide-react';
import {
  formatMfgDate,
  returnReadyBatchToStock,
  stageReadyMaterial,
} from '../lib/stockService';
import type { IssueOrder, ReadyBatch, ReadyStatus, StockItem } from '../types/inventory';

interface ReadyMaterialViewProps {
  uid: string;
  readyBatches: ReadyBatch[];
  stockItems: StockItem[];
  issueOrders: IssueOrder[];
  prefillStage?: { item: StockItem; order?: IssueOrder; qty?: number } | null;
  onClearPrefill: () => void;
  onDispatchBatch: (batch: ReadyBatch) => void;
  onNotify: (msg: string) => void;
}

const READY_STATUS_TEXT: Record<ReadyStatus, { label: string; color: string }> = {
  ready: { label: 'Ready to Load', color: 'text-blue-700' },
  dispatched: { label: 'Dispatched', color: 'text-emerald-700' },
  returned: { label: 'Returned to Rack', color: 'text-slate-500' },
};

export function ReadyMaterialView({
  uid,
  readyBatches,
  stockItems,
  issueOrders,
  prefillStage,
  onClearPrefill,
  onDispatchBatch,
  onNotify,
}: ReadyMaterialViewProps) {
  const [filter, setFilter] = useState<'ready' | 'all'>('ready');
  const [showStageModal, setShowStageModal] = useState(false);

  const [selectedStockId, setSelectedStockId] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [quantity, setQuantity] = useState(20);
  const [bundleCount, setBundleCount] = useState(2);
  const [stagingBay, setStagingBay] = useState('Dispatch Bay 1');
  const [partyName, setPartyName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillStage) {
      setSelectedStockId(prefillStage.item.id);
      setSelectedOrderId(prefillStage.order?.id || '');
      setPartyName(prefillStage.order?.partyName || '');
      const qty = prefillStage.qty || Math.min(20, prefillStage.item.availableSheets);
      setQuantity(Math.max(1, qty));
      setBundleCount(Math.max(1, Math.ceil(qty / 10)));
      setShowStageModal(true);
    }
  }, [prefillStage]);

  const availableStocks = stockItems.filter((s) => s.availableSheets > 0);
  const activeStock = stockItems.find((s) => s.id === selectedStockId);
  const openOrders = issueOrders.filter((o) => o.status === 'pending' || o.status === 'ready');

  const visibleBatches = readyBatches.filter((b) => (filter === 'ready' ? b.status === 'ready' : true));
  const activeReadySheets = readyBatches
    .filter((b) => b.status === 'ready')
    .reduce((sum, b) => sum + b.quantity, 0);

  const closeModal = () => {
    setShowStageModal(false);
    setError(null);
    onClearPrefill();
  };

  const handleStageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!activeStock) {
      setError('Select a laminate stock load first.');
      return;
    }
    setSubmitting(true);
    try {
      const linkedOrder = openOrders.find((o) => o.id === selectedOrderId);
      await stageReadyMaterial(uid, activeStock, {
        quantity,
        bundleCount,
        stagingBay,
        partyName: partyName || linkedOrder?.partyName,
        issueOrderId: linkedOrder?.id,
        orderNo: linkedOrder?.orderNo,
      });
      onNotify(
        `Staged ${quantity} sheets of ${activeStock.designCode} (${activeStock.loadNo}) in Ready Material.`
      );
      closeModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stage ready material.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async (batch: ReadyBatch) => {
    const item = stockItems.find((s) => s.id === batch.stockItemId);
    if (!item) {
      onNotify('Original stock load no longer exists.');
      return;
    }
    try {
      await returnReadyBatchToStock(uid, batch, item);
      onNotify(`Returned ${batch.quantity} sheets of ${batch.designCode} back to ${item.rackLocation}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to return batch.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setFilter('ready')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'ready'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ready to Dispatch
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All History
            </button>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            <strong className="font-mono text-blue-700">{activeReadySheets}</strong> sheets staged in
            Ready Material (Redi Matriyal)
          </span>
        </div>

        <button
          type="button"
          disabled={availableStocks.length === 0}
          onClick={() => {
            if (availableStocks[0] && !selectedStockId) {
              setSelectedStockId(availableStocks[0].id);
            }
            setShowStageModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Stage Ready Material
        </button>
      </div>

      {/* Ready Material Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {visibleBatches.length === 0 ? (
          <div className="p-10 text-center">
            <PackageCheck className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              No Ready Material staged right now
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Pick laminate sheets from stock racks and pack them into bundles here so loading
              teams can dispatch them with exact Load No and Mfg Date traceability.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Staging Bay &amp; Party</th>
                  <th className="py-3 px-4 font-medium">Design &amp; Spec</th>
                  <th className="py-3 px-4 font-medium">Load No · Mfg Date</th>
                  <th className="py-3 px-4 font-medium text-right">Qty / Bundles</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleBatches.map((batch) => {
                  const st = READY_STATUS_TEXT[batch.status];
                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{batch.stagingBay}</div>
                        <div className="text-slate-500 mt-0.5">
                          {batch.partyName || 'General Ready Stock'}
                          {batch.orderNo ? ` · ${batch.orderNo}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{batch.designCode}</div>
                        <div className="text-slate-500">
                          {batch.designName} · {batch.finish} · {batch.thickness}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className="font-medium text-slate-900">{batch.loadNo}</div>
                        <div className="text-slate-500 tabular-nums">
                          Mfg: {formatMfgDate(batch.mfgDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{batch.quantity} sh</div>
                        <div className="text-slate-500">{batch.bundleCount} bundles</div>
                      </td>
                      <td className={`py-3 px-4 font-medium ${st.color}`}>{st.label}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2">
                          {batch.status === 'ready' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onDispatchBatch(batch)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                              >
                                <Truck className="w-3.5 h-3.5" />
                                Dispatch
                              </button>
                              <button
                                type="button"
                                title="Return to available rack stock"
                                onClick={() => void handleReturn(batch)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">Closed</span>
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

      {/* Stage Ready Material Modal */}
      {showStageModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Stage Ready Material (Redi Matriyal)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reserve laminate sheets from rack stock into a packed dispatch bay
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleStageSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Select Stock Load (Barcode / Load No) *
                </label>
                <select
                  required
                  value={selectedStockId}
                  onChange={(e) => setSelectedStockId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Choose laminate load...</option>
                  {availableStocks.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.designCode} · Load {s.loadNo} · Mfg {s.mfgDate} ({s.availableSheets} avail)
                    </option>
                  ))}
                </select>
              </div>

              {openOrders.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Link to Open Issue Order (optional)
                  </label>
                  <select
                    value={selectedOrderId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedOrderId(val);
                      const ord = openOrders.find((o) => o.id === val);
                      if (ord) setPartyName(ord.partyName);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">No linked order (general ready stock)</option>
                    {openOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNo} — {o.partyName} ({o.totalRequestedSheets} sh)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sheets to Stage *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={activeStock?.availableSheets || 10000}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                  {activeStock && (
                    <p className="text-[11px] text-slate-500 mt-1 font-mono">
                      Max available: {activeStock.availableSheets} sh
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Packed Bundles *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={1000}
                    value={bundleCount}
                    onChange={(e) => setBundleCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Staging Bay *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={stagingBay}
                    onChange={(e) => setStagingBay(e.target.value)}
                    placeholder="Dispatch Bay 1"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Party / Dealer Name
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder="Optional dealer name"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Staging...' : 'Confirm Ready Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
