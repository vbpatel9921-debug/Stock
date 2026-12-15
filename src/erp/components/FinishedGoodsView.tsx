import React, { useMemo, useState } from 'react';
import { Boxes, Download, PackageCheck, Search, Warehouse } from 'lucide-react';
import {
  FINISHES,
  SHEET_GRADES,
  THICKNESSES,
  type ErpState,
  type LaminateFinish,
  type LaminateThickness,
  type SheetGrade,
} from '../types';
import { downloadCsv, formatDateShort, formatInr } from '../exportUtils';

interface FinishedGoodsViewProps {
  state: ErpState;
}

export const FinishedGoodsView: React.FC<FinishedGoodsViewProps> = ({ state }) => {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('ALL');
  const [thicknessFilter, setThicknessFilter] = useState<'ALL' | LaminateThickness>('ALL');
  const [finishFilter, setFinishFilter] = useState<'ALL' | LaminateFinish>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | SheetGrade>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_STOCK' | 'LOW' | 'OUT'>('ALL');

  const totals = useMemo(() => {
    let godownLoose = 0;
    let orderReady = 0;
    let valuation = 0;
    for (const item of state.warehouseStock) {
      godownLoose += item.godownLooseSheets;
      orderReady += item.orderReadySheets;
      valuation += (item.godownLooseSheets + item.orderReadySheets) * item.standardRate;
    }
    return {
      godownLoose,
      orderReady,
      totalPhysical: godownLoose + orderReady,
      valuation,
    };
  }, [state.warehouseStock]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.warehouseStock.filter((w) => {
      if (folderFilter !== 'ALL' && w.folder !== folderFilter) return false;
      if (thicknessFilter !== 'ALL' && w.thickness !== thicknessFilter) return false;
      if (finishFilter !== 'ALL' && w.finish !== finishFilter) return false;
      if (gradeFilter !== 'ALL' && w.grade !== gradeFilter) return false;

      if (statusFilter === 'OUT' && w.godownLooseSheets > 0) return false;
      if (
        statusFilter === 'LOW' &&
        !(w.godownLooseSheets > 0 && w.godownLooseSheets <= w.reorderLevel)
      )
        return false;
      if (statusFilter === 'IN_STOCK' && w.godownLooseSheets <= w.reorderLevel) return false;

      if (!q) return true;
      return (
        w.designCode.toLowerCase().includes(q) ||
        w.designName.toLowerCase().includes(q) ||
        w.folder.toLowerCase().includes(q) ||
        w.rackLocation.toLowerCase().includes(q) ||
        w.grade.toLowerCase().includes(q)
      );
    });
  }, [
    state.warehouseStock,
    search,
    folderFilter,
    thicknessFilter,
    finishFilter,
    gradeFilter,
    statusFilter,
  ]);

  const handleExportCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `SomyaTouch_3Bucket_GodownStock_${today}.csv`,
      [
        'Folder / Brand',
        'Design Code',
        'Design Name',
        'Thickness',
        'Finish',
        'Grade',
        'Godown Loose Stock',
        'Order Ready Stock (Wrapped)',
        'Total Physical Stock',
        'Rate (INR)',
        'Physical Valuation (INR)',
        'Rack Location',
      ],
      filtered.map((w) => {
        const phys = w.godownLooseSheets + w.orderReadySheets;
        return [
          w.folder,
          w.designCode,
          w.designName,
          w.thickness,
          w.finish,
          w.grade,
          w.godownLooseSheets,
          w.orderReadySheets,
          phys,
          w.standardRate,
          phys * w.standardRate,
          w.rackLocation,
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 08 · 3-Bucket Finished Goods Warehouse &amp; Godown
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Warehouse &amp; Godown Stock Matrix (5 Grades)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Separates free Godown Loose Stock from Wrapped Order Ready Stock awaiting truck pickup
            so Total Physical Factory Stock always reconciles.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Export Godown Stock (CSV)
        </button>
      </div>

      {/* 3-Bucket KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Godown Loose (Unpacked)</span>
            <Boxes className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totals.godownLoose.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-slate-500">sh</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Free &amp; available for order picking</div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-800">
            <span>Order Ready (Wrapped)</span>
            <PackageCheck className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-950">
            {totals.orderReady.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-amber-800">sh</span>
          </div>
          <div className="mt-1 text-xs text-amber-800">Wrapped bundles waiting for vehicle</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 text-white shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
            <span>Total Physical Stock</span>
            <Warehouse className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {totals.totalPhysical.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-slate-300">sh</span>
          </div>
          <div className="mt-1 text-xs text-amber-400">Godown Loose + Order Ready</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Physical Valuation
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatInr(totals.valuation)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Across {state.warehouseStock.length} SKUs</div>
        </div>
      </div>

      {/* Multi-Facet Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search design code, name, bay..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">All Folders / Brands</option>
            {state.folders.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
          <select
            value={thicknessFilter}
            onChange={(e) => setThicknessFilter(e.target.value as 'ALL' | LaminateThickness)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium"
          >
            <option value="ALL">All Thicknesses</option>
            {THICKNESSES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={finishFilter}
            onChange={(e) => setFinishFilter(e.target.value as 'ALL' | LaminateFinish)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">All Finishes</option>
            {FINISHES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value as 'ALL' | SheetGrade)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium"
            >
              <option value="ALL">All Grades</option>
              {SHEET_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'IN_STOCK' | 'LOW' | 'OUT')
              }
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium"
            >
              <option value="ALL">All Status</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="LOW">Low Stock</option>
              <option value="OUT">Out of Stock</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3-Bucket Stock Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Folder / Design</th>
                <th className="px-4 py-3">Spec &amp; Grade</th>
                <th className="px-4 py-3 text-right">Godown Loose</th>
                <th className="px-4 py-3 text-right text-amber-700">Order Ready (Wrapped)</th>
                <th className="px-4 py-3 text-right text-slate-900">Total Physical</th>
                <th className="px-4 py-3 text-right">Rate / Value</th>
                <th className="px-5 py-3 text-right">Bay / Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const totalPhys = item.godownLooseSheets + item.orderReadySheets;
                const isOut = item.godownLooseSheets === 0;
                const isLow =
                  item.godownLooseSheets > 0 && item.godownLooseSheets <= item.reorderLevel;

                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {item.designCode} — {item.designName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.folder} · {item.category}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-mono font-semibold text-slate-800">
                        {item.thickness} · {item.finish}
                      </div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          item.grade === 'A Grade'
                            ? 'text-emerald-700'
                            : item.grade === 'Bubble'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {item.grade}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900">
                      {item.godownLooseSheets.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-amber-700">
                      {item.orderReadySheets.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-extrabold text-slate-950">
                      {totalPhys.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs">
                      <div className="font-semibold text-slate-900">
                        {formatInr(totalPhys * item.standardRate)}
                      </div>
                      <div className="text-slate-500">@{formatInr(item.standardRate)}/sh</div>
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs">
                      <div className="font-medium text-slate-700">{item.rackLocation}</div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          isOut
                            ? 'text-rose-700'
                            : isLow
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? 'Out of Loose Stock' : isLow ? 'Low Stock Alert' : 'In Stock'} ·{' '}
                        {formatDateShort(item.lastUpdated)}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
