export interface BartenderLabelRow {
  designCode: string;
  designName: string;
  finish: string;
  thickness: string;
  sheetSize: string;
  mfgDate: string;
  loadNo: string;
  pressMachine?: string;
  barcode: string;
  grade: string; // 'A-GRADE' | 'B-SUPER' | 'B-GRADE' | 'C-GRADE' | 'BABAL' | 'PRESS'
  rackLocation: string;
  sheetQty: number;
  copies: number;
  factoryHeader: string;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeTsplText(val: string | number): string {
  return String(val ?? '')
    .replace(/"/g, "'")
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports a fixed-name BarTender Database CSV file (UTF-8 with BOM) that works on ALL BarTender
 * editions (Starter, Professional, Automation, Enterprise).
 * By default `expandCopies` is FALSE (1 row per load with `Copies` column) so BarTender shows
 * 1 master sticker and lets you print any number of copies (exact BarTender workflow).
 */
export function downloadBartenderCsv(
  rows: BartenderLabelRow[],
  options: { expandCopies?: boolean; filename?: string } = {}
): void {
  const expand = options.expandCopies ?? false;
  const headers = [
    'DesignCode',
    'DesignName',
    'Finish',
    'Thickness',
    'SheetSize',
    'MfgDate',
    'LoadNo',
    'PressMachine',
    'Barcode',
    'Grade',
    'RackLocation',
    'SheetQty',
    'Copies',
    'FactoryHeader',
  ];

  const lines: string[] = [headers.join(',')];

  for (const r of rows) {
    const repeat = expand ? Math.max(1, r.copies) : 1;
    for (let i = 0; i < repeat; i++) {
      lines.push(
        [
          r.designCode,
          r.designName,
          r.finish,
          r.thickness,
          r.sheetSize,
          r.mfgDate,
          r.loadNo,
          r.pressMachine || 'Press #1',
          r.barcode,
          r.grade,
          r.rackLocation,
          r.sheetQty,
          expand ? 1 : Math.max(1, r.copies),
          r.factoryHeader,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  const name = options.filename || 'SomyaTouch_Sticker_Data.csv';
  triggerDownload(`\uFEFF${lines.join('\r\n')}`, name, 'text/csv;charset=utf-8;');
}

/**
 * Generates a Windows .bat helper that prints a local BarTender .btw file (e.g. SHEET STKAR.btw)
 * on TSC TTP-244 Pro with exact copy count (/C=) using SomyaTouch_Sticker_Data.csv.
 */
export function downloadBartenderPrintBat(options: {
  btwFormatPath?: string;
  csvFilename?: string;
  printerName?: string;
  copies?: number;
}): void {
  const btwPath = (options.btwFormatPath || 'C:\\BarTender\\SHEET STKAR.btw').trim();
  const csvName = (options.csvFilename || 'SomyaTouch_Sticker_Data.csv').trim();
  const printerArg = options.printerName?.trim()
    ? ` /PRN="${options.printerName.trim()}"`
    : ' /PRN="TSC TTP-244 Pro"';
  const copiesArg =
    options.copies && options.copies > 0 ? ` /C=${Math.floor(options.copies)}` : '';

  const bat = [
    '@echo off',
    'REM Somya Touch Laminate — BarTender 1-Sticker Print Launcher (TSC TTP-244 Pro)',
    `REM Put this .bat file in the same folder as ${csvName}`,
    'set "BARTEND=C:\\Program Files\\Seagull\\BarTender Suite\\bartend.exe"',
    'if not exist "%BARTEND%" set "BARTEND=C:\\Program Files (x86)\\Seagull\\BarTender Suite\\bartend.exe"',
    'if not exist "%BARTEND%" set "BARTEND=C:\\Program Files\\Seagull\\BarTender 2022\\bartend.exe"',
    'if not exist "%BARTEND%" set "BARTEND=C:\\Program Files\\Seagull\\BarTender 2021\\bartend.exe"',
    'if not exist "%BARTEND%" set "BARTEND=C:\\Program Files\\Seagull\\BarTender 2019\\bartend.exe"',
    'if not exist "%BARTEND%" set "BARTEND=C:\\Program Files (x86)\\Seagull\\BarTender 10.1\\bartend.exe"',
    'if not exist "%BARTEND%" (',
    '  echo BarTender executable not found automatically. Open SHEET STKAR.btw in BarTender and press Ctrl+P.',
    '  pause',
    '  exit /b 1',
    ')',
    `"%BARTEND%" /F="${btwPath}" /D="%~dp0${csvName}"${printerArg}${copiesArg} /P /X`,
    'echo Print job sent to BarTender.',
  ].join('\r\n');

  triggerDownload(bat, 'Print_SHEET_STKAR_BarTender.bat', 'application/x-bat;charset=utf-8;');
}

/**
 * Generates native TSPL (.prn) commands for TSC TTP-244 Pro / TE244 / TVSE 203-DPI thermal printers.
 * Default size matches user's BarTender setting: 46.7 mm × 23 mm (373 × 184 dots @ 203 DPI).
 * Uses 1 single sticker definition + `PRINT 1,<copies>` so printer prints exact N copies at full speed.
 */
export function downloadTsplPrn(
  rows: BartenderLabelRow[],
  options: {
    twoUp?: boolean;
    widthMm?: number;
    heightMm?: number;
    gapMm?: number;
    filename?: string;
  } = {}
): void {
  const twoUp = options.twoUp ?? false;
  const widthMm = Number((options.widthMm ?? 46.7).toFixed(1));
  const heightMm = Number((options.heightMm ?? 23).toFixed(1));
  const gapMm = Number((options.gapMm ?? 2).toFixed(1));

  // 203 DPI = 8 dots per mm
  const dotsW = Math.round(widthMm * 8);
  const dotsH = Math.round(heightMm * 8);

  const cmds: string[] = [];

  const emitStickerCommands = (r: BartenderLabelRow, xOff: number) => {
    const code = escapeTsplText(r.designCode).slice(0, 12);
    const name = escapeTsplText(r.designName).slice(0, 20);
    const spec = escapeTsplText(`${r.thickness} ${r.finish}`).slice(0, 18);
    const load = escapeTsplText(r.loadNo).slice(0, 12);
    const mfg = escapeTsplText(r.mfgDate).slice(0, 11);
    const grade = escapeTsplText(r.grade).slice(0, 7);
    const rack = escapeTsplText(`${r.rackLocation} ${r.sheetQty}sh`).slice(0, 18);
    const barcode = escapeTsplText(r.barcode).slice(0, 30);

    const rightColX = xOff + Math.max(185, Math.round(dotsW * 0.52));
    const barH = Math.max(54, Math.min(82, dotsH - 108));
    const footerY = Math.max(152, dotsH - 22);

    cmds.push(`TEXT ${xOff + 10},6,"2",0,1,1,"${code}"`);
    cmds.push(`TEXT ${rightColX},8,"1",0,1,1,"${load} ${grade}"`);
    cmds.push(`TEXT ${xOff + 10},30,"1",0,1,1,"${name}"`);
    cmds.push(`TEXT ${rightColX + 20},30,"1",0,1,1,"${mfg}"`);
    cmds.push(`BARCODE ${xOff + 14},50,"128",${barH},1,0,2,2,"${barcode}"`);
    cmds.push(`TEXT ${xOff + 10},${footerY},"1",0,1,1,"${spec}"`);
    cmds.push(`TEXT ${rightColX + 10},${footerY},"1",0,1,1,"${rack}"`);
  };

  if (!twoUp) {
    cmds.push(`SIZE ${widthMm} mm, ${heightMm} mm`);
    cmds.push(`GAP ${gapMm} mm, 0 mm`);
    cmds.push('DIRECTION 1');
    cmds.push('REFERENCE 0,0');
    cmds.push('DENSITY 10');
    cmds.push('SPEED 4');

    for (const r of rows) {
      cmds.push('CLS');
      emitStickerCommands(r, 0);
      // TSPL PRINT m,n -> 1 set, N identical copies of this 1 sticker
      cmds.push(`PRINT 1,${Math.max(1, Math.floor(r.copies) || 1)}`);
    }
  } else {
    const totalW = Number((widthMm * 2 + gapMm).toFixed(1));
    const rightOffsetDots = Math.round((widthMm + gapMm) * 8);
    cmds.push(`SIZE ${totalW} mm, ${heightMm} mm`);
    cmds.push(`GAP ${gapMm} mm, 0 mm`);
    cmds.push('DIRECTION 1');
    cmds.push('REFERENCE 0,0');
    cmds.push('DENSITY 10');
    cmds.push('SPEED 4');

    for (const r of rows) {
      const totalCopies = Math.max(1, Math.floor(r.copies) || 1);
      const fullPairs = Math.floor(totalCopies / 2);
      const remainder = totalCopies % 2;

      if (fullPairs > 0) {
        cmds.push('CLS');
        emitStickerCommands(r, 0);
        emitStickerCommands(r, rightOffsetDots);
        cmds.push(`PRINT 1,${fullPairs}`);
      }
      if (remainder === 1) {
        cmds.push('CLS');
        emitStickerCommands(r, 0);
        cmds.push('PRINT 1,1');
      }
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const name =
    options.filename ||
    `SomyaTouch_${widthMm}x${heightMm}_TSC_TTP244_${twoUp ? '2Up' : '1Up'}_${today}.prn`;
  triggerDownload(`${cmds.join('\r\n')}\r\n`, name, 'application/octet-stream');
}

/**
 * Downloads a BarTender (.btw) + TSC TTP-244 Pro setup guide tailored to 1-Sticker Master printing.
 */
export function downloadBartenderSetupGuide(btwPath: string, widthMm = 46.7, heightMm = 23): void {
  const guide = [
    '====================================================================',
    `SOMYA TOUCH LAMINATE — ${widthMm} x ${heightMm} MM STICKER GUIDE (TSC TTP-244 Pro)`,
    '====================================================================',
    '',
    '1-STICKER MASTER WORKFLOW (JUST LIKE BARTENDER SHEET STKAR.btw):',
    '',
    'OPTION 1: FASTEST — 1-STICKER MASTER PDF (NO BARTENDER NEEDED)',
    `  - Click "Download 1-Sticker PDF (${widthMm}x${heightMm}mm)" in Somya Touch app.`,
    '  - Open the 1-page PDF and press Ctrl+P.',
    '  - Printer: Select "TSC TTP-244 Pro".',
    '  - Scale: "Actual Size (100%)".',
    '  - Copies: Type jitne stickers chahiye (e.g. 50, 100, 120) -> Print!',
    '',
    'OPTION 2: BARTENDER (SHEET STKAR.btw) — 1 STICKER + ANY COPIES',
    `  1) Open your template in BarTender: ${btwPath || 'C:\\BarTender\\SHEET STKAR.btw'}`,
    `     Check Page Setup: Width = ${widthMm} mm, Height = ${heightMm} mm, Printer = TSC TTP-244 Pro.`,
    '  2) Click "BarTender .CSV (1 Sticker Row)" in app and save as:',
    '     SomyaTouch_Sticker_Data.csv',
    '  3) In BarTender (One-Time Setup):',
    '     File -> Database Connection Setup -> Add -> Text File -> Select SomyaTouch_Sticker_Data.csv',
    '     (Comma delimited, First Record Contains Field Names).',
    '  4) Link your 1 sticker objects to CSV columns:',
    '     DesignCode | DesignName | Finish | Thickness | SheetSize | MfgDate | LoadNo | Barcode | Grade | RackLocation | SheetQty | Copies',
    '  5) FOR AUTOMATIC COPIES IN BARTENDER:',
    '     Press Ctrl+P -> Next to "Identical Copies of Label" click the small icon ->',
    '     Choose "Set by Data Source" -> Select database field "Copies" (OR type copies manually)!',
    '  6) Save SHEET STKAR.btw! Next time just download CSV, press Ctrl+P -> Print!',
    '',
    'OPTION 3: DIRECT TSC TTP-244 Pro (.PRN / TSPL — EXACT N COPIES)',
    '  - Download the .PRN file (already contains exact PRINT 1,<Copies> command).',
    '  - Open TSC Diagnostic Tool -> "Send File" -> Select .PRN -> Prints exact N copies at full speed!',
    '====================================================================',
  ].join('\r\n');

  triggerDownload(guide, 'SomyaTouch_TSC_TTP244_BarTender_Guide.txt', 'text/plain;charset=utf-8;');
}
