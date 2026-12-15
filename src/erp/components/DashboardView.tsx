import React, { useMemo } from 'react';
import {
  ArrowRight,
  Boxes,
  Factory,
  PackageCheck,
  Snowflake,
  Thermometer,
  Truck,
  Warehouse,
} from 'lucide-react';
import { SHEET_GRADES, THICKNESSES, type ErpState, type ModuleId, type SheetGrade } from '../types';
import { daysBetween, formatDateShort, formatInr } from '../exportUtils';

interface DashboardViewProps {
  state: ErpState;
  allowedModules: ModuleId[];
  onNavigate: (module: ModuleId) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  allowedModules,
  onNavigate,
}) => {
  const today = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const godownLooseSheets = state.warehouseStock.reduce(
      (sum, w) => sum + w.godownLooseSheets,
      0
    );
    const orderReadySheets = state.warehouseStock.reduce(
      (sum, w) => sum + w.orderReadySheets,
      0
    );
    const totalPhysicalStock = godownLooseSheets + orderReadySheets;

    const waitingOrders = state.orders.filter((o) => o.status === 'Order Ready');
    const pendingPickingOrders = state.orders.filter((o) => o.status === 'Pending Picking');

    const acDesignSheets = state.acRoomBatches
      .filter((b) => b.paperType === 'Design Paper')
      .reduce((sum, b) => sum + b.availableSheets, 0);
    const acTissueSheets = state.acRoomBatches
      .filter((b) => b.paperType === 'Tissue/Overlay')
      .reduce((sum, b) => sum + b.availableSheets, 0);
    const agingAcBatches = state.acRoomBatches.filter(
      (b) => b.availableSheets > 0 && daysBetween(b.productionDate) > 15
    );

    const todaysProduction = state.pressBatches
      .filter((b) => b.date === today)
      .reduce((sum, b) => sum + b.sheetsProduced, 0);

    // 5-Grade Distribution across all sorted loads
    const gradeTotals: Record<SheetGrade, number> = {
      'A Grade': 0,
      'B Super': 0,
      'B Grade': 0,
      'C Grade': 0,
      Bubble: 0,
    };
    let totalSortedAll = 0;
    for (const q of state.qcSortings) {
      for (const g of SHEET_GRADES) {
        gradeTotals[g] += q.grades[g] || 0;
        totalSortedAll += q.grades[g] || 0;
      }
    }
    const aGradeYieldPct =
      totalSortedAll > 0 ? Number(((gradeTotals['A Grade'] / totalSortedAll) * 100).toFixed(1)) : 0;

    const productionByThickness = THICKNESSES.map((t) => {
      const sheets = state.pressBatches
        .filter((b) => b.thickness === t)
        .reduce((sum, b) => sum + b.sheetsProduced, 0);
      const loads = state.pressBatches.filter((b) => b.thickness === t).length;
      return { thickness: t, sheets, loads };
    });
    const maxThicknessSheets = Math.max(1, ...productionByThickness.map((x) => x.sheets));

    const folderSales = state.folders.map((f) => {
      const folderOrders = state.orders.filter((o) => o.folder === f.name);
      const value = folderOrders.reduce((s, o) => s + o.grandTotal, 0);
      const godownSh = state.warehouseStock
        .filter((w) => w.folder === f.name)
        .reduce((s, w) => s + w.godownLooseSheets + w.orderReadySheets, 0);
      return { folder: f.name, value, godownSh };
    });
    const maxFolderValue = Math.max(1, ...folderSales.map((f) => f.value));

    const lowStockMaterials = state.rawMaterials.filter((m) => m.stockQty <= m.reorderLevel);
    const latestClimate = state.climateLogs[0];

    return {
      godownLooseSheets,
      orderReadySheets,
      totalPhysicalStock,
      waitingOrders,
      pendingPickingCount: pendingPickingOrders.length,
      acDesignSheets,
      acTissueSheets,
      agingAcBatches,
      todaysProduction,
      gradeTotals,
      totalSortedAll,
      aGradeYieldPct,
      productionByThickness,
      maxThicknessSheets,
      folderSales,
      maxFolderValue,
      lowStockMaterials,
      latestClimate,
    };
  }, [state, today]);

  const canGo = (m: ModuleId) => allowedModules.includes(m);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Executive Dashboard · Morbi, Gujarat Manufacturing Unit
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Somya Touch Laminate Pvt. Ltd.
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live 3-bucket physical stock, AC Room treated decor balance, press output, 5-grade sorting yield, and wholesale dispatch.
          </p>
        </div>

        {metrics.latestClimate && (
          <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
            <Thermometer className="h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-xs">
              <span className="font-semibold text-slate-800">AC Room</span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {metrics.latestClimate.temperatureC}°C / {metrics.latestClimate.humidityPercent}% RH
              </span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span
                className={
                  metrics.latestClimate.status === 'Optimal'
                    ? 'font-medium text-emerald-700'
                    : 'font-medium text-amber-700'
                }
              >
                {metrics.latestClimate.status}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Godown Loose Stock
            </span>
            <Warehouse className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
              {metrics.godownLooseSheets.toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-medium text-slate-500">Sh</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">Free unpacked sheets for orders</p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
              Order Ready Stock
            </span>
            <Truck className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-amber-900">
              {metrics.orderReadySheets.toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-medium text-amber-800">Sh</span>
          </div>
          <p className="mt-2 text-xs text-amber-900/80">
            {metrics.waitingOrders.length} wrapped order{metrics.waitingOrders.length === 1 ? '' : 's'} waiting for truck
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 text-white shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Total Physical Stock
            </span>
            <Boxes className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {metrics.totalPhysicalStock.toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-medium text-slate-300">Sh</span>
          </div>
          <p className="mt-2 text-xs text-slate-300">Godown Loose + Order Ready</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              AC Room Design Stock
            </span>
            <Snowflake className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
              {metrics.acDesignSheets.toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-medium text-slate-500">Sh</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Tissue: <span className="font-mono font-semibold text-slate-700">{metrics.acTissueSheets}</span>
            {metrics.agingAcBatches.length > 0 && (
              <span className="ml-1.5 font-semibold text-amber-700">
                · {metrics.agingAcBatches.length} &gt;15d
              </span>
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Today&apos;s Press &amp; A-Yield
            </span>
            <Factory className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
              {metrics.todaysProduction.toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-semibold text-emerald-700 font-mono">
              {metrics.aGradeYieldPct}% A-Gr
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Std Kraft Store: <span className="font-mono font-semibold text-slate-700">{state.standardKraftSheets.toLocaleString('en-IN')}</span> sh
          </p>
        </div>
      </div>

      {/* 3 Visual Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 1. Thickness-wise Production */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Thickness-Wise Production
              </h2>
              <p className="text-xs text-slate-500">0.72mm · 0.82mm · 0.92mm Hot Press output</p>
            </div>
            {canGo('hot_press') && (
              <button
                type="button"
                onClick={() => onNavigate('hot_press')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                Press <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="mt-5 space-y-4">
            {metrics.productionByThickness.map((row) => {
              const pct = Math.round((row.sheets / metrics.maxThicknessSheets) * 100);
              return (
                <div key={row.thickness}>
                  <div className="mb-1 flex items-baseline justify-between text-xs">
                    <span className="font-mono font-bold text-slate-900">
                      {row.thickness}{' '}
                      <span className="font-sans font-normal text-slate-400">
                        ({row.loads} load{row.loads === 1 ? '' : 's'})
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {row.sheets.toLocaleString('en-IN')} sh
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        row.thickness === '0.92mm'
                          ? 'bg-slate-900'
                          : row.thickness === '0.82mm'
                          ? 'bg-amber-600'
                          : 'bg-slate-500'
                      }`}
                      style={{ width: `${Math.max(row.sheets > 0 ? 8 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. 5-Grade Sorting Distribution */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                5-Grade Sorting Distribution
              </h2>
              <p className="text-xs text-slate-500">
                {metrics.totalSortedAll.toLocaleString('en-IN')} sorted sheets reconciled
              </p>
            </div>
            {canGo('sorting_qc') && (
              <button
                type="button"
                onClick={() => onNavigate('sorting_qc')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                QC <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="mt-5 space-y-3">
            {SHEET_GRADES.map((grade) => {
              const qty = metrics.gradeTotals[grade];
              const pct =
                metrics.totalSortedAll > 0
                  ? Number(((qty / metrics.totalSortedAll) * 100).toFixed(1))
                  : 0;
              const barColor =
                grade === 'A Grade'
                  ? 'bg-emerald-600'
                  : grade === 'B Super'
                  ? 'bg-sky-600'
                  : grade === 'B Grade'
                  ? 'bg-amber-500'
                  : grade === 'C Grade'
                  ? 'bg-slate-500'
                  : 'bg-rose-600';
              return (
                <div key={grade} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-3 font-semibold text-slate-700">{grade}</span>
                  <div className="col-span-6 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="col-span-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {qty} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Folder / Brand-Wise Sales */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Folder / Brand-Wise Sales
              </h2>
              <p className="text-xs text-slate-500">Order value (₹) &amp; physical stock</p>
            </div>
            {canGo('wholesale_orders') && (
              <button
                type="button"
                onClick={() => onNavigate('wholesale_orders')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                Orders <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="mt-4 space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {metrics.folderSales.map((row) => {
              const pct = row.value > 0 ? Math.round((row.value / metrics.maxFolderValue) * 100) : 0;
              return (
                <div key={row.folder} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <div className="col-span-4 truncate font-semibold text-slate-800">
                    {row.folder}
                  </div>
                  <div className="col-span-4 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-600"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="col-span-4 text-right font-mono tabular-nums text-slate-900">
                    {row.value > 0 ? formatInr(row.value) : `${row.godownSh} sh`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Actionable Tables: Waiting for Vehicle + Low Stock / AC Ageing */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-amber-600" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Wrapped Orders Waiting for Truck Arrival
                </h3>
                <p className="text-xs text-slate-500">
                  {metrics.pendingPickingCount} order(s) pending Godown picking
                </p>
              </div>
            </div>
            {canGo('wholesale_orders') && (
              <button
                type="button"
                onClick={() => onNavigate('wholesale_orders')}
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                Dispatch Board →
              </button>
            )}
          </div>
          {metrics.waitingOrders.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No wrapped orders currently waiting at Loading Bay.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.waitingOrders.map((ord) => {
                const waitDays = ord.wrappingDate ? daysBetween(ord.wrappingDate) : 0;
                const totalSh = ord.items.reduce((s, i) => s + i.quantity, 0);
                return (
                  <div key={ord.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {ord.orderNo} · {ord.partyName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {ord.folder} · {totalSh} sheets ({ord.bundlesCount} bundles) · Wrapped{' '}
                        {ord.wrappingDate ? formatDateShort(ord.wrappingDate) : '-'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-bold text-amber-800">
                        Waiting: {waitDays} Day{waitDays === 1 ? '' : 's'}
                      </div>
                      <div className="font-mono text-xs text-slate-600">
                        {formatInr(ord.grandTotal)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Store Low Stock &amp; AC Room &gt;15d Ageing Alerts
              </h3>
              <p className="text-xs text-slate-500">
                Action items across Kraft Godown, Dry Paper Store &amp; AC Room
              </p>
            </div>
            {canGo('impregnation_ac') && (
              <button
                type="button"
                onClick={() => onNavigate('impregnation_ac')}
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                Dryers &amp; AC →
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {metrics.agingAcBatches.map((batch) => (
              <div
                key={batch.id}
                className="flex items-center justify-between gap-4 bg-amber-50/50 px-5 py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    AC Ageing: {batch.designCode} — {batch.designName} ({batch.folder})
                  </div>
                  <div className="text-slate-600">
                    Batch {batch.batchId} · {batch.availableSheets} sh available
                  </div>
                </div>
                <span className="font-mono font-bold text-amber-800 shrink-0">
                  {daysBetween(batch.productionDate)} Days Old
                </span>
              </div>
            ))}
            {metrics.lowStockMaterials.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{item.name}</div>
                  <div className="text-slate-500">
                    {item.storageZone} · {item.rollBatchNo || item.sku}
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="font-bold text-rose-700">
                    {item.stockQty} {item.unit}
                  </div>
                  <div className="text-[11px] text-slate-400">Min {item.reorderLevel}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
