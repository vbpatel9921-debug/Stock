import { useEffect, useState } from 'react';
import { Printer, Search, Truck, X } from 'lucide-react';
import {
  dispatchDirectFromStock,
  dispatchFromReadyBatch,
  formatMfgDate,
} from '../lib/stockService';
import type { DispatchRecord, ReadyBatch, StockItem } from '../types/inventory';

interface DispatchViewProps {
  uid: string;
  dispatches: DispatchRecord[];
  stockItems: StockItem[];
  readyBatches: ReadyBatch[];
  prefillReadyBatch?: ReadyBatch | null;
  prefillDirectStock?: StockItem | null;
  onClearPrefill: () => void;
  onNotify: (msg: string) => void;
}

export function DispatchView({
  uid,
  dispatches,
  stockItems,
  readyBatches,
  prefillReadyBatch,
  prefillDirectStock,
  onClearPrefill,
  onNotify,
}: DispatchViewProps) {
  const [search, setSearch] = useState('');
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [sourceMode, setSourceMode] = useState<'ready_material' | 'direct_stock'>('ready_material');

  const [selectedReadyId, setSelectedReadyId] = useState('');
  const [selectedStockId, setSelectedStockId] = useState('');
  const [challanNo, setChallanNo] = useState(`CH-${Date.now().toString().slice(-5)}`);
  const [partyName, setPartyName] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [quantity, setQuantity] = useState(20);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printChallan, setPrintChallan] = useState<DispatchRecord | null>(null);

  const openReadyBatches = readyBatches.filter((b) => b.status === 'ready');
  const availableStocks = stockItems.filter((s) => s.availableSheets > 0);

  useEffect(() => {
    if (prefillReadyBatch) {
      setSourceMode('ready_material');
      setSelectedReadyId(prefillReadyBatch.id);
      setPartyName(prefillReadyBatch.partyName || '');
      setQuantity(prefillReadyBatch.quantity);
      setChallanNo(`CH-${Date.now().toString().slice(-5)}`);
      setShowDispatchModal(true);
    } else if (prefillDirectStock) {
      setSourceMode('direct_stock');
      setSelectedStockId(prefillDirectStock.id);
      setQuantity(Math.min(20, prefillDirectStock.availableSheets));
      setChallanNo(`CH-${Date.now().toString().slice(-5)}`);
      setShowDispatchModal(true);
    }
  }, [prefillReadyBatch, prefillDirectStock]);

  const activeReady = openReadyBatches.find((b) => b.id === selectedReadyId);
  const activeStock = stockItems.find((s) => s.id === selectedStockId);

  const filteredDispatches = dispatches.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      d.challanNo.toLowerCase().includes(q) ||
      d.partyName.toLowerCase().includes(q) ||
      d.designCode.toLowerCase().includes(q) ||
      d.loadNo.toLowerCase().includes(q) ||
      (d.vehicleNo || '').toLowerCase().includes(q)
    );
  });

  const closeModal = () => {
    setShowDispatchModal(false);
    setError(null);
    onClearPrefill();
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!challanNo.trim() || !partyName.trim()) {
      setError('Challan No and Party Name are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (sourceMode === 'ready_material') {
        if (!activeReady) {
          throw new Error('Select a staged Ready Material batch to dispatch.');
        }
        const stockItem = stockItems.find((s) => s.id === activeReady.stockItemId);
        if (!stockItem) {
          throw new Error('Linked stock load not found.');
        }
        await dispatchFromReadyBatch(uid, activeReady, stockItem, {
          challanNo,
          partyName,
          vehicleNo,
          driverName,
          quantity: activeReady.quantity,
          notes,
          issueOrderId: activeReady.issueOrderId,
        });
        onNotify(
          `Dispatched ${activeReady.quantity} sheets (${activeReady.designCode} · ${activeReady.loadNo}) under ${challanNo.toUpperCase()}.`
        );
      } else {
        if (!activeStock) {
          throw new Error('Select a stock load for direct dispatch.');
        }
        await dispatchDirectFromStock(uid, activeStock, {
          challanNo,
          partyName,
          vehicleNo,
          driverName,
          quantity,
          notes,
        });
        onNotify(
          `Dispatched ${quantity} sheets (${activeStock.designCode} · ${activeStock.loadNo}) under ${challanNo.toUpperCase()}.`
        );
      }

      setVehicleNo('');
      setDriverName('');
      setNotes('');
      setChallanNo(`CH-${Date.now().toString().slice(-5)}`);
      closeModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record dispatch.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search challan no, party, vehicle no, Load No..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
          />
        </div>

        <button
          type="button"
          disabled={openReadyBatches.length === 0 && availableStocks.length === 0}
          onClick={() => {
            if (openReadyBatches.length > 0) {
              setSourceMode('ready_material');
              setSelectedReadyId(openReadyBatches[0].id);
              setPartyName(openReadyBatches[0].partyName || '');
            } else if (availableStocks.length > 0) {
              setSourceMode('direct_stock');
              setSelectedStockId(availableStocks[0].id);
            }
            setShowDispatchModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Truck className="w-4 h-4" />
          New Dispatch Challan
        </button>
      </div>

      {/* Dispatch Register */}
      <div className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredDispatches.length === 0 ? (
          <div className="p-10 text-center">
            <Truck className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">No dispatch challans yet</h3>
            <p className="text-xs text-slate-500 mt-1">
              Dispatch sheets from Ready Material or directly from warehouse racks to log immutable
              delivery challans.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Challan No</th>
                  <th className="py-3 px-4 font-medium">Party &amp; Vehicle</th>
                  <th className="py-3 px-4 font-medium">Design &amp; Spec</th>
                  <th className="py-3 px-4 font-medium">Load No · Mfg Date</th>
                  <th className="py-3 px-4 font-medium">Source</th>
                  <th className="py-3 px-4 font-medium text-right">Qty</th>
                  <th className="py-3 px-4 font-medium text-right">Challan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {d.challanNo}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{d.partyName}</div>
                      <div className="text-slate-500 font-mono text-[11px] mt-0.5">
                        {d.vehicleNo || 'No vehicle no'}
                        {d.driverName ? ` · ${d.driverName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{d.designCode}</div>
                      <div className="text-slate-500">
                        {d.designName} · {d.thickness}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div className="text-slate-900">{d.loadNo}</div>
                      <div className="text-slate-500 tabular-nums">
                        Mfg: {formatMfgDate(d.mfgDate)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {d.source === 'ready_material' ? 'Ready Material' : 'Direct Stock'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {d.quantity} sh
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setPrintChallan(d)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Slip
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dispatch Modal */}
      {showDispatchModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Record Outbound Dispatch</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Deduct stock in real time and generate delivery challan with Load No traceability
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

            <form onSubmit={handleDispatchSubmit} className="p-6 space-y-4">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full">
                <button
                  type="button"
                  onClick={() => setSourceMode('ready_material')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sourceMode === 'ready_material'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  From Ready Material ({openReadyBatches.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('direct_stock')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sourceMode === 'direct_stock'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Direct from Rack Stock
                </button>
              </div>

              {sourceMode === 'ready_material' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Staged Ready Batch *
                  </label>
                  <select
                    required
                    value={selectedReadyId}
                    onChange={(e) => {
                      setSelectedReadyId(e.target.value);
                      const found = openReadyBatches.find((b) => b.id === e.target.value);
                      if (found) {
                        if (found.partyName) setPartyName(found.partyName);
                        setQuantity(found.quantity);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Choose ready batch...</option>
                    {openReadyBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.stagingBay} · {b.designCode} · Load {b.loadNo} ({b.quantity} sh)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Select Stock Load *
                    </label>
                    <select
                      required
                      value={selectedStockId}
                      onChange={(e) => setSelectedStockId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Choose load...</option>
                      {availableStocks.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.designCode} · {s.loadNo} ({s.availableSheets} avail)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Qty *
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
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Challan / Invoice No *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={challanNo}
                    onChange={(e) => setChallanNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Party / Dealer Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder="Dealer name"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vehicle No
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    placeholder="e.g. GJ-03-BW-4821"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Driver / Transport Name
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional dispatch remarks"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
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
                  {submitting ? 'Dispatching...' : 'Confirm Dispatch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Delivery Challan Slip Modal */}
      {printChallan && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="print-only-area bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="no-print px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Delivery Challan Slip</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setPrintChallan(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="flex justify-between border-b border-slate-300 pb-3">
                <div>
                  <div className="font-display text-base font-bold text-slate-950">
                    LamiTrack Warehouse Dispatch
                  </div>
                  <div className="text-slate-500">Mica Laminate Delivery Challan</div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-bold text-slate-950">{printChallan.challanNo}</div>
                  <div className="text-slate-500">Vehicle: {printChallan.vehicleNo || '—'}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-slate-500">Party / Consignee</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{printChallan.partyName}</div>
                </div>
                <div>
                  <div className="text-slate-500">Driver / Transport</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {printChallan.driverName || '—'}
                  </div>
                </div>
              </div>

              <table className="w-full text-left border border-slate-300">
                <thead className="bg-slate-50 border-b border-slate-300">
                  <tr>
                    <th className="py-2 px-3">Design &amp; Spec</th>
                    <th className="py-2 px-3">Load No / Mfg Date</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{printChallan.designCode}</div>
                      <div className="text-slate-600">
                        {printChallan.designName} · {printChallan.finish} · {printChallan.thickness}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <div>{printChallan.loadNo}</div>
                      <div className="text-slate-600">{formatMfgDate(printChallan.mfgDate)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      {printChallan.quantity} sh
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="pt-4 flex justify-between text-[11px] text-slate-500 border-t border-slate-200">
                <span>Barcode Ref: {printChallan.barcode}</span>
                <span>Authorized Warehouse Sign</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
