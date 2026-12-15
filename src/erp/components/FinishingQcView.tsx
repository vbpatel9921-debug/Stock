import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ScanLine,
  X,
} from 'lucide-react';
import { SHEET_GRADES, type GradeCounts, type PressBatch } from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadCsv, formatDateShort } from '../exportUtils';

interface FinishingQcViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenScanner: (initialToken?: string) => void;
}

export const FinishingQcView: React.FC<FinishingQcViewProps> = ({
  store,
  operatorName,
  onNotify,
  onOpenScanner,
}) => {
  const { state, advanceFinishingStage, submitSortingQc } = store;
  const today = new Date().toISOString().slice(0, 10);

  const [sortingBatch, setSortingBatch] = useState<PressBatch | null>(null);
  const [form, setForm] = useState({
    date: today,
    grades: {
      'A Grade': 0,
      'B Super': 0,
      'B Grade': 0,
      'C Grade': 0,
      Bubble: 0,
    } as GradeCounts,
    micrometerThicknessMm: 0.82,
    flexibilityTest: 'Pass' as 'Pass' | 'Fail',
    inspector: operatorName,
    rackLocation: 'Godown Bay A-02',
    standardRate: 620,
    defectNotes: '',
  });

  const pendingSanding = useMemo(
    () => state.pressBatches.filter((b) => b.finishingStage === 'Pending Sanding'),
    [state.pressBatches]
  );
  const inSandingTrimming = useMemo(
    () => state.pressBatches.filter((b) => b.finishingStage === 'Sanding & Trimming'),
    [state.pressBatches]
  );

  const openSortingModal = (batch: PressBatch) => {
    const linkedDesign = state.designs.find(
      (d) => d.designCode.toUpperCase() === batch.designCode.toUpperCase()
    );
    const defaultA = Math.max(0, Math.round(batch.sheetsProduced * 0.9));
    const defaultBSuper = Math.max(0, Math.round(batch.sheetsProduced * 0.05));
    const defaultB = Math.max(0, Math.round(batch.sheetsProduced * 0.02));
    const defaultC = Math.max(0, Math.round(batch.sheetsProduced * 0.01));
    const defaultBubble = Math.max(
      0,
      batch.sheetsProduced - (defaultA + defaultBSuper + defaultB + defaultC)
    );

    setSortingBatch(batch);
    setForm({
      date: today,
      grades: {
        'A Grade': defaultA,
        'B Super': defaultBSuper,
        'B Grade': defaultB,
        'C Grade': defaultC,
        Bubble: defaultBubble,
      },
      micrometerThicknessMm: parseFloat(batch.thickness) || 0.82,
      flexibilityTest: 'Pass',
      inspector: operatorName,
      rackLocation: 'Godown Bay A-02',
      standardRate: linkedDesign?.standardRate || 620,
      defectNotes: '',
    });
  };

  const reconciliation = useMemo(() => {
    const totalEntered =
      (Number(form.grades['A Grade']) || 0) +
      (Number(form.grades['B Super']) || 0) +
      (Number(form.grades['B Grade']) || 0) +
      (Number(form.grades['C Grade']) || 0) +
      (Number(form.grades.Bubble) || 0);
    const target = sortingBatch?.sheetsProduced || 0;
    const diff = totalEntered - target;
    const aYield = target > 0 ? ((Number(form.grades['A Grade']) || 0) / target) * 100 : 0;
    const bubblePct = target > 0 ? ((Number(form.grades.Bubble) || 0) / target) * 100 : 0;
    return {
      totalEntered,
      target,
      diff,
      isExactMatch: target > 0 && diff === 0,
      aYield: aYield.toFixed(1),
      bubblePct: bubblePct.toFixed(1),
    };
  }, [form.grades, sortingBatch]);

  const handleAdvance = (batchId: string) => {
    const res = advanceFinishingStage(batchId);
    onNotify(res.message || 'Moved to Back Sanding & Trimming.', res.ok ? 'success' : 'error');
  };

  const handleSubmitQc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sortingBatch) return;
    const res = submitSortingQc({
      pressBatchDocId: sortingBatch.id,
      ...form,
    });
    if (!res.ok) {
      onNotify(res.error || 'Strict reconciliation failed.', 'error');
      return;
    }
    onNotify(res.message || '5-Grade Sorting & QC completed.', 'success');
    setSortingBatch(null);
  };

  const handleExportReport = () => {
    downloadCsv(
      `SomyaTouch_5Grade_SortingReport_${today}.csv`,
      [
        'QC No.',
        'Date',
        'Press Batch ID',
        'Folder / Brand',
        'Design Code',
        'Thickness',
        'Finish',
        'Total Load Sheets',
        'A Grade',
        'B Super',
        'B Grade',
        'C Grade',
        'Bubble',
        'A-Grade Yield %',
        'Bubble %',
        'Micrometer (mm)',
        'Flexibility',
        'Inspector',
      ],
      state.qcSortings.map((q) => [
        q.qcNo,
        q.date,
        q.pressBatchId,
        q.folder,
        q.designCode,
        q.thickness,
        q.finish,
        q.totalLoadSheets,
        q.grades['A Grade'],
        q.grades['B Super'],
        q.grades['B Grade'],
        q.grades['C Grade'],
        q.grades.Bubble,
        q.aGradeYieldPercent,
        q.bubblePercent,
        q.micrometerThicknessMm,
        q.flexibilityTest,
        q.inspector,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 07 · Back Sanding, 8×4 Trimming &amp; 5-Grade QC Sorting
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Finishing, 5-Grade Sorting &amp; Strict Load Reconciliation
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Reconciles 100% of pressed sheets across A Grade, B Super, B Grade, C Grade &amp; Bubble
            before crediting Godown Loose Stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenScanner()}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            <ScanLine className="h-3.5 w-3.5 text-amber-700" />
            Scan Internal QR (Traceability)
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export 5-Grade Report (CSV)
          </button>
        </div>
      </div>

      {/* Finishing Floor Stage Pipeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Stage 1: Pending Back Sanding */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                1. Pending Back Sanding &amp; Edge Trimming
              </h2>
              <p className="text-xs text-slate-500">
                Fresh loads unloaded from Hydraulic Hot Press awaiting sanding line.
              </p>
            </div>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
              {pendingSanding.length}
            </span>
          </div>

          {pendingSanding.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              All pressed loads have moved into Sanding &amp; Trimming.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {pendingSanding.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {b.pressBatchId} · {b.sheetsProduced} Sheets
                    </div>
                    <div className="text-xs font-medium text-slate-700">
                      {b.folder} · {b.designCode} {b.designName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {b.thickness} · {b.finish} · Pressed {formatDateShort(b.date)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdvance(b.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Start Sanding
                    <ArrowRight className="h-3.5 w-3.5 text-amber-400" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Stage 2: Ready for 5-Grade Sorting & QC */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                2. Ready for 5-Grade Sorting &amp; QC Reconciliation
              </h2>
              <p className="text-xs text-slate-500">
                Trimmed 8×4 sheets ready for strict 5-grade count verification.
              </p>
            </div>
            <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">
              {inSandingTrimming.length}
            </span>
          </div>

          {inSandingTrimming.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No loads currently waiting on the QC Sorting table.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {inSandingTrimming.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3.5"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {b.pressBatchId} · {b.sheetsProduced} Sheets Total
                    </div>
                    <div className="text-xs font-medium text-slate-800">
                      {b.folder} · {b.designCode} {b.designName}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {b.thickness} · {b.finish} · {b.daylightLoad}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openSortingModal(b)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Sort 5 Grades &amp; QC
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Press Load 5-Grade Sorting Report Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Press Load 5-Grade Sorting &amp; Yield Report
          </h2>
          <p className="text-xs text-slate-500">
            Load-by-load sheet accountability showing A Grade, B Super, B Grade, C Grade, Bubble,
            and A-Grade Yield % vs Bubble %.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">QC / Press Batch</th>
                <th className="px-4 py-3">Folder / Design / Spec</th>
                <th className="px-3 py-3 text-right">Load Qty</th>
                <th className="px-3 py-3 text-right text-emerald-700">A Grade</th>
                <th className="px-3 py-3 text-right">B Super</th>
                <th className="px-3 py-3 text-right">B Grade</th>
                <th className="px-3 py-3 text-right">C Grade</th>
                <th className="px-3 py-3 text-right text-rose-700">Bubble</th>
                <th className="px-4 py-3 text-right">A-Yield vs Bubble</th>
                <th className="px-5 py-3">Lab / Inspector</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.qcSortings.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {rec.pressBatchId}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {rec.qcNo} · {formatDateShort(rec.date)}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="font-semibold text-slate-900">
                      {rec.folder} · {rec.designCode}
                    </div>
                    <div className="text-slate-500">
                      {rec.designName} · {rec.thickness} · {rec.finish}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono font-bold text-slate-900">
                    {rec.totalLoadSheets}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono font-bold text-emerald-700">
                    {rec.grades['A Grade']}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                    {rec.grades['B Super']}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                    {rec.grades['B Grade']}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                    {rec.grades['C Grade']}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono font-bold text-rose-700">
                    {rec.grades.Bubble}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs">
                    <div className="font-bold text-emerald-700">A: {rec.aGradeYieldPercent}%</div>
                    <div className="text-rose-600">Bubble: {rec.bubblePercent}%</div>
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    <div className="font-mono text-slate-800">
                      {rec.micrometerThicknessMm}mm · {rec.flexibilityTest}
                    </div>
                    <div className="text-[11px] text-slate-500">{rec.inspector}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5-Grade Sorting & Strict Reconciliation Modal */}
      {sortingBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  5-Grade Sorting &amp; Strict Reconciliation — {sortingBatch.pressBatchId}
                </h3>
                <p className="text-xs text-slate-500">
                  {sortingBatch.folder} · {sortingBatch.designCode} {sortingBatch.designName} ·{' '}
                  {sortingBatch.thickness} · {sortingBatch.finish} · Total Load:{' '}
                  <strong className="font-mono text-slate-900">
                    {sortingBatch.sheetsProduced} Sheets
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSortingBatch(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitQc} className="space-y-5 p-6">
              {/* 5 Grade Inputs */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {SHEET_GRADES.map((grade) => (
                  <div key={grade}>
                    <label
                      className={`block text-xs font-bold ${
                        grade === 'A Grade'
                          ? 'text-emerald-700'
                          : grade === 'Bubble'
                          ? 'text-rose-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {grade}
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={form.grades[grade]}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          grades: {
                            ...prev.grades,
                            [grade]: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900"
                    />
                  </div>
                ))}
              </div>

              {/* Live Strict Reconciliation Check Banner */}
              <div
                className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  reconciliation.isExactMatch
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {reconciliation.isExactMatch ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  )}
                  <div className="text-xs">
                    <div className="font-bold">
                      {reconciliation.isExactMatch
                        ? 'Strict Reconciliation Matched (100% Accounted)'
                        : `Reconciliation Mismatch (${
                            reconciliation.diff > 0
                              ? `+${reconciliation.diff} excess`
                              : `${Math.abs(reconciliation.diff)} short`
                          })`}
                    </div>
                    <div className="mt-0.5 font-mono">
                      Entered Sum: <strong>{reconciliation.totalEntered}</strong> / Load Total:{' '}
                      <strong>{reconciliation.target}</strong> Sheets
                    </div>
                  </div>
                </div>
                <div className="flex gap-3 font-mono text-xs font-bold">
                  <span className="text-emerald-800">A-Yield: {reconciliation.aYield}%</span>
                  <span className="text-rose-700">Bubble: {reconciliation.bubblePct}%</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Micrometer (mm)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.micrometerThicknessMm}
                    onChange={(e) =>
                      setForm({ ...form, micrometerThicknessMm: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Flexibility Test
                  </label>
                  <select
                    value={form.flexibilityTest}
                    onChange={(e) =>
                      setForm({ ...form, flexibilityTest: e.target.value as 'Pass' | 'Fail' })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Pass">Pass</option>
                    <option value="Fail">Fail</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Godown Bay / Rack
                  </label>
                  <input
                    type="text"
                    required
                    value={form.rackLocation}
                    onChange={(e) => setForm({ ...form, rackLocation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Base A-Grade Rate (₹)
                  </label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={form.standardRate}
                    onChange={(e) => setForm({ ...form, standardRate: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">QC Inspector</label>
                  <input
                    type="text"
                    required
                    value={form.inspector}
                    onChange={(e) => setForm({ ...form, inspector: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Defect / Sorting Notes
                  </label>
                  <input
                    type="text"
                    value={form.defectNotes}
                    onChange={(e) => setForm({ ...form, defectNotes: e.target.value })}
                    placeholder="Optional daylight defect notes..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSortingBatch(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!reconciliation.isExactMatch}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  Confirm 5-Grade Reconciliation &amp; Credit Godown Loose Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
