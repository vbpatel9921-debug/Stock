import React from 'react';
import { jsPDF } from 'jspdf';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { ErpState } from '../types';
import { downloadCsv } from '../exportUtils';
import { tx, type UiLanguage } from '../i18n';

interface ReportsCenterViewProps {
  state: ErpState;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

interface ReportDef {
  id: string;
  hi: string;
  en: string;
  desc: string;
  build: () => { headers: string[]; rows: (string | number)[][] };
}

export const ReportsCenterView: React.FC<ReportsCenterViewProps> = ({ state, onNotify, lang }) => {
  const reports: ReportDef[] = [
    {
      id: 'daily_production',
      hi: '1. दैनिक उत्पादन रिपोर्ट',
      en: '1. Daily Production Report',
      desc: 'All Press Batches & 13-Step Production jobs with Input/Output/Rejected counts.',
      build: () => ({
        headers: ['Job/Batch', 'Date', 'Press', 'Design', 'Thickness', 'Finish', 'Output Sheets', 'Stage/Status'],
        rows: state.pressBatches.map((b) => [
          b.pressBatchId, b.date, b.pressNo, b.designCode, b.thickness, b.finish, b.sheetsProduced, b.finishingStage,
        ]),
      }),
    },
    {
      id: 'monthly_production',
      hi: '2. मासिक उत्पादन सारांश',
      en: '2. Monthly Production Report',
      desc: 'Consolidated sheet production across all 13-step factory jobs.',
      build: () => ({
        headers: ['Job No', 'Date', 'Step', 'Department', 'Design', 'Thickness', 'Input', 'Output', 'Rejected', 'Status'],
        rows: state.productionJobs.map((j) => [
          j.jobNo, j.productionDate, j.currentStep, j.department, j.designNo, j.thickness, j.inputQty, j.outputQty, j.rejectedQty, j.status,
        ]),
      }),
    },
    {
      id: 'press_wise',
      hi: '3. प्रेस मशीन अनुसार उत्पादन',
      en: '3. Press-wise Production Report',
      desc: 'Output sheets, Kraft BOM, temperature & pressure grouped by Press Machine.',
      build: () => ({
        headers: ['Press Machine', 'Batch ID', 'Date', 'Design', 'Thickness', 'Sheets', 'Kraft Used', 'Temp C', 'PSI'],
        rows: state.pressBatches.map((b) => [
          b.pressNo, b.pressBatchId, b.date, b.designCode, b.thickness, b.sheetsProduced, b.kraftSheetsUsed, b.temperatureC, b.pressurePsi,
        ]),
      }),
    },
    {
      id: 'design_wise',
      hi: '4. डिज़ाइन अनुसार रिपोर्ट',
      en: '4. Design-wise Production & Stock Report',
      desc: 'Design Master SKUs with folders, thicknesses, finishes, and status.',
      build: () => ({
        headers: ['Design Code', 'Design Name', 'Folder', 'Category', 'Thicknesses', 'Finishes', 'Status'],
        rows: state.designs.map((d) => [
          d.designCode, d.designName, d.folder, d.category, d.allowedThicknesses.join('/'), d.availableFinishes.join('/'), d.status,
        ]),
      }),
    },
    {
      id: 'thickness_wise',
      hi: '5. मोटाई (0.72 / 0.82 / 0.92mm) रिपोर्ट',
      en: '5. Thickness-wise Production Report',
      desc: 'Total sheets produced and Kraft consumed by laminate thickness.',
      build: () => {
        const grouped = ['0.72mm', '0.82mm', '0.92mm'].map((t) => {
          const list = state.pressBatches.filter((b) => b.thickness === t);
          return [
            t,
            list.length,
            list.reduce((s, b) => s + b.sheetsProduced, 0),
            list.reduce((s, b) => s + b.kraftSheetsUsed, 0),
          ];
        });
        return { headers: ['Thickness', 'Loads', 'Total Sheets', 'Kraft Consumed'], rows: grouped };
      },
    },
    {
      id: 'load_qr_history',
      hi: '6. लोड QR इतिहास रिपोर्ट',
      en: '6. Load-wise QR History Report',
      desc: 'Complete 50×25mm Load QR registry with Press, Roll, AC Batch & Print Count.',
      build: () => ({
        headers: ['Load QR ID', 'Blind Token', 'Date', 'Press', 'Design', 'Thickness', 'Roll No', 'AC Batch', 'Status', 'Prints'],
        rows: state.qrStickers.map((s) => [
          s.loadQrId || s.token, s.token, s.productionDate, s.pressNo, s.designCode, s.thickness, s.rollNo || '-', s.acBatchId || '-', s.status, s.printCount || 1,
        ]),
      }),
    },
    {
      id: 'bundle_history',
      hi: '7. बंडल QR व आंशिक डिस्पैच रिपोर्ट',
      en: '7. Bundle-wise History Report',
      desc: 'Parent Load reconciliation, Bundle Qty, Dispatched Qty, and Order linkage.',
      build: () => ({
        headers: ['Bundle No', 'Parent Load', 'Design', 'Thickness', 'Bundle Qty', 'Dispatched Qty', 'Status', 'Order No'],
        rows: state.bundles.map((b) => [
          b.bundleNo, b.parentLoadId, b.designCode, b.thickness, b.bundleQty, b.dispatchedQty, b.dispatchStatus, b.linkedOrderNo || '-',
        ]),
      }),
    },
    {
      id: 'stock_report',
      hi: '8. 4-गोदाम व तैयार स्टॉक रिपोर्ट',
      en: '8. Stock Report (All 4 Godowns)',
      desc: 'Available, Reserved & Damaged stock across Stock, Roll, RM & AC Room Godowns.',
      build: () => ({
        headers: ['Godown', 'Category', 'Design/Item', 'Batch No', 'Location', 'Available', 'Reserved', 'Damaged', 'Unit'],
        rows: state.godownStocks.map((g) => [
          g.godown, g.category, g.designNo, g.batchNo, g.location, g.availableQty, g.reservedQty, g.damagedQty, g.unit,
        ]),
      }),
    },
    {
      id: 'purchase_report',
      hi: '9. खरीद (PO & GRN) रिपोर्ट',
      en: '9. Purchase Quantity Report',
      desc: 'All Chemical, Design Roll, Control & Raw Material Purchase Orders by quantity.',
      build: () => ({
        headers: ['PO No', 'Date', 'Supplier', 'Category', 'Material', 'Qty', 'Unit', 'Expected Delivery', 'Status'],
        rows: state.purchaseOrders.map((p) => [
          p.poNo, p.date, p.supplierName, p.purchaseCategory, p.materialName, p.qty, p.unit, p.expectedDelivery, p.status,
        ]),
      }),
    },
    {
      id: 'sales_report',
      hi: '10. ऑर्डर (मात्रा) रिपोर्ट',
      en: '10. Wholesale Orders (Quantity) Report',
      desc: 'Wholesale laminate orders with folder, total sheets, bundles, and dispatch stage.',
      build: () => ({
        headers: ['Order No', 'Date', 'Party Name', 'Folder', 'Total Sheets', 'Bundles', 'Wrapping', 'Status'],
        rows: state.orders.map((o) => [
          o.orderNo,
          o.date,
          o.partyName,
          o.folder,
          o.items.reduce((sum, it) => sum + it.quantity, 0),
          o.bundlesCount || 0,
          o.wrappingType,
          o.dispatchStage9 || o.status,
        ]),
      }),
    },
    {
      id: 'dispatch_report',
      hi: '11. 9-चरण डिस्पैच रिपोर्ट',
      en: '11. Dispatch Report',
      desc: 'Challan, Vehicle No., Bundles, Linked Load QR, and Delivery Stage.',
      build: () => ({
        headers: ['Order No', 'Party', 'Stage (9-Step)', 'Challan', 'Vehicle', 'Bundles', 'Linked QRs'],
        rows: state.orders.map((o) => [
          o.orderNo, o.partyName, o.dispatchStage9 || o.status, o.challanNo || '-', o.vehicleNo || '-', o.bundlesCount || 0, (o.linkedLoadQrIds || []).join(' '),
        ]),
      }),
    },
    {
      id: 'party_directory',
      hi: '12. पार्टी व डीलर डायरेक्टरी रिपोर्ट',
      en: '12. Party & Dealer Directory Report',
      desc: 'Registered Dealers, Distributors, Wholesalers, and Raw Material Suppliers.',
      build: () => ({
        headers: ['Party Code', 'Name', 'Type', 'City', 'State', 'Phone', 'GSTIN'],
        rows: state.parties.map((p) => [
          p.code, p.name, p.partyType, p.city, p.state, p.phone, p.gstin || '-',
        ]),
      }),
    },
    {
      id: 'tally_sync',
      hi: '13. टैली प्राइम सिंक रिपोर्ट',
      en: '13. Tally Sync Report',
      desc: 'Voucher approval, idempotency key, Tally Voucher No., and XML verification status.',
      build: () => ({
        headers: ['Voucher No', 'Type', 'Party Ledger', 'Approved By', 'Status', 'Tally Vch No', 'Synced At'],
        rows: state.tallySyncQueue.map((t) => [
          t.voucherNo, t.voucherType, t.partyLedgerName, t.approvedBy || '-', t.status, t.tallyVoucherNo || '-', t.syncedAt || '-',
        ]),
      }),
    },
  ];

  const exportPdf = (rep: ReportDef) => {
    const { headers, rows } = rep.build();
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text('SOMYA TOUCH LAMINATE PVT. LTD. (MORBI, GUJARAT)', 12, 14);
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`${rep.en} — Generated ${new Date().toISOString().slice(0, 10)}`, 12, 20);

    let y = 28;
    const colW = Math.floor(272 / Math.max(1, headers.length));
    pdf.setFillColor(15, 23, 42);
    pdf.rect(12, y - 5, 273, 7, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    headers.forEach((h, i) => pdf.text(String(h).slice(0, 22), 14 + i * colW, y));

    y += 7;
    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    rows.slice(0, 35).forEach((row) => {
      if (y > 195) {
        pdf.addPage('a4', 'landscape');
        y = 18;
      }
      row.forEach((cell, i) => {
        const val = String(cell ?? '');
        pdf.text(val.slice(0, 24), 14 + i * colW, y);
      });
      pdf.setDrawColor(226, 232, 240);
      pdf.line(12, y + 1.5, 285, y + 1.5);
      y += 6;
    });

    pdf.save(`SomyaTouch_${rep.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
    onNotify(`Downloaded PDF: ${rep.en}`, 'success');
  };

  const exportExcelCsv = (rep: ReportDef) => {
    const { headers, rows } = rep.build();
    downloadCsv(`SomyaTouch_${rep.id}_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    onNotify(`Downloaded Excel/CSV: ${rep.en}`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
          {tx(lang, 'एंटरप्राइज रिपोर्ट्स केंद्र', 'Enterprise Reporting & Export Center')}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
          {tx(lang, 'सभी 13 फैक्ट्री व ऑपरेशन रिपोर्ट्स (PDF & Excel)', 'All 13 Manufacturing & Operations Reports (PDF / Excel)')}
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {reports.map((rep) => {
          const rowCount = rep.build().rows.length;
          return (
            <div key={rep.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    {lang === 'hi' ? rep.hi : rep.en}
                  </h2>
                  <span className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums shrink-0">
                    {rowCount} rows
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{rep.desc}</p>
              </div>
              <div className="mt-4 flex items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => exportPdf(rep)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <FileText className="h-3.5 w-3.5 text-amber-400" />
                  Export PDF
                </button>
                <button
                  type="button"
                  onClick={() => exportExcelCsv(rep)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  Excel / CSV
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
