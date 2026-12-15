import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Plus, Warehouse } from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import type { GodownCode, GodownMovementLog } from '../types';
import { GODOWN_TYPES_4, tx, type UiLanguage } from '../i18n';

interface InventoryGodownViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

const MOVEMENTS: GodownMovementLog['movementType'][] = [
  'Stock In',
  'Stock Out',
  'Stock Transfer',
  'Stock Adjustment',
  'Damaged',
  'Reserved',
];

export const InventoryGodownView: React.FC<InventoryGodownViewProps> = ({
  store,
  operatorName,
  onNotify,
  lang,
}) => {
  const [selectedGodown, setSelectedGodown] = useState<'ALL' | GodownCode>('ALL');
  const [showModal, setShowModal] = useState(false);

  const [godown, setGodown] = useState<GodownCode>('stock_godown');
  const [targetGodown, setTargetGodown] = useState<GodownCode>('ac_room');
  const [movementType, setMovementType] = useState<GodownMovementLog['movementType']>('Stock Transfer');
  const [category, setCategory] = useState('Finished Laminate');
  const [designNo, setDesignNo] = useState('ST-1042');
  const [thickness, setThickness] = useState('0.92mm');
  const [batchNo, setBatchNo] = useState('PL-2612-39');
  const [location, setLocation] = useState('Bay A-01');
  const [qty, setQty] = useState('50');
  const [unit, setUnit] = useState('Sheets');
  const [remarks, setRemarks] = useState('');

  const filteredStocks = useMemo(() => {
    if (selectedGodown === 'ALL') return store.state.godownStocks;
    return store.state.godownStocks.filter((s) => s.godown === selectedGodown);
  }, [store.state.godownStocks, selectedGodown]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.recordGodownMovement({
      godown,
      targetGodown: movementType === 'Stock Transfer' ? targetGodown : undefined,
      movementType,
      category,
      designNo,
      thickness,
      batchNo,
      location,
      qty: Number(qty),
      unit,
      actor: operatorName,
      remarks,
    });
    onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
    if (res.ok) {
      setRemarks('');
      setShowModal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, '4-गोदाम इन्वेंटरी नियंत्रण', '4-Godown Warehouse Control')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'स्टॉक, रोल, रॉ मटेरियल और AC रूम गोदाम', '4-Godown Inventory & Stock Transfers')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 text-amber-400" />
          {tx(lang, 'स्टॉक इन / आउट / ट्रांसफर दर्ज करें', 'Record Stock Movement')}
        </button>
      </div>

      {/* 4 Godown Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {GODOWN_TYPES_4.map((g) => {
          const items = store.state.godownStocks.filter((s) => s.godown === g.code);
          const avail = items.reduce((s, i) => s + i.availableQty, 0);
          const reserved = items.reduce((s, i) => s + i.reservedQty, 0);
          const damaged = items.reduce((s, i) => s + i.damagedQty, 0);
          const active = selectedGodown === g.code;
          return (
            <button
              key={g.code}
              type="button"
              onClick={() => setSelectedGodown(active ? 'ALL' : g.code)}
              className={`rounded-xl border p-4 text-left transition-all ${
                active
                  ? 'border-slate-900 bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-amber-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold uppercase ${active ? 'text-amber-400' : 'text-slate-500'}`}>
                  {lang === 'hi' ? g.hi : g.en}
                </span>
                <Warehouse className={`h-4 w-4 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
              </div>
              <div className="mt-2 font-display text-2xl font-bold tabular-nums">
                {avail.toLocaleString('en-IN')}
              </div>
              <div className={`mt-1.5 text-[11px] tabular-nums ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                {tx(lang, 'रिज़र्व', 'Reserved')}: {reserved} · {tx(lang, 'क्षतिग्रस्त', 'Damaged')}: {damaged}
              </div>
              <div className={`mt-1 text-[10px] ${active ? 'text-amber-200' : 'text-slate-400'}`}>{g.climate}</div>
            </button>
          );
        })}
      </div>

      {/* Live Godown Stock Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="font-display text-sm font-bold text-slate-900">
            {tx(lang, 'बैच व लोकेशन अनुसार गोदाम स्टॉक', 'Batch & Location Stock Register')}
          </h2>
          {selectedGodown !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedGodown('ALL')}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              {tx(lang, 'सभी 4 गोदाम दिखाएं', 'Show All 4 Godowns')}
            </button>
          )}
        </div>
        <table className="w-full min-w-[880px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">{tx(lang, 'गोदाम व लोकेशन', 'Godown & Location')}</th>
              <th className="px-4 py-2.5">{tx(lang, 'श्रेणी / डिज़ाइन / मोटाई', 'Category / Design / Thickness')}</th>
              <th className="px-4 py-2.5">{tx(lang, 'बैच नंबर', 'Batch No.')}</th>
              <th className="px-4 py-2.5 text-right">{tx(lang, 'उपलब्ध', 'Available')}</th>
              <th className="px-4 py-2.5 text-right">{tx(lang, 'रिज़र्व', 'Reserved')}</th>
              <th className="px-4 py-2.5 text-right">{tx(lang, 'क्षतिग्रस्त', 'Damaged')}</th>
              <th className="px-4 py-2.5">{tx(lang, 'स्थिति', 'Alert')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredStocks.map((s) => {
              const gMeta = GODOWN_TYPES_4.find((x) => x.code === s.godown);
              const isLow = s.availableQty <= s.reorderLevel;
              return (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{lang === 'hi' ? gMeta?.hi : gMeta?.en}</div>
                    <div className="text-[11px] text-slate-500">{s.location}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-800">{s.designNo} · {s.thickness}</div>
                    <div className="text-[11px] text-slate-500">{s.category}</div>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{s.batchNo}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {s.availableQty.toLocaleString('en-IN')} {s.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-blue-700 tabular-nums">{s.reservedQty}</td>
                  <td className="px-4 py-3 text-right font-mono text-rose-700 tabular-nums">{s.damagedQty}</td>
                  <td className="px-4 py-3 text-[11px] font-semibold">
                    {isLow ? (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <AlertTriangle className="h-3.5 w-3.5" /> Low ({s.reorderLevel})
                      </span>
                    ) : (
                      <span className="text-emerald-700">OK</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Stock Movements Audit */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
            <ArrowLeftRight className="h-4 w-4 text-amber-600" />
            {tx(lang, 'हाल के गोदाम मूवमेंट व ट्रांसफर लॉग', 'Recent Stock In / Out / Transfer Movements')}
          </h2>
        </div>
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Date / Time</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">Godown</th>
              <th className="px-4 py-2.5">Batch / Design</th>
              <th className="px-4 py-2.5 text-right">Qty</th>
              <th className="px-4 py-2.5">Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {store.state.godownMovements.slice(0, 12).map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                  {m.date} {m.time}
                </td>
                <td className="px-4 py-2.5 font-semibold text-slate-900">{m.movementType}</td>
                <td className="px-4 py-2.5 text-slate-700">
                  {m.godown}
                  {m.targetGodown ? ` → ${m.targetGodown}` : ''}
                </td>
                <td className="px-4 py-2.5 font-mono text-slate-800">
                  {m.batchNo} · {m.designNo}
                </td>
                <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                  {m.qty} {m.unit}
                </td>
                <td className="px-4 py-2.5 text-slate-600">
                  {m.remarks} <span className="text-slate-400">({m.actor})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Movement Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900">
              {tx(lang, 'गोदाम स्टॉक मूवमेंट दर्ज करें', 'Record Godown Stock Movement')}
            </h3>
            <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'मूवमेंट प्रकार', 'Movement Type')}</label>
                <select
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value as GodownMovementLog['movementType'])}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {MOVEMENTS.map((mv) => (
                    <option key={mv} value={mv}>{mv}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">{tx(lang, 'स्रोत गोदाम', 'Source Godown')}</label>
                <select
                  value={godown}
                  onChange={(e) => setGodown(e.target.value as GodownCode)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {GODOWN_TYPES_4.map((g) => (
                    <option key={g.code} value={g.code}>{lang === 'hi' ? g.hi : g.en}</option>
                  ))}
                </select>
              </div>
              {movementType === 'Stock Transfer' && (
                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-700">{tx(lang, 'लक्ष्य गोदाम (Target)', 'Target Godown')}</label>
                  <select
                    value={targetGodown}
                    onChange={(e) => setTargetGodown(e.target.value as GodownCode)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {GODOWN_TYPES_4.map((g) => (
                      <option key={g.code} value={g.code}>{lang === 'hi' ? g.hi : g.en}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="font-semibold text-slate-700">Batch No.</label>
                <input required value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Design / Item Code</label>
                <input required value={designNo} onChange={(e) => setDesignNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Category</label>
                <input value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Thickness / Spec</label>
                <input value={thickness} onChange={(e) => setThickness(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Qty</label>
                <input type="number" required min="1" value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Unit & Location</label>
                <div className="mt-1 flex gap-1.5">
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-20 rounded-lg border border-slate-300 px-2 py-2" />
                  <input value={location} onChange={(e) => setLocation(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-2 py-2" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Remarks</label>
                <input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">
                  {tx(lang, 'रद्द करें', 'Cancel')}
                </button>
                <button type="submit" className="rounded-lg bg-[#0F172A] px-5 py-2 font-semibold text-white">
                  {tx(lang, 'सेव करें', 'Save Movement')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
