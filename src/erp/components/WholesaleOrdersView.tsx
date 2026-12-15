import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  PackageCheck,
  Plus,
  Printer,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  SHEET_GRADES,
  WRAPPING_TYPES,
  type DispatchStage9,
  type LaminateFinish,
  type LaminateThickness,
  type OrderStage,
  type SheetGrade,
  type WholesaleOrder,
} from '../types';
import { DISPATCH_STAGES_9 } from '../i18n';
import type { ErpStore } from '../useErpStore';
import {
  daysBetween,
  downloadCsv,
  formatDateShort,
  generateWhatsAppOrderText,
} from '../exportUtils';

interface WholesaleOrdersViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface DraftLineItem {
  thickness: LaminateThickness;
  designCode: string;
  designName: string;
  finish: LaminateFinish;
  grade: SheetGrade;
  quantity: number;
  rate: number;
}

export const WholesaleOrdersView: React.FC<WholesaleOrdersViewProps> = ({
  store,
  operatorName,
  onNotify,
}) => {
  const {
    state,
    masterSettings,
    createWholesaleOrder,
    pickAndWrapOrder,
    finalDispatchOrder,
    advanceOrderDispatchStage9,
  } = store;
  const today = new Date().toISOString().slice(0, 10);
  const [linkQrByOrder, setLinkQrByOrder] = useState<Record<string, string>>({});

  const [stageTab, setStageTab] = useState<'ALL' | OrderStage>('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [wrapTarget, setWrapTarget] = useState<WholesaleOrder | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<WholesaleOrder | null>(null);
  const [challanOrder, setChallanOrder] = useState<WholesaleOrder | null>(null);
  const [whatsappPreview, setWhatsappPreview] = useState<WholesaleOrder | null>(null);

  const firstWh = state.warehouseStock[0];

  const [orderForm, setOrderForm] = useState({
    partyName: '',
    referenceName: '',
    date: today,
    folder: state.folders[0]?.name || 'Senzo Fab',
    wrappingType: WRAPPING_TYPES[0],
    gstPercent: 0,
    transportName: 'VRL Logistics',
    transportCharge: 0,
    notes: '',
    items: [
      {
        thickness: firstWh?.thickness || ('0.92mm' as LaminateThickness),
        designCode: firstWh?.designCode || 'ST-1042',
        designName: firstWh?.designName || 'Linen Weave Ivory',
        finish: firstWh?.finish || ('SF' as LaminateFinish),
        grade: 'A Grade' as SheetGrade,
        quantity: 60,
        rate: 0,
      },
    ] as DraftLineItem[],
  });

  const [wrapForm, setWrapForm] = useState({
    bundlesCount: 10,
    wrappingDate: today,
    wrappedBy: operatorName,
  });

  const [dispatchForm, setDispatchForm] = useState({
    vehicleNo: '',
    transportName: '',
    driverMobile: '',
    dispatchedDate: today,
    dispatchedBy: operatorName,
  });

  const stageCounts = useMemo(
    () => ({
      all: state.orders.length,
      pending: state.orders.filter((o) => o.status === 'Pending Picking').length,
      ready: state.orders.filter((o) => o.status === 'Order Ready').length,
      dispatched: state.orders.filter((o) => o.status === 'Dispatched').length,
    }),
    [state.orders]
  );

  const filteredOrders = useMemo(
    () => state.orders.filter((o) => stageTab === 'ALL' || o.status === stageTab),
    [state.orders, stageTab]
  );

  const draftTotalSheets = useMemo(
    () => orderForm.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
    [orderForm.items]
  );

  const handleCopyWhatsApp = async (order: WholesaleOrder) => {
    const text = generateWhatsAppOrderText(order);
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`WhatsApp Order text copied for ${order.orderNo}.`, 'success');
    } catch {
      setWhatsappPreview(order);
    }
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createWholesaleOrder(orderForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not create wholesale order.', 'error');
      return;
    }
    onNotify(res.message || 'Wholesale order created.', 'success');
    setShowCreateModal(false);
    setOrderForm((prev) => ({ ...prev, partyName: '', referenceName: '', notes: '' }));
  };

  const handleConfirmWrap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wrapTarget) return;
    const res = pickAndWrapOrder({
      orderId: wrapTarget.id,
      ...wrapForm,
    });
    if (!res.ok) {
      onNotify(res.error || 'Could not complete wrapping.', 'error');
      return;
    }
    onNotify(res.message || 'Order marked Ready for Vehicle.', 'success');
    setWrapTarget(null);
  };

  const handleConfirmDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTarget) return;
    const res = finalDispatchOrder({
      orderId: dispatchTarget.id,
      ...dispatchForm,
    });
    if (!res.ok || !res.data) {
      onNotify(res.error || 'Final dispatch failed.', 'error');
      return;
    }
    onNotify(res.message || 'Gate Pass issued & order dispatched.', 'success');
    setDispatchTarget(null);
    setChallanOrder(res.data);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `SomyaTouch_WholesaleOrders_${today}.csv`,
      [
        'Order No.',
        'Date',
        'Party Name',
        'Reference',
        'Folder / Brand',
        'Total Sheets',
        'Stage',
        'Bundles',
        'Wrapping Date',
        'Gate Pass',
        'Vehicle No.',
        'Dispatch Date',
      ],
      state.orders.map((o) => [
        o.orderNo,
        o.date,
        o.partyName,
        o.referenceName,
        o.folder,
        o.items.reduce((s, i) => s + i.quantity, 0),
        o.status,
        o.bundlesCount || '',
        o.wrappingDate || '',
        o.challanNo || '',
        o.vehicleNo || '',
        o.dispatchedDate || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 09 · 3-Stage Order-to-Dispatch Lifecycle
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Wholesale Orders, Wrapping Staging &amp; Gate Out Dispatch
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Stage 1: Create Order (Pending Picking) → Stage 2: Pick &amp; Wrap (Order Ready) → Stage
            3: Vehicle Arrived &amp; Gate Pass Dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Orders
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-amber-400" />
            Create Wholesale Order
          </button>
        </div>
      </div>

      {/* Stage Filter Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL', label: `All Orders (${stageCounts.all})` },
            { id: 'Pending Picking', label: `1. Pending Picking (${stageCounts.pending})` },
            { id: 'Order Ready', label: `2. Order Ready / Waiting Vehicle (${stageCounts.ready})` },
            { id: 'Dispatched', label: `3. Dispatched / Gate Out (${stageCounts.dispatched})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStageTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              stageTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orders List */}
      <div className="no-print space-y-4">
        {filteredOrders.map((order) => {
          const totalSheets = order.items.reduce((sum, i) => sum + i.quantity, 0);
          const waitingDays =
            order.status === 'Order Ready' && order.wrappingDate
              ? daysBetween(order.wrappingDate)
              : 0;

          return (
            <div
              key={order.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-slate-900">
                      {order.orderNo}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {order.folder}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-bold ${
                        order.status === 'Dispatched'
                          ? 'bg-emerald-100 text-emerald-800'
                          : order.status === 'Order Ready'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {order.status}
                    </span>
                    {order.status === 'Order Ready' && order.wrappingDate && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800">
                        <Clock className="h-3 w-3" />
                        Waiting for Vehicle: {waitingDays} Day{waitingDays === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-display text-base font-bold text-slate-900">
                    {order.partyName}
                  </div>
                  <div className="text-xs text-slate-500">
                    Ref: {order.referenceName} · Date: {formatDateShort(order.date)} · Packing:{' '}
                    {order.wrappingType} · Transport: {order.transportName}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyWhatsApp(order)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5 text-emerald-600" />
                    Copy WhatsApp Text
                  </button>

                  {order.status === 'Pending Picking' && (
                    <button
                      type="button"
                      onClick={() => {
                        setWrapTarget(order);
                        setWrapForm({
                          bundlesCount: Math.max(1, Math.ceil(totalSheets / 10)),
                          wrappingDate: today,
                          wrappedBy: operatorName,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap"
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      Pick &amp; Complete Wrapping
                    </button>
                  )}

                  {order.status === 'Order Ready' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDispatchTarget(order);
                        setDispatchForm({
                          vehicleNo: '',
                          transportName: order.transportName,
                          driverMobile: '',
                          dispatchedDate: today,
                          dispatchedBy: operatorName,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Truck className="h-3.5 w-3.5 text-amber-400" />
                      Vehicle Arrived → Final Dispatch
                    </button>
                  )}

                  {order.status === 'Dispatched' && (
                    <button
                      type="button"
                      onClick={() => setChallanOrder(order)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Gate Pass ({order.challanNo})
                    </button>
                  )}
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Thickness</th>
                      <th className="px-3.5 py-2">Design Code &amp; Name</th>
                      <th className="px-3.5 py-2">Finish</th>
                      <th className="px-3.5 py-2">Grade</th>
                      <th className="px-3.5 py-2 text-right">Qty (Sheets)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3.5 py-2 font-mono font-semibold">{item.thickness}</td>
                        <td className="px-3.5 py-2 font-medium text-slate-900">
                          {item.designCode} — {item.designName}
                        </td>
                        <td className="px-3.5 py-2">{item.finish}</td>
                        <td className="px-3.5 py-2 font-semibold text-emerald-700">{item.grade}</td>
                        <td className="px-3.5 py-2 text-right font-mono font-bold text-slate-900">
                          {item.quantity} Sh
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 9-Stage Dispatch Workflow & Load/Bundle QR Traceability Bar */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-slate-500">
                    9-Stage Dispatch:
                  </span>
                  <select
                    value={
                      order.dispatchStage9 ||
                      (order.status === 'Dispatched'
                        ? 'Dispatched'
                        : order.status === 'Order Ready'
                        ? 'Ready to Dispatch'
                        : 'Order Received')
                    }
                    onChange={(e) => {
                      const nextStage = e.target.value as DispatchStage9;
                      const res = advanceOrderDispatchStage9(order.id, nextStage);
                      onNotify(
                        res.ok ? res.message || 'Stage updated.' : res.error || 'Update failed.',
                        res.ok ? 'success' : 'error'
                      );
                    }}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                  >
                    {DISPATCH_STAGES_9.map((st) => (
                      <option key={st.key} value={st.key}>
                        {st.hi} ({st.en})
                      </option>
                    ))}
                  </select>
                  {order.linkedBundleNos && order.linkedBundleNos.length > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-emerald-800">
                      Bundles: {order.linkedBundleNos.join(', ')}
                    </span>
                  )}
                  {order.linkedLoadQrIds && order.linkedLoadQrIds.length > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-amber-800">
                      Loads: {order.linkedLoadQrIds.join(', ')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    value={linkQrByOrder[order.id] || ''}
                    onChange={(e) =>
                      setLinkQrByOrder((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-700"
                  >
                    <option value="">Link Bundle / Load QR…</option>
                    {state.bundles.map((b) => (
                      <option key={b.id} value={`B:${b.bundleNo}`}>
                        Bundle: {b.bundleNo} ({b.designCode} · {b.bundleQty - b.dispatchedQty} sh)
                      </option>
                    ))}
                    {state.qrStickers.slice(0, 20).map((s) => (
                      <option key={s.id} value={`L:${s.loadQrId || s.token}`}>
                        Load: {s.loadQrId || s.token} ({s.designCode})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const val = linkQrByOrder[order.id];
                      if (!val) return;
                      const isBundle = val.startsWith('B:');
                      const code = val.slice(2);
                      const targetStage: DispatchStage9 =
                        order.dispatchStage9 ||
                        (order.status === 'Dispatched' ? 'Dispatched' : 'Packing Completed');
                      const res = advanceOrderDispatchStage9(
                        order.id,
                        targetStage,
                        !isBundle ? code : undefined,
                        isBundle ? code : undefined
                      );
                      setLinkQrByOrder((prev) => ({ ...prev, [order.id]: '' }));
                      onNotify(
                        res.ok ? `Linked ${code} to ${order.orderNo}.` : res.error || 'Failed.',
                        res.ok ? 'success' : 'error'
                      );
                    }}
                    className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    Link QR
                  </button>
                </div>
              </div>

              {/* Footer Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex flex-wrap gap-4">
                  <span>
                    Total Sheets: <strong className="font-mono text-slate-900">{totalSheets}</strong>
                  </span>
                  {order.bundlesCount && (
                    <span>
                      Wrapped: <strong className="font-mono text-slate-900">{order.bundlesCount} Bundles</strong> (
                      {order.wrappingDate ? formatDateShort(order.wrappingDate) : ''})
                    </span>
                  )}
                  {order.vehicleNo && (
                    <span className="text-emerald-800">
                      Truck: <strong className="font-mono">{order.vehicleNo}</strong> · Driver:{' '}
                      {order.driverMobile}
                    </span>
                  )}
                </div>
                <div className="font-mono text-sm font-extrabold text-slate-950">
                  Total Quantity: {totalSheets.toLocaleString('en-IN')} Sheets
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Stage 1: Create Wholesale Order Modal */}
      {showCreateModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Stage 1: Create Wholesale Order (Pending Picking)
                </h3>
                <p className="text-xs text-slate-500">
                  Select items &amp; grades synced with Godown Stock; sheets stay in Loose Stock
                  until Stage 2 Wrapping.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Party Name</label>
                  <input
                    type="text"
                    required
                    value={orderForm.partyName}
                    onChange={(e) => setOrderForm({ ...orderForm, partyName: e.target.value })}
                    placeholder="e.g. Patel Laminate Distributors (Rajkot)"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Reference Name
                  </label>
                  <input
                    type="text"
                    required
                    value={orderForm.referenceName}
                    onChange={(e) => setOrderForm({ ...orderForm, referenceName: e.target.value })}
                    placeholder="Agent / Broker"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Order Date</label>
                  <input
                    type="date"
                    required
                    value={orderForm.date}
                    onChange={(e) => setOrderForm({ ...orderForm, date: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Order Line Items (Quick-Pick from Godown Loose Stock)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderForm((prev) => ({
                        ...prev,
                        items: [
                          ...prev.items,
                          {
                            thickness: masterSettings.thicknesses[1] || masterSettings.thicknesses[0] || '0.82mm',
                            designCode: state.designs[0]?.designCode || 'ST-1042',
                            designName: state.designs[0]?.designName || 'Linen Weave Ivory',
                            finish: masterSettings.finishes[0] || 'SF',
                            grade: 'A Grade',
                            quantity: 50,
                            rate: 0,
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Row
                  </button>
                </div>

                {orderForm.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-bold uppercase text-slate-400">
                        Design (Godown Stock)
                      </label>
                      <select
                        value={`${item.designCode}|${item.thickness}|${item.finish}|${item.grade}`}
                        onChange={(e) => {
                          const [code, thick, fin, grd] = e.target.value.split('|');
                          const wh = state.warehouseStock.find(
                            (w) =>
                              w.designCode === code &&
                              w.thickness === thick &&
                              w.finish === fin &&
                              w.grade === grd
                          );
                          setOrderForm((prev) => ({
                            ...prev,
                            folder: wh?.folder || prev.folder,
                            items: prev.items.map((row, rIdx) =>
                              rIdx === idx
                                ? {
                                    ...row,
                                    designCode: code,
                                    designName: wh?.designName || row.designName,
                                    thickness: thick as LaminateThickness,
                                    finish: fin as LaminateFinish,
                                    grade: grd as SheetGrade,
                                    rate: 0,
                                  }
                                : row
                            ),
                          }));
                        }}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {state.warehouseStock.map((w) => (
                          <option
                            key={w.id}
                            value={`${w.designCode}|${w.thickness}|${w.finish}|${w.grade}`}
                          >
                            {w.designCode} {w.thickness} {w.finish} ({w.grade}) — Loose:{' '}
                            {w.godownLooseSheets}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-400">
                        Thickness
                      </label>
                      <select
                        value={item.thickness}
                        onChange={(e) =>
                          setOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, rIdx) =>
                              rIdx === idx
                                ? { ...row, thickness: e.target.value as LaminateThickness }
                                : row
                            ),
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                      >
                        {masterSettings.thicknesses.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-400">
                        Finish
                      </label>
                      <select
                        value={item.finish}
                        onChange={(e) =>
                          setOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, rIdx) =>
                              rIdx === idx
                                ? { ...row, finish: e.target.value as LaminateFinish }
                                : row
                            ),
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {masterSettings.finishes.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-400">
                        Grade
                      </label>
                      <select
                        value={item.grade}
                        onChange={(e) =>
                          setOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, rIdx) =>
                              rIdx === idx
                                ? { ...row, grade: e.target.value as SheetGrade }
                                : row
                            ),
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {SHEET_GRADES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-400">
                        Qty (Sheets)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          setOrderForm((prev) => ({
                            ...prev,
                            items: prev.items.map((row, rIdx) =>
                              rIdx === idx ? { ...row, quantity: Number(e.target.value), rate: 0 } : row
                            ),
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-xs font-bold"
                      />
                    </div>
                    <div className="flex items-end justify-end sm:col-span-1">
                      {orderForm.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOrderForm((prev) => ({
                              ...prev,
                              items: prev.items.filter((_, rIdx) => rIdx !== idx),
                            }))
                          }
                          className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Footer Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Folder / Brand
                  </label>
                  <select
                    value={orderForm.folder}
                    onChange={(e) => setOrderForm({ ...orderForm, folder: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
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
                    Wrapping Type
                  </label>
                  <select
                    value={orderForm.wrappingType}
                    onChange={(e) => setOrderForm({ ...orderForm, wrappingType: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {WRAPPING_TYPES.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Transport Name
                  </label>
                  <input
                    type="text"
                    value={orderForm.transportName}
                    onChange={(e) => setOrderForm({ ...orderForm, transportName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                <div className="text-xs text-slate-300">
                  {orderForm.items.length} Line Item{orderForm.items.length === 1 ? '' : 's'} ·{' '}
                  {orderForm.wrappingType}
                </div>
                <div className="font-mono text-base font-extrabold text-amber-400">
                  Total: {draftTotalSheets.toLocaleString('en-IN')} Sheets
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Save Order (Pending Picking)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stage 2: Pick from Godown & Complete Wrapping Modal */}
      {wrapTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Stage 2: Pick &amp; Wrap — {wrapTarget.orderNo}
                </h3>
                <p className="text-xs text-slate-500">
                  Moves sheets from Godown Loose Stock → Order Ready Stock (Waiting Vehicle).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWrapTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmWrap} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Wrapped Bundles Count
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={wrapForm.bundlesCount}
                  onChange={(e) =>
                    setWrapForm({ ...wrapForm, bundlesCount: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Wrapping Date</label>
                <input
                  type="date"
                  required
                  value={wrapForm.wrappingDate}
                  onChange={(e) => setWrapForm({ ...wrapForm, wrappingDate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Loading / Wrapping Supervisor
                </label>
                <input
                  type="text"
                  required
                  value={wrapForm.wrappedBy}
                  onChange={(e) => setWrapForm({ ...wrapForm, wrappedBy: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWrapTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                >
                  Confirm Wrapping → Order Ready
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stage 3: Vehicle Arrived -> Final Dispatch Modal */}
      {dispatchTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Stage 3: Vehicle Arrived &amp; Gate Out — {dispatchTarget.orderNo}
                </h3>
                <p className="text-xs text-slate-500">
                  Permanently deducts from Order Ready Stock &amp; generates Gate Pass / Challan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispatchTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmDispatch} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Vehicle Number
                </label>
                <input
                  type="text"
                  required
                  value={dispatchForm.vehicleNo}
                  onChange={(e) =>
                    setDispatchForm({ ...dispatchForm, vehicleNo: e.target.value.toUpperCase() })
                  }
                  placeholder="GJ-36-T-4821"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Transporter Name
                </label>
                <input
                  type="text"
                  required
                  value={dispatchForm.transportName}
                  onChange={(e) =>
                    setDispatchForm({ ...dispatchForm, transportName: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Driver Mobile
                  </label>
                  <input
                    type="text"
                    required
                    value={dispatchForm.driverMobile}
                    onChange={(e) =>
                      setDispatchForm({ ...dispatchForm, driverMobile: e.target.value })
                    }
                    placeholder="+91 98..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Dispatch Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dispatchForm.dispatchedDate}
                    onChange={(e) =>
                      setDispatchForm({ ...dispatchForm, dispatchedDate: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDispatchTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Issue Gate Pass &amp; Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Gate Pass / Delivery Challan Modal */}
      {challanOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="print-only-area w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="no-print mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Gate Pass / Delivery Challan Ready
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5 text-amber-400" />
                  Print Gate Pass
                </button>
                <button
                  type="button"
                  onClick={() => setChallanOrder(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="border-b-2 border-slate-900 pb-3 text-center">
                <div className="font-display text-xl font-extrabold tracking-wide text-slate-950">
                  SOMYA TOUCH LAMINATE PVT. LTD.
                </div>
                <div className="text-xs text-slate-600">
                  Morbi, Gujarat · Decorative Mica Laminate Manufacturing &amp; Wholesale
                </div>
                <div className="mt-1 font-mono text-xs font-bold uppercase tracking-widest text-slate-900">
                  FACTORY GATE PASS &amp; DELIVERY CHALLAN · {challanOrder.challanNo}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-bold uppercase text-slate-400">Consignee / Party</div>
                  <div className="mt-0.5 font-bold text-slate-900">{challanOrder.partyName}</div>
                  <div>Ref: {challanOrder.referenceName}</div>
                  <div>Folder / Brand: {challanOrder.folder}</div>
                </div>
                <div className="text-right font-mono">
                  <div>Order: {challanOrder.orderNo}</div>
                  <div>Dispatch Date: {challanOrder.dispatchedDate}</div>
                  <div className="font-bold text-slate-950">Vehicle: {challanOrder.vehicleNo}</div>
                  <div>
                    {challanOrder.transportName} · {challanOrder.driverMobile}
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-left">Design</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-left">Spec</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-left">Grade</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-right">Qty (Sheets)</th>
                  </tr>
                </thead>
                <tbody>
                  {challanOrder.items.map((item) => (
                    <tr key={item.id}>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {item.designCode} — {item.designName}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono">
                        {item.thickness} · {item.finish}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">{item.grade}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono font-bold">
                        {item.quantity} Sh
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex items-center justify-between text-xs">
                <div>
                  Packed Bundles: <strong>{challanOrder.bundlesCount}</strong> ({challanOrder.wrappingType})
                </div>
                <div className="font-mono text-sm font-extrabold">
                  Total Sheets:{' '}
                  {challanOrder.items.reduce((s, i) => s + i.quantity, 0).toLocaleString('en-IN')} Sh
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fallback WhatsApp Preview Modal */}
      {whatsappPreview && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                WhatsApp Order Summary ({whatsappPreview.orderNo})
              </h3>
              <button
                type="button"
                onClick={() => setWhatsappPreview(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
              {generateWhatsAppOrderText(whatsappPreview)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
