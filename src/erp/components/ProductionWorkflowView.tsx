import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, PauseCircle, PlayCircle, Plus, Repeat } from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import { type LaminateFinish, type LaminateThickness } from '../types';
import { PRODUCTION_STEPS_13, tx, type UiLanguage } from '../i18n';

interface ProductionWorkflowViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

export const ProductionWorkflowView: React.FC<ProductionWorkflowViewProps> = ({
  store,
  operatorName,
  onNotify,
  lang,
}) => {
  const [stepFilter, setStepFilter] = useState<number | 'ALL'>('ALL');
  const [showNewJob, setShowNewJob] = useState(false);

  const firstDesign = store.state.designs[0];
  const [designCode, setDesignCode] = useState(firstDesign?.designCode || 'ST-1042');
  const [thickness, setThickness] = useState<LaminateThickness>(
    store.masterSettings.thicknesses[store.masterSettings.thicknesses.length - 1] || '0.92mm'
  );
  const [finish, setFinish] = useState<LaminateFinish>(store.masterSettings.finishes[0] || 'SF');
  const [inputQty, setInputQty] = useState('140');
  const [pressNo, setPressNo] = useState('Press-01');
  const [rollNo, setRollNo] = useState('DRL-1042-09');
  const [paperBatch, setPaperBatch] = useState('ACR-1042-01');
  const [chemicalBatch, setChemicalBatch] = useState('MF-2612-11 / PF-2612-18');
  const [startStep, setStartStep] = useState(1);
  const [remarks, setRemarks] = useState('');

  const filteredJobs = useMemo(() => {
    if (stepFilter === 'ALL') return store.state.productionJobs;
    return store.state.productionJobs.filter((j) => j.currentStep === stepFilter);
  }, [store.state.productionJobs, stepFilter]);

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    const d = store.state.designs.find((x) => x.designCode === designCode);
    const res = store.createProductionJob13({
      designNo: designCode,
      folder: d?.folder || 'Senzo Fab',
      productName: d ? `${d.folder} — ${d.designName}` : designCode,
      thickness,
      finish,
      inputQty: Number(inputQty),
      employeeName: operatorName,
      supervisorName: operatorName,
      pressNo,
      rollNo,
      paperBatch,
      chemicalBatch,
      startStep,
      remarks,
    });
    onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
    if (res.ok) {
      setRemarks('');
      setShowNewJob(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'लेमिनेट फैक्ट्री 13-चरणीय उत्पादन प्रक्रिया', 'Actual 13-Step Laminate Factory Workflow')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'MD पेपर ऑर्डर से डिस्पैच तक 13 चरण', '13-Step Production Workflow (Hold · Resume · Transfer · Approve)')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowNewJob(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 text-amber-400" />
          {tx(lang, 'नया प्रोडक्शन जॉब शुरू करें', 'Start Production Job')}
        </button>
      </div>

      {/* 13-Step Visual Pipeline Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-900">
            {tx(lang, '13 चरण फ़िल्टर (किसी चरण पर क्लिक करें)', '13-Stage Factory Pipeline (Click to Filter)')}
          </span>
          {stepFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStepFilter('ALL')}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              {tx(lang, 'सभी 13 चरण दिखाएं', 'Show All 13 Steps')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {PRODUCTION_STEPS_13.map((st) => {
            const count = store.state.productionJobs.filter((j) => j.currentStep === st.step).length;
            const active = stepFilter === st.step;
            return (
              <button
                key={st.step}
                type="button"
                onClick={() => setStepFilter(active ? 'ALL' : st.step)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-slate-900 bg-[#0F172A] text-white'
                    : count > 0
                    ? 'border-amber-300 bg-amber-50/60 text-slate-900 hover:bg-amber-50'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold">S{String(st.step).padStart(2, '0')}</span>
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      active ? 'text-amber-400' : count > 0 ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <div className="mt-1 truncate text-[11px] font-semibold">
                  {lang === 'hi' ? st.hi.replace(/^\d+\.\s*/, '') : st.en.replace(/^\d+\.\s*/, '')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Production Jobs Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[1040px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Job No. / Load QR</th>
              <th className="px-4 py-3">{tx(lang, 'वर्तमान चरण (1–13)', 'Current Step')}</th>
              <th className="px-4 py-3">{tx(lang, 'डिज़ाइन / मोटाई / प्रेस', 'Design / Thickness / Press')}</th>
              <th className="px-4 py-3 text-right">{tx(lang, 'इनपुट / आउटपुट / रिजेक्ट', 'In / Out / Rej')}</th>
              <th className="px-4 py-3">{tx(lang, 'कर्मचारी व समय', 'Staff & Time')}</th>
              <th className="px-4 py-3">{tx(lang, 'स्थिति', 'Status')}</th>
              <th className="px-4 py-3">{tx(lang, 'नियंत्रण (Next / Hold / Approve)', 'Floor Controls')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredJobs.map((job) => {
              const stepMeta = PRODUCTION_STEPS_13.find((s) => s.step === job.currentStep);
              return (
                <tr key={job.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-slate-900">{job.jobNo}</div>
                    <div className="font-mono text-[11px] text-amber-700">{job.linkedLoadId || '-'}</div>
                    <div className="font-mono text-[10px] text-slate-400">{job.productionDate}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {lang === 'hi' ? stepMeta?.hi : stepMeta?.en}
                    </div>
                    <div className="text-[11px] text-slate-500">{job.department}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {job.designNo} · {job.thickness} · {job.finish}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {job.pressNo} · Roll {job.rollNo} · {job.paperBatch}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    <span className="font-semibold text-slate-900">{job.inputQty}</span>
                    {' / '}
                    <span className="font-bold text-emerald-700">{job.outputQty}</span>
                    {' / '}
                    <span className="font-bold text-rose-700">{job.rejectedQty}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{job.employeeName}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {job.startTime}{job.endTime ? ` → ${job.endTime}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div
                      className={`font-mono text-[11px] font-bold ${
                        job.status === 'On Hold'
                          ? 'text-rose-700'
                          : job.status === 'Completed' || job.status === 'Approved'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {job.status}
                    </div>
                    <div className="text-[11px] text-slate-500 max-w-[180px] truncate">{job.remarks}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {job.currentStep < 13 && job.status !== 'On Hold' && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = store.advanceProductionJobStep(
                              job.id,
                              job.outputQty || job.inputQty,
                              job.rejectedQty,
                              operatorName
                            );
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          <ArrowRight className="h-3 w-3 text-amber-400" />
                          {tx(lang, 'अगला चरण', 'Next Step')}
                        </button>
                      )}
                      {job.status !== 'On Hold' && job.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = store.updateProductionJobStatus(job.id, 'HOLD', operatorName, 'Held by floor supervisor');
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <PauseCircle className="h-3 w-3" /> Hold
                        </button>
                      )}
                      {job.status === 'On Hold' && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = store.updateProductionJobStatus(job.id, 'RESUME', operatorName, 'Resumed after verification');
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                        >
                          <PlayCircle className="h-3 w-3" /> Resume
                        </button>
                      )}
                      {job.status !== 'Approved' && job.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = store.updateProductionJobStatus(job.id, 'APPROVE', operatorName, 'Department approval signed');
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve
                        </button>
                      )}
                      {job.currentStep < 12 && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = Math.min(13, job.currentStep + 2);
                            const r = store.updateProductionJobStatus(
                              job.id,
                              'TRANSFER',
                              operatorName,
                              `Transferred to Step ${target}`,
                              target
                            );
                            onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          <Repeat className="h-3 w-3" /> Transfer
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* New Production Job Modal */}
      {showNewJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900">
              {tx(lang, 'नया 13-चरणीय उत्पादन जॉब बनाएं', 'Create 13-Step Production Job')}
            </h3>
            <form onSubmit={handleCreateJob} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Design No.</label>
                <select
                  value={designCode}
                  onChange={(e) => setDesignCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {store.state.designs.map((d) => (
                    <option key={d.id} value={d.designCode}>
                      {d.designCode} — {d.designName} ({d.folder})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'प्रारंभिक चरण (1–13)', 'Start Step')}</label>
                <select
                  value={startStep}
                  onChange={(e) => setStartStep(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {PRODUCTION_STEPS_13.map((s) => (
                    <option key={s.step} value={s.step}>{lang === 'hi' ? s.hi : s.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Thickness</label>
                <select value={thickness} onChange={(e) => setThickness(e.target.value as LaminateThickness)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">
                  {store.masterSettings.thicknesses.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Finish</label>
                <select value={finish} onChange={(e) => setFinish(e.target.value as LaminateFinish)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">
                  {store.masterSettings.finishes.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Input Qty (Sheets)</label>
                <input type="number" required min="1" value={inputQty} onChange={(e) => setInputQty(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Press Machine</label>
                <select value={pressNo} onChange={(e) => setPressNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option value="Press-01">Press-01 (14 Daylight)</option>
                  <option value="Press-02">Press-02 (12 Daylight)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Roll No.</label>
                <input value={rollNo} onChange={(e) => setRollNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">AC Paper / Chemical Batch</label>
                <div className="mt-1 flex gap-1.5">
                  <input value={paperBatch} onChange={(e) => setPaperBatch(e.target.value)} className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 font-mono" />
                  <input value={chemicalBatch} onChange={(e) => setChemicalBatch(e.target.value)} className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 font-mono" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Remarks</label>
                <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewJob(false)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">
                  {tx(lang, 'रद्द करें', 'Cancel')}
                </button>
                <button type="submit" className="rounded-lg bg-[#0F172A] px-5 py-2 font-semibold text-white">
                  {tx(lang, 'जॉब शुरू करें', 'Start Job')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
