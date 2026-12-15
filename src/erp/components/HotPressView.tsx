import React, { useMemo, useState } from 'react';
import { Download, Factory, Gauge, Layers, QrCode, ScanLine, X } from 'lucide-react';
import {
  BOM_KRAFT_PER_SHEET,
  type LaminateFinish,
  type LaminateThickness,
} from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadCsv, formatDateShort } from '../exportUtils';
import { BlindQrStickerStudio } from './BlindQrStickerStudio';

interface HotPressViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenScanner: (initialToken?: string) => void;
}

export const HotPressView: React.FC<HotPressViewProps> = ({
  store,
  operatorName,
  onNotify,
  onOpenScanner,
}) => {
  const { state, masterSettings, createPressBatch } = store;
  const getKraftBom = (th: string) =>
    masterSettings.thicknessKraftBom[th] ?? BOM_KRAFT_PER_SHEET[th] ?? 4.5;
  const today = new Date().toISOString().slice(0, 10);
  const [activeTab, setActiveTab] = useState<'press_loads' | 'blind_qr'>('press_loads');
  const [showModal, setShowModal] = useState(false);

  const activeWipSlips = useMemo(
    () =>
      state.pressIssueSlips.filter(
        (s) => s.remainingDesignWip > 0 && s.remainingTissueWip > 0
      ),
    [state.pressIssueSlips]
  );

  const [form, setForm] = useState({
    issueSlipId: activeWipSlips[0]?.id || '',
    date: today,
    pressNo: 'Hydraulic Press #1 (14 Daylight)',
    thickness: (masterSettings.thicknesses[1] || masterSettings.thicknesses[0] || '0.82mm') as LaminateThickness,
    folder: activeWipSlips[0]?.folder || state.folders[0]?.name || 'Senzo Fab',
    finish: (masterSettings.finishes[0] || 'SF') as LaminateFinish,
    sheetsProduced: 100,
    daylightLoad: '12 Daylights × 10 Sheets',
    temperatureC: 146,
    pressurePsi: 1350,
    cycleTimeMin: 46,
    operator: operatorName,
  });

  const openModal = (slipId?: string) => {
    const selectedId = slipId || activeWipSlips[0]?.id || '';
    const slip = activeWipSlips.find((s) => s.id === selectedId);
    const maxPress = slip ? Math.min(slip.remainingDesignWip, slip.remainingTissueWip) : 0;
    setForm({
      issueSlipId: selectedId,
      date: today,
      pressNo: 'Hydraulic Press #1 (14 Daylight)',
      thickness: masterSettings.thicknesses[1] || masterSettings.thicknesses[0] || '0.82mm',
      folder: slip?.folder || state.folders[0]?.name || 'Senzo Fab',
      finish: masterSettings.finishes[0] || 'SF',
      sheetsProduced: Math.min(100, maxPress || 100),
      daylightLoad: '12 Daylights × 10 Sheets',
      temperatureC: 146,
      pressurePsi: 1350,
      cycleTimeMin: 46,
      operator: operatorName,
    });
    setShowModal(true);
  };

  const selectedSlip = useMemo(
    () => state.pressIssueSlips.find((s) => s.id === form.issueSlipId),
    [state.pressIssueSlips, form.issueSlipId]
  );

  const bomCalc = useMemo(() => {
    const sheets = Math.max(0, Number(form.sheetsProduced) || 0);
    const kraftFactor = getKraftBom(form.thickness);
    const kraftNeeded = Number((sheets * kraftFactor).toFixed(1));
    const designNeeded = sheets;
    const tissueNeeded = sheets;
    const kraftOk = state.standardKraftSheets >= kraftNeeded;
    const designOk = (selectedSlip?.remainingDesignWip ?? 0) >= designNeeded;
    const tissueOk = (selectedSlip?.remainingTissueWip ?? 0) >= tissueNeeded;
    return {
      kraftFactor,
      kraftNeeded,
      designNeeded,
      tissueNeeded,
      kraftOk,
      designOk,
      tissueOk,
      allOk: kraftOk && designOk && tissueOk && sheets > 0 && Boolean(selectedSlip),
    };
  }, [form.sheetsProduced, form.thickness, state.standardKraftSheets, selectedSlip, masterSettings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createPressBatch(form);
    if (!res.ok) {
      onNotify(res.error || 'Could not execute press load.', 'error');
      return;
    }
    onNotify(res.message || 'Press load completed.', 'success');
    setShowModal(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `SomyaTouch_HotPressLoads_${today}.csv`,
      [
        'Press Batch ID',
        'Date',
        'Press Unit',
        'Folder / Brand',
        'Thickness',
        'Design Code',
        'Finish',
        'Sheets Pressed',
        'Kraft Used',
        'Design Used',
        'Tissue Used',
        'Temp (C)',
        'Pressure (PSI)',
        'Cycle (Min)',
        'Stage',
      ],
      state.pressBatches.map((b) => [
        b.pressBatchId,
        b.date,
        b.pressNo,
        b.folder,
        b.thickness,
        b.designCode,
        b.finish,
        b.sheetsProduced,
        b.kraftSheetsUsed,
        b.designSheetsUsed,
        b.tissueSheetsUsed,
        b.temperatureC,
        b.pressurePsi,
        b.cycleTimeMin,
        b.finishingStage,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 06 · Hydraulic Hot Press &amp; Confidential Blind QR
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Hydraulic Hot Press &amp; Blind QR Traceability
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Auto-BOM pressing (3.5 / 4.5 / 5.5 Kraft + Issued WIP) paired with opaque-token Blind QR stickers hiding production dates &amp; loads from outsiders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenScanner()}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            <ScanLine className="h-3.5 w-3.5 text-amber-700" />
            Scan Internal QR
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Press Log
          </button>
          <button
            type="button"
            disabled={activeWipSlips.length === 0}
            onClick={() => openModal()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Factory className="h-3.5 w-3.5 text-amber-400" />
            Create Press Load (Auto-BOM)
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('press_loads')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'press_loads'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Factory className={`h-3.5 w-3.5 ${activeTab === 'press_loads' ? 'text-amber-400' : 'text-slate-400'}`} />
          1. Hot Press Loads (Auto-BOM)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('blind_qr')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'blind_qr'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <QrCode className={`h-3.5 w-3.5 ${activeTab === 'blind_qr' ? 'text-amber-400' : 'text-slate-400'}`} />
          2. Confidential Blind QR Stickers ({state.qrStickers.length})
        </button>
      </div>

      {activeTab === 'blind_qr' ? (
        <BlindQrStickerStudio
          store={store}
          operatorName={operatorName}
          onNotify={onNotify}
          onOpenScanner={onOpenScanner}
        />
      ) : (
        <>
      {/* Kraft Store + Active WIP Feed */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Standard Kraft Store Balance</span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {state.standardKraftSheets.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-slate-500">Sheets</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500">
            {masterSettings.thicknesses.map((t, idx) => (
              <span key={t}>
                {idx > 0 && '· '}
                {t}: <strong className="font-mono text-slate-800">{getKraftBom(t)}</strong>
              </span>
            ))}
            <span>Kraft/sh</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Press Floor WIP (Issued from AC Room)
            </span>
            <span className="font-mono text-xs font-semibold text-amber-700">
              {activeWipSlips.length} Open Slip{activeWipSlips.length === 1 ? '' : 's'}
            </span>
          </div>

          {activeWipSlips.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No Press Floor WIP staged. Issue Design &amp; Tissue paper from the AC Room module first.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {activeWipSlips.map((slip) => (
                <div
                  key={slip.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {slip.pressBatchId} · {slip.designCode}
                    </div>
                    <div className="text-xs text-slate-600">
                      {slip.folder} · {slip.designName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                      WIP: {slip.remainingDesignWip} Design · {slip.remainingTissueWip} Tissue
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal(slip.id)}
                    className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Press Load
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Press Load Register */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Hydraulic Hot Press Load Register
          </h2>
          <p className="text-xs text-slate-500">
            Tracks daylight loads, temperature (140–150°C), pressure (1000–1500 PSI), cycle time, and Auto-BOM consumption.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Press Batch ID</th>
                <th className="px-4 py-3">Folder / Spec / Design</th>
                <th className="px-4 py-3 text-right">Pressed Qty</th>
                <th className="px-4 py-3">Auto-BOM Consumed</th>
                <th className="px-4 py-3">Daylight &amp; Cycle</th>
                <th className="px-5 py-3 text-right">Finishing / QC Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.pressBatches.map((batch) => (
                <tr key={batch.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-mono font-bold text-slate-900">{batch.pressBatchId}</div>
                    <div className="text-xs text-slate-500">
                      {formatDateShort(batch.date)} · {batch.pressNo}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-900">
                      {batch.folder} · {batch.thickness} · {batch.finish}
                    </div>
                    <div className="text-xs text-slate-500">
                      {batch.designCode} — {batch.designName}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900">
                    {batch.sheetsProduced.toLocaleString('en-IN')} sh
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                    <div>{batch.kraftSheetsUsed} Kraft</div>
                    <div>
                      {batch.designSheetsUsed} Design · {batch.tissueSheetsUsed} Tissue
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    <div className="font-medium text-slate-800">{batch.daylightLoad}</div>
                    <div className="font-mono text-slate-500">
                      {batch.temperatureC}°C · {batch.pressurePsi} PSI · {batch.cycleTimeMin}m
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right text-xs font-semibold">
                    <span
                      className={
                        batch.finishingStage === 'Sorted & QC Completed'
                          ? 'text-emerald-700'
                          : batch.finishingStage === 'Sanding & Trimming'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }
                    >
                      {batch.finishingStage}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Create Press Batch Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Create Hydraulic Hot Press Load (Auto-BOM)
                </h3>
                <p className="text-xs text-slate-500">
                  Linked to AC Room Issue Slip · Synced dynamically with Design Master Folders
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Press Batch ID (Linked to AC Room Issue Slip)
                </label>
                <select
                  value={form.issueSlipId}
                  onChange={(e) => {
                    const slip = activeWipSlips.find((s) => s.id === e.target.value);
                    setForm({
                      ...form,
                      issueSlipId: e.target.value,
                      folder: slip?.folder || form.folder,
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                >
                  {activeWipSlips.map((slip) => (
                    <option key={slip.id} value={slip.id}>
                      {slip.pressBatchId} ({slip.slipNo}) — {slip.folder} · {slip.designCode}{' '}
                      {slip.designName} · WIP: {slip.remainingDesignWip} D /{' '}
                      {slip.remainingTissueWip} T
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Thickness</label>
                  <select
                    value={form.thickness}
                    onChange={(e) =>
                      setForm({ ...form, thickness: e.target.value as LaminateThickness })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold"
                  >
                    {masterSettings.thicknesses.map((t) => (
                      <option key={t} value={t}>
                        {t} ({getKraftBom(t)} Kraft)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Folder / Brand
                  </label>
                  <select
                    value={form.folder}
                    onChange={(e) => setForm({ ...form, folder: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {state.folders.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Finish</label>
                  <select
                    value={form.finish}
                    onChange={(e) =>
                      setForm({ ...form, finish: e.target.value as LaminateFinish })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {masterSettings.finishes.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Total Sheets Pressed
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.sheetsProduced}
                    onChange={(e) =>
                      setForm({ ...form, sheetsProduced: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
              </div>

              {/* Live Auto-BOM Panel */}
              <div className="rounded-xl bg-slate-900 p-4 text-white">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-amber-400">
                    Auto-BOM Deduction Preview ({form.thickness})
                  </span>
                  <Gauge className="h-4 w-4 text-amber-400" />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-800/80 p-3">
                    <div className="text-slate-400">Treated Kraft ({bomCalc.kraftFactor}×)</div>
                    <div
                      className={`mt-1 font-mono text-base font-bold ${
                        bomCalc.kraftOk ? 'text-white' : 'text-rose-400'
                      }`}
                    >
                      −{bomCalc.kraftNeeded} sh
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Std Store: {state.standardKraftSheets}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-800/80 p-3">
                    <div className="text-slate-400">Issued Design (1×)</div>
                    <div
                      className={`mt-1 font-mono text-base font-bold ${
                        bomCalc.designOk ? 'text-white' : 'text-rose-400'
                      }`}
                    >
                      −{bomCalc.designNeeded} sh
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      WIP: {selectedSlip?.remainingDesignWip ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-800/80 p-3">
                    <div className="text-slate-400">Issued Tissue (1×)</div>
                    <div
                      className={`mt-1 font-mono text-base font-bold ${
                        bomCalc.tissueOk ? 'text-white' : 'text-rose-400'
                      }`}
                    >
                      −{bomCalc.tissueNeeded} sh
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      WIP: {selectedSlip?.remainingTissueWip ?? 0}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Press Unit</label>
                  <input
                    type="text"
                    value={form.pressNo}
                    onChange={(e) => setForm({ ...form, pressNo: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Daylight Load
                  </label>
                  <input
                    type="text"
                    required
                    value={form.daylightLoad}
                    onChange={(e) => setForm({ ...form, daylightLoad: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Temp (140–150°C)
                  </label>
                  <input
                    type="number"
                    min="140"
                    max="150"
                    required
                    value={form.temperatureC}
                    onChange={(e) => setForm({ ...form, temperatureC: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Pressure (1000–1500 PSI)
                  </label>
                  <input
                    type="number"
                    min="1000"
                    max="1500"
                    required
                    value={form.pressurePsi}
                    onChange={(e) => setForm({ ...form, pressurePsi: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Cycle Time (Min)
                  </label>
                  <input
                    type="number"
                    min="20"
                    max="120"
                    required
                    value={form.cycleTimeMin}
                    onChange={(e) => setForm({ ...form, cycleTimeMin: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!bomCalc.allOk}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Run Press &amp; Auto-Deduct BOM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
