import React, { useMemo, useState } from 'react';
import { FileText, Plus, Users } from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import { type LaminateThickness, type PartyType } from '../types';
import { tx, type UiLanguage } from '../i18n';

interface PartySalesViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

const PARTY_TYPES: PartyType[] = ['Dealer', 'Wholesaler', 'Customer', 'Supplier'];

export const PartySalesView: React.FC<PartySalesViewProps> = ({ store, onNotify, lang }) => {
  const [tab, setTab] = useState<'parties' | 'inquiries'>('parties');
  const [typeFilter, setTypeFilter] = useState<'ALL' | PartyType>('ALL');

  // Party Form
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState<PartyType>('Dealer');
  const [pCity, setPCity] = useState('');
  const [pState, setPState] = useState('Gujarat');
  const [pPhone, setPPhone] = useState('');
  const [pGstin, setPGstin] = useState('');

  // Order Inquiry Form
  const [qPartyId, setQPartyId] = useState(store.state.parties[0]?.id || '');
  const [qDesign, setQDesign] = useState(store.state.designs[0]?.designCode || '');
  const [qThickness, setQThickness] = useState<LaminateThickness>(
    store.masterSettings.thicknesses[store.masterSettings.thicknesses.length - 1] || '0.92mm'
  );
  const [qQty, setQQty] = useState('150');

  const filteredParties = useMemo(() => {
    if (typeFilter === 'ALL') return store.state.parties;
    return store.state.parties.filter((p) => p.partyType === typeFilter);
  }, [store.state.parties, typeFilter]);

  const customerCount = store.state.parties.filter((p) => p.partyType !== 'Supplier').length;
  const supplierCount = store.state.parties.filter((p) => p.partyType === 'Supplier').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'डीलर, होलसेलर, ग्राहक व सप्लायर डायरेक्टरी', 'Dealer, Wholesaler, Customer & Supplier Directory')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'पार्टी मास्टर व ऑर्डर इन्क्वायरी', 'Party Directory & Order Inquiries')}
          </h1>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            <span className="font-semibold text-slate-600">{tx(lang, 'डीलर / ग्राहक', 'Dealers / Buyers')}: </span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">{customerCount}</span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            <span className="font-semibold text-slate-600">{tx(lang, 'सप्लायर', 'Suppliers')}: </span>
            <span className="font-mono font-bold text-amber-700 tabular-nums">{supplierCount}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'parties' as const, label: tx(lang, '1. पार्टी मास्टर (Dealer / Supplier)', '1. Party Directory'), icon: Users },
          { id: 'inquiries' as const, label: tx(lang, '2. ऑर्डर इन्क्वायरी (मात्रा अनुसार)', '2. Order Inquiries (Qty)'), icon: FileText },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === t.id
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PARTY MASTER */}
      {tab === 'parties' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const r = store.saveParty({
                name: pName,
                partyType: pType,
                city: pCity,
                state: pState,
                phone: pPhone,
                gstin: pGstin,
                billingPreference: 'BILLING',
                creditLimit: 0,
                tallyLedgerName: pName,
                priceTierDiscountPercent: 0,
              });
              onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
              if (r.ok) {
                setPName('');
                setPCity('');
                setPPhone('');
                setPGstin('');
              }
            }}
            className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="font-display text-sm font-bold text-slate-900">
              {tx(lang, 'नई पार्टी जोड़ें', 'Add Dealer / Wholesaler / Customer / Supplier')}
            </h2>
            <div>
              <label className="font-semibold text-slate-700">Party Name</label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Party Type</label>
                <select
                  value={pType}
                  onChange={(e) => setPType(e.target.value as PartyType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                >
                  {PARTY_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">City</label>
                <input
                  required
                  value={pCity}
                  onChange={(e) => setPCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">State</label>
                <input
                  value={pState}
                  onChange={(e) => setPState(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Phone</label>
                <input
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">GSTIN</label>
                <input
                  value={pGstin}
                  onChange={(e) => setPGstin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono uppercase"
                />
              </div>
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white">
              <Plus className="inline h-4 w-4 mr-1 text-amber-400" />
              {tx(lang, 'पार्टी सुरक्षित करें', 'Save Party')}
            </button>
          </form>

          <div className="xl:col-span-8 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', ...PARTY_TYPES] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    typeFilter === t ? 'bg-[#0F172A] text-white' : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Code / Party Name</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">City &amp; State</th>
                    <th className="px-4 py-2.5">Phone</th>
                    <th className="px-4 py-2.5">GSTIN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredParties.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        {tx(lang, 'कोई पार्टी दर्ज नहीं है।', 'No parties recorded yet.')}
                      </td>
                    </tr>
                  ) : (
                    filteredParties.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{p.code}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-amber-700">{p.partyType}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {p.city}, {p.state}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{p.phone}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                          {p.gstin || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORDER INQUIRIES (QUANTITY ONLY) */}
      {tab === 'inquiries' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const chosenDesign = qDesign || store.state.designs[0]?.designCode || 'CUSTOM';
              const d = store.state.designs.find((x) => x.designCode === chosenDesign);
              const r = store.createQuotation({
                partyId: qPartyId || store.state.parties[0]?.id || '',
                bookType: 'BILLING',
                folder: d?.folder || store.state.folders[0]?.name || 'General',
                thickness: qThickness,
                designCode: chosenDesign,
                qtySheets: Number(qQty),
                ratePerSheet: 0,
              });
              onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
            }}
            className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="font-display text-sm font-bold text-slate-900">
              {tx(lang, 'नई ऑर्डर इन्क्वायरी जोड़ें', 'Create Order Inquiry')}
            </h2>
            <div>
              <label className="font-semibold text-slate-700">Customer / Dealer</label>
              <select
                value={qPartyId}
                onChange={(e) => setQPartyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
              >
                {store.state.parties
                  .filter((p) => p.partyType !== 'Supplier')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-700">Design</label>
                <select
                  value={qDesign}
                  onChange={(e) => setQDesign(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                >
                  {store.state.designs.map((d) => (
                    <option key={d.id} value={d.designCode}>
                      {d.designCode}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Thickness</label>
                <select
                  value={qThickness}
                  onChange={(e) => setQThickness(e.target.value as LaminateThickness)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                >
                  {store.masterSettings.thicknesses.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Qty (Sheets)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={qQty}
                  onChange={(e) => setQQty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono font-bold"
                />
              </div>
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white">
              {tx(lang, 'इन्क्वायरी सुरक्षित करें', 'Save Order Inquiry')}
            </button>
          </form>

          <div className="xl:col-span-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Inquiry No. / Valid</th>
                  <th className="px-4 py-2.5">Party</th>
                  <th className="px-4 py-2.5">Design / Spec</th>
                  <th className="px-4 py-2.5 text-right">Qty (Sheets)</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {store.state.quotations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      {tx(lang, 'कोई ऑर्डर इन्क्वायरी दर्ज नहीं है।', 'No order inquiries recorded yet.')}
                    </td>
                  </tr>
                ) : (
                  store.state.quotations.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-3 font-mono">
                        <div className="font-bold text-slate-900">{q.quoteNo}</div>
                        <div className="text-[11px] text-slate-500">Valid: {q.validUntil}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{q.partyName}</td>
                      <td className="px-4 py-3">
                        {q.designCode} · {q.thickness} ({q.folder})
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {q.qtySheets.toLocaleString('en-IN')} Sh
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] font-semibold text-amber-700">
                        {q.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
