import { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Eye,
  LayoutGrid,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  createIssueOrder,
  deleteIssueOrder,
  formatMfgDate,
  getCurrentTimeHHMM,
  updateIssueOrder,
  updateIssueOrderStatus,
} from '../lib/stockService';
import type { MasterLists } from './MasterAttributesPanel';
import {
  getSheetGradeMeta,
  SHEET_GRADE_OPTIONS,
  type AiParsedOrderResponse,
  type DesignMaster,
  type DispatchRecord,
  type IssueOrder,
  type IssueOrderLineItem,
  type OrderPriority,
  type OrderStatus,
  type ReadyBatch,
  type SheetGrade,
  type StockItem,
} from '../types/inventory';

interface IssueOrdersViewProps {
  uid: string;
  issueOrders: IssueOrder[];
  stockItems: StockItem[];
  designMasters: DesignMaster[];
  masterLists: MasterLists;
  readyBatches: ReadyBatch[];
  dispatches: DispatchRecord[];
  operatorName: string;
  onStageOrderItem: (item: StockItem, order: IssueOrder, qty: number) => void;
  onNotify: (msg: string) => void;
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; textColor: string; dotColor: string; bgTint: string }
> = {
  pending: {
    label: 'Pending',
    textColor: 'text-amber-700',
    dotColor: 'bg-amber-500',
    bgTint: 'bg-amber-50 border-amber-200',
  },
  ready: {
    label: 'Ready Material',
    textColor: 'text-blue-700',
    dotColor: 'bg-blue-600',
    bgTint: 'bg-blue-50 border-blue-200',
  },
  dispatched: {
    label: 'Dispatched',
    textColor: 'text-emerald-700',
    dotColor: 'bg-emerald-600',
    bgTint: 'bg-emerald-50 border-emerald-200',
  },
  cancelled: {
    label: 'Cancelled',
    textColor: 'text-slate-500',
    dotColor: 'bg-slate-400',
    bgTint: 'bg-slate-100 border-slate-200',
  },
};

function createBlankLine(masterLists: MasterLists): IssueOrderLineItem {
  return {
    designCode: '',
    designName: '',
    finish: masterLists.finishes[0] || 'Suede (SF)',
    thickness: masterLists.thicknesses[0] || '1.0mm',
    sheetSize: masterLists.sheetSizes[0] || '8x4 ft',
    grade: 'A',
    requestedQty: 25,
  };
}

