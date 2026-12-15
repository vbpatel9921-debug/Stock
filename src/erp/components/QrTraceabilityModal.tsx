import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  FlaskConical,
  Layers,
  Lock,
  ScanLine,
  Search,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import type { ErpState } from '../types';
import { formatDateShort } from '../exportUtils';

interface QrTraceabilityModalProps {
  isOpen: boolean;
  initialToken?: string;
  state: ErpState;
  currentUserName: string;
  onClose: () => void;
}

export const QrTraceabilityModal: React.FC<QrTraceabilityModalProps> = ({
  isOpen,
  initialToken,
  state,
  currentUserName,
  onClose,
}) => {
  const [queryToken, setQueryToken] = useState(initialToken || '');
  const [activeToken, setActiveToken] = useState(initialToken || '');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerRegionId = 'somya-internal-qr-reader';

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (isOpen) {
      const next = (initialToken || '').trim().toUpperCase();
      setQueryToken(next);
      setActiveToken(next);
      setCameraError(null);
    } else {
      void stopCamera();
    }
    return () => {
      void stopCamera();
    };
  }, [isOpen, initialToken]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      setCameraActive(true);
      await new Promise((r) => setTimeout(r, 80));
      const qr = new Html5Qrcode(scannerRegionId);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const clean = decodedText.trim().toUpperCase();
          setQueryToken(clean);
          setActiveToken(clean);
          void stopCamera();
        },
        () => {
          // ignore frame read misses
        }
      );
    } catch {
      setCameraActive(false);
      setCameraError(
        'Camera access unavailable in this browser/preview. Enter or scan with a USB QR gun below, or click any sample token.'
      );
    }
  };

  const decoded = useMemo(() => {
    const rawInput = activeToken.trim();
    if (!rawInput) return null;

    // Extract code from full live QR URLs (e.g. https://erp.somyatouchlaminate.com/trace/ST-P01-261215-001 or /bundle/BND-...)
    let normalized = rawInput.toUpperCase();
    const urlMatch = rawInput.match(/\/(?:trace|bundle)\/([^/?#]+)/i);
    if (urlMatch && urlMatch[1]) {
      normalized = decodeURIComponent(urlMatch[1]).trim().toUpperCase();
    }

    let sticker = state.qrStickers.find(
      (s) =>
        s.token.toUpperCase() === normalized ||
        (s.loadQrId && s.loadQrId.toUpperCase() === normalized) ||
        (s.secureUrl && s.secureUrl.toUpperCase() === rawInput.toUpperCase())
    );

    if (!sticker) {
      const matchedBundle = state.bundles.find(
        (b) => b.bundleNo.toUpperCase() === normalized
      );
      if (matchedBundle) {
        const parentKey = matchedBundle.parentLoadId.toUpperCase();
        sticker = state.qrStickers.find(
          (s) =>
            s.token.toUpperCase() === parentKey ||
            (s.loadQrId && s.loadQrId.toUpperCase() === parentKey) ||
            (s.pressBatchId && s.pressBatchId.toUpperCase() === parentKey) ||
            s.loadNo.toUpperCase() === parentKey
        );
      }
    }

    if (!sticker) return { found: false as const, searched: normalized };

    const pressBatch = sticker.pressBatchId
      ? state.pressBatches.find(
          (pb) => pb.pressBatchId.toUpperCase() === sticker.pressBatchId!.toUpperCase()
        )
      : state.pressBatches.find(
          (pb) =>
            pb.date === sticker.productionDate &&
            pb.designCode.toUpperCase() === sticker.designCode.toUpperCase() &&
            pb.thickness === sticker.thickness
        );

    const qcRecord =
      (pressBatch &&
        state.qcSortings.find(
          (q) =>
            q.pressBatchDocId === pressBatch.id ||
            q.pressBatchId.toUpperCase() === pressBatch.pressBatchId.toUpperCase()
        )) ||
      (sticker.pressBatchId
        ? state.qcSortings.find(
            (q) => q.pressBatchId.toUpperCase() === sticker.pressBatchId!.toUpperCase()
          )
        : undefined);

    const dryerRun = sticker.dryerRunNo
      ? state.impregnationRuns.find(
          (r) => r.runNo.toUpperCase() === sticker.dryerRunNo!.toUpperCase()
        )
      : state.impregnationRuns.find(
          (r) =>
            r.paperKind === 'design' &&
            r.designCode?.toUpperCase() === sticker.designCode.toUpperCase()
        );

    const acBatch = sticker.acBatchId
      ? state.acRoomBatches.find(
          (b) => b.batchId.toUpperCase() === sticker.acBatchId!.toUpperCase()
        )
      : state.acRoomBatches.find(
          (b) => b.designCode.toUpperCase() === sticker.designCode.toUpperCase()
        );

    const resinBatches = state.resinBatches.filter((rb) =>
      (sticker.resinBatchNo || '').toUpperCase().includes(rb.batchNo.toUpperCase())
    );

    // Find all wholesale orders / dispatches containing this design & spec for customer complaint tracing
    const matchedOrders = state.orders.filter((ord) =>
      ord.items.some(
        (item) =>
          item.designCode.toUpperCase() === sticker.designCode.toUpperCase() &&
          (item.thickness === sticker.thickness || ord.folder === sticker.folder)
      )
    );

    return {
      found: true as const,
      sticker,
      pressBatch,
      qcRecord,
      dryerRun,
      acBatch,
      resinBatches,
      matchedOrders,
    };
  }, [activeToken, state]);

  if (!isOpen) return null;

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveToken(queryToken.trim().toUpperCase());
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-white shadow-2xl">
        {/* Top Security Header */}
        <div className="flex items-center justify-between bg-[#0F172A] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold tracking-tight">
                  Internal ERP QR Traceability Scanner
                </h2>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                  <Lock className="h-3 w-3" />
                  Auth Verified · {currentUserName}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Decodes confidential blind sticker tokens (e.g.{' '}
                <span className="font-mono text-amber-300">STL-8492-X9A</span>) into full factory
                genealogy.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Scanner Bar + Camera Toggle */}
          <form onSubmit={handleLookupSubmit} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={queryToken}
                onChange={(e) => setQueryToken(e.target.value.toUpperCase())}
                placeholder="Scan QR with USB scanner or enter opaque token (e.g. STL-8492-X9A)..."
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 font-mono text-sm font-bold tracking-wider text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ScanLine className="h-4 w-4 text-amber-400" />
              Decode Token
            </button>
            <button
              type="button"
              onClick={() => (cameraActive ? void stopCamera() : void startCamera())}
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                cameraActive
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cameraActive ? (
                <>
                  <CameraOff className="h-4 w-4" />
                  Stop Camera
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 text-amber-600" />
                  Live Camera Scan
                </>
              )}
            </button>
          </form>

          {/* Quick-Test Sample Tokens */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500">Quick Decode Tokens:</span>
            {state.qrStickers.slice(0, 6).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setQueryToken(st.token);
                  setActiveToken(st.token);
                }}
                className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                  activeToken === st.token
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400 hover:bg-amber-50'
                }`}
              >
                {st.token}
              </button>
            ))}
          </div>

          {/* Live Camera Region */}
          {cameraActive && (
            <div className="rounded-xl border border-slate-200 bg-slate-950 p-4 text-center">
              <div id={scannerRegionId} className="mx-auto max-w-sm overflow-hidden rounded-lg" />
              <p className="mt-2 text-xs text-slate-300">
                Point camera at a Somya Touch Blind QR Sticker to decode instantly.
              </p>
            </div>
          )}

          {cameraError && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{cameraError}</span>
            </div>
          )}

          {/* Decoded Result */}
          {!decoded && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <ScanLine className="mx-auto h-10 w-10 text-slate-300" />
              <h3 className="mt-3 font-display text-base font-bold text-slate-800">
                Ready to Decode Confidential Sheet Sticker
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Scan any printed sheet QR code or click a quick token above (like{' '}
                <span className="font-mono font-bold text-slate-700">STL-8492-X9A</span>) to reveal
                its hidden Manufacturing Date, Load No., Daylight No., Dryer/Resin Batch, 5-Grade
                QC, and Party Dispatch History.
              </p>
            </div>
          )}

          {decoded && !decoded.found && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
              <ShieldAlert className="mx-auto h-8 w-8 text-rose-600" />
              <h3 className="mt-2 font-display text-base font-bold text-rose-900">
                Unknown QR Token: <span className="font-mono">{decoded.searched}</span>
              </h3>
              <p className="mt-1 text-xs text-rose-700">
                No confidential mapping found in Somya Touch ERP for this token. Verify the token
                spelling or ensure the sticker was generated in this factory database.
              </p>
            </div>
          )}

          {decoded && decoded.found && (
            <div className="space-y-4">
              {/* Confidential Genealogy Banner */}
              <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-800">
                      CONFIDENTIAL BATCH GENEALOGY CARD · INTERNAL USE ONLY
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xl font-extrabold text-slate-950">
                        {decoded.sticker.token}
                      </span>
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-amber-400">
                        {decoded.sticker.status}
                      </span>
                      {decoded.sticker.isAdvancePrePrint && (
                        <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          Advance Night Pre-Print
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    <div>
                      Generated By: <strong className="text-slate-900">{decoded.sticker.generatedBy}</strong>
                    </div>
                    <div>Pre-Print Date: {formatDateShort(decoded.sticker.generatedAt)}</div>
                  </div>
                </div>
              </div>

              {/* 1, 2, 3: Core Hidden Production Identity */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                {/* 1. Exact Manufacturing Date & Shift */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-amber-600" />
                    1. Exact Manufacturing Date &amp; Shift
                  </div>
                  <div className="mt-2 font-mono text-lg font-extrabold text-slate-950">
                    {formatDateShort(decoded.sticker.productionDate)}
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    ISO: <span className="font-mono">{decoded.sticker.productionDate}</span> ·{' '}
                    <strong>{decoded.sticker.shift} Shift</strong>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">{decoded.sticker.pressNo}</div>
                </div>

                {/* 2. Press Load Number & Daylight Number */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <Factory className="h-3.5 w-3.5 text-amber-600" />
                    2. Press Load &amp; Daylight No.
                  </div>
                  <div className="mt-2 font-mono text-lg font-extrabold text-slate-950">
                    Load {decoded.sticker.loadNo} · DL-
                    {String(decoded.sticker.daylightNo).padStart(2, '0')}
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    Press Batch:{' '}
                    <span className="font-mono font-bold text-slate-900">
                      {decoded.sticker.pressBatchId || 'Pending Assignment'}
                    </span>
                  </div>
                  {decoded.pressBatch && (
                    <div className="mt-1 font-mono text-[11px] text-slate-500">
                      {decoded.pressBatch.temperatureC}°C · {decoded.pressBatch.pressurePsi} PSI ·{' '}
                      {decoded.pressBatch.cycleTimeMin}m
                    </div>
                  )}
                </div>

                {/* 3. Design, Folder, Thickness & Finish */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <Layers className="h-3.5 w-3.5 text-amber-600" />
                    3. Design, Folder &amp; Spec
                  </div>
                  <div className="mt-2 font-display text-base font-bold text-slate-950">
                    {decoded.sticker.designCode} — {decoded.sticker.designName}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-amber-700">
                    Folder: {decoded.sticker.folder}
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-700">
                    {decoded.sticker.thickness} · {decoded.sticker.finish} Finish
                  </div>
                </div>
              </div>

              {/* 4. Linked Dryer & Resin Batch Info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <FlaskConical className="h-4 w-4 text-amber-600" />
                  4. Linked Dryer, AC Room &amp; Resin Batch Traceability
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Design Dryer Run
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900">
                      {decoded.dryerRun?.runNo || decoded.sticker.dryerRunNo || '—'}
                    </div>
                    {decoded.dryerRun ? (
                      <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                        <div>Roll Batch: {decoded.dryerRun.rollBatchNo}</div>
                        <div>
                          Oven: {decoded.dryerRun.ovenTempC}°C · Pick-up:{' '}
                          {decoded.dryerRun.resinPickupPercent}%
                        </div>
                        <div>Operator: {decoded.dryerRun.operator}</div>
                      </div>
                    ) : (
                      <div className="mt-1 text-[11px] text-slate-500">Standard Dryer Log</div>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      AC Room Storage Batch
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900">
                      {decoded.acBatch?.batchId || decoded.sticker.acBatchId || '—'}
                    </div>
                    {decoded.acBatch ? (
                      <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                        <div>Rack: {decoded.acBatch.rackLocation}</div>
                        <div>Treated: {formatDateShort(decoded.acBatch.productionDate)}</div>
                        <div>Resin Pick-up: {decoded.acBatch.resinPickupPercent}%</div>
                      </div>
                    ) : (
                      <div className="mt-1 text-[11px] text-slate-500">Climate-Controlled Store</div>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Resin Kitchen Batches (MF / PF)
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900">
                      {decoded.sticker.resinBatchNo || '—'}
                    </div>
                    {decoded.resinBatches.length > 0 ? (
                      <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                        {decoded.resinBatches.map((rb) => (
                          <div key={rb.id}>
                            {rb.batchNo}: {rb.yieldPercent}% yield · {rb.solidContentPercent}% solid
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-1 text-[11px] text-slate-500">
                        Phenolic &amp; Melamine Tanks
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 5. Sorting & QC Result (5-Grade Breakdown) */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                    <ClipboardCheck className="h-4 w-4 text-amber-600" />
                    5. Load Sorting &amp; 5-Grade QC Result
                  </div>
                  {decoded.qcRecord && (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {decoded.qcRecord.qcNo} · A-Grade Yield {decoded.qcRecord.aGradeYieldPercent}%
                      · Bubble {decoded.qcRecord.bubblePercent}%
                    </span>
                  )}
                </div>

                {decoded.qcRecord ? (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-5 gap-2 text-center">
                      {(
                        ['A Grade', 'B Super', 'B Grade', 'C Grade', 'Bubble'] as const
                      ).map((g) => (
                        <div
                          key={g}
                          className={`rounded-lg border p-2.5 ${
                            g === 'A Grade'
                              ? 'border-emerald-200 bg-emerald-50'
                              : g === 'Bubble'
                              ? 'border-rose-200 bg-rose-50'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="text-[10px] font-bold uppercase text-slate-500">{g}</div>
                          <div className="mt-0.5 font-mono text-base font-extrabold text-slate-900">
                            {decoded.qcRecord!.grades[g]}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        Micrometer:{' '}
                        <strong className="font-mono text-slate-900">
                          {decoded.qcRecord.micrometerThicknessMm} mm
                        </strong>{' '}
                        · Flexibility:{' '}
                        <strong className="text-emerald-700">
                          {decoded.qcRecord.flexibilityTest}
                        </strong>{' '}
                        · Inspector: <strong>{decoded.qcRecord.inspector}</strong>
                      </span>
                      {decoded.qcRecord.defectNotes && (
                        <span className="text-slate-500">
                          QC Note: {decoded.qcRecord.defectNotes}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    Load has not completed 5-grade Sorting &amp; QC yet (Current sticker status:{' '}
                    <strong>{decoded.sticker.status}</strong>).
                  </p>
                )}
              </div>

              {/* 6. Dispatch / Party History (Complaint Traceability) */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Truck className="h-4 w-4 text-amber-600" />
                  6. Dispatch &amp; Wholesale Party History (Complaint Lookup)
                </div>

                {decoded.matchedOrders.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No wholesale orders dispatched yet for {decoded.sticker.designCode} (
                    {decoded.sticker.thickness}). Sheets remain in Factory Godown / Production.
                  </p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Order / Gate Pass</th>
                          <th className="px-3 py-2">Wholesale Party</th>
                          <th className="px-3 py-2">Qty &amp; Grade</th>
                          <th className="px-3 py-2">Vehicle &amp; Dispatch</th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {decoded.matchedOrders.map((ord) => {
                          const matchingLine = ord.items.find(
                            (i) =>
                              i.designCode.toUpperCase() ===
                              decoded.sticker.designCode.toUpperCase()
                          );
                          return (
                            <tr key={ord.id}>
                              <td className="px-3 py-2 font-mono">
                                <div className="font-bold text-slate-900">{ord.orderNo}</div>
                                {ord.challanNo && (
                                  <div className="text-[11px] text-emerald-700">
                                    GP: {ord.challanNo}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <div className="font-semibold text-slate-900">{ord.partyName}</div>
                                <div className="text-[11px] text-slate-500">
                                  Ref: {ord.referenceName}
                                </div>
                              </td>
                              <td className="px-3 py-2 font-mono">
                                {matchingLine ? (
                                  <div>
                                    <strong>{matchingLine.quantity} sh</strong> ·{' '}
                                    {matchingLine.grade}
                                  </div>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {ord.vehicleNo ? (
                                  <div>
                                    <div className="font-mono font-bold text-slate-900">
                                      {ord.vehicleNo}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {ord.transportName} ·{' '}
                                      {ord.dispatchedDate ? formatDateShort(ord.dispatchedDate) : ''}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-500">
                                    {ord.transportName} (Awaiting Vehicle)
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold">
                                <span
                                  className={
                                    ord.status === 'Dispatched'
                                      ? 'text-emerald-700'
                                      : ord.status === 'Order Ready'
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                  }
                                >
                                  {ord.status}
                                </span>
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
          )}
        </div>
      </div>
    </div>
  );
};
