import React, { useState } from 'react';
import { CheckCircle2, Code2, Download, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import type { TallyLedgerMapping, TallySyncQueueItem, TallyVoucherType } from '../types';
import { formatInr } from '../exportUtils';
import { tx, type UiLanguage } from '../i18n';
import { getAuthIdToken } from '../../firebase';

interface TallyIntegrationViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

const VOUCHER_TYPES: TallyVoucherType[] = [
  'Sales',
  'Purchase',
  'Receipt',
  'Payment',
  'Credit Note',
  'Debit Note',
];

export const TallyIntegrationView: React.FC<TallyIntegrationViewProps> = ({
  store,
  operatorName,
  onNotify,
  lang,
}) => {
  const [tab, setTab] = useState<'queue' | 'mappings' | 'connector'>('queue');
  const [previewXml, setPreviewXml] = useState<string>('');
  const [activeQueueItem, setActiveQueueItem] = useState<TallySyncQueueItem | null>(null);
  const [responseXmlInput, setResponseXmlInput] = useState(
    '<RESPONSE><CREATED>1</CREATED><ALTERED>0</ALTERED><ERRORS>0</ERRORS></RESPONSE>'
  );

  // Queue Voucher Form
  const [vType, setVType] = useState<TallyVoucherType>('Sales');
  const [vNo, setVNo] = useState(`INV-ST-${Date.now().toString().slice(-4)}`);
  const [vParty, setVParty] = useState('Shreeji Ply & Laminate Hub');
  const [vCounter, setVCounter] = useState('Sales - Decorative Laminates 18%');
  const [vAmount, setVAmount] = useState('155366');
  const [vGst, setVGst] = useState('23166');
  const [vNarration, setVNarration] = useState('Decorative laminate wholesale invoice');

  // Mapping Form
  const [mType, setMType] = useState<TallyLedgerMapping['erpEntityType']>('PARTY');
  const [mErpName, setMErpName] = useState('');
  const [mTallyName, setMTallyName] = useState('');
  const [mGst, setMGst] = useState('18');

  const handleBuildXml = async (item: TallySyncQueueItem) => {
    try {
      const idToken = await getAuthIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch('/api/tally/build-xml', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          idempotencyKey: item.idempotencyKey,
          voucherType: item.voucherType,
          voucherNo: item.voucherNo,
          dateYyyymmdd: item.date.replace(/-/g, ''),
          partyLedgerName: item.partyLedgerName,
          counterLedgerName: item.counterLedgerName,
          amount: item.amount,
          gstAmount: item.gstAmount,
          narration: item.narration,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to build Tally XML');
      setActiveQueueItem(item);
      setPreviewXml(data.xml);
      onNotify(`Generated TallyPrime XML for ${item.voucherNo}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'XML generation failed', 'error');
    }
  };

  const handleVerifyTallyResponse = async () => {
    if (!activeQueueItem) return;
    if (!activeQueueItem.approvedBy) {
      onNotify(
        tx(lang, 'टैली सिंक से पहले अधिकृत फाइनेंशियल स्वीकृति आवश्यक है।', 'Authorized financial approval is required before verifying Tally sync.'),
        'error'
      );
      return;
    }
    try {
      const idToken = await getAuthIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch('/api/tally/verify-response', {
        method: 'POST',
        headers,
        body: JSON.stringify({ responseXml: responseXmlInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');
      const r = store.recordTallyVerificationResult(
        activeQueueItem.id,
        Boolean(data.verified),
        responseXmlInput,
        data.summary
      );
      onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tally verification error', 'error');
    }
  };

  const downloadXmlFile = () => {
    if (!previewXml || !activeQueueItem) return;
    const blob = new Blob([previewXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TallyPrime_${activeQueueItem.voucherType}_${activeQueueItem.voucherNo}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'टैली प्राइम सुरक्षित XML कनेक्टर व अकाउंटिंग सिंक', 'TallyPrime Secure Local Connector & XML Sync')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'टैली प्राइम इंटीग्रेशन (लेजर मैपिंग, वाउचर व वेरिफिकेशन)', 'TallyPrime Integration Console')}
          </h1>
        </div>
        <div className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
          <ShieldCheck className="inline h-3.5 w-3.5 text-emerald-600 mr-1" />
          Localhost Bridge Only (127.0.0.1:9000) · Verified XML Gate
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'queue' as const, label: tx(lang, '1. वाउचर सिंक क्यू व वेरिफिकेशन', '1. Voucher Sync Queue & Verification') },
          { id: 'mappings' as const, label: tx(lang, '2. लेजर व GST मैपिंग', '2. Ledger & GST Mapping') },
          { id: 'connector' as const, label: tx(lang, '3. विंडोज लोकल कनेक्टर सेटअप', '3. Windows Local Connector Setup') },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === t.id ? 'bg-[#0F172A] text-white' : 'border border-slate-200 bg-white text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'queue' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Queue Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const r = store.queueTallyVoucher({
                  voucherType: vType,
                  voucherNo: vNo,
                  date: new Date().toISOString().slice(0, 10),
                  partyLedgerName: vParty,
                  counterLedgerName: vCounter,
                  amount: Number(vAmount),
                  gstAmount: Number(vGst),
                  narration: vNarration,
                });
                onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                if (r.ok) setVNo(`VCH-ST-${Date.now().toString().slice(-4)}`);
              }}
              className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
            >
              <h2 className="font-display text-sm font-bold text-slate-900">
                {tx(lang, 'नया टैली वाउचर क्यू में जोड़ें', 'Queue Voucher for TallyPrime')}
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Voucher Type</label>
                  <select value={vType} onChange={(e) => setVType(e.target.value as TallyVoucherType)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2">
                    {VOUCHER_TYPES.map((vt) => <option key={vt} value={vt}>{vt}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Voucher No.</label>
                  <input required value={vNo} onChange={(e) => setVNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Party Ledger (Tally Exact Name)</label>
                <input required value={vParty} onChange={(e) => setVParty(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Sales / Purchase / Cash Ledger</label>
                <input required value={vCounter} onChange={(e) => setVCounter(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Total Amount (₹)</label>
                  <input type="number" required min="1" value={vAmount} onChange={(e) => setVAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">GST Amount (₹)</label>
                  <input type="number" min="0" value={vGst} onChange={(e) => setVGst(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Narration</label>
                <input value={vNarration} onChange={(e) => setVNarration(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white">
                {tx(lang, 'क्यू में जोड़ें (डुप्लीकेट सुरक्षा सहित)', 'Queue with Duplicate Protection')}
              </button>
            </form>

            {/* Sync Queue Table */}
            <div className="xl:col-span-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Voucher / Type</th>
                    <th className="px-4 py-3">Tally Ledgers</th>
                    <th className="px-4 py-3 text-right">Amount / GST</th>
                    <th className="px-4 py-3">Status & Approval</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {store.state.tallySyncQueue.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono">
                        <div className="font-bold text-slate-900">{item.voucherNo}</div>
                        <div className="text-[11px] text-amber-700">{item.voucherType} · {item.date}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{item.partyLedgerName}</div>
                        <div className="text-[11px] text-slate-500">{item.counterLedgerName}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">{formatInr(item.amount)}</div>
                        <div className="text-[11px] text-slate-500">GST {formatInr(item.gstAmount)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div
                          className={`font-mono text-[11px] font-bold ${
                            item.status === 'Synced Verified'
                              ? 'text-emerald-700'
                              : item.status === 'Failed'
                              ? 'text-rose-700'
                              : item.status === 'Approved Ready'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.status}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.approvedBy ? `Approved: ${item.approvedBy}` : 'Needs Approval'}
                          {item.tallyVoucherNo ? ` · ${item.tallyVoucherNo}` : ''}
                        </div>
                        {item.lastError && <div className="text-[10px] text-rose-600">{item.lastError}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {item.status === 'Pending Approval' && (
                            <button
                              type="button"
                              onClick={() => {
                                const r = store.approveTallyVoucher(item.id, operatorName);
                                onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                              }}
                              className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleBuildXml(item)}
                            className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            <Code2 className="h-3 w-3 text-amber-400" />
                            {item.status === 'Failed' ? 'Retry XML' : 'Build XML'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* XML Preview & Strict TallyPrime Response Verification Panel */}
          {previewXml && activeQueueItem && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-slate-900">
                    Generated TallyPrime XML ({activeQueueItem.voucherNo})
                  </h3>
                  <button
                    type="button"
                    onClick={downloadXmlFile}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    <Download className="h-3 w-3" /> Download XML
                  </button>
                </div>
                <pre className="max-h-60 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
                  {previewXml}
                </pre>
              </div>
              <div className="space-y-3 text-xs">
                <h3 className="font-bold text-slate-900">
                  {tx(lang, 'टैली प्राइम XML रिस्पॉन्स सत्यापन (Verified Gate)', 'Verify Actual TallyPrime XML Response')}
                </h3>
                <p className="text-[11px] text-slate-600">
                  {tx(
                    lang,
                    'लोकल विंडोज कनेक्टर से प्राप्त टैली XML रिस्पॉन्स पेस्ट करें। <CREATED>1</CREATED> और <ERRORS>0</ERRORS> मिलने पर ही सिंक "Synced Verified" होगा।',
                    'Paste the raw XML response returned by local TallyPrime (127.0.0.1:9000). Sync is marked verified ONLY when CREATED>=1 or ALTERED>=1 with ERRORS=0.'
                  )}
                </p>
                <textarea
                  rows={5}
                  value={responseXmlInput}
                  onChange={(e) => setResponseXmlInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => void handleVerifyTallyResponse()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-600"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {tx(lang, 'टैली XML सत्यापित करें व सिंक लॉग सेव करें', 'Verify Tally Response & Commit Log')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'mappings' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const r = store.saveTallyMapping({
                erpEntityType: mType,
                erpEntityName: mErpName,
                tallyLedgerName: mTallyName,
                gstRatePercent: Number(mGst) || undefined,
                active: true,
              });
              onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
              if (r.ok) {
                setMErpName('');
                setMTallyName('');
              }
            }}
            className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="font-display text-sm font-bold text-slate-900">Add Tally Ledger / GST Mapping</h2>
            <div>
              <label className="font-semibold text-slate-700">Mapping Type</label>
              <select value={mType} onChange={(e) => setMType(e.target.value as TallyLedgerMapping['erpEntityType'])} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2">
                <option value="PARTY">PARTY (Customer/Dealer)</option>
                <option value="SUPPLIER">SUPPLIER</option>
                <option value="SALES_LEDGER">SALES_LEDGER</option>
                <option value="PURCHASE_LEDGER">PURCHASE_LEDGER</option>
                <option value="GST_CGST">GST_CGST</option>
                <option value="GST_SGST">GST_SGST</option>
                <option value="GST_IGST">GST_IGST</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">ERP Entity Name</label>
              <input required value={mErpName} onChange={(e) => setMErpName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Exact TallyPrime Ledger Name</label>
              <input required value={mTallyName} onChange={(e) => setMTallyName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2" />
            </div>
            <div>
              <label className="font-semibold text-slate-700">GST Rate % (Optional)</label>
              <input type="number" value={mGst} onChange={(e) => setMGst(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white">
              Save Ledger Mapping
            </button>
          </form>

          <div className="xl:col-span-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">ERP Name</th>
                  <th className="px-4 py-2.5">TallyPrime Ledger Name</th>
                  <th className="px-4 py-2.5 text-right">GST %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {store.state.tallyMappings.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-amber-700">{m.erpEntityType}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{m.erpEntityName}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{m.tallyLedgerName}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{m.gstRatePercent ? `${m.gstRatePercent}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'connector' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-xs leading-relaxed">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <RefreshCw className="h-4 w-4 text-amber-600" />
            Windows TallyPrime Local Connector Architecture
          </h2>
          <p className="text-slate-600">
            For strict accounting security, TallyPrime&apos;s HTTP XML port (<code className="font-mono">127.0.0.1:9000</code>) is NEVER exposed to the public internet. Run the included local bridge script (<code className="font-mono">tally-connector/somya-tally-bridge.ts</code>) on the Morbi billing Windows PC alongside TallyPrime.
          </p>
          <pre className="rounded-lg bg-slate-950 p-4 font-mono text-[11px] text-amber-300 overflow-x-auto">{`1. Open TallyPrime -> F1 (Help) -> Settings -> Connectivity -> Client/Server Configuration:
   - TallyPrime acts as: Both (or Server)
   - Enable ODBC / HTTP XML Server on Port: 9000 (Localhost Only)

2. On the same Windows PC, set environment variables and launch the connector:
   set TALLY_LOCAL_URL=http://127.0.0.1:9000
   npx tsx tally-connector/somya-tally-bridge.ts

3. Only vouchers with "Approved Ready" financial approval are transmitted,
   and ERP marks "Synced Verified" strictly after verifying <CREATED>1</CREATED> & <ERRORS>0</ERRORS>.`}</pre>
        </div>
      )}
    </div>
  );
};
