import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import type { BartenderLabelRow } from './bartenderExport';

interface BarcodeImageAsset {
  dataUrl: string;
  widthPx: number;
  heightPx: number;
}

function renderBarcodePng(value: string): BarcodeImageAsset | null {
  if (typeof document === 'undefined' || !value.trim()) return null;
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, value.trim(), {
      format: 'CODE128',
      width: 2,
      height: 52,
      displayValue: true,
      fontSize: 14,
      font: 'monospace',
      fontOptions: 'bold',
      margin: 2,
      textMargin: 1,
      background: '#ffffff',
      lineColor: '#000000',
    });
    return {
      dataUrl: canvas.toDataURL('image/png'),
      widthPx: canvas.width,
      heightPx: canvas.height,
    };
  } catch {
    return null;
  }
}

function shortGradeTag(grade: string): string {
  const upper = (grade || '').toUpperCase();
  if (upper.includes('BABAL') || upper.includes('BBL')) return 'BABAL';
  if (upper.includes('SUPER') || upper.includes('SUP')) return 'B-SUP';
  if (upper.includes('C-')) return 'C-GRD';
  if (upper.includes('B-')) return 'B-GRD';
  if (upper.includes('A-')) return 'A-GRD';
  if (upper.includes('SORT')) return 'SORTED';
  return 'PRESS';
}

