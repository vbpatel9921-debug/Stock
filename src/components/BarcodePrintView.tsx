import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileTerminal,
  FileText,
  Printer,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import {
  downloadBartenderCsv,
  downloadBartenderPrintBat,
  downloadBartenderSetupGuide,
  downloadTsplPrn,
  type BartenderLabelRow,
} from '../lib/bartenderExport';
import { downloadSticker50x25Pdf } from '../lib/stickerPdfExport';
import { formatMfgDate, recordPressStickersPrinted } from '../lib/stockService';
import { getSheetGradeMeta, type PressPlan, type StockItem } from '../types/inventory';
import { BarcodeSvg } from './BarcodeSvg';

interface BarcodePrintViewProps {
  stockItems: StockItem[];
  pressPlans: PressPlan[];
  preselectedItemId?: string | null;
  preselectedPlanId?: string | null;
  onGoToInventory: () => void;
  onGoToPressPlanning: () => void;
  onNotify: (msg: string) => void;
}

type LabelSource = 'press' | 'stock';
type LabelFormat =
  | 'tsc_467x23'
  | 'thermal_50x25'
  | 'thermal_50x25_2up'
  | 'thermal_4x2'
  | 'a4_3col';

interface PrintableRecord {
  id: string;
  source: LabelSource;
  designCode: string;
  designName: string;
  finish: string;
  thickness: string;
  sheetSize: string;
  mfgDate: string;
  loadNo: string;
  pressMachine?: string;
  barcode: string;
  rackLocation: string;
  totalSheets: number;
  gradeTag: string;
  gradeExport: string;
  pressPlan?: PressPlan;
}

function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

