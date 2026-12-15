import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  CheckSquare,
  Download,
  History,
  Layers,
  Lock,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import {
  type LaminateFinish,
  type LaminateThickness,
  type PressQrSticker,
  type ProductionBundleQr,
} from '../types';
import { tx, type UiLanguage } from '../i18n';

interface ThermalQrTraceabilityViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenCameraScanner: (initialCode?: string) => void;
  lang: UiLanguage;
}

const VectorQrSvg: React.FC<{ value: string; size?: number }> = ({ value, size = 76 }) => {
  const { modulesCount, pathD } = useMemo(() => {
    const qr = QRCode.create(value || 'SOMYA-TOUCH', { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const parts: string[] = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (data[r * count + c]) {
          parts.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }
    return { modulesCount: count, pathD: parts.join('') };
  }, [value]);

  const quiet = 2;
  const vb = modulesCount + quiet * 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${vb} ${vb}`}
      shapeRendering="crispEdges"
      className="block bg-white"
      aria-label={`QR ${value}`}
    >
      <rect x="0" y="0" width={vb} height={vb} fill="#ffffff" />
      <g transform={`translate(${quiet},${quiet})`}>
        <path d={pathD} fill="#000000" />
      </g>
    </svg>
  );
};

export const ThermalQrTraceabilityView: React.FC<ThermalQrTraceabilityViewProps> = ({
  store,
  operatorName,
  onNotify,
  onOpenCameraScanner,
  lang,
}) => {
  const [activeTab, setActiveTab] = useState<'load_qr' | 'bundle_qr' | 'history_logs'>('load_qr');
  const [blindMode, setBlindMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [printerDpi, setPrinterDpi] = useState<'203' | '300'>('203');
  const [inspectedLoadId, setInspectedLoadId] = useState<string>(
    store.state.qrStickers[0]?.loadQrId || store.state.qrStickers[0]?.token || ''
  );
  const [correctionNote, setCorrectionNote] = useState('');

  // Generate Load QR Form
  const firstDesign = store.state.designs[0];
  const [productionDate, setProductionDate] = useState(new Date().toISOString().slice(0, 10));
  const [pressNo, setPressNo] = useState('Press-01');
  const [loadNo, setLoadNo] = useState('LD-01');
  const [designCode, setDesignCode] = useState(firstDesign?.designCode || 'ST-1042');
  const [thickness, setThickness] = useState<LaminateThickness>(
    store.masterSettings.thicknesses[store.masterSettings.thicknesses.length - 1] || '0.92mm'
  );
  const [finish, setFinish] = useState<LaminateFinish>(store.masterSettings.finishes[0] || 'SF');
  const [rollNo, setRollNo] = useState('DRL-1042-09');
  const [acBatchId, setAcBatchId] = useState('ACR-1042-01');
  const [resinBatchNo, setResinBatchNo] = useState('MF-2612-11 / PF-2612-18');
  const [inputQty, setInputQty] = useState('140');
  const [outputQty, setOutputQty] = useState('138');
  const [rejectedQty, setRejectedQty] = useState('2');
  const [copies, setCopies] = useState('2');

  // Bundle Creation Form
  const [bundleParentLoad, setBundleParentLoad] = useState(
    store.state.qrStickers[0]?.loadQrId || store.state.qrStickers[0]?.token || ''
  );
  const [bundleQty, setBundleQty] = useState('50');
  const [bundleOrderNo, setBundleOrderNo] = useState(store.state.orders[0]?.orderNo || '');

  const filteredStickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return store.state.qrStickers;
    return store.state.qrStickers.filter(
      (s) =>
        (s.loadQrId || '').toLowerCase().includes(q) ||
        s.token.toLowerCase().includes(q) ||
        s.designCode.toLowerCase().includes(q) ||
        s.pressNo.toLowerCase().includes(q) ||
        s.productionDate.includes(q)
    );
  }, [store.state.qrStickers, searchQuery]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Exact 50mm x 25mm Thermal PDF Generator
  const downloadThermal50x25Pdf = async (stickers: PressQrSticker[], fileTag: string) => {
    if (stickers.length === 0) {
      onNotify(tx(lang, 'प्रिंट करने के लिए कम से कम 1 QR चुनें।', 'Select at least one QR sticker to export.'), 'error');
      return;
    }
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [50, 25] });

    for (let i = 0; i < stickers.length; i++) {
      if (i > 0) pdf.addPage([50, 25], 'landscape');
      const st = stickers[i];
      const qrId = st.loadQrId || st.token;
      const normalizedUrl = st.secureUrl
        ? st.secureUrl.replace(/^https?:\/\/erp\.somyatouch\.in/i, 'https://erp.somyatouchlaminate.com')
        : `https://erp.somyatouchlaminate.com/trace/${qrId}`;
      const qrPayload = blindMode ? st.token : normalizedUrl;
      const dataUrl = await QRCode.toDataURL(qrPayload, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: printerDpi === '300' ? 420 : 300,
        color: { dark: '#000000', light: '#FFFFFF' },
      });

      // Outer subtle thermal frame
      pdf.setDrawColor(15, 23, 42);
      pdf.setLineWidth(0.25);
      pdf.rect(0.8, 0.8, 48.4, 23.4);

      // Left: Crisp QR Code (21mm x 21mm)
      pdf.addImage(dataUrl, 'PNG', 1.8, 2.0, 21, 21);

      // Right: Structured Factory Details
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.2);
      pdf.text('SOMYA TOUCH', 24.2, 4.8);

      pdf.setDrawColor(217, 119, 6);
      pdf.setLineWidth(0.35);
      pdf.line(24.2, 5.8, 48.2, 5.8);

      pdf.setFont('courier', 'bold');
      pdf.setFontSize(5.4);
      if (blindMode) {
        pdf.text(`ID: ${st.token}`, 24.2, 9.2);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(5.2);
        pdf.text(`Design: ${st.designCode}`, 24.2, 12.6);
        pdf.text(`Thick: ${st.thickness} ${st.finish}`, 24.2, 15.6);
        pdf.text(`Slot: ${st.daylightIndexCode}`, 24.2, 18.6);
        pdf.setFontSize(4.6);
        pdf.text('INTERNAL QC VERIFIED', 24.2, 22.0);
      } else {
        pdf.text(qrId, 24.2, 8.8);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(5.1);
        pdf.text(`Date: ${st.productionDate}`, 24.2, 12.0);
        pdf.text(`Press: ${st.pressNo}`, 24.2, 14.9);
        pdf.setFont('helvetica', 'bold');
        pdf.text(`Design: ${st.designCode}`, 24.2, 17.8);
        pdf.setFont('helvetica', 'normal');
        pdf.text(`Thick: ${st.thickness} · ${st.finish}`, 24.2, 20.8);
        pdf.setFontSize(4.4);
        pdf.text(`Morbi · Gujarat`, 24.2, 23.1);
      }
    }

    store.incrementQrPrintCount(stickers.map((s) => s.id));
    pdf.save(`SomyaTouch_50x25mm_${fileTag}_${new Date().toISOString().slice(0, 10)}.pdf`);
    onNotify(
      tx(
        lang,
        `${stickers.length} थर्मल लेबल (50mm × 25mm) PDF डाउनलोड हो गया।`,
        `Exported ${stickers.length} exact 50mm × 25mm thermal QR labels.`
      ),
      'success'
    );
  };

  const downloadBundle50x25Pdf = async (bundle: ProductionBundleQr) => {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [50, 25] });
    const qrPayload = `https://erp.somyatouchlaminate.com/bundle/${bundle.bundleNo}`;
    const dataUrl = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 320,
    });
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(0.25);
    pdf.rect(0.8, 0.8, 48.4, 23.4);
    pdf.addImage(dataUrl, 'PNG', 1.8, 2.0, 21, 21);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.8);
    pdf.text('SOMYA TOUCH BUNDLE', 24.0, 4.8);
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(4.8);
    pdf.text(bundle.bundleNo, 24.0, 8.4);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(5.0);
    pdf.text(`Load: ${bundle.parentLoadId}`, 24.0, 11.4);
    pdf.text(`Design: ${bundle.designCode} (${bundle.thickness})`, 24.0, 14.4);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`Qty: ${bundle.bundleQty} Sheets`, 24.0, 17.5);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Pack: ${bundle.packingDate}`, 24.0, 20.5);
    pdf.text(`Status: ${bundle.dispatchStatus}`, 24.0, 23.0);
    pdf.save(`Bundle_50x25mm_${bundle.bundleNo}.pdf`);
    onNotify(`Downloaded 50×25mm Bundle QR for ${bundle.bundleNo}.`, 'success');
  };

  const handleGenerateLoadQr = (e: React.FormEvent) => {
    e.preventDefault();
    const d = store.state.designs.find((x) => x.designCode === designCode);
    const res = store.generateLoadQr50x25({
      productionDate,
      pressNo,
      loadNo,
      folder: d?.folder || 'Senzo Fab',
      designCode,
      designName: d?.designName || designCode,
      category: d?.category || 'Fabric',
      thickness,
      finish,
      rollNo,
      acBatchId,
      resinBatchNo,
      operatorName,
      supervisorName: operatorName,
      inputQty: Number(inputQty),
      outputQty: Number(outputQty),
      rejectedQty: Number(rejectedQty),
      copies: Number(copies),
      generatedBy: operatorName,
    });
    onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
    if (res.ok && res.data?.[0]) {
      setInspectedLoadId(res.data[0].loadQrId || res.data[0].token);
    }
  };

  const handleCreateBundle = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.createProductionBundle({
      parentLoadId: bundleParentLoad,
      bundleQty: Number(bundleQty),
      packedBy: operatorName,
      linkedOrderNo: bundleOrderNo,
    });
    onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
  };

  const inspectedRecord = useMemo(() => {
    const q = inspectedLoadId.trim().toUpperCase();
    if (!q) return null;
    const sticker = store.state.qrStickers.find(
      (s) =>
        (s.loadQrId && s.loadQrId.toUpperCase() === q) ||
        s.token.toUpperCase() === q
    );
    const loadKey = sticker?.loadQrId || sticker?.token || q;
    const childBundles = store.state.bundles.filter((b) => b.parentLoadId.toUpperCase() === loadKey.toUpperCase());
    const events = store.state.productionEvents.filter((ev) => ev.loadId.toUpperCase() === loadKey.toUpperCase());
    const scans = store.state.qrScanLogs.filter((l) => l.qrId.toUpperCase().includes(loadKey.toUpperCase()));
    const qc = sticker?.pressBatchId
      ? store.state.qcSortings.find((x) => x.pressBatchId === sticker.pressBatchId)
      : undefined;
    return { sticker, loadKey, childBundles, events, scans, qc };
  }, [inspectedLoadId, store.state]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, '50mm × 25mm थर्मल QR व बंडल ट्रेसेबिलिटी सिस्टम', '50mm × 25mm Thermal Load & Bundle QR System')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {tx(lang, 'लोड QR, बंडल QR और अपरिवर्तनीय उत्पादन इतिहास', 'QR Code Traceability, Bundle Packing & Immutable Logs')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenCameraScanner()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
          >
            <ScanLine className="h-4 w-4" />
            {tx(lang, 'कैमरा QR स्कैनर खोलें', 'Open Camera QR Scanner')}
          </button>
          <button
            type="button"
            onClick={() => {
              const chosen =
                selectedIds.length > 0
                  ? store.state.qrStickers.filter((s) => selectedIds.includes(s.id))
                  : filteredStickers.slice(0, 6);
              void downloadThermal50x25Pdf(chosen, selectedIds.length > 0 ? 'Selected' : 'Bulk');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4 text-amber-400" />
            {tx(lang, '50×25mm थर्मल PDF प्रिंट', 'Export 50×25mm Thermal PDF')}
            {selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
          </button>
        </div>
      </div>

      {/* Sub-Tabs & Printer Settings Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'load_qr' as const, label: tx(lang, '1. लोड QR (50×25mm) व प्रिंट', '1. Load QR (50×25mm) & Print'), icon: QrCode },
            { id: 'bundle_qr' as const, label: tx(lang, '2. बंडल QR व आंशिक डिस्पैच', '2. Bundle QR & Reconciliation'), icon: Layers },
            { id: 'history_logs' as const, label: tx(lang, '3. उत्पादन इतिहास व स्कैन लॉग', '3. Immutable History & Scan Logs'), icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                  activeTab === tab.id
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={blindMode}
              onChange={(e) => setBlindMode(e.target.checked)}
              className="rounded border-slate-300"
            />
            <Lock className="h-3.5 w-3.5 text-amber-600" />
            {tx(lang, 'गोपनीय (Blind) मोड', 'Confidential Blind QR')}
          </label>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
            <Settings2 className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-slate-500">Thermal:</span>
            <select
              value={printerDpi}
              onChange={(e) => setPrinterDpi(e.target.value as '203' | '300')}
              className="font-mono font-semibold text-slate-900 focus:outline-none"
            >
              <option value="203">50×25mm · 203 DPI</option>
              <option value="300">50×25mm · 300 DPI</option>
            </select>
          </div>
        </div>
      </div>

      {/* TAB 1: LOAD QR GENERATOR & 50x25mm PREVIEW */}
      {activeTab === 'load_qr' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Generator Form */}
          <form
            onSubmit={handleGenerateLoadQr}
            className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
          >
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="font-display text-sm font-bold text-slate-900">
                {tx(lang, 'नया लोड QR स्टिकर बनाएं (50×25mm)', 'Generate Load QR Batch (50×25mm)')}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Format: <span className="font-mono font-semibold">ST-P01-YYMMDD-001</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-semibold text-slate-700">Production Date</label>
                <input type="date" value={productionDate} onChange={(e) => setProductionDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Press No.</label>
                <select value={pressNo} onChange={(e) => setPressNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
                  <option value="Press-01">Press-01</option>
                  <option value="Press-02">Press-02</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Design Master</label>
                <select value={designCode} onChange={(e) => setDesignCode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
                  {store.state.designs.map((d) => (
                    <option key={d.id} value={d.designCode}>
                      {d.designCode} — {d.designName} ({d.folder})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Thickness</label>
                <select value={thickness} onChange={(e) => setThickness(e.target.value as LaminateThickness)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
                  {store.masterSettings.thicknesses.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Finish</label>
                <select value={finish} onChange={(e) => setFinish(e.target.value as LaminateFinish)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
                  {store.masterSettings.finishes.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Roll No.</label>
                <input value={rollNo} onChange={(e) => setRollNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">AC Batch</label>
                <input value={acBatchId} onChange={(e) => setAcBatchId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Chemical / Resin Batch</label>
                <input value={resinBatchNo} onChange={(e) => setResinBatchNo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Load No. / Copies</label>
                <div className="mt-1 flex gap-1.5">
                  <input value={loadNo} onChange={(e) => setLoadNo(e.target.value)} className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 font-mono" />
                  <input type="number" min="1" max="20" value={copies} onChange={(e) => setCopies(e.target.value)} className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 font-mono" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">In / Out / Rej</label>
                <div className="mt-1 flex gap-1">
                  <input type="number" value={inputQty} onChange={(e) => setInputQty(e.target.value)} className="w-1/3 rounded-lg border border-slate-300 px-1.5 py-1.5 font-mono" />
                  <input type="number" value={outputQty} onChange={(e) => setOutputQty(e.target.value)} className="w-1/3 rounded-lg border border-slate-300 px-1.5 py-1.5 font-mono" />
                  <input type="number" value={rejectedQty} onChange={(e) => setRejectedQty(e.target.value)} className="w-1/3 rounded-lg border border-slate-300 px-1.5 py-1.5 font-mono" />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="inline h-4 w-4 mr-1 text-amber-400" />
              {tx(lang, 'लोड QR जनरेट करें', 'Generate 50×25mm Load QR')}
            </button>
          </form>

          {/* Right: 50x25mm Thermal Label Cards Grid */}
          <div className="xl:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tx(lang, 'लोड ID, टोकन, डिज़ाइन या प्रेस खोजें...', 'Search Load ID, token, design, press...')}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === filteredStickers.length ? [] : filteredStickers.map((s) => s.id)
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                {selectedIds.length === filteredStickers.length ? 'Clear' : 'Select All'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredStickers.map((st) => {
                const qrId = st.loadQrId || st.token;
                const normalizedUrl = st.secureUrl
                  ? st.secureUrl.replace(/^https?:\/\/erp\.somyatouch\.in/i, 'https://erp.somyatouchlaminate.com')
                  : `https://erp.somyatouchlaminate.com/trace/${qrId}`;
                const qrValue = blindMode ? st.token : normalizedUrl;
                const isSelected = selectedIds.includes(st.id);
                return (
                  <div
                    key={st.id}
                    className={`rounded-xl border p-3.5 bg-white transition-all ${
                      isSelected ? 'border-amber-500 ring-2 ring-amber-200' : 'border-slate-200'
                    }`}
                  >
                    {/* True 2:1 (50mm x 25mm) Thermal Label Preview */}
                    <div className="mx-auto flex items-center gap-3 rounded-lg border-2 border-slate-900 bg-white p-2.5 aspect-[2/1] max-w-[340px]">
                      <div className="shrink-0">
                        <VectorQrSvg value={qrValue} size={96} />
                      </div>
                      <div className="min-w-0 flex-1 border-l border-slate-200 pl-2.5 text-[11px] leading-tight">
                        <div className="font-display text-xs font-extrabold tracking-tight text-slate-900">
                          SOMYA TOUCH
                        </div>
                        <div className="mt-0.5 h-0.5 w-16 bg-amber-600" />
                        {blindMode ? (
                          <div className="mt-1.5 space-y-0.5 font-mono">
                            <div className="font-bold text-slate-900 truncate">{st.token}</div>
                            <div className="text-slate-700">Design: {st.designCode}</div>
                            <div className="text-slate-700">Thick: {st.thickness} · {st.finish}</div>
                            <div className="text-[10px] text-slate-500">Slot: {st.daylightIndexCode}</div>
                          </div>
                        ) : (
                          <div className="mt-1.5 space-y-0.5">
                            <div className="font-mono text-[10px] font-bold text-slate-900 truncate">{qrId}</div>
                            <div className="text-slate-700">Date: <span className="font-mono">{st.productionDate}</span></div>
                            <div className="text-slate-700">Press: <span className="font-semibold">{st.pressNo}</span></div>
                            <div className="font-bold text-slate-900 truncate">Design: {st.designCode}</div>
                            <div className="text-slate-700">Thick: <span className="font-mono font-semibold">{st.thickness}</span></div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(st.id)}
                          className="rounded border-slate-300"
                        />
                        <span>Prints: {st.printCount || 1}</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedLoadId(qrId);
                            store.logQrScanEvent(qrId, 'MANUAL_SEARCH', operatorName, `Inspected Load QR ${qrId}`);
                            setActiveTab('history_logs');
                          }}
                          className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {tx(lang, 'इतिहास देखें', 'History')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void downloadThermal50x25Pdf([st], qrId)}
                          className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-2.5 py-1 font-semibold text-white hover:bg-slate-800"
                        >
                          <Printer className="h-3 w-3 text-amber-400" />
                          {tx(lang, '50×25 PDF', 'Print 50×25')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BUNDLE QR & LOAD RECONCILIATION */}
      {activeTab === 'bundle_qr' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={handleCreateBundle}
            className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="font-display text-sm font-bold text-slate-900">
              {tx(lang, 'लोड से नया बंडल QR बनाएं (मात्रा मिलान सहित)', 'Split Press Load into Bundle QR')}
            </h2>
            <p className="text-[11px] text-slate-500">
              {tx(
                lang,
                'बंडल की कुल शीट मूल प्रेस लोड के आउटपुट से अधिक नहीं हो सकती (सख्त मिलान)।',
                'Strict Load-vs-Bundle reconciliation prevents packing more sheets than parent load output.'
              )}
            </p>
            <div>
              <label className="font-semibold text-slate-700">Parent Load QR ID</label>
              <select
                value={bundleParentLoad}
                onChange={(e) => setBundleParentLoad(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
              >
                {store.state.qrStickers.map((s) => {
                  const id = s.loadQrId || s.token;
                  return (
                    <option key={s.id} value={id}>
                      {id} · {s.designCode} ({s.outputQty || 140} sh)
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Bundle Qty (Sheets)</label>
              <input
                type="number"
                required
                min="1"
                value={bundleQty}
                onChange={(e) => setBundleQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Link Wholesale Order (Optional)</label>
              <select
                value={bundleOrderNo}
                onChange={(e) => setBundleOrderNo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
              >
                <option value="">— No Order Linked —</option>
                {store.state.orders.map((o) => (
                  <option key={o.id} value={o.orderNo}>
                    {o.orderNo} — {o.partyName}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#0F172A] py-2.5 font-semibold text-white hover:bg-slate-800"
            >
              {tx(lang, 'बंडल QR बनाएं', 'Create Reconciled Bundle QR')}
            </button>
          </form>

          <div className="xl:col-span-8 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Bundle QR No. / Parent Load</th>
                  <th className="px-4 py-3">Design / Thickness</th>
                  <th className="px-4 py-3 text-right">Packed / Dispatched</th>
                  <th className="px-4 py-3">Status / Order</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {store.state.bundles.map((b) => {
                  const rem = b.bundleQty - b.dispatchedQty;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900">{b.bundleNo}</div>
                        <div className="font-mono text-[11px] text-amber-700">Parent: {b.parentLoadId}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{b.designCode} · {b.thickness}</div>
                        <div className="text-[11px] text-slate-500">{b.packingDate} · {b.packedBy}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className="font-bold text-slate-900">{b.bundleQty}</span>
                        {' / '}
                        <span className="font-semibold text-emerald-700">{b.dispatchedQty}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-[11px] font-bold text-slate-800">{b.dispatchStatus}</div>
                        <div className="text-[11px] text-slate-500">{b.linkedOrderNo || 'Unassigned'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void downloadBundle50x25Pdf(b)}
                            className="rounded bg-[#0F172A] px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            50×25 PDF
                          </button>
                          {rem > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const part = Math.min(rem, Math.max(10, Math.ceil(rem / 2)));
                                const r = store.dispatchBundlePartial(
                                  b.id,
                                  part,
                                  b.linkedOrderNo || store.state.orders[0]?.orderNo || 'ST-ORD',
                                  `GP-${Date.now().toString().slice(-4)}`,
                                  operatorName
                                );
                                onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                              }}
                              className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800"
                            >
                              Dispatch ({rem} left)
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
        </div>
      )}

      {/* TAB 3: IMMUTABLE PRODUCTION HISTORY, AUTHORIZED CORRECTIONS & QR SCAN LOGS */}
      {activeTab === 'history_logs' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  {tx(lang, 'मैनुअल लोड नंबर / QR खोजें (संपूर्ण उत्पादन इतिहास)', 'Manual Load No. / QR Traceability Lookup')}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {tx(
                    lang,
                    'ऐतिहासिक उत्पादन रिकॉर्ड कभी ओवरराइट नहीं होते — सुधार केवल अधिकृत टिप्पणी के रूप में जुड़ते हैं।',
                    'Historical production records are strictly immutable — authorized corrections append cleanly.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={inspectedLoadId}
                  onChange={(e) => {
                    setInspectedLoadId(e.target.value);
                    store.logQrScanEvent(e.target.value, 'MANUAL_SEARCH', operatorName, 'Manual history lookup');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                >
                  {store.state.qrStickers.map((s) => {
                    const id = s.loadQrId || s.token;
                    return <option key={s.id} value={id}>{id} ({s.designCode})</option>;
                  })}
                </select>
              </div>
            </div>

            {inspectedRecord?.sticker && (
              <div className="mt-4 space-y-5">
                {/* 18-Point Production Genealogy Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 text-xs">
                  {[
                    ['Load QR ID', inspectedRecord.loadKey],
                    ['Date / Time', `${inspectedRecord.sticker.productionDate} ${inspectedRecord.sticker.productionTime || ''}`],
                    ['Press No.', inspectedRecord.sticker.pressNo],
                    ['Design / Cat', `${inspectedRecord.sticker.designCode} · ${inspectedRecord.sticker.category || '-'}`],
                    ['Thickness / Fin', `${inspectedRecord.sticker.thickness} · ${inspectedRecord.sticker.finish}`],
                    ['Roll / AC Batch', `${inspectedRecord.sticker.rollNo || '-'} / ${inspectedRecord.sticker.acBatchId || '-'}`],
                    ['Chemical Batch', inspectedRecord.sticker.resinBatchNo || '-'],
                    ['Operator / Sup', `${inspectedRecord.sticker.operatorName || '-'} / ${inspectedRecord.sticker.supervisorName || '-'}`],
                    ['Input Qty', `${inspectedRecord.sticker.inputQty || 140} Sh`],
                    ['Output Qty', `${inspectedRecord.sticker.outputQty || 138} Sh`],
                    ['Rejected Qty', `${inspectedRecord.sticker.rejectedQty || 0} Sh`],
                    ['QC / Bundles', `${inspectedRecord.qc ? `A-Grade ${inspectedRecord.qc.grades['A Grade']}` : inspectedRecord.sticker.status} · ${inspectedRecord.childBundles.length} Bnd`],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[10px] font-semibold uppercase text-slate-500">{k}</div>
                      <div className="mt-0.5 font-mono font-bold text-slate-900 break-words">{v}</div>
                    </div>
                  ))}
                </div>

                {/* Append Authorized Correction (Non-Destructive) */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                  <input
                    value={correctionNote}
                    onChange={(e) => setCorrectionNote(e.target.value)}
                    placeholder={tx(lang, 'अधिकृत सुधार टिप्पणी जोड़ें (पुराना डेटा सुरक्षित रहेगा)...', 'Append authorized correction remark (preserves original history)...')}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const r = store.addAuthorizedCorrection(inspectedRecord.loadKey, operatorName, correctionNote);
                      onNotify(r.message || r.error || '', r.ok ? 'success' : 'error');
                      if (r.ok) setCorrectionNote('');
                    }}
                    className="rounded-lg bg-[#0F172A] px-3 py-1.5 font-semibold text-white whitespace-nowrap"
                  >
                    {tx(lang, 'सुधार लॉग जोड़ें', 'Append Correction')}
                  </button>
                </div>

                {/* Immutable Events & Scan Logs */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <h3 className="text-xs font-bold text-slate-900 mb-2">
                      {tx(lang, 'अपरिवर्तनीय उत्पादन घटनाक्रम (Immutable Events)', 'Immutable Production Events')}
                    </h3>
                    <div className="divide-y divide-slate-100 text-xs max-h-56 overflow-y-auto">
                      {inspectedRecord.events.map((ev) => (
                        <div key={ev.id} className="py-2">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="font-bold text-amber-700">{ev.eventType}</span>
                            <span className="text-slate-400">{ev.timestamp}</span>
                          </div>
                          <p className="mt-0.5 text-slate-700">{ev.details}</p>
                          <div className="text-[10px] text-slate-400">{ev.department} · {ev.actorName}</div>
                        </div>
                      ))}
                      {inspectedRecord.events.length === 0 && (
                        <p className="py-3 text-slate-500">No events logged yet for this Load ID.</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <h3 className="text-xs font-bold text-slate-900 mb-2">
                      {tx(lang, 'QR स्कैन लॉग्स (QR Scan Logs)', 'QR Scan Audit Logs')}
                    </h3>
                    <div className="divide-y divide-slate-100 text-xs max-h-56 overflow-y-auto">
                      {store.state.qrScanLogs.slice(0, 10).map((sl) => (
                        <div key={sl.id} className="py-2">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="font-bold text-slate-900">{sl.qrId}</span>
                            <span className="text-slate-400">{sl.scannedAt}</span>
                          </div>
                          <p className="mt-0.5 text-slate-700">{sl.details}</p>
                          <div className="text-[10px] text-slate-400">{sl.scanSource} · {sl.scannerName}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
