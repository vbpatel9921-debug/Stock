import type { ErpState, WholesaleOrder } from './types';

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function daysBetween(fromIso: string, toIso?: string): number {
  const from = new Date(`${fromIso}T00:00:00`);
  const to = toIso ? new Date(`${toIso}T00:00:00`) : new Date();
  to.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)));
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadJsonBackup(state: ErpState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SomyaTouch_Morbi_ERP_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function generateWhatsAppOrderText(order: WholesaleOrder): string {
  const totalSheets = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const lines: string[] = [
    '*SOMYA TOUCH LAMINATE PVT. LTD. (MORBI, GUJARAT)*',
    'WHOLESALE ORDER CONFIRMATION',
    '--------------------------------',
    `Order No: ${order.orderNo}`,
    `Date: ${formatDateShort(order.date)}`,
    `Party Name: ${order.partyName}`,
    `Reference: ${order.referenceName}`,
    `Brand / Folder: ${order.folder}`,
    `Status: ${order.status}`,
    '--------------------------------',
    '*ORDER ITEMS:*',
  ];

  order.items.forEach((item, idx) => {
    lines.push(
      `${idx + 1}. ${item.designCode} (${item.designName}) | ${item.thickness} | ${item.finish} | ${item.grade} — ${item.quantity} Sh @ Rs.${item.rate} = Rs.${item.amount.toLocaleString('en-IN')}`
    );
  });

  lines.push('--------------------------------');
  lines.push(`Total Sheets: ${totalSheets} Sheets`);
  lines.push(`Subtotal: Rs.${order.subtotal.toLocaleString('en-IN')}`);
  lines.push(`GST (${order.gstPercent}%): Rs.${Math.round(order.gstAmount).toLocaleString('en-IN')}`);
  if (order.transportCharge > 0) {
    lines.push(
      `Transport (${order.transportName || 'To Pay'}): Rs.${order.transportCharge.toLocaleString('en-IN')}`
    );
  } else if (order.transportName) {
    lines.push(`Transport: ${order.transportName}`);
  }
  lines.push(`Wrapping: ${order.wrappingType}`);
  if (order.bundlesCount) {
    lines.push(`Packed Bundles: ${order.bundlesCount} Bundles`);
  }
  lines.push(`*GRAND TOTAL: Rs.${Math.round(order.grandTotal).toLocaleString('en-IN')}*`);
  if (order.notes) {
    lines.push(`Remarks: ${order.notes}`);
  }
  lines.push('--------------------------------');
  lines.push('Thank you for your business!');
  return lines.join('\n');
}
