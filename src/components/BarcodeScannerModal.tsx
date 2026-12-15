import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Keyboard, Printer, PackageCheck, Plus, Search, Truck, X } from 'lucide-react';
import { formatMfgDate } from '../lib/stockService';
import type { StockItem } from '../types/inventory';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  stockItems: StockItem[];
  onQuickAddQty: (item: StockItem) => void;
  onQuickStageReady: (item: StockItem) => void;
  onQuickDispatch: (item: StockItem) => void;
  onQuickPrintBarcode: (item: StockItem) => void;
  onCreateNewWithBarcode: (barcode: string) => void;
}

export function BarcodeScannerModal({
  isOpen,
  onClose,
  stockItems,
  onQuickAddQty,
  onQuickStageReady,
  onQuickDispatch,
  onQuickPrintBarcode,
  onCreateNewWithBarcode,
}: BarcodeScannerModalProps) {
  const [mode, setMode] = useState<'gun' | 'camera'>('gun');
  const [manualInput, setManualInput] = useState('');
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const sessionRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const readerId = 'lamitrack-camera-reader';

  const matchedItem = scannedCode
    ? stockItems.find(
        (s) =>
          s.barcode.toUpperCase() === scannedCode.toUpperCase() ||
          s.loadNo.toUpperCase() === scannedCode.toUpperCase() ||
          s.designCode.toUpperCase() === scannedCode.toUpperCase()
      ) ?? null
    : null;

  const stopCamera = async () => {
    sessionRef.current += 1;
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // ignore AbortError or already-stopped errors
      }
      try {
        instance.clear();
      } catch {
        // ignore clear errors if DOM node already unmounted
      }
    }
    setCameraStarting(false);
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      void stopCamera();
      setScannedCode(null);
      setManualInput('');
      setCameraError(null);
      return;
    }
    if (mode === 'gun') {
      void stopCamera();
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
    return () => {
      void stopCamera();
    };
  }, [isOpen, mode]);

  const startCamera = async () => {
    if (cameraStarting) return;
    setCameraError(null);
    await stopCamera();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser context. Use USB Scanner / Manual mode instead.'
      );
      return;
    }

    const mySession = sessionRef.current + 1;
    sessionRef.current = mySession;
    setCameraStarting(true);

    try {
      const container = document.getElementById(readerId);
      if (!container) {
        setCameraStarting(false);
        return;
      }

      const html5Qr = new Html5Qrcode(readerId, { verbose: false });
      scannerRef.current = html5Qr;

      let cameraConfig: string | { facingMode: string } = { facingMode: 'environment' };
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (sessionRef.current !== mySession) {
          return;
        }
        if (cameras && cameras.length > 0) {
          const backCam = cameras.find((c) => /back|rear|environment/i.test(c.label));
          cameraConfig = (backCam || cameras[0]).id;
        }
      } catch {
        // Fall back to facingMode constraint if camera enumeration fails
      }

      if (sessionRef.current !== mySession) {
        return;
      }

      await html5Qr.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 260, height: 120 } },
        (decodedText) => {
          const clean = decodedText.trim().toUpperCase();
          setScannedCode(clean);
          setManualInput(clean);
          setTimeout(() => {
            void stopCamera();
          }, 0);
        },
        () => {
          // ignore per-frame miss
        }
      );

      // If modal closed or mode switched while start() was awaiting, stop immediately
      if (sessionRef.current !== mySession) {
        try {
          if (html5Qr.isScanning) {
            await html5Qr.stop();
          }
          html5Qr.clear();
        } catch {
          // ignore cleanup error
        }
        return;
      }

      setCameraActive(true);
    } catch (err) {
      // Ignore abort if user intentionally closed modal or switched modes
      if (sessionRef.current !== mySession) {
        return;
      }
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      const isAbort =
        (err instanceof DOMException && err.name === 'AbortError') ||
        /aborted|notreadable|in use/i.test(rawMsg);
      const friendlyMsg = isAbort
        ? 'Camera could not start (device busy or interrupted). Please retry or use USB Scanner / Manual mode.'
        : rawMsg ||
          'Unable to access camera. Check browser camera permissions or use USB/manual scan.';
      setCameraError(friendlyMsg);
      setCameraActive(false);
      await stopCamera();
    } finally {
      if (sessionRef.current === mySession) {
        setCameraStarting(false);
      }
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualInput.trim().toUpperCase();
    if (!cleaned) return;
    setScannedCode(cleaned);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="scanner-modal-title" className="text-base font-semibold text-slate-900">
              Barcode Scanner &amp; Load Lookup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Scan with USB/Bluetooth barcode gun, live camera, or enter Load No / Design Code
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Mode selector */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('gun')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'gun'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              USB Scanner / Manual
            </button>
            <button
              type="button"
              onClick={() => setMode('camera')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'camera'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Live Camera Scan
            </button>
          </div>

          {mode === 'gun' ? (
            <form onSubmit={handleLookupSubmit} className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Point barcode gun here or type Barcode / Load No
              </label>
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="e.g. LM-1042SF-LD261201 or LD-2612-01"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  Find Load
                </button>
              </div>
              {stockItems.length > 0 && (
                <div className="pt-1">
                  <p className="text-xs text-slate-500 mb-2">Quick test scan from active stock:</p>
                  <div className="flex flex-wrap gap-2">
                    {stockItems.slice(0, 4).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setManualInput(s.barcode);
                          setScannedCode(s.barcode);
                        }}
                        className="px-2.5 py-1 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                      >
                        {s.barcode}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-3">
              <div className="relative w-full min-h-[240px] bg-slate-950 rounded-lg overflow-hidden">
                <div id={readerId} className="w-full min-h-[240px]" />
                {!cameraActive && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-400 text-xs">
                    {cameraStarting ? 'Starting camera...' : 'Camera preview will appear here'}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                {!cameraActive ? (
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {cameraStarting ? 'Starting Camera...' : 'Start Camera Scanner'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void stopCamera()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <CameraOff className="w-4 h-4" />
                    Stop Camera
                  </button>
                )}
                <span className="text-xs text-slate-500">
                  Hold barcode steady 15–20 cm from camera
                </span>
              </div>
              {cameraError && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                  {cameraError}
                </div>
              )}
            </div>
          )}

          {/* Scan Result Panel */}
          {scannedCode && (
            <div className="border-t border-slate-200 pt-5">
              {matchedItem ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-blue-700">{matchedItem.barcode}</p>
                      <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                        {matchedItem.designCode} — {matchedItem.designName}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        {matchedItem.finish} · {matchedItem.thickness} · {matchedItem.sheetSize} ·{' '}
                        {matchedItem.rackLocation}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Load No</div>
                      <div className="font-mono text-sm font-semibold text-slate-900">
                        {matchedItem.loadNo}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Mfg Date: <span className="font-mono text-slate-800">{formatMfgDate(matchedItem.mfgDate)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 py-3 border-y border-slate-200 text-sm">
                    <div>
                      <div className="text-xs text-slate-500">Available Stock</div>
                      <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                        {matchedItem.availableSheets}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Ready Material</div>
                      <div className="font-mono text-lg font-semibold text-blue-700 tabular-nums">
                        {matchedItem.readySheets}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Dispatched</div>
                      <div className="font-mono text-lg font-semibold text-slate-700 tabular-nums">
                        {matchedItem.dispatchedSheets}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onQuickAddQty(matchedItem);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Stock Qty
                    </button>
                    <button
                      type="button"
                      disabled={matchedItem.availableSheets <= 0}
                      onClick={() => {
                        onClose();
                        onQuickStageReady(matchedItem);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      Stage Ready Material
                    </button>
                    <button
                      type="button"
                      disabled={matchedItem.availableSheets <= 0}
                      onClick={() => {
                        onClose();
                        onQuickDispatch(matchedItem);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Direct Dispatch
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onQuickPrintBarcode(matchedItem);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Label
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      No existing load matched <span className="font-mono">{scannedCode}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Register this barcode as a new laminate production load.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCreateNewWithBarcode(scannedCode);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Register New Load
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
