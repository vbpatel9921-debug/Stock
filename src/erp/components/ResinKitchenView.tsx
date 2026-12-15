import React, { useMemo, useState } from 'react';
import { Beaker, Download, FlaskConical, Plus, ShieldAlert, Trash2, X } from 'lucide-react';
import type { ResinType } from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadCsv, formatDateShort } from '../exportUtils';

interface ResinKitchenViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export const ResinKitchenView: React.FC<ResinKitchenViewProps> = ({
  store,
  operatorName,
  onNotify,
}) => {
  const { state, createResinBatch } = store;
  const today = new Date().toISOString().slice(0, 10);
  const [showModal, setShowModal] = useState(false);

  const chemicalItems = useMemo(
    () => state.rawMaterials.filter((m) => m.category === 'chemicals'),
    [state.rawMaterials]
  );

  const buildDefaultForm = (resinType: ResinType) => {
    const phenol = chemicalItems.find((c) => c.name.toLowerCase().includes('phenol'));
    const formalin = chemicalItems.find((c) => c.name.toLowerCase().includes('formal'));
    const melamine = chemicalItems.find((c) => c.name.toLowerCase().includes('melamine'));
    const caustic = chemicalItems.find((c) => c.name.toLowerCase().includes('caustic'));

    const lines =
      resinType === 'Phenolic'
        ? [
            { materialId: phenol?.id || chemicalItems[0]?.id || '', qtyKg: 800 },
            { materialId: formalin?.id || chemicalItems[1]?.id || '', qtyKg: 950 },
            { materialId: caustic?.id || chemicalItems[0]?.id || '', qtyKg: 35 },
          ]
        : [
            { materialId: melamine?.id || chemicalItems[0]?.id || '', qtyKg: 480 },
            { materialId: formalin?.id || chemicalItems[1]?.id || '', qtyKg: 640 },
            { materialId: caustic?.id || chemicalItems[0]?.id || '', qtyKg: 10 },
          ];

    return {
      batchNo: `${resinType === 'Phenolic' ? 'PF' : 'MF'}-${today.slice(2, 7).replace('-', '')}-${String(
        state.resinBatches.length + 19
      )}`,
      date: today,
      resinType,
      kettleNo: resinType === 'Phenolic' ? 'Reactor Kettle #1' : 'Reactor Kettle #2',
      operator: operatorName,
      chemicalsUsed: lines,
      waterAdditivesKg: resinType === 'Phenolic' ? 160 : 120,
      outputWeightKg: resinType === 'Phenolic' ? 1850 : 1190,
      solidContentPercent: resinType === 'Phenolic' ? 54 : 52,
      viscositySec: resinType === 'Phenolic' ? 17 : 15,
      notes: '',
    };
  };

  const [form, setForm] = useState(() => buildDefaultForm('Phenolic'));

  const openModalWithType = (type: ResinType) => {
    setForm(buildDefaultForm(type));
    setShowModal(true);
  };

  const totalChargeKg = useMemo(() => {
    const chemSum = form.chemicalsUsed.reduce((sum, c) => sum + (Number(c.qtyKg) || 0), 0);
    return Number((chemSum + (Number(form.waterAdditivesKg) || 0)).toFixed(1));
  }, [form.chemicalsUsed, form.waterAdditivesKg]);

  const liveYield = useMemo(() => {
    if (totalChargeKg <= 0) return 0;
    return Number(((Number(form.outputWeightKg || 0) / totalChargeKg) * 100).toFixed(1));
  }, [form.outputWeightKg, totalChargeKg]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createResinBatch(form);
    if (!res.ok) {
      onNotify(res.error || 'Could not log resin batch.', 'error');
      return;
    }
    onNotify(res.message || 'Resin batch stored in Liquid Tank.', 'success');
    setShowModal(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `SomyaTouch_ResinKitchen_${today}.csv`,
      [
        'Batch No',
        'Date',
        'Resin Type',
        'Target Tank',
        'Kettle',
        'Total Charge (KG)',
        'Output Liquid Resin (KG)',
        'Yield %',
        'Solids %',
        'Viscosity (Sec)',
        'Operator',
      ],
      state.resinBatches.map((b) => [
        b.batchNo,
        b.date,
        b.resinType,
        b.targetTank,
        b.kettleNo,
        b.totalChargeKg,
        b.outputWeightKg,
        b.yieldPercent,
        b.solidContentPercent,
        b.viscositySec,
        b.operator,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 04 · Chemical Reactor Log &amp; Liquid Resin Tanks
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Resin Kitchen (Phenolic &amp; Melamine)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Auto-deducts raw chemicals from Chemical Tank/Store and transfers finished liquid resins strictly into Phenolic Tank or Melamine Tank.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Log
          </button>
          <button
            type="button"
            onClick={() => openModalWithType('Phenolic')}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
            Cook Phenolic Resin
          </button>
          <button
            type="button"
            onClick={() => openModalWithType('Melamine')}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap shrink-0"
          >
            <Beaker className="h-3.5 w-3.5" />
            Cook Melamine Resin
          </button>
        </div>
      </div>

      {/* Strict Storage Rule Note */}
      <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Storage Rule:</strong> Liquid Phenolic &amp; Melamine resins are stored strictly in dedicated Resin Tanks and pumped directly to Kraft &amp; Design Dryers — never stored in the AC Room.
        </span>
      </div>

      {/* Liquid Tanks & Raw Chemical Stock */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 text-white shadow-xs lg:col-span-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Phenolic Tank (Liquid PF)
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tabular-nums">
              {state.resinStock.phenolicKg.toLocaleString('en-IN')}
            </span>
            <span className="text-sm text-slate-300">KG</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Feeds Kraft Dryer (Phenolic Line) for core strength
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 shadow-xs lg:col-span-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-900">
            Melamine Tank (Liquid MF)
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tabular-nums text-slate-900">
              {state.resinStock.melamineKg.toLocaleString('en-IN')}
            </span>
            <span className="text-sm font-medium text-amber-800">KG</span>
          </div>
          <p className="mt-2 text-xs text-amber-900/80">
            Feeds Design Dryer (Melamine Line) for surface decor &amp; overlay
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Chemical Tank / Store Balance
          </div>
          <div className="mt-3 space-y-2">
            {chemicalItems.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs">
                <span className="truncate font-medium text-slate-700">{c.name}</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    c.stockQty <= c.reorderLevel ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {c.stockQty.toLocaleString('en-IN')} {c.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reactor Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Chemical Reactor Batch Log
          </h2>
          <p className="text-xs text-slate-500">
            Batch yield %, solid content, viscosity, and target resin tank routing.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Batch &amp; Kettle</th>
                <th className="px-4 py-3">Resin &amp; Target Tank</th>
                <th className="px-4 py-3">Raw Chemicals Consumed</th>
                <th className="px-4 py-3 text-right">Charge</th>
                <th className="px-4 py-3 text-right">Liquid Output</th>
                <th className="px-4 py-3 text-right">Yield %</th>
                <th className="px-5 py-3 text-right">Lab QC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.resinBatches.map((batch) => (
                <tr key={batch.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-mono font-semibold text-slate-900">{batch.batchNo}</div>
                    <div className="text-xs text-slate-500">
                      {batch.kettleNo} · {formatDateShort(batch.date)} · {batch.operator}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div
                      className={`font-bold uppercase ${
                        batch.resinType === 'Melamine' ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {batch.resinType} Resin
                    </div>
                    <div className="text-slate-500">→ {batch.targetTank}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {batch.chemicalsUsed.map((c, idx) => (
                      <div key={`${batch.id}-${idx}`}>
                        {c.materialName}: <strong className="font-mono text-slate-900">{c.qtyKg} KG</strong>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-slate-600">
                    {batch.totalChargeKg.toLocaleString('en-IN')} KG
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700">
                    +{batch.outputWeightKg.toLocaleString('en-IN')} KG
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900">
                    {batch.yieldPercent}%
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600">
                    {batch.solidContentPercent}% Sol · {batch.viscositySec}s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Cook {form.resinType} Resin Batch → {form.resinType} Tank
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically deducts raw chemicals from Chemical Tank / Store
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
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Resin Type</label>
                  <select
                    value={form.resinType}
                    onChange={(e) => setForm(buildDefaultForm(e.target.value as ResinType))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Phenolic">Phenolic (PF)</option>
                    <option value="Melamine">Melamine (MF)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Batch No.</label>
                  <input
                    type="text"
                    required
                    value={form.batchNo}
                    onChange={(e) => setForm({ ...form, batchNo: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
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
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kettle</label>
                  <input
                    type="text"
                    required
                    value={form.kettleNo}
                    onChange={(e) => setForm({ ...form, kettleNo: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Raw Chemicals Consumed (Auto-Deduct)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        chemicalsUsed: [
                          ...form.chemicalsUsed,
                          { materialId: chemicalItems[0]?.id || '', qtyKg: 50 },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Chemical
                  </button>
                </div>
                <div className="space-y-2">
                  {form.chemicalsUsed.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2">
                      <div className="col-span-7">
                        <select
                          value={line.materialId}
                          onChange={(e) => {
                            const next = [...form.chemicalsUsed];
                            next[idx] = { ...next[idx], materialId: e.target.value };
                            setForm({ ...form, chemicalsUsed: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          {chemicalItems.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} (Avail: {c.stockQty} {c.unit})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.qtyKg}
                          onChange={(e) => {
                            const next = [...form.chemicalsUsed];
                            next[idx] = { ...next[idx], qtyKg: Number(e.target.value) };
                            setForm({ ...form, chemicalsUsed: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div className="col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              chemicalsUsed: form.chemicalsUsed.filter((_, i) => i !== idx),
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-4 border-t border-slate-200 pt-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Water / Additives (KG)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.waterAdditivesKg}
                      onChange={(e) =>
                        setForm({ ...form, waterAdditivesKg: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Finished Liquid Resin Output (KG)
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={form.outputWeightKg}
                      onChange={(e) =>
                        setForm({ ...form, outputWeightKg: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-900 px-4 py-3 text-white">
                <div>
                  <div className="text-[11px] text-slate-400 uppercase">Total Charge</div>
                  <div className="font-mono text-base font-bold">{totalChargeKg} KG</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400 uppercase">Target Tank</div>
                  <div className="font-mono text-base font-bold text-amber-400">
                    {form.resinType} Tank
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400 uppercase">Yield %</div>
                  <div className="font-mono text-base font-bold text-emerald-400">{liveYield}%</div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Confirm &amp; Pump to {form.resinType} Tank
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