function formatOrderTimestamp(order: IssueOrder): string {
  if (order.orderDate) {
    const dateLabel = formatMfgDate(order.orderDate);
    return order.orderTime ? `${dateLabel} · ${order.orderTime}` : dateLabel;
  }
  if (order.createdAt?.toDate) {
    const dt = order.createdAt.toDate();
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  return '—';
}

export function IssueOrdersView({
  uid,
  issueOrders,
  stockItems,
  designMasters,
  masterLists,
  readyBatches,
  dispatches,
  operatorName,
  onStageOrderItem,
  onNotify,
}: IssueOrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Entry View & Delete modal state
  const [viewingOrderId, setViewingOrderId] = useState<string | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<IssueOrder | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Unified Create / Edit modal state
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<IssueOrder | null>(null);

  // Order form state
  const [orderNo, setOrderNo] = useState(`ORD-${Date.now().toString().slice(-5)}`);
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [orderTime, setOrderTime] = useState(getCurrentTimeHHMM());
  const [partyName, setPartyName] = useState('');
  const [city, setCity] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [transportName, setTransportName] = useState('');
  const [priority, setPriority] = useState<OrderPriority>('normal');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('pending');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<IssueOrderLineItem[]>(() => [createBlankLine(masterLists)]);

  // AI Quick Paste parser state inside create modal
  const [aiRawText, setAiRawText] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Live synced viewing order
  const viewingOrder = useMemo(
    () => (viewingOrderId ? issueOrders.find((o) => o.id === viewingOrderId) || null : null),
    [issueOrders, viewingOrderId]
  );

  // Summary KPIs
  const summary = useMemo(() => {
    const stats = {
      all: { count: 0, sheets: 0 },
      pending: { count: 0, sheets: 0 },
      ready: { count: 0, sheets: 0 },
      dispatched: { count: 0, sheets: 0 },
      cancelled: { count: 0, sheets: 0 },
    };
    for (const o of issueOrders) {
      stats.all.count += 1;
      stats.all.sheets += o.totalRequestedSheets || 0;
      stats[o.status].count += 1;
      stats[o.status].sheets += o.totalRequestedSheets || 0;
    }
    return stats;
  }, [issueOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return issueOrders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const itemMatch = o.items.some(
        (line) =>
          line.designCode.toLowerCase().includes(q) ||
          line.designName.toLowerCase().includes(q) ||
          line.finish.toLowerCase().includes(q) ||
          line.thickness.toLowerCase().includes(q)
      );
      return (
        o.orderNo.toLowerCase().includes(q) ||
        o.partyName.toLowerCase().includes(q) ||
        (o.city || '').toLowerCase().includes(q) ||
        (o.contactPhone || '').toLowerCase().includes(q) ||
        (o.transportName || '').toLowerCase().includes(q) ||
        (o.notes || '').toLowerCase().includes(q) ||
        itemMatch
      );
    });
  }, [issueOrders, statusFilter, searchTerm]);

  const findMatchedStock = (line: IssueOrderLineItem): StockItem | undefined => {
    if (line.stockItemId) {
      const exact = stockItems.find((s) => s.id === line.stockItemId);
      if (exact) return exact;
    }
    const targetCode = line.designCode.trim().toUpperCase();
    if (!targetCode) return undefined;
    const targetGrade = line.grade || 'A';
    return (
      stockItems.find(
        (s) =>
          s.designCode.toUpperCase() === targetCode &&
          (s.grade || 'A') === targetGrade &&
          s.availableSheets > 0
      ) ||
      stockItems.find(
        (s) => s.designCode.toUpperCase() === targetCode && s.availableSheets > 0
      )
    );
  };

  const openCreateModal = () => {
    setEditingOrder(null);
    setOrderNo(`ORD-${Date.now().toString().slice(-5)}`);
    setOrderDate(new Date().toISOString().slice(0, 10));
    setOrderTime(getCurrentTimeHHMM());
    setPartyName('');
    setCity('');
    setContactPhone('');
    setTransportName('');
    setPriority('normal');
    setOrderStatus('pending');
    setDueDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setLines([createBlankLine(masterLists)]);
    setAiRawText('');
    setAiError(null);
    setFormError(null);
    setShowOrderModal(true);
  };

  const openEditModal = (order: IssueOrder) => {
    setEditingOrder(order);
    setOrderNo(order.orderNo);
    setOrderDate(order.orderDate || new Date().toISOString().slice(0, 10));
    setOrderTime(order.orderTime || getCurrentTimeHHMM());
    setPartyName(order.partyName);
    setCity(order.city || '');
    setContactPhone(order.contactPhone || '');
    setTransportName(order.transportName || '');
    setPriority(order.priority);
    setOrderStatus(order.status);
    setDueDate(order.dueDate || '');
    setNotes(order.notes || '');
    setLines(
      order.items.length > 0
        ? order.items.map((l) => ({
            designCode: l.designCode,
            designName: l.designName,
            finish: l.finish || masterLists.finishes[0] || 'Suede (SF)',
            thickness: l.thickness || masterLists.thicknesses[0] || '1.0mm',
            sheetSize: l.sheetSize || masterLists.sheetSizes[0] || '8x4 ft',
            grade: l.grade || 'A',
            requestedQty: l.requestedQty,
            stockItemId: l.stockItemId,
            loadNo: l.loadNo,
            barcode: l.barcode,
          }))
        : [createBlankLine(masterLists)]
    );
    setAiRawText('');
    setAiError(null);
    setFormError(null);
    setShowOrderModal(true);
  };

  const handleSelectPickerForLine = (idx: number, rawValue: string) => {
    if (!rawValue) {
      setLines((prev) =>
        prev.map((line, i) =>
          i === idx
            ? { ...line, stockItemId: undefined, loadNo: undefined, barcode: undefined }
            : line
        )
      );
      return;
    }

    if (rawValue.startsWith('stock:')) {
      const stockId = rawValue.slice('stock:'.length);
      const matched = stockItems.find((s) => s.id === stockId);
      if (!matched) return;
      setLines((prev) =>
        prev.map((line, i) =>
          i === idx
            ? {
                ...line,
                stockItemId: matched.id,
                designCode: matched.designCode,
                designName: matched.designName,
                finish: matched.finish,
                thickness: matched.thickness,
                sheetSize: matched.sheetSize,
                grade: matched.grade || 'A',
                loadNo: matched.loadNo,
                barcode: matched.barcode,
              }
            : line
        )
      );
      return;
    }

    if (rawValue.startsWith('design:')) {
      const designId = rawValue.slice('design:'.length);
      const design = designMasters.find((d) => d.id === designId);
      if (!design) return;
      const matchingStock = stockItems.find(
        (s) =>
          s.designCode.toUpperCase() === design.designCode.toUpperCase() &&
          s.availableSheets > 0
      );
      setLines((prev) =>
        prev.map((line, i) =>
          i === idx
            ? {
                ...line,
                designCode: design.designCode,
                designName: design.designName,
                finish: design.finish,
                thickness: design.thickness,
                sheetSize: design.sheetSize,
                grade: matchingStock?.grade || line.grade || 'A',
                stockItemId: matchingStock?.id,
                loadNo: matchingStock?.loadNo,
                barcode: matchingStock?.barcode,
              }
            : line
        )
      );
    }
  };

  const handleAiParse = async () => {
    if (!aiRawText.trim()) return;
    setAiParsing(true);
    setAiError(null);
    try {
      const catalog = stockItems.map((s) => ({
        id: s.id,
        designCode: s.designCode,
        designName: s.designName,
        finish: s.finish,
        thickness: s.thickness,
        loadNo: s.loadNo,
        barcode: s.barcode,
        availableSheets: s.availableSheets,
      }));
      const resp = await fetch('/api/ai/parse-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderText: aiRawText, catalog }),
      });
      const data = (await resp.json()) as AiParsedOrderResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'AI order parsing failed.');
      }
      if (data.partyName) setPartyName(data.partyName);
      if (data.city) setCity(data.city);
      if (data.priority === 'urgent' || data.priority === 'normal') setPriority(data.priority);
      if (data.notes) setNotes(data.notes);
      if (Array.isArray(data.items) && data.items.length > 0) {
        setLines(
          data.items.slice(0, 15).map((item) => ({
            designCode: item.designCode,
            designName: item.designName || item.designCode,
            finish: item.finish || masterLists.finishes[0] || 'Suede (SF)',
            thickness: item.thickness || masterLists.thicknesses[0] || '1.0mm',
            sheetSize: masterLists.sheetSizes[0] || '8x4 ft',
            grade: 'A',
            requestedQty: Math.max(1, Number(item.requestedQty) || 1),
            stockItemId: item.matchedStockItemId || undefined,
            loadNo: item.matchedLoadNo || undefined,
            barcode: item.matchedBarcode || undefined,
          }))
        );
      }
      onNotify('AI extracted dealer order details — review and save.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to parse order text.');
    } finally {
      setAiParsing(false);
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const validLines = lines.filter((l) => l.designCode.trim() && l.requestedQty > 0);
    if (!partyName.trim() || validLines.length === 0) {
      setFormError('Party / Dealer Name and at least one laminate item are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingOrder) {
        await updateIssueOrder(editingOrder.id, {
          partyName,
          city,
          contactPhone,
          transportName,
          orderDate,
          orderTime,
          priority,
          status: orderStatus,
          dueDate,
          notes,
          items: validLines,
        });
        onNotify(`Order ${editingOrder.orderNo} updated successfully.`);
        setShowOrderModal(false);
        setEditingOrder(null);
      } else {
        const finalOrderNo = (orderNo.trim() || `ORD-${Date.now().toString().slice(-5)}`).toUpperCase();
        await createIssueOrder(uid, {
          orderNo: finalOrderNo,
          partyName,
          city,
          contactPhone,
          transportName,
          orderDate,
          orderTime,
          priority,
          dueDate,
          notes,
          createdByName: operatorName,
          items: validLines,
        });
        onNotify(`Order ${finalOrderNo} saved for ${partyName.trim()}.`);
        setShowOrderModal(false);
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : editingOrder
            ? 'Failed to update order.'
            : 'Failed to create order.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (order: IssueOrder, next: OrderStatus) => {
    try {
      await updateIssueOrderStatus(order.id, next);
      onNotify(`Order ${order.orderNo} updated to ${ORDER_STATUS_META[next].label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update order status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingOrder) return;
    setDeletingBusy(true);
    try {
      await deleteIssueOrder(deletingOrder.id);
      if (viewingOrderId === deletingOrder.id) {
        setViewingOrderId(null);
      }
      onNotify(`Order ${deletingOrder.orderNo} deleted.`);
      setDeletingOrder(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete order.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const formTotalSheets = useMemo(
    () =>
      lines.reduce(
        (sum, l) => sum + (l.designCode.trim() ? Math.max(0, Number(l.requestedQty) || 0) : 0),
        0
      ),
    [lines]
  );

  // Linked fulfillment records for currently viewed order
  const viewingLinkedReady = useMemo(
    () => (viewingOrder ? readyBatches.filter((b) => b.issueOrderId === viewingOrder.id) : []),
    [viewingOrder, readyBatches]
  );
  const viewingLinkedDispatches = useMemo(
    () => (viewingOrder ? dispatches.filter((d) => d.issueOrderId === viewingOrder.id) : []),
    [viewingOrder, dispatches]
  );

  return (
    <div className="space-y-5">
      {/* Main Interactive Workspace (hidden when printing Order Slip) */}
      <div className={viewingOrder ? 'space-y-5 no-print' : 'space-y-5'}>
        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Total Orders</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.all.count}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.all.sheets.toLocaleString('en-IN')} sheets total
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Pending Orders</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {summary.pending.count}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.pending.sheets.toLocaleString('en-IN')} sheets awaiting ready
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Ready Material</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
              {summary.ready.count}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.ready.sheets.toLocaleString('en-IN')} sheets staged
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Dispatched</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {summary.dispatched.count}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.dispatched.sheets.toLocaleString('en-IN')} sheets delivered
            </div>
          </div>
        </div>

        {/* Search, Filter, View Mode & Create Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Order No, Party, City, Transport, or Design Code..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-700"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* View Toggle + New Order Button */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  Entry Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Detailed Cards
                </button>
              </div>

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New Order Entry
              </button>
            </div>
          </div>

          {/* Status Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            {(
              [
                { id: 'all', label: 'All Orders', count: summary.all.count },
                { id: 'pending', label: 'Pending', count: summary.pending.count },
                { id: 'ready', label: 'Ready', count: summary.ready.count },
                { id: 'dispatched', label: 'Dispatched', count: summary.dispatched.count },
                { id: 'cancelled', label: 'Cancelled', count: summary.cancelled.count },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    statusFilter === tab.id ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Orders Content */}
        {filteredOrders.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900">No order entries found</h3>
            <p className="text-xs text-slate-500 mt-1">
              {searchTerm || statusFilter !== 'all'
                ? 'Try clearing your search or switching the status filter.'
                : 'Add a new customer or dealer order entry manually, or paste a WhatsApp order for AI extraction.'}
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Order Entry
            </button>
          </div>
        ) : viewMode === 'table' ? (
          /* Entry Table View (Fast Register with View, Edit, Delete) */
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Order Entries Register</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any entry to view full details, edit items/party, print slip, or stage ready material
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {filteredOrders.length} {filteredOrders.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Order No &amp; Date</th>
                    <th className="py-2.5 px-4 font-medium">Party / Dealer</th>
                    <th className="py-2.5 px-4 font-medium">Designs Ordered</th>
                    <th className="py-2.5 px-4 font-medium text-right">Total Sheets</th>
                    <th className="py-2.5 px-4 font-medium">Expected Date</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredOrders.map((order) => {
                    const st = ORDER_STATUS_META[order.status];
                    const designPreview = order.items
                      .slice(0, 2)
                      .map((l) => `${l.designCode} (${l.requestedQty})`)
                      .join(', ');
                    const extraCount = order.items.length > 2 ? order.items.length - 2 : 0;

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setViewingOrderId(order.id)}
                        className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">
                              {order.orderNo}
                            </span>
                            {order.priority === 'urgent' && (
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                                Urgent
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {formatOrderTimestamp(order)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{order.partyName}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {[order.city, order.transportName, order.contactPhone]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="text-slate-800 truncate">{designPreview}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {order.items.length} {order.items.length === 1 ? 'line' : 'lines'}
                            {extraCount > 0 ? ` (+${extraCount} more)` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {order.totalRequestedSheets.toLocaleString('en-IN')} sh
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {order.dueDate ? formatMfgDate(order.dueDate) : '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${st.textColor}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dotColor}`} />
                            {st.label}
                          </span>
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setViewingOrderId(order.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingOrder(order)}
                              aria-label={`Delete order ${order.orderNo}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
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
          </div>
        ) : (
          /* Detailed Cards View */
          <div className="space-y-4">
            {filteredOrders.map((order) => {
              const st = ORDER_STATUS_META[order.status];
              const isTerminal = order.status === 'dispatched' || order.status === 'cancelled';

              return (
                <div
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {order.orderNo}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${st.textColor}`}>{st.label}</span>
                        {order.priority === 'urgent' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-red-700">Urgent Priority</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{formatOrderTimestamp(order)}</span>
                        {order.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">Due {formatMfgDate(order.dueDate)}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-1">
                        {order.partyName}
                        {order.city ? (
                          <span className="font-normal text-slate-500"> — {order.city}</span>
                        ) : null}
                      </h3>
                      {(order.transportName || order.contactPhone || order.notes) && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {[
                            order.contactPhone ? `Ph: ${order.contactPhone}` : '',
                            order.transportName ? `Transport: ${order.transportName}` : '',
                            order.notes || '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums mr-1">
                        {order.totalRequestedSheets} sheets
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingOrderId(order.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(order)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      {!isTerminal && order.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(order, 'ready')}
                          className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
                        >
                          Mark Ready
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeletingOrder(order)}
                        aria-label={`Delete order ${order.orderNo}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2 px-5 font-medium">Design Code &amp; Name</th>
                          <th className="py-2 px-4 font-medium">Spec &amp; Grade</th>
                          <th className="py-2 px-4 font-medium">Matched Load</th>
                          <th className="py-2 px-4 font-medium text-right">Requested Qty</th>
                          <th className="py-2 px-5 font-medium text-right">Fulfillment</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {order.items.map((line, idx) => {
                          const matchedStock = findMatchedStock(line);
                          const gradeMeta = getSheetGradeMeta(line.grade || 'A');

                          return (
                            <tr key={`${order.id}-${idx}`}>
                              <td className="py-2.5 px-5">
                                <span className="font-semibold text-slate-900">
                                  {line.designCode}
                                </span>{' '}
                                <span className="text-slate-500">{line.designName}</span>
                              </td>
                              <td className="py-2.5 px-4 text-slate-600">
                                {line.finish} · {line.thickness}
                                {line.sheetSize ? ` · ${line.sheetSize}` : ''} ·{' '}
                                <span className={`font-semibold ${gradeMeta.textColor}`}>
                                  {gradeMeta.label}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-700">
                                {matchedStock ? (
                                  <span>
                                    {matchedStock.loadNo} ({matchedStock.availableSheets} avail)
                                  </span>
                                ) : (
                                  <span className="text-amber-700">No matching stock load</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {line.requestedQty}
                              </td>
                              <td className="py-2.5 px-5 text-right">
                                {!isTerminal && matchedStock && matchedStock.availableSheets > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onStageOrderItem(
                                        matchedStock,
                                        order,
                                        Math.min(line.requestedQty, matchedStock.availableSheets)
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                  >
                                    <PackageCheck className="w-3.5 h-3.5" />
                                    Stage Ready
                                  </button>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================== */}
      {/* ORDER ENTRY VIEW MODAL (Full Entry Details + Edit + Print) */}
      {/* ========================================================== */}
      {viewingOrder && (
        <>
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
            role="dialog"
            aria-modal="true"
            onClick={() => setViewingOrderId(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl overflow-hidden shadow-xl flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Entry Header */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-slate-900">
                      {viewingOrder.orderNo}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold rounded border ${ORDER_STATUS_META[viewingOrder.status].bgTint} ${ORDER_STATUS_META[viewingOrder.status].textColor}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${ORDER_STATUS_META[viewingOrder.status].dotColor}`}
                      />
                      {ORDER_STATUS_META[viewingOrder.status].label}
                    </span>
                    {viewingOrder.priority === 'urgent' && (
                      <span className="px-2 py-0.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded">
                        Urgent Priority
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-display font-semibold text-slate-900">
                    {viewingOrder.partyName}
                    {viewingOrder.city ? (
                      <span className="font-normal text-slate-500"> — {viewingOrder.city}</span>
                    ) : null}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingOrderId(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 cursor-pointer"
                  aria-label="Close entry view"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Entry Body */}
              <div className="p-6 space-y-6 overflow-y-auto flex-1">
                {/* Metadata Info Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                  <div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Order Date &amp; Time
                    </div>
                    <div className="font-mono font-semibold text-slate-900 mt-1">
                      {formatOrderTimestamp(viewingOrder)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Expected Dispatch
                    </div>
                    <div className="font-mono font-semibold text-slate-900 mt-1">
                      {viewingOrder.dueDate ? formatMfgDate(viewingOrder.dueDate) : 'Not set'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      Party Phone
                    </div>
                    <div className="font-mono font-semibold text-slate-900 mt-1">
                      {viewingOrder.contactPhone || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5" />
                      Transport / Booking
                    </div>
                    <div className="font-semibold text-slate-900 mt-1 truncate">
                      {viewingOrder.transportName || '—'}
                    </div>
                  </div>
                </div>

                {/* Notes & Created By */}
                {(viewingOrder.notes || viewingOrder.createdByName) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white border border-slate-200 rounded-lg text-xs">
                    <div className="text-slate-700">
                      <span className="font-semibold text-slate-900">Notes: </span>
                      {viewingOrder.notes || 'No special notes'}
                    </div>
                    {viewingOrder.createdByName && (
                      <div className="text-slate-500">
                        Entered by{' '}
                        <span className="font-semibold text-slate-800">
                          {viewingOrder.createdByName}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Order Line Items Detail Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Ordered Laminate Items ({viewingOrder.items.length})
                    </h3>
                    <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                      Total: {viewingOrder.totalRequestedSheets.toLocaleString('en-IN')} sheets
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">#</th>
                          <th className="py-2.5 px-4 font-medium">Design Code &amp; Name</th>
                          <th className="py-2.5 px-4 font-medium">Finish / Thickness / Size</th>
                          <th className="py-2.5 px-4 font-medium">Grade</th>
                          <th className="py-2.5 px-4 font-medium">Live Stock Match</th>
                          <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                          <th className="py-2.5 px-4 font-medium text-right">Stage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {viewingOrder.items.map((line, idx) => {
                          const matchedStock = findMatchedStock(line);
                          const gradeMeta = getSheetGradeMeta(line.grade || 'A');
                          const isTerminal =
                            viewingOrder.status === 'dispatched' ||
                            viewingOrder.status === 'cancelled';

                          return (
                            <tr key={`view-line-${idx}`}>
                              <td className="py-2.5 px-4 font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2.5 px-4">
                                <div className="font-semibold text-slate-900">
                                  {line.designCode}
                                </div>
                                <div className="text-[11px] text-slate-500">{line.designName}</div>
                              </td>
                              <td className="py-2.5 px-4 text-slate-700">
                                {line.finish} · {line.thickness}
                                {line.sheetSize ? ` · ${line.sheetSize}` : ''}
                              </td>
                              <td className="py-2.5 px-4">
                                <span className={`font-semibold ${gradeMeta.textColor}`}>
                                  {gradeMeta.label}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 font-mono">
                                {matchedStock ? (
                                  <span
                                    className={
                                      matchedStock.availableSheets >= line.requestedQty
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                    }
                                  >
                                    {matchedStock.loadNo} ({matchedStock.availableSheets} avail)
                                  </span>
                                ) : (
                                  <span className="text-amber-700">Out of stock</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {line.requestedQty}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                {!isTerminal && matchedStock && matchedStock.availableSheets > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setViewingOrderId(null);
                                      onStageOrderItem(
                                        matchedStock,
                                        viewingOrder,
                                        Math.min(line.requestedQty, matchedStock.availableSheets)
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                                  >
                                    <PackageCheck className="w-3.5 h-3.5" />
                                    Stage
                                  </button>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Linked Ready Material & Dispatch History */}
                {(viewingLinkedReady.length > 0 || viewingLinkedDispatches.length > 0) && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                      <h4 className="text-xs font-semibold text-slate-900">
                        Linked Ready Material ({viewingLinkedReady.length})
                      </h4>
                      {viewingLinkedReady.length === 0 ? (
                        <p className="text-xs text-slate-500">No ready batches linked yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {viewingLinkedReady.map((rb) => (
                            <div
                              key={rb.id}
                              className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                            >
                              <div>
                                <span className="font-semibold text-slate-900">
                                  {rb.designCode}
                                </span>{' '}
                                <span className="font-mono text-slate-500">({rb.loadNo})</span>
                                <div className="text-[11px] text-slate-500">
                                  Bay: {rb.stagingBay} · {rb.bundleCount} bundles
                                </div>
                              </div>
                              <div className="text-right font-mono">
                                <div className="font-semibold text-blue-700">{rb.quantity} sh</div>
                                <div className="text-[10px] uppercase text-slate-400">
                                  {rb.status}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                      <h4 className="text-xs font-semibold text-slate-900">
                        Linked Dispatch Challans ({viewingLinkedDispatches.length})
                      </h4>
                      {viewingLinkedDispatches.length === 0 ? (
                        <p className="text-xs text-slate-500">No dispatches recorded yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {viewingLinkedDispatches.map((dp) => (
                            <div
                              key={dp.id}
                              className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                            >
                              <div>
                                <span className="font-mono font-semibold text-slate-900">
                                  {dp.challanNo}
                                </span>{' '}
                                <span className="text-slate-600">{dp.designCode}</span>
                                {dp.vehicleNo && (
                                  <div className="text-[11px] font-mono text-slate-500">
                                    Vehicle: {dp.vehicleNo}
                                  </div>
                                )}
                              </div>
                              <div className="font-mono font-semibold text-emerald-700">
                                {dp.quantity} sh
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Entry View Footer Actions */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(viewingOrder)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Order Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingOrder(viewingOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {viewingOrder.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(viewingOrder, 'ready')}
                      className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                    >
                      Mark Ready
                    </button>
                  )}
                  {(viewingOrder.status === 'pending' || viewingOrder.status === 'ready') && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(viewingOrder, 'dispatched')}
                      className="px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                    >
                      Mark Dispatched
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingOrderId(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-200/80 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Dedicated Printable Order Slip (visible only in @media print) */}
          <div className="hidden print:block print-only-area bg-white text-black p-4">
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/Soumuya-AqFjB6Wc_84638f9d.png"
                  alt="Somya Touch Laminate Pvt. Ltd."
                  className="h-12 w-auto object-contain"
                />
                <div>
                  <h1 className="text-lg font-bold">Somya Touch Laminate Pvt. Ltd.</h1>
                  <p className="text-xs text-slate-600">Order Entry &amp; Warehouse Picking Slip</p>
                </div>
              </div>
              <div className="text-right font-mono text-xs">
                <div className="text-base font-bold">{viewingOrder.orderNo}</div>
                <div>Date: {formatOrderTimestamp(viewingOrder)}</div>
                <div>Status: {ORDER_STATUS_META[viewingOrder.status].label}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs border border-slate-300 rounded p-3 mb-4">
              <div>
                <div>
                  <strong>Party / Dealer:</strong> {viewingOrder.partyName}
                </div>
                {viewingOrder.city && (
                  <div>
                    <strong>City:</strong> {viewingOrder.city}
                  </div>
                )}
                {viewingOrder.contactPhone && (
                  <div>
                    <strong>Phone:</strong> {viewingOrder.contactPhone}
                  </div>
                )}
              </div>
              <div>
                <div>
                  <strong>Priority:</strong> {viewingOrder.priority.toUpperCase()}
                </div>
                {viewingOrder.dueDate && (
                  <div>
                    <strong>Expected Dispatch:</strong> {formatMfgDate(viewingOrder.dueDate)}
                  </div>
                )}
                {viewingOrder.transportName && (
                  <div>
                    <strong>Transport:</strong> {viewingOrder.transportName}
                  </div>
                )}
              </div>
            </div>

            <table className="w-full text-left text-xs border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 py-1.5 px-2">#</th>
                  <th className="border border-slate-400 py-1.5 px-2">Design Code</th>
                  <th className="border border-slate-400 py-1.5 px-2">Design Name</th>
                  <th className="border border-slate-400 py-1.5 px-2">Finish / Thick / Size</th>
                  <th className="border border-slate-400 py-1.5 px-2">Grade</th>
                  <th className="border border-slate-400 py-1.5 px-2 text-right">Qty (Sheets)</th>
                </tr>
              </thead>
              <tbody>
                {viewingOrder.items.map((line, idx) => (
                  <tr key={`print-line-${idx}`}>
                    <td className="border border-slate-400 py-1.5 px-2 font-mono">{idx + 1}</td>
                    <td className="border border-slate-400 py-1.5 px-2 font-bold">
                      {line.designCode}
                    </td>
                    <td className="border border-slate-400 py-1.5 px-2">{line.designName}</td>
                    <td className="border border-slate-400 py-1.5 px-2">
                      {line.finish} · {line.thickness}
                      {line.sheetSize ? ` · ${line.sheetSize}` : ''}
                    </td>
                    <td className="border border-slate-400 py-1.5 px-2">
                      {getSheetGradeMeta(line.grade || 'A').label}
                    </td>
                    <td className="border border-slate-400 py-1.5 px-2 text-right font-mono font-bold">
                      {line.requestedQty}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={5} className="border border-slate-400 py-2 px-2 text-right">
                    Total Requested Sheets
                  </td>
                  <td className="border border-slate-400 py-2 px-2 text-right font-mono">
                    {viewingOrder.totalRequestedSheets}
                  </td>
                </tr>
              </tbody>
            </table>

            {viewingOrder.notes && (
              <div className="mt-3 text-xs">
                <strong>Packing / Transport Notes:</strong> {viewingOrder.notes}
              </div>
            )}

            <div className="mt-10 pt-4 grid grid-cols-2 gap-8 text-xs">
              <div className="border-t border-slate-400 pt-1">Prepared By ({operatorName})</div>
              <div className="border-t border-slate-400 pt-1 text-right">
                Godown / Dispatch Sign
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================================================== */}
      {/* CREATE / EDIT ORDER ENTRY MODAL                            */}
      {/* ========================================================== */}
      {showOrderModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingOrder
                    ? `Edit Order Entry — ${editingOrder.orderNo}`
                    : 'Create New Order Entry'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingOrder
                    ? 'Update party details, order status, transport, or laminate line items'
                    : 'Enter dealer order details manually or paste a WhatsApp message for AI extraction'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowOrderModal(false);
                  setEditingOrder(null);
                }}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveOrder}
              className="p-6 space-y-5 max-h-[84vh] overflow-y-auto"
            >
              {/* AI Smart Parse strip (shown in Create mode) */}
              {!editingOrder && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                      AI WhatsApp / Dealer Message Parser
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Supports English &amp; Hinglish
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={aiRawText}
                      onChange={(e) => setAiRawText(e.target.value)}
                      placeholder="e.g. Patel Plywood Rajkot 40 sheet 1042 SF 1mm aur 25 sheet 2108 HG urgent bhejna hai"
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                    />
                    <button
                      type="button"
                      disabled={aiParsing || !aiRawText.trim()}
                      onClick={() => void handleAiParse()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {aiParsing ? 'Parsing...' : 'Auto-Fill with AI'}
                    </button>
                  </div>
                  {aiError && <p className="text-xs text-red-700">{aiError}</p>}
                </div>
              )}

              {/* Row 1: Order No, Order Date, Order Time, Status (in edit mode) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Order No *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    disabled={Boolean(editingOrder)}
                    value={orderNo}
                    onChange={(e) => setOrderNo(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Order Date
                  </label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Order Time
                  </label>
                  <input
                    type="time"
                    value={orderTime}
                    onChange={(e) => setOrderTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expected Dispatch
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Row 2: Party Name, City, Phone */}
              <div className="grid sm:grid-cols-4 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Party / Dealer Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder="e.g. Patel Plywood & Laminates"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Rajkot"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone / Contact
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="e.g. 98250 12345"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Row 3: Transport, Priority, Status (if editing) */}
              <div className="grid sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Transport / Booking Name
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={transportName}
                    onChange={(e) => setTransportName(e.target.value)}
                    placeholder="e.g. Maruti Transport"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as OrderPriority)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Order Status
                  </label>
                  <select
                    value={editingOrder ? orderStatus : 'pending'}
                    disabled={!editingOrder}
                    onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="pending">Pending</option>
                    <option value="ready">Ready Material</option>
                    <option value="dispatched">Dispatched</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              {/* Order Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-semibold text-slate-900">
                      Laminate Sheet Line Items ({lines.length}/15)
                    </label>
                    <span className="ml-2 text-xs font-mono font-semibold text-blue-700 tabular-nums">
                      Total: {formTotalSheets.toLocaleString('en-IN')} sheets
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={lines.length >= 15}
                    onClick={() => setLines((prev) => [...prev, createBlankLine(masterLists)])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Item Line
                  </button>
                </div>

                <div className="space-y-2.5">
                  {lines.map((line, idx) => {
                    const matched = findMatchedStock(line);
                    const finishOptions = masterLists.finishes.includes(line.finish)
                      ? masterLists.finishes
                      : [line.finish, ...masterLists.finishes].filter(Boolean);
                    const thicknessOptions = masterLists.thicknesses.includes(line.thickness)
                      ? masterLists.thicknesses
                      : [line.thickness, ...masterLists.thicknesses].filter(Boolean);
                    const currentSize = line.sheetSize || masterLists.sheetSizes[0] || '8x4 ft';
                    const sizeOptions = masterLists.sheetSizes.includes(currentSize)
                      ? masterLists.sheetSizes
                      : [currentSize, ...masterLists.sheetSizes].filter(Boolean);

                    return (
                      <div
                        key={idx}
                        className="p-3 border border-slate-200 rounded-lg bg-slate-50/70 space-y-2"
                      >
                        <div className="grid grid-cols-12 gap-2 items-center">
                          <div className="col-span-12 sm:col-span-5">
                            <select
                              value={line.stockItemId ? `stock:${line.stockItemId}` : ''}
                              onChange={(e) => handleSelectPickerForLine(idx, e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="">Quick pick from Live Stock or Design Master...</option>
                              {stockItems.length > 0 && (
                                <optgroup label="Live Godown Stock">
                                  {stockItems.map((s) => (
                                    <option key={s.id} value={`stock:${s.id}`}>
                                      {s.designCode} · {s.loadNo} ({getSheetGradeMeta(s.grade).shortTag} · {s.availableSheets} sh)
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {designMasters.length > 0 && (
                                <optgroup label="Design Master Catalog">
                                  {designMasters.map((d) => (
                                    <option key={d.id} value={`design:${d.id}`}>
                                      {d.designCode} — {d.designName} ({d.thickness})
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                          </div>

                          <div className="col-span-5 sm:col-span-3">
                            <input
                              type="text"
                              required
                              maxLength={40}
                              placeholder="Design Code *"
                              value={line.designCode}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx
                                      ? {
                                          ...l,
                                          designCode: e.target.value,
                                          designName:
                                            !l.designName || l.designName === l.designCode
                                              ? e.target.value
                                              : l.designName,
                                        }
                                      : l
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded bg-white"
                            />
                          </div>

                          <div className="col-span-7 sm:col-span-4 flex items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={100}
                              placeholder="Design Name"
                              value={line.designName}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, designName: e.target.value } : l
                                  )
                                )
                              }
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            />
                            {lines.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                aria-label="Remove item line"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-3">
                            <select
                              value={line.finish}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, finish: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            >
                              {finishOptions.map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={line.thickness}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, thickness: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            >
                              {thicknessOptions.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={currentSize}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, sheetSize: e.target.value } : l
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            >
                              {sizeOptions.map((sz) => (
                                <option key={sz} value={sz}>
                                  {sz}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <select
                              value={line.grade || 'A'}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, grade: e.target.value as SheetGrade } : l
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            >
                              {SHEET_GRADE_OPTIONS.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-2 sm:col-span-2">
                            <input
                              type="number"
                              required
                              min={1}
                              max={50000}
                              value={line.requestedQty}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, requestedQty: Number(e.target.value) } : l
                                  )
                                )
                              }
                              aria-label="Requested sheets"
                              className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold text-right border border-slate-300 rounded bg-white tabular-nums"
                            />
                          </div>
                        </div>

                        {line.designCode.trim() && (
                          <div className="text-[11px] font-mono flex items-center justify-between text-slate-500 pt-0.5">
                            <span>
                              {matched ? (
                                <span
                                  className={
                                    matched.availableSheets >= line.requestedQty
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  Stock Match: {matched.loadNo} — {matched.availableSheets} sheets
                                  available
                                </span>
                              ) : (
                                <span className="text-amber-700">
                                  No live stock found for {line.designCode.trim().toUpperCase()}
                                </span>
                              )}
                            </span>
                            <span>Line #{idx + 1}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Packing / Transport Notes
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Match same Load No for shade consistency, kraft paper bundle"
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
                  onClick={() => {
                    setShowOrderModal(false);
                    setEditingOrder(null);
                  }}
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
                    ? editingOrder
                      ? 'Saving Changes...'
                      : 'Saving Order...'
                    : editingOrder
                      ? 'Save Changes'
                      : 'Save Order Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* DELETE CONFIRMATION MODAL                                  */}
      {/* ========================================================== */}
      {deletingOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Delete Order Entry?</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Are you sure you want to delete order{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {deletingOrder.orderNo}
                </span>{' '}
                for <span className="font-semibold text-slate-900">{deletingOrder.partyName}</span>{' '}
                ({deletingOrder.totalRequestedSheets} sheets)? This cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingOrder(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {deletingBusy ? 'Deleting...' : 'Delete Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
