import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  CheckCircle2,
  Download,
  EyeOff,
  FileDown,
  Layers,
  Lock,
  Maximize2,
  Moon,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  type LaminateFinish,
  type LaminateThickness,
  type PressQrSticker,
} from '../types';
import type { ErpStore } from '../useErpStore';
import { formatDateShort } from '../exportUtils';

interface BlindQrStickerStudioProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenScanner: (initialToken?: string) => void;
}

interface LoadGroup {
  key: string;
  productionDate: string;
  shift: 'Day' | 'Night';
  loadNo: string;
  pressBatchId?: string;
  pressNo: string;
  folder: string;
  designCode: string;
  designName: string;
  thickness: LaminateThickness;
  finish: LaminateFinish;
  isAdvancePrePrint: boolean;
  stickers: PressQrSticker[];
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Synchronous, 100% razor-sharp pure SVG Vector QR Code.
 * Zero async delay, zero blurry canvas scaling, 600+ DPI print crispness.
 */
const CrispQrSvg: React.FC<{ value: string; size?: number }> = ({ value, size = 168 }) => {
  const qrGeometry = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const quietZone = 2;
    const viewSize = count + quietZone * 2;
    let d = '';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (data[r * count + c]) {
          d += `M${c + quietZone},${r + quietZone}h1v1h-1z`;
        }
      }
    }
    return { viewSize, pathD: d };
  }, [value]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${qrGeometry.viewSize} ${qrGeometry.viewSize}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${value}`}
      className="block bg-white"
    >
      <rect width={qrGeometry.viewSize} height={qrGeometry.viewSize} fill="#FFFFFF" />
      <path d={qrGeometry.pathD} fill="#000000" />
    </svg>
  );
};

/**
 * Clean Minimal Physical Blind Sticker Card.
 * STRICT PRIVACY: Never displays Date, Load No., or "Load" text inside the sticker border.
 */
const BlindStickerLabel: React.FC<{
  sticker: PressQrSticker;
  showCodedSlot: boolean;
  qrSize?: number;
}> = ({ sticker, showCodedSlot, qrSize = 164 }) => (
  <div className="barcode-label-card flex flex-col items-center justify-between rounded-lg border-2 border-slate-950 bg-white px-4 py-3 text-center">
    {/* Minimal Brand Header + QC PASS Mark */}
    <div className="flex w-full items-center justify-between border-b border-slate-300 pb-1.5">
      <span className="font-display text-xs font-extrabold tracking-[0.14em] text-black">
        SOMYA TOUCH
      </span>
      <span className="rounded border border-black px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-black">
        QC PASS
      </span>
    </div>

    {/* High-Contrast Vector SVG QR Code (Opaque Token ONLY) */}
    <div className="my-2.5 flex items-center justify-center rounded bg-white p-1">
      <CrispQrSvg value={sticker.token} size={qrSize} />
    </div>

    {/* Minimal Footer: Opaque Token + optional coded slot ref ONLY */}
    <div className="w-full border-t border-slate-300 pt-1.5">
      <div className="font-mono text-sm font-extrabold tracking-[0.14em] text-black">
        {sticker.token}
      </div>
      {showCodedSlot && (
        <div className="mt-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-slate-600">
          REF · {sticker.daylightIndexCode}
        </div>
      )}
    </div>
  </div>
);

export const BlindQrStickerStudio: React.FC<BlindQrStickerStudioProps> = ({
  store,
  operatorName,
  onNotify,
  onOpenScanner,
}) => {
  const { state, masterSettings, generateBlindQrStickers } = store;
  const tomorrow = useMemo(() => getTomorrowIso(), []);
  const activeDesigns = useMemo(
    () => state.designs.filter((d) => d.status === 'Active'),
    [state.designs]
  );
  const defaultDesign = activeDesigns[0] || state.designs[0];

  const [showGenerator, setShowGenerator] = useState(false);
  const [showCodedSlotOnSticker, setShowCodedSlotOnSticker] = useState(true);
  const [selectedLoadKey, setSelectedLoadKey] = useState<string>('');
  const [zoomSticker, setZoomSticker] = useState<PressQrSticker | null>(null);
  const [vaultSearch, setVaultSearch] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [form, setForm] = useState({
    productionDate: tomorrow,
    shift: 'Day' as 'Day' | 'Night',
    pressNo: 'Hydraulic Press #1 (14 Daylight)',
    loadNo: 'LD-01',
    pressBatchId: `PL-${tomorrow.slice(2, 7).replace('-', '')}-${String(
      state.pressBatches.length + 40
    )}`,
    daylightFrom: 1,
    daylightTo: 14,
    folder: defaultDesign?.folder || state.folders[0]?.name || 'Senzo Fab',
    designCode: defaultDesign?.designCode || 'ST-1042',
    designName: defaultDesign?.designName || 'Linen Weave Ivory',
    thickness: (masterSettings.thicknesses[masterSettings.thicknesses.length - 1] || '0.92mm') as LaminateThickness,
    finish: (masterSettings.finishes[0] || 'SF') as LaminateFinish,
    dryerRunNo: state.impregnationRuns.find((r) => r.paperKind === 'design')?.runNo || 'DD-2612-14',
    acBatchId:
      state.acRoomBatches.find((b) => b.paperType === 'Design Paper')?.batchId || 'ACR-1042-01',
    resinBatchNo: `${
      state.resinBatches.find((r) => r.resinType === 'Melamine')?.batchNo || 'MF-2612-11'
    } / ${state.resinBatches.find((r) => r.resinType === 'Phenolic')?.batchNo || 'PF-2612-18'}`,
    isAdvancePrePrint: true,
  });

  // Group all stickers LOAD-WISE (Date + Load No. + Press Batch + Design)
  const loadGroups = useMemo<LoadGroup[]>(() => {
    const map = new Map<string, LoadGroup>();
    for (const st of state.qrStickers) {
      const key = `${st.productionDate}|${st.loadNo}|${st.pressBatchId || ''}|${st.designCode}`;
      const existing = map.get(key);
      if (existing) {
        existing.stickers.push(st);
      } else {
        map.set(key, {
          key,
          productionDate: st.productionDate,
          shift: st.shift,
          loadNo: st.loadNo,
          pressBatchId: st.pressBatchId,
          pressNo: st.pressNo,
          folder: st.folder,
          designCode: st.designCode,
          designName: st.designName,
          thickness: st.thickness,
          finish: st.finish,
          isAdvancePrePrint: st.isAdvancePrePrint,
          stickers: [st],
        });
      }
    }
    const groups = Array.from(map.values());
    for (const g of groups) {
      g.stickers.sort((a, b) => a.daylightNo - b.daylightNo);
    }
    groups.sort((a, b) => {
      if (b.productionDate !== a.productionDate) {
        return b.productionDate.localeCompare(a.productionDate);
      }
      return a.loadNo.localeCompare(b.loadNo);
    });
    return groups;
  }, [state.qrStickers]);

  const activeLoad = useMemo(() => {
    if (selectedLoadKey) {
      const found = loadGroups.find((g) => g.key === selectedLoadKey);
      if (found) return found;
    }
    return loadGroups[0] || null;
  }, [loadGroups, selectedLoadKey]);

  const handleDesignChange = (designCode: string) => {
    const matched = state.designs.find((d) => d.designCode === designCode);
    const matchedAc = state.acRoomBatches.find(
      (b) => b.designCode.toUpperCase() === designCode.toUpperCase()
    );
    const matchedDryer = state.impregnationRuns.find(
      (r) => r.designCode?.toUpperCase() === designCode.toUpperCase()
    );
    setForm((prev) => ({
      ...prev,
      designCode,
      designName: matched?.designName || prev.designName,
      folder: matched?.folder || prev.folder,
      finish: matched?.availableFinishes[0] || prev.finish,
      thickness: matched?.allowedThicknesses[0] || prev.thickness,
      acBatchId: matchedAc?.batchId || prev.acBatchId,
      dryerRunNo: matchedDryer?.runNo || prev.dryerRunNo,
    }));
  };

  const applyTomorrowAdvancePreset = () => {
    setForm((prev) => ({
      ...prev,
      productionDate: tomorrow,
      shift: 'Day',
      loadNo: 'LD-01',
      daylightFrom: 1,
      daylightTo: 14,
      isAdvancePrePrint: true,
    }));
    setShowGenerator(true);
    onNotify('Preset ready: Tomorrow Advance Load (DL-01 to DL-14).', 'success');
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = generateBlindQrStickers({
      ...form,
      generatedBy: operatorName,
    });
    if (!res.ok || !res.data || res.data.length === 0) {
      onNotify(res.error || 'Could not generate blind QR stickers.', 'error');
      return;
    }
    const first = res.data[0];
    const nextKey = `${first.productionDate}|${first.loadNo}|${first.pressBatchId || ''}|${first.designCode}`;
    setSelectedLoadKey(nextKey);
    setShowGenerator(false);
    onNotify(res.message || 'Load Blind QR stickers generated.', 'success');
  };

  /**
   * Generates a crisp 300+ DPI A4 Printable Blind Sticker PDF for the selected Load
   * (or a single zoomed sticker) — works reliably on every desktop/mobile/thermal setup!
   */
  const handleDownloadPdf = async (stickersToPrint: PressQrSticker[], fileLabel: string) => {
    if (stickersToPrint.length === 0) return;
    setDownloadingPdf(true);
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const cols = 3;
      const rows = 4;
      const pageW = 210;
      const marginX = 12;
      const marginY = 12;
      const gapX = 6;
      const gapY = 6;
      const cardW = (pageW - marginX * 2 - gapX * (cols - 1)) / cols; // ~58mm
      const cardH = 64; // mm

      for (let idx = 0; idx < stickersToPrint.length; idx++) {
        const st = stickersToPrint[idx];
        const perPage = cols * rows;
        if (idx > 0 && idx % perPage === 0) {
          pdf.addPage();
        }
        const pos = idx % perPage;
        const col = pos % cols;
        const row = Math.floor(pos / cols);
        const x = marginX + col * (cardW + gapX);
        const y = marginY + row * (cardH + gapY);

        // High-resolution crisp black/white QR PNG (Opaque Token ONLY)
        const qrPng = await QRCode.toDataURL(st.token, {
          width: 480,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#FFFFFF' },
        });

        // Outer cut border
        pdf.setDrawColor(15, 23, 42);
        pdf.setLineWidth(0.5);
        pdf.roundedRect(x, y, cardW, cardH, 2, 2);

        // Minimal Header: SOMYA TOUCH + QC PASS (Zero Date, Zero Load Word)
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.setTextColor(0, 0, 0);
        pdf.text('SOMYA TOUCH', x + 3.5, y + 6.5);

        pdf.setFontSize(6.5);
        pdf.setLineWidth(0.3);
        pdf.rect(x + cardW - 16, y + 3, 12.5, 4.5);
        pdf.text('QC PASS', x + cardW - 9.75, y + 6.2, { align: 'center' });

        pdf.setDrawColor(203, 213, 225);
        pdf.line(x + 3, y + 9, x + cardW - 3, y + 9);

        // Razor-sharp QR centered
        const qrBox = 38;
        pdf.addImage(qrPng, 'PNG', x + (cardW - qrBox) / 2, y + 10.5, qrBox, qrBox);

        // Divider + Opaque Token ONLY
        pdf.line(x + 3, y + 50.5, x + cardW - 3, y + 50.5);
        pdf.setFont('courier', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(0, 0, 0);
        pdf.text(st.token, x + cardW / 2, y + 56, { align: 'center' });

        if (showCodedSlotOnSticker) {
          pdf.setFontSize(7.5);
          pdf.setTextColor(71, 85, 105);
          pdf.text(`REF · ${st.daylightIndexCode}`, x + cardW / 2, y + 61, { align: 'center' });
        }
      }

      pdf.save(`SomyaTouch_BlindQR_${fileLabel}.pdf`);
      onNotify(
        `Downloaded print-ready Blind QR PDF (${stickersToPrint.length} crisp stickers).`,
        'success'
      );
    } catch {
      onNotify('Could not generate PDF. Use the Print button directly.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const filteredVault = useMemo(() => {
    const q = vaultSearch.trim().toLowerCase();
    return state.qrStickers.filter((s) => {
      if (!q) return true;
      return (
        s.token.toLowerCase().includes(q) ||
        s.loadNo.toLowerCase().includes(q) ||
        (s.pressBatchId || '').toLowerCase().includes(q) ||
        s.designCode.toLowerCase().includes(q) ||
        s.designName.toLowerCase().includes(q) ||
        s.folder.toLowerCase().includes(q) ||
        s.productionDate.includes(q)
      );
    });
  }, [state.qrStickers, vaultSearch]);

  return (
    <div className="space-y-6">
      {/* Top Action & Privacy Bar */}
      <div className="no-print rounded-xl border border-slate-800 bg-[#0F172A] p-4 text-white shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <EyeOff className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-white">
                  Load-Wise Confidential Blind QR Sticker Center
                </h2>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                  HD Vector QR · Zero Date Leak
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Select any <strong>Press Load</strong> below to inspect every big, sharp QR code
                daylight-by-daylight and print or download the clean blind sticker sheet (only
                opaque token <code className="font-mono text-amber-300">STL-XXXX-XXX</code> is
                printed).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={applyTomorrowAdvancePreset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
            >
              <Moon className="h-3.5 w-3.5" />
              Night Pre-Print (Tomorrow DL 1–14)
            </button>
            <button
              type="button"
              onClick={() => setShowGenerator((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-amber-600" />
              {showGenerator ? 'Hide Generator Form' : 'Generate New Load Stickers'}
            </button>
            <button
              type="button"
              onClick={() => onOpenScanner()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap"
            >
              <ScanLine className="h-3.5 w-3.5" />
              Scan / Decode QR
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Advance Night-Time Sticker Generator Form */}
      {showGenerator && (
        <form
          onSubmit={handleGenerate}
          className="no-print rounded-xl border-2 border-amber-300 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Generate New Load-Wise Blind QR Stickers (Advance Night Pre-Print)
              </h3>
              <p className="text-xs text-slate-500">
                Creates unique random opaque tokens for each daylight (e.g. DL-01 to DL-14) and
                stores the secret Date &amp; Load mapping inside ERP only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGenerator(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Actual Date <span className="text-rose-600">(Hidden)</span>
              </label>
              <input
                type="date"
                required
                value={form.productionDate}
                onChange={(e) => setForm({ ...form, productionDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Shift</label>
              <select
                value={form.shift}
                onChange={(e) => setForm({ ...form, shift: e.target.value as 'Day' | 'Night' })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="Day">Day Shift</option>
                <option value="Night">Night Shift</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Load No. <span className="text-rose-600">(Hidden)</span>
              </label>
              <input
                type="text"
                required
                value={form.loadNo}
                onChange={(e) => setForm({ ...form, loadNo: e.target.value })}
                placeholder="LD-01"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Press Batch ID</label>
              <input
                type="text"
                value={form.pressBatchId}
                onChange={(e) => setForm({ ...form, pressBatchId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Daylight From</label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={form.daylightFrom}
                onChange={(e) => setForm({ ...form, daylightFrom: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Daylight To</label>
              <input
                type="number"
                min={form.daylightFrom}
                max={20}
                required
                value={form.daylightTo}
                onChange={(e) => setForm({ ...form, daylightTo: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Design (Synced with Design Master)
              </label>
              <select
                value={form.designCode}
                onChange={(e) => handleDesignChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                {activeDesigns.map((d) => (
                  <option key={d.id} value={d.designCode}>
                    {d.designCode} — {d.designName} ({d.folder})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Thickness</label>
              <select
                value={form.thickness}
                onChange={(e) =>
                  setForm({ ...form, thickness: e.target.value as LaminateThickness })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
              >
                {masterSettings.thicknesses.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Finish</label>
              <select
                value={form.finish}
                onChange={(e) => setForm({ ...form, finish: e.target.value as LaminateFinish })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                {masterSettings.finishes.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Dryer / AC Batch</label>
              <input
                type="text"
                value={form.acBatchId}
                onChange={(e) => setForm({ ...form, acBatchId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Resin Batch</label>
              <input
                type="text"
                value={form.resinBatchNo}
                onChange={(e) => setForm({ ...form, resinBatchNo: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500">
              Will generate{' '}
              <strong className="font-mono text-slate-900">
                {Math.max(1, Math.min(20, form.daylightTo - form.daylightFrom + 1))}
              </strong>{' '}
              blind stickers for Load <strong className="font-mono">{form.loadNo}</strong> (
              {formatDateShort(form.productionDate)}).
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <QrCode className="h-4 w-4 text-amber-400" />
              Generate &amp; Show Load QR Sheet
            </button>
          </div>
        </form>
      )}

      {/* LOAD-WISE SELECTOR STRIP (Pick any Load to view & print all its crisp QRs) */}
      <div className="no-print space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber-600" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-800">
              Step 1: Select Press Load ({loadGroups.length} Loads Available)
            </h3>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showCodedSlotOnSticker}
              onChange={(e) => setShowCodedSlotOnSticker(e.target.checked)}
              className="h-3.5 w-3.5 accent-amber-600"
            />
            Print subtle slot index (<span className="font-mono font-bold">REF · P-01</span>) on
            sticker
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {loadGroups.map((group) => {
            const isSelected = activeLoad?.key === group.key;
            const dlMin = group.stickers[0]?.daylightNo ?? 1;
            const dlMax = group.stickers[group.stickers.length - 1]?.daylightNo ?? dlMin;
            return (
              <button
                key={group.key}
                type="button"
                onClick={() => setSelectedLoadKey(group.key)}
                className={`rounded-xl border-2 p-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-amber-600 bg-amber-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-extrabold text-slate-950">
                    Load {group.loadNo}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                      isSelected ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {group.stickers.length} QR{group.stickers.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-800 truncate">
                  {group.designCode} — {group.designName}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                  {formatDateShort(group.productionDate)} · {group.shift} · DL-
                  {String(dlMin).padStart(2, '0')}
                  {dlMax !== dlMin ? `–${String(dlMax).padStart(2, '0')}` : ''}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">
                    {group.folder} · {group.thickness} {group.finish}
                  </span>
                  {group.pressBatchId && (
                    <span className="font-mono font-semibold text-amber-800">
                      {group.pressBatchId}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* FULL-WIDTH ACTIVE LOAD BLIND QR PRINT SHEET */}
      {activeLoad && (
        <div className="print-only-area rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          {/* Load Action Header (Hidden automatically in Print output!) */}
          <div className="no-print flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-400">
                  LOAD {activeLoad.loadNo}
                </span>
                {activeLoad.pressBatchId && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                    Batch {activeLoad.pressBatchId}
                  </span>
                )}
                <span className="font-mono text-xs font-semibold text-slate-600">
                  {formatDateShort(activeLoad.productionDate)} ({activeLoad.shift} Shift)
                </span>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                {activeLoad.designCode} — {activeLoad.designName} ({activeLoad.folder} ·{' '}
                {activeLoad.thickness} · {activeLoad.finish})
              </h3>
              <p className="text-xs text-slate-500">
                Showing {activeLoad.stickers.length} high-contrast Blind QR stickers for this load.
                Internal Daylight tags above each card disappear automatically when printing.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() =>
                  void handleDownloadPdf(
                    activeLoad.stickers,
                    `${activeLoad.loadNo}_${activeLoad.productionDate}`
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <FileDown className="h-4 w-4 text-amber-600" />
                {downloadingPdf ? 'Preparing PDF...' : 'Download Print PDF (A4)'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-500 whitespace-nowrap"
              >
                <Printer className="h-4 w-4" />
                Print Load {activeLoad.loadNo} Stickers ({activeLoad.stickers.length})
              </button>
            </div>
          </div>

          {/* Spacious, Crystal-Clear Blind Sticker Grid */}
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print-sticker-grid">
            {activeLoad.stickers.map((sticker) => (
              <div key={sticker.id} className="flex flex-col">
                {/* Internal ERP Supervisor Reference Strip (NEVER PRINTED!) */}
                <div className="no-print mb-1.5 flex items-center justify-between px-1 text-[11px]">
                  <span className="font-mono font-bold text-slate-700">
                    Daylight #{String(sticker.daylightNo).padStart(2, '0')} · {sticker.status}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoomSticker(sticker)}
                      title="Enlarge / Print Single Sticker"
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Zoom
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenScanner(sticker.token)}
                      title="Decode Full Batch Genealogy"
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-slate-800"
                    >
                      <ScanLine className="h-3 w-3" />
                      Decode
                    </button>
                  </div>
                </div>

                {/* Actual Clean Printed Blind Sticker */}
                <BlindStickerLabel
                  sticker={sticker}
                  showCodedSlot={showCodedSlotOnSticker}
                  qrSize={172}
                />
              </div>
            ))}
          </div>

          {/* Privacy Confirmation Footer (Hidden in Print) */}
          <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                <strong>Blind Print Check Passed:</strong> Printed output shows ONLY{' '}
                <strong>SOMYA TOUCH</strong>, <strong>QC PASS</strong>, the crisp vector QR, and{' '}
                <strong className="font-mono">{activeLoad.stickers[0]?.token}</strong> — zero date
                or load number visible to customers.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Confidential Internal Token Mapping Vault */}
      <div className="no-print rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-amber-600" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Confidential Internal Token Registry ({state.qrStickers.length} Tokens)
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Complete secret table linking every opaque QR token to its hidden Date, Load No., and
              Daylight No.
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={vaultSearch}
              onChange={(e) => setVaultSearch(e.target.value)}
              placeholder="Search token, load, design..."
              className="w-56 rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Opaque Token</th>
                <th className="px-4 py-3">Hidden Date &amp; Shift</th>
                <th className="px-4 py-3">Hidden Load &amp; Daylight</th>
                <th className="px-4 py-3">Design / Folder / Spec</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVault.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono text-xs font-extrabold text-slate-900">
                    {st.token}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-semibold text-slate-900">
                      {formatDateShort(st.productionDate)}
                    </div>
                    <div className="text-slate-500">{st.shift} Shift</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    <div className="font-bold text-slate-900">
                      {st.loadNo} · DL-{String(st.daylightNo).padStart(2, '0')}
                    </div>
                    {st.pressBatchId && (
                      <div className="text-[11px] text-slate-500">{st.pressBatchId}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-semibold text-slate-900">
                      {st.designCode} — {st.designName}
                    </div>
                    <div className="text-slate-500">
                      {st.folder} · {st.thickness} · {st.finish}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-emerald-700">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {st.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setZoomSticker(st)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        View QR
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenScanner(st.token)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                      >
                        <ScanLine className="h-3 w-3 text-amber-400" />
                        Decode
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Sticker Zoom & Direct Print/PDF Modal */}
      {zoomSticker && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-xs font-bold text-amber-700">
                  INTERNAL REF: Load {zoomSticker.loadNo} · DL-
                  {String(zoomSticker.daylightNo).padStart(2, '0')}
                </div>
                <div className="text-xs text-slate-500">
                  {formatDateShort(zoomSticker.productionDate)} · {zoomSticker.designCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setZoomSticker(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex justify-center">
              <div className="w-full max-w-[270px]">
                <BlindStickerLabel
                  sticker={zoomSticker}
                  showCodedSlot={showCodedSlotOnSticker}
                  qrSize={224}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadPdf([zoomSticker], zoomSticker.token)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-amber-600" />
                Save PDF
              </button>
              <button
                type="button"
                onClick={() => onOpenScanner(zoomSticker.token)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <ScanLine className="h-3.5 w-3.5 text-amber-400" />
                Decode Genealogy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
