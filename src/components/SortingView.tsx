import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Clock, Search, X } from 'lucide-react';
import {
  formatMfgDate,
  getCurrentTimeHHMM,
  postPressPlanToStock,
  savePressPlanSorting,
} from '../lib/stockService';
import type { PressPlan, PressPlanStatus } from '../types/inventory';

interface SortingViewProps {
  uid: string;
  pressPlans: PressPlan[];
  preselectedPlanId?: string | null;
  defaultSorterName?: string;
  onClearPreselectedPlan: () => void;
  onGoToPress: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_META: Record<PressPlanStatus, { label: string; color: string }> = {
  planned: { label: 'Ready for Sort', color: 'text-slate-600' },
  sticker_printed: { label: 'Stickers Done · Ready', color: 'text-blue-700' },
  sorting: { label: 'Sorting In Progress', color: 'text-amber-700' },
  sorted: { label: 'Sorted', color: 'text-emerald-700' },
};

export function SortingView({
  uid,
  pressPlans,
  preselectedPlanId,
  defaultSorterName = '',
  onClearPreselectedPlan,
  onGoToPress,
  onNotify,
}: SortingViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'sorting' | 'sorted' | 'all'>(
    'pending'
  );
  const [sortingPlan, setSortingPlan] = useState<PressPlan | null>(null);

  // 5-Grade QC Sorting Modal state
  const [gradeASheets, setGradeASheets] = useState(0);
  const [gradeBSuperSheets, setGradeBSuperSheets] = useState(0);
  const [gradeBSheets, setGradeBSheets] = useState(0);
  const [gradeCSheets, setGradeCSheets] = useState(0);
  const [gradeBabalSheets, setGradeBabalSheets] = useState(0);
  const [rejectSheets, setRejectSheets] = useState(0);
  const [sortingTime, setSortingTime] = useState(getCurrentTimeHHMM());
  const [sortRackA, setSortRackA] = useState('Rack A-01');
  const [sortRackBSuper, setSortRackBSuper] = useState('Rack B-Super');
  const [sortRackB, setSortRackB] = useState('Rack B-Grade');
  const [sortRackC, setSortRackC] = useState('Rack C-Grade');
  const [sortRackBabal, setSortRackBabal] = useState('Rack Babal');
  const [sorterName, setSorterName] = useState(defaultSorterName);
  const [sortNotes, setSortNotes] = useState('');
  const [sortBusy, setSortBusy] = useState(false);
  const [sortError, setSortError] = useState<string | null>(null);

  const openSortingModal = (plan: PressPlan) => {
    setSortingPlan(plan);
    setGradeASheets(plan.gradeASheets || 0);
    setGradeBSuperSheets(plan.gradeBSuperSheets || 0);
    setGradeBSheets(plan.gradeBSheets || 0);
    setGradeCSheets(plan.gradeCSheets || 0);
    setGradeBabalSheets(plan.gradeBabalSheets || 0);
    setRejectSheets(plan.rejectSheets || 0);
    setSortingTime(plan.sortingTime || getCurrentTimeHHMM());
    setSortRackA(plan.rackLocationA || 'Rack A-01');
    setSortRackBSuper(plan.rackLocationBSuper || 'Rack B-Super');
    setSortRackB(plan.rackLocationB || 'Rack B-Grade');
    setSortRackC(plan.rackLocationC || 'Rack C-Grade');
    setSortRackBabal(plan.rackLocationBabal || 'Rack Babal');
    setSorterName(plan.sorterName || defaultSorterName);
    setSortNotes(plan.notes || '');
    setSortError(null);
  };

  useEffect(() => {
    if (preselectedPlanId) {
      const found = pressPlans.find((p) => p.id === preselectedPlanId);
      if (found) {
        openSortingModal(found);
        setStatusFilter('all');
      }
      onClearPreselectedPlan();
    }
  }, [preselectedPlanId, pressPlans]);

  const kpis = useMemo(() => {
    let totalA = 0;
    let totalBSuper = 0;
    let totalB = 0;
    let totalC = 0;
    let totalBabal = 0;
    let totalReject = 0;
    let pendingToSort = 0;
    for (const p of pressPlans) {
      const gA = p.gradeASheets || 0;
      const gBS = p.gradeBSuperSheets || 0;
      const gB = p.gradeBSheets || 0;
      const gC = p.gradeCSheets || 0;
      const gBbl = p.gradeBabalSheets || 0;
      const gRej = p.rejectSheets || 0;
      totalA += gA;
      totalBSuper += gBS;
      totalB += gB;
      totalC += gC;
      totalBabal += gBbl;
      totalReject += gRej;
      const sorted = gA + gBS + gB + gC + gBbl + gRej;
      if (p.status !== 'sorted') {
        pendingToSort += Math.max(0, p.plannedSheets - sorted);
      }
    }
    const totalSorted = totalA + totalBSuper + totalB + totalC + totalBabal + totalReject;
    const yieldPct = totalSorted > 0 ? Math.round((totalA / totalSorted) * 100) : 0;
    return {
      totalA,
      totalBSuper,
      totalB,
      totalC,
      totalBabal,
      totalReject,
      pendingToSort,
      yieldPct,
    };
  }, [pressPlans]);

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pressPlans.filter((p) => {
      if (statusFilter === 'pending' && p.status === 'sorted') return false;
      if (statusFilter === 'sorting' && p.status !== 'sorting') return false;
      if (statusFilter === 'sorted' && p.status !== 'sorted') return false;
      if (!q) return true;
      return (
        p.planNo.toLowerCase().includes(q) ||
        p.loadNo.toLowerCase().includes(q) ||
        p.designCode.toLowerCase().includes(q) ||
        p.designName.toLowerCase().includes(q) ||
        (p.sorterName || '').toLowerCase().includes(q)
      );
    });
  }, [pressPlans, search, statusFilter]);

  const handleSaveSortingOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sortingPlan) return;
    setSortError(null);
    setSortBusy(true);
    try {
      await savePressPlanSorting(sortingPlan, {
        gradeASheets,
        gradeBSuperSheets,
        gradeBSheets,
        gradeCSheets,
        gradeBabalSheets,
        rejectSheets,
        sortingTime,
        rackLocationA: sortRackA,
        rackLocationBSuper: sortRackBSuper,
        rackLocationB: sortRackB,
        rackLocationC: sortRackC,
        rackLocationBabal: sortRackBabal,
        sorterName,
        notes: sortNotes,
      });
      onNotify(
        `Saved QC sorting for ${sortingPlan.loadNo} (${sortingTime}): A:${gradeASheets}, B-Super:${gradeBSuperSheets}, B:${gradeBSheets}, C:${gradeCSheets}, Babal:${gradeBabalSheets}.`
      );
      setSortingPlan(null);
    } catch (err) {
      setSortError(err instanceof Error ? err.message : 'Failed to save sorting counts.');
    } finally {
      setSortBusy(false);
    }
  };

  const handlePostSortedToStock = async () => {
    if (!sortingPlan) return;
    setSortError(null);
    const sellableTotal =
      gradeASheets + gradeBSuperSheets + gradeBSheets + gradeCSheets + gradeBabalSheets;
    if (sellableTotal <= 0) {
      setSortError(
        'Enter at least 1 sheet in A Grade, B Super, B Grade, C Grade, or Babal to post into Live Stock.'
      );
      return;
    }
    setSortBusy(true);
    try {
      await postPressPlanToStock(uid, sortingPlan, {
        gradeASheets,
        gradeBSuperSheets,
        gradeBSheets,
        gradeCSheets,
        gradeBabalSheets,
        rejectSheets,
        sortingTime,
        rackLocationA: sortRackA,
        rackLocationBSuper: sortRackBSuper,
        rackLocationB: sortRackB,
        rackLocationC: sortRackC,
        rackLocationBabal: sortRackBabal,
        sorterName,
        notes: sortNotes,
        markCompleted: true,
      });
      onNotify(
        `Posted ${sortingPlan.loadNo} to Live Stock (A:${gradeASheets}, B-Super:${gradeBSuperSheets}, B:${gradeBSheets}, C:${gradeCSheets}, Babal:${gradeBabalSheets}).`
      );
      setSortingPlan(null);
    } catch (err) {
      setSortError(err instanceof Error ? err.message : 'Failed to post sorted stock.');
    } finally {
      setSortBusy(false);
    }
  };

  const sellablePreview =
    gradeASheets + gradeBSuperSheets + gradeBSheets + gradeCSheets + gradeBabalSheets;
  const sortedTotalPreview = sellablePreview + rejectSheets;
  const sortBalancePreview = sortingPlan ? sortingPlan.plannedSheets - sortedTotalPreview : 0;
  const sortYieldA =
    sortedTotalPreview > 0 ? Math.round((gradeASheets / sortedTotalPreview) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Dedicated QC Sorting 5-Grade KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-blue-700">Pending QC Sort</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {kpis.pendingToSort.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Sheets awaiting QC</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-emerald-700">A Grade</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {kpis.totalA.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {kpis.yieldPct}% yield
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-blue-700">B Super</div>
          <div className="mt-1 font-mono text-xl font-bold text-blue-700 tabular-nums">
            {kpis.totalBSuper.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Semi-fresh</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-amber-700">B Grade</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {kpis.totalB.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Commercial</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-orange-700">C Grade</div>
          <div className="mt-1 font-mono text-xl font-bold text-orange-700 tabular-nums">
            {kpis.totalC.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Economy</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-rose-700">Babal</div>
          <div className="mt-1 font-mono text-xl font-bold text-rose-700 tabular-nums">
            {kpis.totalBabal.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Bubble lot</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 col-span-2 sm:col-span-2 xl:col-span-1">
          <div className="text-[11px] font-medium text-slate-600">Reject / Scrap</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-700 tabular-nums">
            {kpis.totalReject.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Cut-piece / waste</div>
        </div>
      </div>

      {/* Sorting Floor Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Load No, Design Code, Sorter Name..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'pending', label: 'Pending QC' },
                { id: 'sorting', label: 'In Progress' },
                { id: 'sorted', label: 'Sorted' },
                { id: 'all', label: 'All Loads' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onGoToPress}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap cursor-pointer"
        >
          View Press Planning
        </button>
      </div>

      {/* QC Sorting Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredPlans.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              {pressPlans.length === 0
                ? 'No press loads received for QC Sorting yet'
                : 'No loads match this sorting filter'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Press loads created in the Press Planning department automatically appear here for
              5-grade QC sorting (A Grade, B Super, B Grade, C Grade, Babal).
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-3 font-medium">Load No · Date &amp; Time</th>
                  <th className="py-3 px-3 font-medium">Design &amp; Spec</th>
                  <th className="py-3 px-2.5 font-medium text-right">Plan</th>
                  <th className="py-3 px-2.5 font-medium text-right text-emerald-700">A Grd</th>
                  <th className="py-3 px-2.5 font-medium text-right text-blue-700">B Super</th>
                  <th className="py-3 px-2.5 font-medium text-right text-amber-700">B Grd</th>
                  <th className="py-3 px-2.5 font-medium text-right text-orange-700">C Grd</th>
                  <th className="py-3 px-2.5 font-medium text-right text-rose-700">Babal</th>
                  <th className="py-3 px-3 font-medium">QC Status &amp; Sorter</th>
                  <th className="py-3 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPlans.map((plan) => {
                  const meta = STATUS_META[plan.status];
                  const gA = plan.gradeASheets || 0;
                  const gBS = plan.gradeBSuperSheets || 0;
                  const gB = plan.gradeBSheets || 0;
                  const gC = plan.gradeCSheets || 0;
                  const gBbl = plan.gradeBabalSheets || 0;
                  const gRej = plan.rejectSheets || 0;
                  const sortedSum = gA + gBS + gB + gC + gBbl + gRej;
                  const yieldPct = sortedSum > 0 ? Math.round((gA / sortedSum) * 100) : null;
                  return (
                    <tr key={plan.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {plan.loadNo}{' '}
                          <span className="font-normal text-slate-400">({plan.planNo})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5 font-mono">
                          <Clock className="w-3 h-3" />
                          {formatMfgDate(plan.mfgDate)}
                          {plan.sortingTime
                            ? ` · Sort ${plan.sortingTime}`
                            : plan.pressTime
                              ? ` · Press ${plan.pressTime}`
                              : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">
                          {plan.designCode} · {plan.designName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {plan.finish} · {plan.thickness} · {plan.sheetSize}
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {plan.plannedSheets}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {gA}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-semibold text-blue-700 tabular-nums">
                        {gBS}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-semibold text-amber-700 tabular-nums">
                        {gB}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-semibold text-orange-700 tabular-nums">
                        {gC}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono font-semibold text-rose-700 tabular-nums">
                        {gBbl}
                        {gRej > 0 && (
                          <div className="text-[10px] font-normal text-slate-400">Rej:{gRej}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className={`font-medium ${meta.color}`}>{meta.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {plan.postedToStock ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3 h-3" />
                              In Live Stock{yieldPct !== null ? ` · A:${yieldPct}%` : ''}
                            </span>
                          ) : plan.sorterName ? (
                            `QC: ${plan.sorterName}`
                          ) : (
                            'Awaiting QC entry'
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => openSortingModal(plan)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            plan.postedToStock
                              ? 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                              : 'text-white bg-blue-700 hover:bg-blue-800'
                          }`}
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          {plan.postedToStock ? 'View Grade' : 'QC Sort'}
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

      {/* QC Sorting Modal */}
      {sortingPlan && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  QC Sorting &amp; Sheet Grade Entry — {sortingPlan.loadNo}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {sortingPlan.designCode} · {sortingPlan.designName} · {sortingPlan.finish} ·{' '}
                  {sortingPlan.thickness} · Planned:{' '}
                  <strong className="font-mono text-slate-900">
                    {sortingPlan.plannedSheets} sh
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSortingPlan(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSortingOnly}
              className="p-6 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {sortingPlan.postedToStock && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  This load has already been posted to Live Stock (separate lots created for each
                  sorted grade). You can still review or update QC notes below.
                </div>
              )}

              {/* 5 Sheet Grades + Reject */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">
                    A Grade (Fresh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    disabled={sortingPlan.postedToStock}
                    value={gradeASheets}
                    onChange={(e) => setGradeASheets(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-base font-mono font-bold text-emerald-800 border border-emerald-300 rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-blue-700 mb-1">B Super</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    disabled={sortingPlan.postedToStock}
                    value={gradeBSuperSheets}
                    onChange={(e) => setGradeBSuperSheets(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-base font-mono font-bold text-blue-800 border border-blue-300 rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-700 mb-1">B Grade</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    disabled={sortingPlan.postedToStock}
                    value={gradeBSheets}
                    onChange={(e) => setGradeBSheets(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-base font-mono font-bold text-amber-800 border border-amber-300 rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-orange-700 mb-1">
                    C Grade
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    disabled={sortingPlan.postedToStock}
                    value={gradeCSheets}
                    onChange={(e) => setGradeCSheets(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-base font-mono font-bold text-orange-800 border border-orange-300 rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-rose-700 mb-1">
                    Babal (Bubble)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    disabled={sortingPlan.postedToStock}
                    value={gradeBabalSheets}
                    onChange={(e) => setGradeBabalSheets(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-base font-mono font-bold text-rose-800 border border-rose-300 rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Reject / Scrap
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    disabled={sortingPlan.postedToStock}
                    value={rejectSheets}
                    onChange={(e) => setRejectSheets(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-base font-mono font-bold text-slate-700 border border-slate-300 rounded-lg tabular-nums disabled:bg-slate-50"
                  />
                </div>
              </div>

              {/* Tally Strip */}
              <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <div className="text-slate-500">Sorted Total</div>
                  <div className="font-mono font-bold text-slate-900 text-sm tabular-nums mt-0.5">
                    {sortedTotalPreview} / {sortingPlan.plannedSheets}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Balance Left</div>
                  <div
                    className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${
                      sortBalancePreview < 0
                        ? 'text-amber-700'
                        : sortBalancePreview === 0
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {sortBalancePreview === 0
                      ? 'Matched'
                      : sortBalancePreview > 0
                        ? `${sortBalancePreview} left`
                        : `+${Math.abs(sortBalancePreview)} extra`}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">A-Grade Yield</div>
                  <div className="font-mono font-bold text-emerald-700 text-sm tabular-nums mt-0.5">
                    {sortYieldA}%
                  </div>
                </div>
              </div>

              {/* Sorting Time + Sorter + Grade Racks */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-900 mb-1">
                    Sorting Time *
                  </label>
                  <input
                    type="time"
                    value={sortingTime}
                    onChange={(e) => setSortingTime(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    QC Sorter Name
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={sorterName}
                    onChange={(e) => setSorterName(e.target.value)}
                    placeholder="e.g. Ramesh QC"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    A Grade Rack
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={sortRackA}
                    onChange={(e) => setSortRackA(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    B Super Rack
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={sortRackBSuper}
                    onChange={(e) => setSortRackBSuper(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    B Grade Rack
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={sortRackB}
                    onChange={(e) => setSortRackB(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    C Grade / Babal Rack
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      maxLength={40}
                      value={sortRackC}
                      onChange={(e) => setSortRackC(e.target.value)}
                      placeholder="C Rack"
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      maxLength={40}
                      value={sortRackBabal}
                      onChange={(e) => setSortRackBabal(e.target.value)}
                      placeholder="Babal"
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sorting / Defect Remarks
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={sortNotes}
                  onChange={(e) => setSortNotes(e.target.value)}
                  placeholder="e.g. 5 B-Super, 4 C-Grade edge chip, 3 Babal sheets"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {sortError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {sortError}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSortingPlan(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sortBusy}
                  className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-200 rounded-lg hover:bg-slate-300 disabled:opacity-60 cursor-pointer"
                >
                  {sortBusy ? 'Saving...' : 'Save Sorting'}
                </button>
                {!sortingPlan.postedToStock && (
                  <button
                    type="button"
                    disabled={sortBusy || sellablePreview <= 0}
                    onClick={() => void handlePostSortedToStock()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    {sortBusy ? 'Posting...' : 'Finish & Post All Grades to Live Stock'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
