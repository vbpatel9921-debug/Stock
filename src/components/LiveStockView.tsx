import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  PackageCheck,
  Plus,
  Printer,
  Radio,
  Search,
  Truck,
} from 'lucide-react';
import { formatMfgDate } from '../lib/stockService';
import {
  getSheetGradeMeta,
  SHEET_GRADE_OPTIONS,
  type SheetGrade,
  type StockItem,
} from '../types/inventory';
import type { MasterLists } from './MasterAttributesPanel';

interface LiveStockViewProps {
  stockItems: StockItem[];
  masterLists: MasterLists;
  onOpenAddStock: () => void;
  onPrintBarcode: (item: StockItem) => void;
  onStageReady: (item: StockItem) => void;
  onDirectDispatch: (item: StockItem) => void;
  onNotify: (msg: string) => void;
}

interface DesignLiveSummary {
  key: string;
  designCode: string;
  designName: string;
  finish: string;
  thickness: string;
  sheetSize: string;
  gradeA: number;
  gradeBSuper: number;
  gradeB: number;
  gradeC: number;
  gradeBabal: number;
  readySheets: number;
  totalAvailable: number;
  totalDispatched: number;
  loads: StockItem[];
}

export function LiveStockView({
  stockItems,
  masterLists,
  onOpenAddStock,
  onPrintBarcode,
  onStageReady,
  onDirectDispatch,
  onNotify,
}: LiveStockViewProps) {
  const [viewMode, setViewMode] = useState<'design_matrix' | 'load_list'>('design_matrix');
  const [search, setSearch] = useState('');
  const [finishFilter, setFinishFilter] = useState('all');
  const [thicknessFilter, setThicknessFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | SheetGrade>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  const finishOptions = useMemo(() => {
    const s = new Set<string>(masterLists.finishes);
    stockItems.forEach((i) => i.finish && s.add(i.finish));
    return Array.from(s);
  }, [masterLists.finishes, stockItems]);

  const thicknessOptions = useMemo(() => {
    const s = new Set<string>(masterLists.thicknesses);
    stockItems.forEach((i) => i.thickness && s.add(i.thickness));
    return Array.from(s);
  }, [masterLists.thicknesses, stockItems]);

  const filteredLoads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockItems.filter((item) => {
      if (onlyAvailable && item.availableSheets <= 0 && item.readySheets <= 0) return false;
      if (finishFilter !== 'all' && item.finish !== finishFilter) return false;
      if (thicknessFilter !== 'all' && item.thickness !== thicknessFilter) return false;
      const g = getSheetGradeMeta(item.grade).id;
      if (gradeFilter !== 'all' && g !== gradeFilter) return false;
      if (!q) return true;
      return (
        item.designCode.toLowerCase().includes(q) ||
        item.designName.toLowerCase().includes(q) ||
        item.loadNo.toLowerCase().includes(q) ||
        item.rackLocation.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q)
      );
    });
  }, [stockItems, search, finishFilter, thicknessFilter, gradeFilter, onlyAvailable]);

  const liveTotals = useMemo(() => {
    let totalAvailable = 0;
    let totalReady = 0;
    let gradeA = 0;
    let gradeBSuper = 0;
    let gradeB = 0;
    let gradeC = 0;
    let gradeBabal = 0;
    for (const item of filteredLoads) {
      totalAvailable += item.availableSheets;
      totalReady += item.readySheets;
      const g = getSheetGradeMeta(item.grade).id;
      if (g === 'A') gradeA += item.availableSheets;
      else if (g === 'B_SUPER') gradeBSuper += item.availableSheets;
      else if (g === 'B') gradeB += item.availableSheets;
      else if (g === 'C') gradeC += item.availableSheets;
      else if (g === 'BABAL') gradeBabal += item.availableSheets;
    }
    return { totalAvailable, totalReady, gradeA, gradeBSuper, gradeB, gradeC, gradeBabal };
  }, [filteredLoads]);

  const designSummaries = useMemo(() => {
    const map = new Map<string, DesignLiveSummary>();
    for (const item of filteredLoads) {
      const key = `${item.designCode}||${item.finish}||${item.thickness}||${item.sheetSize}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          designCode: item.designCode,
          designName: item.designName,
          finish: item.finish,
          thickness: item.thickness,
          sheetSize: item.sheetSize,
          gradeA: 0,
          gradeBSuper: 0,
          gradeB: 0,
          gradeC: 0,
          gradeBabal: 0,
          readySheets: 0,
          totalAvailable: 0,
          totalDispatched: 0,
          loads: [],
        };
        map.set(key, entry);
      }
      const g = getSheetGradeMeta(item.grade).id;
      if (g === 'A') entry.gradeA += item.availableSheets;
      else if (g === 'B_SUPER') entry.gradeBSuper += item.availableSheets;
      else if (g === 'B') entry.gradeB += item.availableSheets;
      else if (g === 'C') entry.gradeC += item.availableSheets;
      else if (g === 'BABAL') entry.gradeBabal += item.availableSheets;
      entry.readySheets += item.readySheets;
      entry.totalAvailable += item.availableSheets;
      entry.totalDispatched += item.dispatchedSheets;
      entry.loads.push(item);
    }
    return Array.from(map.values()).sort((a, b) => a.designCode.localeCompare(b.designCode));
  }, [filteredLoads]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportLiveCsv = () => {
    const headers = [
      'DesignCode',
      'DesignName',
      'Finish',
      'Thickness',
      'SheetSize',
      'A_Grade',
      'B_Super',
      'B_Grade',
      'C_Grade',
      'Babal',
      'Ready_Sheets',
      'Total_Live_Available',
      'Active_Loads',
    ];
    const lines = [headers.join(',')];
    for (const d of designSummaries) {
      lines.push(
        [
          `"${d.designCode.replace(/"/g, '""')}"`,
          `"${d.designName.replace(/"/g, '""')}"`,
          `"${d.finish.replace(/"/g, '""')}"`,
          `"${d.thickness.replace(/"/g, '""')}"`,
          `"${d.sheetSize.replace(/"/g, '""')}"`,
          d.gradeA,
          d.gradeBSuper,
          d.gradeB,
          d.gradeC,
          d.gradeBabal,
          d.readySheets,
          d.totalAvailable,
          d.loads.length,
        ].join(',')
      );
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SomyaTouch_LiveStock_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Exported Live Stock sheet (${designSummaries.length} designs).`);
  };

  return (
    <div className="space-y-5">
      {/* Real-Time Live Stock KPI Strip (All 5 Grades + Ready) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700">
            <Radio className="w-3.5 h-3.5" />
            Total Live Stock
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {liveTotals.totalAvailable.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {designSummaries.length} designs · {filteredLoads.length} lots
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-emerald-700">A Grade</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {liveTotals.gradeA.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Fresh sheets</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-blue-700">B Super</div>
          <div className="mt-1 font-mono text-xl font-bold text-blue-700 tabular-nums">
            {liveTotals.gradeBSuper.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Semi-fresh</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-amber-700">B Grade</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {liveTotals.gradeB.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Commercial</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-orange-700">C Grade</div>
          <div className="mt-1 font-mono text-xl font-bold text-orange-700 tabular-nums">
            {liveTotals.gradeC.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Economy</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-rose-700">Babal</div>
          <div className="mt-1 font-mono text-xl font-bold text-rose-700 tabular-nums">
            {liveTotals.gradeBabal.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Bubble lot</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 col-span-2 sm:col-span-2 xl:col-span-1">
          <div className="text-[11px] font-medium text-slate-600">Ready Material</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {liveTotals.totalReady.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Staged for loading</div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[210px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search design code, shade, load no, rack..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
              />
            </div>

            <select
              value={finishFilter}
              onChange={(e) => setFinishFilter(e.target.value)}
              aria-label="Filter by finish"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="all">All Finishes</option>
              {finishOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <select
              value={thicknessFilter}
              onChange={(e) => setThicknessFilter(e.target.value)}
              aria-label="Filter by thickness"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="all">All Thickness</option>
              {thicknessOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value as 'all' | SheetGrade)}
              aria-label="Filter by sheet grade"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="all">All Grades</option>
              {SHEET_GRADE_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportLiveCsv}
              disabled={designSummaries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onOpenAddStock}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Stock
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('design_matrix')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                viewMode === 'design_matrix'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Design-Wise Grade Matrix ({designSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('load_list')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                viewMode === 'load_list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Load-Wise Lots ({filteredLoads.length})
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            Hide 0-balance (out of stock) lots
          </label>
        </div>
      </div>

      {/* Live Stock Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredLoads.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900">No live stock matches</h3>
            <p className="text-xs text-slate-500 mt-1">
              Add stock loads or post sorted sheets from QC Sorting to see live design-wise and
              grade-wise balances here.
            </p>
          </div>
        ) : viewMode === 'design_matrix' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-3 w-8" />
                  <th className="py-3 px-3 font-medium">Design Code &amp; Spec</th>
                  <th className="py-3 px-3 font-medium text-right text-emerald-700">A Grade</th>
                  <th className="py-3 px-3 font-medium text-right text-blue-700">B Super</th>
                  <th className="py-3 px-3 font-medium text-right text-amber-700">B Grade</th>
                  <th className="py-3 px-3 font-medium text-right text-orange-700">C Grade</th>
                  <th className="py-3 px-3 font-medium text-right text-rose-700">Babal</th>
                  <th className="py-3 px-3 font-medium text-right text-slate-600">Ready</th>
                  <th className="py-3 px-4 font-semibold text-right text-slate-900">Total Live</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {designSummaries.map((row) => {
                  const isExpanded = Boolean(expandedKeys[row.key]);
                  return (
                    <>
                      <tr
                        key={row.key}
                        onClick={() => toggleExpand(row.key)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-3 px-3 text-slate-400">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">
                            {row.designCode} · {row.designName}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row.finish} · {row.thickness} · {row.sheetSize} · {row.loads.length}{' '}
                            {row.loads.length === 1 ? 'lot' : 'lots'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                          {row.gradeA || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-blue-700 tabular-nums">
                          {row.gradeBSuper || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-amber-700 tabular-nums">
                          {row.gradeB || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-orange-700 tabular-nums">
                          {row.gradeC || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-rose-700 tabular-nums">
                          {row.gradeBabal || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-600 tabular-nums">
                          {row.readySheets || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {row.totalAvailable}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${row.key}-details`} className="bg-slate-50/70">
                          <td colSpan={9} className="px-6 py-3">
                            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                  <tr>
                                    <th className="py-2 px-3 font-medium">Load No</th>
                                    <th className="py-2 px-3 font-medium">Sheet Grade</th>
                                    <th className="py-2 px-3 font-medium">Mfg Date &amp; Time</th>
                                    <th className="py-2 px-3 font-medium">Rack &amp; Barcode</th>
                                    <th className="py-2 px-3 font-medium text-right">Available</th>
                                    <th className="py-2 px-3 font-medium text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {row.loads.map((lot) => {
                                    const gm = getSheetGradeMeta(lot.grade);
                                    return (
                                      <tr key={lot.id}>
                                        <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                                          {lot.loadNo}
                                        </td>
                                        <td
                                          className={`py-2 px-3 font-mono font-semibold ${gm.textColor}`}
                                        >
                                          {gm.label}
                                        </td>
                                        <td className="py-2 px-3 font-mono text-slate-700">
                                          {formatMfgDate(lot.mfgDate)}
                                          {lot.mfgTime ? ` · ${lot.mfgTime}` : ''}
                                        </td>
                                        <td className="py-2 px-3 text-slate-600">
                                          {lot.rackLocation} ·{' '}
                                          <span className="font-mono">{lot.barcode}</span>
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                                          {lot.availableSheets}
                                        </td>
                                        <td className="py-2 px-3">
                                          <div className="flex items-center justify-end gap-1">
                                            <button
                                              type="button"
                                              title="Print 50x25 Sticker"
                                              onClick={() => onPrintBarcode(lot)}
                                              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                                            >
                                              <Printer className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              title="Stage Ready"
                                              disabled={lot.availableSheets <= 0}
                                              onClick={() => onStageReady(lot)}
                                              className="p-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-40 rounded cursor-pointer"
                                            >
                                              <PackageCheck className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              title="Direct Dispatch"
                                              disabled={lot.availableSheets <= 0}
                                              onClick={() => onDirectDispatch(lot)}
                                              className="p-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 rounded cursor-pointer"
                                            >
                                              <Truck className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Design &amp; Grade</th>
                  <th className="py-3 px-4 font-medium">Load No · Date &amp; Time</th>
                  <th className="py-3 px-4 font-medium">Rack &amp; Barcode</th>
                  <th className="py-3 px-4 font-medium text-right">Live Available</th>
                  <th className="py-3 px-4 font-medium text-right">Ready</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredLoads.map((lot) => {
                  const gm = getSheetGradeMeta(lot.grade);
                  return (
                    <tr key={lot.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{lot.designCode}</span>
                          <span className={`font-mono font-semibold text-[11px] ${gm.textColor}`}>
                            {gm.label}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          {lot.designName} · {lot.finish} · {lot.thickness}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className="font-semibold text-slate-900">{lot.loadNo}</div>
                        <div className="text-slate-500 inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {formatMfgDate(lot.mfgDate)}
                          {lot.mfgTime ? ` · ${lot.mfgTime}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-800">{lot.barcode}</div>
                        <div className="text-slate-500 mt-0.5">{lot.rackLocation}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {lot.availableSheets}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-blue-700 tabular-nums">
                        {lot.readySheets}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="Print 50x25 Sticker"
                            onClick={() => onPrintBarcode(lot)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Stage Ready Material"
                            disabled={lot.availableSheets <= 0}
                            onClick={() => onStageReady(lot)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-40 rounded cursor-pointer"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Direct Dispatch"
                            disabled={lot.availableSheets <= 0}
                            onClick={() => onDirectDispatch(lot)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 rounded cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                          </button>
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
    </div>
  );
}
