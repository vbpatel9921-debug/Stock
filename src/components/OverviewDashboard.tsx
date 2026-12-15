import {
  ArrowRight,
  Barcode,
  ClipboardCheck,
  ClipboardList,
  Factory,
  Flame,
  Layers,
  PackageCheck,
  Plus,
  Radio,
  ScanLine,
  Snowflake,
  Truck,
} from 'lucide-react';
import { formatMfgDate } from '../lib/stockService';
import type {
  DispatchRecord,
  IssueOrder,
  RawMaterialItem,
  ReadyBatch,
  StockItem,
  StockMovement,
} from '../types/inventory';

interface OverviewDashboardProps {
  stockItems: StockItem[];
  rawMaterials: RawMaterialItem[];
  issueOrders: IssueOrder[];
  readyBatches: ReadyBatch[];
  dispatches: DispatchRecord[];
  movements: StockMovement[];
  loading: boolean;
  seeding: boolean;
  onSeedSampleData: () => void;
  onNavigate: (
    tab:
      | 'live_stock'
      | 'raw_material'
      | 'ac_room'
      | 'rm_usage'
      | 'press'
      | 'sorting'
      | 'inventory'
      | 'barcode'
      | 'orders'
      | 'ready'
      | 'dispatch'
      | 'ai'
  ) => void;
  onOpenScanner: () => void;
  onOpenAddStock: () => void;
}

const MOVEMENT_LABELS: Record<StockMovement['type'], string> = {
  stock_in: 'Stock Added',
  marked_ready: 'Staged Ready',
  returned_to_stock: 'Returned to Rack',
  dispatched: 'Dispatched',
  adjustment: 'Adjustment',
};