function truncateText(text: string, maxChars: number): string {
  const s = (text || '').trim();
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(1, maxChars - 1))}…`;
}

function drawThermalSticker(
  doc: jsPDF,
  row: BartenderLabelRow,
  xOff: number,
  widthMm: number,
  heightMm: number,
  barcodeImg: BarcodeImageAsset | null,
  options: { showRack: boolean; showSheetQty: boolean }
) {
  const padX = Math.max(1.2, widthMm * 0.03);
  const left = xOff + padX;
  const right = xOff + widthMm - padX;
  const innerW = right - left;

  const isCompactH = heightMm <= 23.5;
  const row1Y = isCompactH ? 3.0 : 3.2;
  const divider1Y = isCompactH ? 3.8 : 4.1;
  const row2Y = isCompactH ? 5.9 : 6.4;
  const barcodeTop = isCompactH ? 6.5 : 7.1;
  const divider2Y = heightMm - (isCompactH ? 3.4 : 3.9);
  const footerY = heightMm - (isCompactH ? 1.2 : 1.4);
  const maxBarH = Math.max(8, divider2Y - barcodeTop - 0.5);

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // Row 1: Design Code + Thickness (left) | Load No + Grade Box (right)
  doc.setFont('courier', 'bold');
  doc.setFontSize(isCompactH ? 7.6 : 8);
  const codeText = truncateText(row.designCode, 11);
  doc.text(codeText, left, row1Y);

  const codeWidth = doc.getTextWidth(codeText);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.3);
  doc.text(truncateText(row.thickness, 7), left + codeWidth + 0.8, row1Y - 0.1);

  const gradeTag = shortGradeTag(row.grade);
  doc.setFont('courier', 'bold');
  doc.setFontSize(5.1);
  const gradeW = doc.getTextWidth(gradeTag) + 1.4;
  const gradeX = right - gradeW;
  doc.setLineWidth(0.18);
  doc.rect(gradeX, row1Y - 2.0, gradeW, 2.35);
  doc.text(gradeTag, gradeX + 0.7, row1Y - 0.2);

  doc.setFont('courier', 'bold');
  doc.setFontSize(5.9);
  doc.text(truncateText(row.loadNo, 13), gradeX - 0.9, row1Y - 0.1, { align: 'right' });

  // Top hairline divider
  doc.setLineWidth(0.16);
  doc.line(left, divider1Y, right, divider1Y);

  // Row 2: Design Name (left) | MFG Date (right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.5);
  doc.text(truncateText(row.designName, 22), left, row2Y);

  doc.setFont('courier', 'bold');
  doc.setFontSize(5.3);
  doc.text(`MFG:${truncateText(row.mfgDate, 11)}`, right, row2Y, { align: 'right' });

  // Center: Scannable Code128 Barcode (aspect-ratio preserved)
  if (barcodeImg && barcodeImg.widthPx > 0 && barcodeImg.heightPx > 0) {
    const aspect = barcodeImg.widthPx / barcodeImg.heightPx;
    let drawW = innerW;
    let drawH = drawW / aspect;
    if (drawH > maxBarH) {
      drawH = maxBarH;
      drawW = drawH * aspect;
    }
    const drawX = left + (innerW - drawW) / 2;
    const drawY = barcodeTop + (maxBarH - drawH) / 2;
    doc.addImage(barcodeImg.dataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
  } else {
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.text(row.barcode, xOff + widthMm / 2, barcodeTop + maxBarH / 2, { align: 'center' });
  }

  // Bottom hairline divider
  doc.setLineWidth(0.15);
  doc.line(left, divider2Y, right, divider2Y);

  // Row 4: Rack & Finish (left) | Sheet Qty or Factory Header (right)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.0);
  const bottomLeft = options.showRack
    ? `${row.rackLocation} · ${row.finish}`
    : `${row.finish} · ${row.sheetSize}`;
  doc.text(truncateText(bottomLeft, 27), left, footerY);

  doc.setFont('courier', 'bold');
  doc.setFontSize(5.1);
  const bottomRight = options.showSheetQty
    ? `${row.sheetQty}sh`
    : truncateText(row.factoryHeader || 'SOMYA TOUCH', 14);
  doc.text(bottomRight, right, footerY, { align: 'right' });
}

/**
 * Generates an exact-millimeter print-ready thermal sticker PDF (default 46.7 × 23 mm for TSC TTP-244 Pro,
 * or 50 × 25 mm).
 * When `singleMasterPage` is true, creates 1 crisp page per selected load (just like BarTender 1-Sticker)
 * so you press Ctrl+P and type any Copies count (50 / 100 / 500) on TSC TTP-244 Pro.
 */
export function downloadSticker50x25Pdf(
  rows: BartenderLabelRow[],
  options: {
    twoUp?: boolean;
    widthMm?: number;
    heightMm?: number;
    gapMm?: number;
    singleMasterPage?: boolean;
    showRack?: boolean;
    showSheetQty?: boolean;
    filename?: string;
  } = {}
): number {
  const twoUp = options.twoUp ?? false;
  const widthMm = Number((options.widthMm ?? 46.7).toFixed(1));
  const heightMm = Number((options.heightMm ?? 23).toFixed(1));
  const gapMm = Number((options.gapMm ?? 2).toFixed(1));
  const singleMasterPage = options.singleMasterPage ?? false;
  const showRack = options.showRack ?? true;
  const showSheetQty = options.showSheetQty ?? true;

  const expanded: BartenderLabelRow[] = [];
  if (singleMasterPage) {
    for (const r of rows) {
      expanded.push(r);
    }
  } else {
    for (const r of rows) {
      const count = Math.max(1, Math.min(500, Math.floor(r.copies) || 1));
      for (let i = 0; i < count; i++) {
        if (expanded.length >= 500) break;
        expanded.push(r);
      }
      if (expanded.length >= 500) break;
    }
  }

  if (expanded.length === 0) return 0;

  // Cache rendered Code128 PNG per unique barcode string
  const barcodeCache = new Map<string, BarcodeImageAsset | null>();
  const getBarcodeImg = (code: string) => {
    if (!barcodeCache.has(code)) {
      barcodeCache.set(code, renderBarcodePng(code));
    }
    return barcodeCache.get(code) ?? null;
  };

  const pageWidth = twoUp ? Number((widthMm * 2 + gapMm).toFixed(1)) : widthMm;
  const pageHeight = heightMm;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [pageWidth, pageHeight],
    compress: true,
  });

  if (!twoUp) {
    expanded.forEach((row, index) => {
      if (index > 0) {
        doc.addPage([pageWidth, pageHeight], 'landscape');
      }
      drawThermalSticker(doc, row, 0, widthMm, heightMm, getBarcodeImg(row.barcode), {
        showRack,
        showSheetQty,
      });
    });
  } else {
    const rightX = widthMm + gapMm;
    for (let i = 0; i < expanded.length; i += 2) {
      if (i > 0) {
        doc.addPage([pageWidth, pageHeight], 'landscape');
      }
      const leftRow = expanded[i];
      const rightRow = expanded[i + 1];
      drawThermalSticker(doc, leftRow, 0, widthMm, heightMm, getBarcodeImg(leftRow.barcode), {
        showRack,
        showSheetQty,
      });
      if (rightRow) {
        drawThermalSticker(
          doc,
          rightRow,
          rightX,
          widthMm,
          heightMm,
          getBarcodeImg(rightRow.barcode),
          {
            showRack,
            showSheetQty,
          }
        );
      }
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const modeTag = singleMasterPage ? '1Sticker_Master' : twoUp ? '2Up_Batch' : '1Up_Batch';
  const name =
    options.filename || `SomyaTouch_${widthMm}x${heightMm}_${modeTag}_${today}.pdf`;
  doc.save(name);
  return expanded.length;
}