export function BarcodePrintView({
  stockItems,
  pressPlans,
  preselectedItemId,
  preselectedPlanId,
  onGoToInventory,
  onGoToPressPlanning,
  onNotify,
}: BarcodePrintViewProps) {
  const [source, setSource] = useState<LabelSource>(() =>
    preselectedPlanId
      ? 'press'
      : preselectedItemId
        ? 'stock'
        : pressPlans.length > 0
          ? 'press'
          : 'stock'
  );

  // Active 1-Sticker Master Record ID (just like BarTender's Template 1!)
  const [activeId, setActiveId] = useState<string>(() => {
    if (preselectedPlanId) return preselectedPlanId;
    if (preselectedItemId) return preselectedItemId;
    if (pressPlans[0]) return pressPlans[0].id;
    if (stockItems[0]) return stockItems[0].id;
    return '';
  });

  // Copies per load (defaulting to full planned sheets for press loads or 50 for stock)
  const [copiesById, setCopiesById] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    if (preselectedPlanId) {
      const found = pressPlans.find((p) => p.id === preselectedPlanId);
      initial[preselectedPlanId] = found ? Math.max(1, found.plannedSheets) : 50;
    } else if (preselectedItemId) {
      const found = stockItems.find((s) => s.id === preselectedItemId);
      initial[preselectedItemId] = found ? Math.max(1, found.totalSheets) : 50;
    } else if (pressPlans[0]) {
      initial[pressPlans[0].id] = Math.max(1, pressPlans[0].plannedSheets);
    } else if (stockItems[0]) {
      initial[stockItems[0].id] = Math.max(1, stockItems[0].totalSheets);
    }
    return initial;
  });

  // Exact BarTender + TSC TTP-244 Pro settings matching user's screenshot (46.7 x 23 mm)
  const [format, setFormat] = useState<LabelFormat>('tsc_467x23');
  const [stickerWidthMm, setStickerWidthMm] = useState(46.7);
  const [stickerHeightMm, setStickerHeightMm] = useState(23);
  const [gapMm, setGapMm] = useState(2);
  const [singleMasterPrintMode, setSingleMasterPrintMode] = useState(true);

  const [showRack, setShowRack] = useState(true);
  const [showSheetQty, setShowSheetQty] = useState(true);
  const [factoryHeader, setFactoryHeader] = useState('SOMYA TOUCH LAMINATE Pvt. Ltd.');
  const [btwTemplatePath, setBtwTemplatePath] = useState('C:\\BarTender\\SHEET STKAR.btw');
  const [printerName, setPrinterName] = useState('TSC TTP-244 Pro');
  const [expandCsvRows, setExpandCsvRows] = useState(false);

  const records: PrintableRecord[] = useMemo(() => {
    if (source === 'press') {
      return pressPlans.map((p) => ({
        id: p.id,
        source: 'press',
        designCode: p.designCode,
        designName: p.designName,
        finish: p.finish,
        thickness: p.thickness,
        sheetSize: p.sheetSize,
        mfgDate: p.mfgDate,
        loadNo: p.loadNo,
        pressMachine: p.pressMachine,
        barcode: p.barcode,
        rackLocation: p.rackLocationA || p.pressMachine,
        totalSheets: p.plannedSheets,
        gradeTag: p.status === 'sorted' ? 'SORTED' : 'PRESS',
        gradeExport: p.status === 'sorted' ? 'A-GRADE' : 'PRESS-UNSORTED',
        pressPlan: p,
      }));
    }
    return stockItems.map((s) => {
      const gradeMeta = getSheetGradeMeta(s.grade);
      return {
        id: s.id,
        source: 'stock',
        designCode: s.designCode,
        designName: s.designName,
        finish: s.finish,
        thickness: s.thickness,
        sheetSize: s.sheetSize,
        mfgDate: s.mfgDate,
        loadNo: s.loadNo,
        barcode: s.barcode,
        rackLocation: s.rackLocation,
        totalSheets: s.totalSheets,
        gradeTag: gradeMeta.shortTag,
        gradeExport: gradeMeta.exportLabel,
      };
    });
  }, [source, pressPlans, stockItems]);

  useEffect(() => {
    if (preselectedPlanId) {
      const found = pressPlans.find((p) => p.id === preselectedPlanId);
      setSource('press');
      setActiveId(preselectedPlanId);
      setCopiesById((prev) => ({
        ...prev,
        [preselectedPlanId]: found ? Math.max(1, found.plannedSheets) : 50,
      }));
    }
  }, [preselectedPlanId, pressPlans]);

  useEffect(() => {
    if (preselectedItemId) {
      const found = stockItems.find((s) => s.id === preselectedItemId);
      setSource('stock');
      setActiveId(preselectedItemId);
      setCopiesById((prev) => ({
        ...prev,
        [preselectedItemId]: found ? Math.max(1, found.totalSheets) : 50,
      }));
    }
  }, [preselectedItemId, stockItems]);

  // Keep activeId valid when switching Press vs Stock tabs
  const activeRecord = useMemo(() => {
    return records.find((r) => r.id === activeId) || records[0] || null;
  }, [records, activeId]);

  const activeCopies = activeRecord
    ? copiesById[activeRecord.id] ?? Math.max(1, activeRecord.totalSheets || 10)
    : 1;

  const setActiveCopies = (count: number) => {
    if (!activeRecord) return;
    const safe = Math.max(1, Math.min(5000, Math.floor(count) || 1));
    setCopiesById((prev) => ({ ...prev, [activeRecord.id]: safe }));
  };

  const applyFormatPreset = (next: LabelFormat) => {
    setFormat(next);
    if (next === 'tsc_467x23') {
      setStickerWidthMm(46.7);
      setStickerHeightMm(23);
      setGapMm(2);
    } else if (next === 'thermal_50x25' || next === 'thermal_50x25_2up') {
      setStickerWidthMm(50);
      setStickerHeightMm(25);
      setGapMm(2);
    } else if (next === 'thermal_4x2') {
      setStickerWidthMm(100);
      setStickerHeightMm(50);
      setGapMm(2);
    }
  };

  const isCompactThermal =
    format === 'tsc_467x23' || format === 'thermal_50x25' || format === 'thermal_50x25_2up';

  const safeW = Math.max(25, Math.min(110, Number(stickerWidthMm) || 46.7));
  const safeH = Math.max(15, Math.min(80, Number(stickerHeightMm) || 23));
  const safeGap = Math.max(1, Math.min(6, Number(gapMm) || 2));

  const dynamicPrintPageCss = useMemo(() => {
    if (format === 'a4_3col') {
      return `@media print { @page { size: A4; margin: 8mm; } }`;
    }
    if (format === 'thermal_50x25_2up') {
      const totalW = Number((safeW * 2 + safeGap).toFixed(1));
      return `@media print { @page { size: ${totalW}mm ${safeH}mm; margin: 0; } }`;
    }
    return `@media print { @page { size: ${safeW}mm ${safeH}mm; margin: 0; } }`;
  }, [format, safeW, safeH, safeGap]);

  const markActivePressPlanPrinted = async () => {
    if (activeRecord?.pressPlan) {
      try {
        await recordPressStickersPrinted(activeRecord.pressPlan, activeCopies);
      } catch {
        // non-blocking
      }
    }
  };

  const buildActiveRow = (): BartenderLabelRow[] => {
    if (!activeRecord) return [];
    return [
      {
        designCode: activeRecord.designCode,
        designName: activeRecord.designName,
        finish: activeRecord.finish,
        thickness: activeRecord.thickness,
        sheetSize: activeRecord.sheetSize,
        mfgDate: formatMfgDate(activeRecord.mfgDate),
        loadNo: activeRecord.loadNo,
        pressMachine: activeRecord.pressMachine,
        barcode: activeRecord.barcode,
        grade: activeRecord.gradeExport,
        rackLocation: activeRecord.rackLocation,
        sheetQty: activeRecord.totalSheets,
        copies: activeCopies,
        factoryHeader: factoryHeader || 'SOMYA TOUCH LAMINATE Pvt. Ltd.',
      },
    ];
  };

  const handleDirectBrowserPrint = () => {
    if (!activeRecord) return;
    void markActivePressPlanPrinted();
    window.print();
  };

  const handleDownloadMasterPdf = () => {
    const rows = buildActiveRow();
    if (rows.length === 0) return;
    const isTwoUp = format === 'thermal_50x25_2up';
    downloadSticker50x25Pdf(rows, {
      twoUp: isTwoUp,
      widthMm: safeW,
      heightMm: safeH,
      gapMm: safeGap,
      singleMasterPage: true,
      showRack,
      showSheetQty,
    });
    void markActivePressPlanPrinted();
    onNotify(
      `Downloaded 1-Sticker Master PDF (${safeW}×${safeH} mm). Open PDF -> Ctrl+P -> Select ${printerName || 'TSC TTP-244 Pro'} -> Set Copies = ${activeCopies} -> Print!`
    );
  };

  const handleDownloadBatchPdf = () => {
    const rows = buildActiveRow();
    if (rows.length === 0) return;
    const isTwoUp = format === 'thermal_50x25_2up';
    const generated = downloadSticker50x25Pdf(rows, {
      twoUp: isTwoUp,
      widthMm: safeW,
      heightMm: safeH,
      gapMm: safeGap,
      singleMasterPage: false,
      showRack,
      showSheetQty,
    });
    void markActivePressPlanPrinted();
    onNotify(
      `Downloaded ${generated}-copy ${safeW}×${safeH} mm PDF (${isTwoUp ? '2-Up' : '1-Up'}). Print at Actual Size (100%).`
    );
  };

  const handleDownloadCsv = () => {
    const rows = buildActiveRow();
    if (rows.length === 0) return;
    downloadBartenderCsv(rows, { expandCopies: expandCsvRows });
    void markActivePressPlanPrinted();
    onNotify(
      expandCsvRows
        ? `Downloaded SomyaTouch_Sticker_Data.csv (${activeCopies} rows) for BarTender.`
        : `Downloaded SomyaTouch_Sticker_Data.csv (1 Master Sticker row, Copies = ${activeCopies}) for SHEET STKAR.btw.`
    );
  };

  const handleDownloadPrintBat = () => {
    downloadBartenderPrintBat({
      btwFormatPath: btwTemplatePath,
      printerName,
      copies: expandCsvRows ? undefined : activeCopies,
    });
    onNotify(
      `Downloaded Print_SHEET_STKAR_BarTender.bat for ${printerName || 'TSC TTP-244 Pro'} (${activeCopies} copies).`
    );
  };

  const handleDownloadTsplPrn = () => {
    const rows = buildActiveRow();
    if (rows.length === 0) return;
    const isTwoUp = format === 'thermal_50x25_2up';
    downloadTsplPrn(rows, {
      twoUp: isTwoUp,
      widthMm: safeW,
      heightMm: safeH,
      gapMm: safeGap,
    });
    void markActivePressPlanPrinted();
    onNotify(
      `Downloaded TSC TTP-244 Pro .PRN (${safeW}×${safeH} mm) — 1 sticker template set to print ${activeCopies} copies.`
    );
  };

  // For browser print output: either 1 clean master sticker (user enters Copies in TSC dialog)
  // or repeated copies (capped at 200 in DOM so browser stays instant)
  const browserPrintItems = useMemo(() => {
    if (!activeRecord) return [];
    const count = singleMasterPrintMode ? 1 : Math.min(200, Math.max(1, activeCopies));
    return Array.from({ length: count }, (_, i) => ({
      key: `${activeRecord.id}-p-${i}`,
      record: activeRecord,
    }));
  }, [activeRecord, singleMasterPrintMode, activeCopies]);

  const browserPrintTwoUpRows = useMemo(() => {
    const rows: { key: string; items: { key: string; record: PrintableRecord }[] }[] = [];
    for (let i = 0; i < browserPrintItems.length; i += 2) {
      rows.push({
        key: `2up-${i}`,
        items: browserPrintItems.slice(i, i + 2),
      });
    }
    return rows;
  }, [browserPrintItems]);

  const renderThermalStickerCard = (
    item: PrintableRecord,
    key: string,
    opts: { zoomPreview?: boolean; breakPageAfter?: boolean } = {}
  ) => (
    <div
      key={key}
      style={{
        width: `${safeW}mm`,
        height: `${safeH}mm`,
        ...(opts.zoomPreview
          ? {
              transform: 'scale(2.15)',
              transformOrigin: 'center center',
            }
          : {}),
      }}
      className={`barcode-label-card box-border overflow-hidden bg-white text-black px-[1.4mm] py-[0.8mm] flex flex-col justify-between ${
        opts.zoomPreview
          ? 'rounded-[2.4mm] shadow-md border border-slate-300'
          : 'border border-dashed border-slate-400 print:border-0 rounded-[1.8mm] print:rounded-none'
      } ${opts.breakPageAfter ? 'print:break-after-page last:print:break-after-auto' : ''}`}
    >
      {/* Top Row: Design Code + Thickness | Load No + Grade */}
      <div className="flex items-baseline justify-between gap-1 border-b border-slate-300 print:border-black/40 pb-[0.35mm]">
        <div className="min-w-0 truncate leading-none">
          <span className="font-mono font-bold text-[7.5pt] tracking-tight">{item.designCode}</span>
          <span className="text-[5.4pt] font-medium ml-1 text-slate-700 print:text-black">
            {item.thickness}
          </span>
        </div>
        <div className="flex items-baseline gap-1 shrink-0 leading-none">
          <span className="font-mono font-bold text-[6pt]">{item.loadNo}</span>
          <span className="font-mono font-bold text-[5.2pt] px-[0.7mm] border border-black rounded-[1px]">
            {item.gradeTag}
          </span>
        </div>
      </div>

      {/* Second Row: Design Name + Mfg Date */}
      <div className="flex items-baseline justify-between gap-1 leading-none pt-[0.25mm]">
        <span className="text-[5.6pt] font-semibold truncate text-slate-900 print:text-black">
          {item.designName}
        </span>
        <span className="font-mono font-bold text-[5.4pt] shrink-0 tabular-nums">
          MFG:{formatShortDate(item.mfgDate)}
        </span>
      </div>

      {/* Center: Compact Scannable Code128 Barcode */}
      <div className="flex-1 flex items-center justify-center overflow-hidden my-[0.15mm]">
        <BarcodeSvg
          value={item.barcode}
          height={safeH <= 23.5 ? 19 : 21}
          width={0.95}
          fontSize={6.5}
          margin={1}
          textMargin={0}
          className="max-h-[10.4mm] w-auto max-w-full"
        />
      </div>

      {/* Bottom Row: Rack / Finish / Qty */}
      <div className="flex items-center justify-between gap-1 text-[5.1pt] leading-none text-slate-700 print:text-black border-t border-slate-200 print:border-black/30 pt-[0.35mm]">
        <span className="truncate">
          {showRack
            ? `${item.rackLocation} · ${item.finish}`
            : `${item.finish} · ${item.sheetSize}`}
        </span>
        {showSheetQty ? (
          <span className="font-mono font-bold shrink-0 tabular-nums">{item.totalSheets}sh</span>
        ) : (
          <span className="truncate max-w-[16mm] font-medium">{factoryHeader.slice(0, 14)}</span>
        )}
      </div>
    </div>
  );

  if (stockItems.length === 0 && pressPlans.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No press plans or stock loads available to print
        </h2>
        <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
          Create a Press Plan or add a Stock Load with Sheet Mfg Date and Load No to print stickers
          on your TSC TTP-244 Pro or BarTender (`SHEET STKAR.btw`).
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onGoToPressPlanning}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Open Press Planning
          </button>
          <button
            type="button"
            onClick={onGoToInventory}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Go to Inventory
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <style>{dynamicPrintPageCss}</style>

      {/* TOP WORKSPACE: 1-STICKER MASTER CANVAS + PRINT COPIES (JUST LIKE BARTENDER!) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1-Sticker Master Printer · BarTender (`SHEET STKAR.btw`) &amp; TSC TTP-244 Pro
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              BarTender jaisa 1 single sticker template ({safeW} × {safeH} mm) — ek load select karo,
              jitni copies chahiye utni daalo aur sidha print nikal lo.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-center">
            <button
              type="button"
              onClick={() => setSource('press')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                source === 'press'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Press Loads ({pressPlans.length})
            </button>
            <button
              type="button"
              onClick={() => setSource('stock')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                source === 'stock'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sorted Stock ({stockItems.length})
            </button>
          </div>
        </div>

        {/* Split BarTender Canvas (Left) + Copies & Print Controls (Right) */}
        <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left: BarTender-Style 1-Sticker Canvas Preview */}
          <div className="lg:col-span-7 bg-slate-100/80 p-6 flex flex-col justify-between min-h-[270px]">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>Template 1 · 1-Sticker Master</span>
              <span>
                {safeW} mm × {safeH} mm · {printerName || 'TSC TTP-244 Pro'}
              </span>
            </div>

            <div className="flex-1 flex items-center justify-center py-10 overflow-hidden">
              {activeRecord ? (
                renderThermalStickerCard(activeRecord, `master-${activeRecord.id}`, {
                  zoomPreview: true,
                })
              ) : (
                <div className="text-xs text-slate-500">Select a load below to preview sticker</div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-200/80 pt-3">
              <span>
                Active:{' '}
                <strong className="text-slate-800 font-mono">
                  {activeRecord ? `${activeRecord.designCode} · ${activeRecord.loadNo}` : '—'}
                </strong>
              </span>
              <span className="font-mono">
                Barcode: {activeRecord ? activeRecord.barcode : '—'}
              </span>
            </div>
          </div>

          {/* Right: Print Quantity ("Jitne Chahiye Utne Print") & 1-Click Actions */}
          <div className="lg:col-span-5 p-6 space-y-5 bg-white">
            {/* Copies Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Copy className="w-3.5 h-3.5 text-blue-700" />
                  Print Copies (Kitne Stickers Nikalne Hai?)
                </label>
                {activeRecord && (
                  <button
                    type="button"
                    onClick={() => setActiveCopies(activeRecord.totalSheets)}
                    className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                  >
                    Match Lot ({activeRecord.totalSheets} sh)
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={activeCopies}
                  onChange={(e) => setActiveCopies(Number(e.target.value))}
                  className="w-28 px-3 py-2 text-lg font-mono font-bold text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 tabular-nums"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[1, 10, 25, 50, 100, 200].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setActiveCopies(qty)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                        activeCopies === qty
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {qty}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Print Mode Toggle for Direct Browser Print */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-[11px] font-semibold text-slate-700">
                Direct Print Mode (TSC TTP-244 Pro)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSingleMasterPrintMode(true)}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border text-center cursor-pointer ${
                    singleMasterPrintMode
                      ? 'bg-white border-blue-700 text-blue-700 shadow-xs'
                      : 'bg-transparent border-slate-200 text-slate-600'
                  }`}
                >
                  1 Sticker (Set Copies in Printer)
                </button>
                <button
                  type="button"
                  onClick={() => setSingleMasterPrintMode(false)}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border text-center cursor-pointer ${
                    !singleMasterPrintMode
                      ? 'bg-white border-blue-700 text-blue-700 shadow-xs'
                      : 'bg-transparent border-slate-200 text-slate-600'
                  }`}
                >
                  Auto-Repeat ({Math.min(200, activeCopies)} Pages)
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                {singleMasterPrintMode
                  ? `Best for TSC TTP-244 Pro: Prints 1 clean ${safeW}×${safeH} mm sticker — type Copies = ${activeCopies} in printer popup.`
                  : `Generates ${Math.min(200, activeCopies)} sticker pages directly so you just click Print (Copies = 1).`}
              </p>
            </div>

            {/* Primary Action Buttons */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={!activeRecord}
                onClick={handleDirectBrowserPrint}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {singleMasterPrintMode
                  ? `Print 1 Master Sticker (${safeW}×${safeH} mm)`
                  : `Print ${Math.min(200, activeCopies)} Stickers Now`}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!activeRecord}
                  onClick={handleDownloadMasterPdf}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  1-Sticker PDF (1 Pg)
                </button>
                <button
                  type="button"
                  disabled={!activeRecord}
                  onClick={handleDownloadBatchPdf}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {activeCopies}-Copy PDF
                </button>
              </div>

              <button
                type="button"
                disabled={!activeRecord}
                onClick={handleDownloadTsplPrn}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
              >
                <FileTerminal className="w-3.5 h-3.5" />
                TSC TTP-244 Pro Direct .PRN (Prints Exact {activeCopies} Copies)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* LABEL SIZE & BARTENDER (.BTW) SETTINGS PANEL */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Sticker Size &amp; BarTender (`SHEET STKAR.btw`) Settings
            </h3>
          </div>
          <button
            type="button"
            onClick={() => downloadBartenderSetupGuide(btwTemplatePath, safeW, safeH)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap self-start sm:self-center cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            TSC &amp; BarTender Setup Guide
          </button>
        </div>

        {/* Size Presets + Exact mm Controls */}
        <div className="grid lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Sticker Size Preset
            </label>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'tsc_467x23', label: '46.7×23 mm (TSC TTP-244)' },
                  { id: 'thermal_50x25', label: '50×25 mm (1-Up)' },
                  { id: 'thermal_50x25_2up', label: '50×25 mm (2-Up)' },
                  { id: 'thermal_4x2', label: '100×50 mm' },
                  { id: 'a4_3col', label: 'A4 Sheet' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyFormatPreset(opt.id)}
                  className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    format === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Width (mm)</label>
            <input
              type="number"
              step="0.1"
              min={25}
              max={110}
              value={stickerWidthMm}
              onChange={(e) => setStickerWidthMm(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 tabular-nums"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Height (mm)</label>
            <input
              type="number"
              step="0.1"
              min={15}
              max={80}
              value={stickerHeightMm}
              onChange={(e) => setStickerHeightMm(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 tabular-nums"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Gap (mm)</label>
            <input
              type="number"
              step="0.5"
              min={1}
              max={6}
              value={gapMm}
              onChange={(e) => setGapMm(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 tabular-nums"
            />
          </div>
        </div>

        {/* BarTender Export Row */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="grid md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Your BarTender `.btw` File Path
              </label>
              <input
                type="text"
                value={btwTemplatePath}
                onChange={(e) => setBtwTemplatePath(e.target.value)}
                placeholder="C:\BarTender\SHEET STKAR.btw"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Thermal Printer Name
              </label>
              <input
                type="text"
                value={printerName}
                onChange={(e) => setPrinterName(e.target.value)}
                placeholder="TSC TTP-244 Pro"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
              />
            </div>
            <div className="md:col-span-5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!activeRecord}
                onClick={handleDownloadCsv}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                BarTender .CSV (1 Sticker Row)
              </button>
              <button
                type="button"
                disabled={!activeRecord}
                onClick={handleDownloadPrintBat}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5" />
                1-Click .BAT ({activeCopies} Copies)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={expandCsvRows}
                onChange={(e) => setExpandCsvRows(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              Repeat rows in CSV (keep OFF for BarTender 1-Sticker mode — set Copies in Ctrl+P or
              link CSV `Copies` field)
            </label>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showRack}
                  onChange={(e) => setShowRack(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                Show Rack
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSheetQty}
                  onChange={(e) => setShowSheetQty(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                Show Lot Qty
              </label>
              <input
                type="text"
                value={factoryHeader}
                maxLength={40}
                onChange={(e) => setFactoryHeader(e.target.value)}
                aria-label="Factory Header"
                className="w-48 px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>
        </div>

        {/* Select Which Load to Put on the 1-Sticker Master */}
        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-700">
              Click Any {source === 'press' ? 'Press Load' : 'Stock Load'} to Load into 1-Sticker
              Template
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">{records.length} loads</span>
          </div>

          {records.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-lg">
              {source === 'press'
                ? 'No Press Planning loads yet. Create a Press Plan first or switch to Sorted Stock.'
                : 'No stock items in Inventory yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 w-12">Active</th>
                    <th className="py-2.5 px-3 font-medium">Design Code &amp; Name</th>
                    <th className="py-2.5 px-3 font-medium">Grade</th>
                    <th className="py-2.5 px-3 font-medium">Sheet Mfg Date</th>
                    <th className="py-2.5 px-3 font-medium">Load No</th>
                    <th className="py-2.5 px-3 font-medium">Barcode</th>
                    <th className="py-2.5 px-3 font-medium text-right">Lot Sheets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {records.map((rec) => {
                    const isSelected = activeRecord?.id === rec.id;
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => {
                          setActiveId(rec.id);
                          setCopiesById((prev) =>
                            prev[rec.id]
                              ? prev
                              : { ...prev, [rec.id]: Math.max(1, rec.totalSheets || 50) }
                          );
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <span
                            className={`w-5 h-5 rounded-full border inline-flex items-center justify-center ${
                              isSelected
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{rec.designCode}</div>
                          <div className="text-slate-500">
                            {rec.designName} · {rec.finish} · {rec.thickness}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">
                          {rec.gradeTag}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-800 tabular-nums">
                          {formatMfgDate(rec.mfgDate)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-900">
                          {rec.loadNo}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{rec.barcode}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {rec.totalSheets}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* PRINT-ONLY ACTUAL-SIZE SHEET OUTPUT (Exact 46.7x23mm or selected format for window.print) */}
      <div className="print-only-area hidden print:block">
        {activeRecord &&
          (isCompactThermal ? (
            format === 'thermal_50x25_2up' ? (
              <div>
                {browserPrintTwoUpRows.map((row) => (
                  <div
                    key={row.key}
                    style={{
                      width: `${Number((safeW * 2 + safeGap).toFixed(1))}mm`,
                      height: `${safeH}mm`,
                      gap: `${safeGap}mm`,
                    }}
                    className="grid grid-cols-2 print:break-after-page last:print:break-after-auto"
                  >
                    {row.items.map(({ key, record }) =>
                      renderThermalStickerCard(record, key, { breakPageAfter: false })
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div>
                {browserPrintItems.map(({ key, record }) =>
                  renderThermalStickerCard(record, key, { breakPageAfter: true })
                )}
              </div>
            )
          ) : (
            <div className={format === 'a4_3col' ? 'grid grid-cols-3 gap-3' : 'block'}>
              {browserPrintItems.map(({ key, record }) => (
                <div
                  key={key}
                  className={`barcode-label-card border border-slate-800 rounded-md p-3 bg-white flex flex-col justify-between ${
                    format === 'thermal_4x2'
                      ? 'w-[100mm] h-[50mm] box-border print:border-0 print:rounded-none print:break-after-page last:print:break-after-auto'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-300 pb-1.5">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold tracking-wide text-slate-600 truncate">
                        {factoryHeader || 'SOMYA TOUCH LAMINATE Pvt. Ltd.'}
                      </div>
                      <div className="text-sm font-bold text-slate-950 truncate leading-tight mt-0.5">
                        {record.designCode} · {record.designName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] font-mono font-bold text-slate-950">
                        {record.thickness} · {record.gradeTag}
                      </div>
                      <div className="text-[10px] text-slate-600">{record.finish}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 py-1.5 border-b border-slate-200 text-[11px]">
                    <div>
                      <div className="text-[9px] font-medium text-slate-500">MFG DATE</div>
                      <div className="font-mono font-bold text-slate-950 tabular-nums">
                        {formatMfgDate(record.mfgDate)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] font-medium text-slate-500">PRESS LOAD NO</div>
                      <div className="font-mono font-bold text-slate-950">{record.loadNo}</div>
                    </div>
                  </div>
                  <div className="py-1.5 flex justify-center">
                    <BarcodeSvg
                      value={record.barcode}
                      height={format === 'thermal_4x2' ? 44 : 38}
                      width={format === 'thermal_4x2' ? 1.6 : 1.35}
                      fontSize={10}
                    />
                  </div>
                  {(showRack || showSheetQty) && (
                    <div className="flex items-center justify-between text-[10px] text-slate-600 border-t border-slate-200 pt-1">
                      <span>
                        {showRack
                          ? `${record.rackLocation} · ${record.sheetSize}`
                          : record.sheetSize}
                      </span>
                      {showSheetQty && (
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          Lot: {record.totalSheets} sh
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
      </div>
    </div>
  );
}