export function OverviewDashboard({
  stockItems,
  rawMaterials,
  issueOrders,
  readyBatches,
  dispatches,
  movements,
  loading,
  seeding,
  onSeedSampleData,
  onNavigate,
  onOpenScanner,
  onOpenAddStock,
}: OverviewDashboardProps) {
  const totalAvailable = stockItems.reduce((sum, s) => sum + s.availableSheets, 0);
  const totalReady = readyBatches
    .filter((b) => b.status === 'ready')
    .reduce((sum, b) => sum + b.quantity, 0);
  const openOrders = issueOrders.filter((o) => o.status === 'pending' || o.status === 'ready');
  const openOrderSheets = openOrders.reduce((sum, o) => sum + o.totalRequestedSheets, 0);
  const totalDispatched = dispatches.reduce((sum, d) => sum + d.quantity, 0);

  const designRollStock = rawMaterials
    .filter((r) => r.category === 'design_roll')
    .reduce((sum, r) => sum + r.availableQty, 0);
  const kraftRollStock = rawMaterials
    .filter((r) => r.category === 'kraft_roll')
    .reduce((sum, r) => sum + r.availableQty, 0);
  const chemicalStock = rawMaterials
    .filter((r) => r.category === 'chemical')
    .reduce((sum, r) => sum + r.availableQty, 0);
  const acRoomDesignStock = rawMaterials
    .filter((r) => r.category === 'ac_room')
    .reduce((sum, r) => sum + r.availableQty, 0);
  const sadaKhodaKraftStock = rawMaterials
    .filter((r) => r.category === 'sada_khoda')
    .reduce((sum, r) => sum + r.availableQty, 0);

  const lowStockItems = stockItems.filter(
    (s) => s.status === 'low_stock' || s.status === 'out_of_stock'
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Empty warehouse welcome with explicit sample loader */}
      {stockItems.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Start tracking your mica laminate godown
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Add your first laminate press load with Manufacturing Date &amp; Load No, or load
              sample laminate batches to explore printing, scanning, ready material, and AI advice.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenAddStock}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Stock Load
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedSampleData}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {seeding ? 'Loading Sample Data...' : 'Load Sample Laminate Data'}
            </button>
          </div>
        </div>
      )}

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Available Stock</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalAvailable.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Sheets across {stockItems.length} active loads
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Ready Material (Redi Matriyal)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {totalReady.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {readyBatches.filter((b) => b.status === 'ready').length} staged dispatch batches
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Open Orders</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {openOrders.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {openOrderSheets.toLocaleString('en-IN')} sheets requested
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Dispatched</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {totalDispatched.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {dispatches.length} challans completed
          </div>
        </div>
      </div>

      {/* Raw Material, AC Room & Sada Khoda ERP Pipeline Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 sm:divide-x divide-slate-200">
        <button
          type="button"
          onClick={() => onNavigate('raw_material')}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-indigo-700">Design Paper Rolls</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {designRollStock.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-400">kg</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">To Dryer → AC Room</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('raw_material')}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-amber-800">Kraft Paper Rolls</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {kraftRollStock.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-400">kg</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">To Dryer → Sada Khoda</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('raw_material')}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-emerald-700">Chemical Stock</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {chemicalStock.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-400">kg</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Phenol · Formalin · Melamine</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('ac_room')}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-sky-700">AC Room (Design Paper)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-sky-700 tabular-nums">
            {acRoomDesignStock.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-400">sh</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Ready for Press Plan</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('ac_room')}
          className="p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-orange-800">Sada Khoda (Kraft)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-orange-800 tabular-nums">
            {sadaKhodaKraftStock.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-400">sh</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Sheet-wise Press Core</div>
        </button>
      </div>

      {/* Quick Warehouse Workflow Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('raw_material')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Layers className="w-4 h-4 text-indigo-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Raw Material</div>
          <div className="text-xs text-slate-500 mt-0.5">Rolls, Chem &amp; Dryer</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('ac_room')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Snowflake className="w-4 h-4 text-sky-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">AC Room &amp; Khoda</div>
          <div className="text-xs text-slate-500 mt-0.5">Design &amp; Kraft → Press</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('rm_usage')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Flame className="w-4 h-4 text-amber-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Material Usage</div>
          <div className="text-xs text-slate-500 mt-0.5">Daily consumption</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('live_stock')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Radio className="w-4 h-4 text-emerald-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Live Stock</div>
          <div className="text-xs text-slate-500 mt-0.5">5-grade matrix</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('press')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Factory className="w-4 h-4 text-blue-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Press Plan</div>
          <div className="text-xs text-slate-500 mt-0.5">Date, Time &amp; Load</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('sorting')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <ClipboardCheck className="w-4 h-4 text-amber-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">QC Sorting</div>
          <div className="text-xs text-slate-500 mt-0.5">A/B Sup/B/C/Babal</div>
        </button>
        <button
          type="button"
          onClick={onOpenScanner}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <ScanLine className="w-4 h-4 text-blue-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Scan Barcode</div>
          <div className="text-xs text-slate-500 mt-0.5">Camera or gun</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('barcode')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Barcode className="w-4 h-4 text-blue-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Print 50×25</div>
          <div className="text-xs text-slate-500 mt-0.5">PDF &amp; BarTender</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <ClipboardList className="w-4 h-4 text-blue-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Order Management</div>
          <div className="text-xs text-slate-500 mt-0.5">Entry view &amp; edit</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('ready')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <PackageCheck className="w-4 h-4 text-blue-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Ready Material</div>
          <div className="text-xs text-slate-500 mt-0.5">Stage for loading</div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('dispatch')}
          className="bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-4 text-left transition-colors cursor-pointer"
        >
          <Truck className="w-4 h-4 text-blue-700 mb-2" />
          <div className="text-sm font-semibold text-slate-900">Dispatch</div>
          <div className="text-xs text-slate-500 mt-0.5">Create challan</div>
        </button>
      </div>

      {/* Main Split: Low Stock Alerts + Live Stock Ledger */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Low &amp; Critical Stock Loads</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Loads at or below reorder threshold requiring press schedule
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              All Stock
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              All laminate loads are currently above their reorder threshold.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Design</th>
                    <th className="py-2.5 px-4 font-medium">Load No · Mfg Date</th>
                    <th className="py-2.5 px-4 font-medium text-right">Available</th>
                    <th className="py-2.5 px-4 font-medium text-right">Reorder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lowStockItems.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{item.designCode}</div>
                        <div className="text-slate-500">
                          {item.designName} · {item.thickness}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        <div>{item.loadNo}</div>
                        <div className="text-slate-500">{formatMfgDate(item.mfgDate)}</div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                          item.availableSheets === 0 ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {item.availableSheets}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">
                        {item.reorderLevel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Warehouse Movements</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live stock-in, ready staging, and dispatch activity
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {movements.length} logged
            </span>
          </div>
          {movements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Stock movements will appear here in real time as loads are added or dispatched.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {movements.slice(0, 7).map((mv) => (
                <div key={mv.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {MOVEMENT_LABELS[mv.type]} · {mv.designCode}{' '}
                      <span className="font-mono font-normal text-slate-500">({mv.loadNo})</span>
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {mv.note || mv.referenceNo || `Mfg ${formatMfgDate(mv.mfgDate)}`}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        mv.type === 'stock_in' || mv.type === 'returned_to_stock'
                          ? 'text-emerald-700'
                          : mv.type === 'dispatched'
                            ? 'text-slate-900'
                            : 'text-blue-700'
                      }`}
                    >
                      {mv.type === 'stock_in' || mv.type === 'returned_to_stock' ? '+' : '-'}
                      {mv.quantity} sh
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {formatMfgDate(mv.mfgDate)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
