/**
 * SOMYA TOUCH ERP — Local Windows TallyPrime Connector Bridge
 * ------------------------------------------------------------
 * Run this script ONLY on the local Windows billing PC running TallyPrime.
 * TallyPrime HTTP Server Port (default 9000) stays bound to 127.0.0.1 and is NEVER exposed publicly.
 *
 * Usage on Windows PC:
 *   set TALLY_LOCAL_URL=http://127.0.0.1:9000
 *   set ERP_API_BASE=https://your-somya-touch-erp-domain.com
 *   set TALLY_CONNECTOR_TOKEN=your_shared_secret
 *   npx tsx tally-connector/somya-tally-bridge.ts
 */

export interface TallyVoucherPayload {
  idempotencyKey: string;
  voucherType: 'Sales' | 'Purchase' | 'Receipt' | 'Payment' | 'Credit Note' | 'Debit Note';
  voucherNo: string;
  dateYyyymmdd: string; // YYYYMMDD
  partyLedgerName: string;
  counterLedgerName: string;
  amount: number;
  gstAmount?: number;
  cgstLedger?: string;
  sgstLedger?: string;
  narration: string;
  companyName?: string;
}

export function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTallyVoucherXml(v: TallyVoucherPayload): string {
  const company = escapeXml(v.companyName || 'Somya Touch Laminate Pvt. Ltd.');
  const vType = escapeXml(v.voucherType);
  const vNo = escapeXml(v.voucherNo);
  const party = escapeXml(v.partyLedgerName);
  const counter = escapeXml(v.counterLedgerName);
  const narration = escapeXml(`${v.narration} [ERP-KEY:${v.idempotencyKey}]`);
  const gst = Math.max(0, Number(v.gstAmount || 0));
  const halfGst = Number((gst / 2).toFixed(2));
  const taxable = Number((v.amount - gst).toFixed(2));
  const total = Number(v.amount.toFixed(2));

  const isDebitParty =
    v.voucherType === 'Sales' || v.voucherType === 'Payment' || v.voucherType === 'Debit Note';
  const partySign = isDebitParty ? -total : total;
  const counterSign = isDebitParty ? taxable : -taxable;
  const gstSign = isDebitParty ? halfGst : -halfGst;

  const gstBlocks =
    gst > 0
      ? `
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(v.cgstLedger || 'Output CGST 9%')}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${isDebitParty ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
            <AMOUNT>${gstSign.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(v.sgstLedger || 'Output SGST 9%')}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${isDebitParty ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
            <AMOUNT>${gstSign.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>`
      : '';

  return `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${company}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${vType}" ACTION="Create" OBJVIEW="Accounting Voucher View">
            <DATE>${escapeXml(v.dateYyyymmdd)}</DATE>
            <VOUCHERTYPENAME>${vType}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${vNo}</VOUCHERNUMBER>
            <REFERENCE>${vNo}</REFERENCE>
            <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>
            <NARRATION>${narration}</NARRATION>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${party}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${isDebitParty ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
              <AMOUNT>${partySign.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${counter}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${isDebitParty ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
              <AMOUNT>${counterSign.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>${gstBlocks}
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

export interface TallyVerificationResult {
  verified: boolean;
  createdCount: number;
  alteredCount: number;
  errorCount: number;
  lineErrors: string[];
  summary: string;
}

/**
 * Strictly parses TallyPrime XML response.
 * NEVER returns verified=true unless TallyPrime confirms CREATED >= 1 or ALTERED >= 1 with ZERO errors.
 */
export function verifyTallyXmlResponse(rawXml: string): TallyVerificationResult {
  const xml = String(rawXml || '').trim();
  if (!xml || !xml.includes('<')) {
    return {
      verified: false,
      createdCount: 0,
      alteredCount: 0,
      errorCount: 1,
      lineErrors: ['Empty or non-XML response from TallyPrime.'],
      summary: 'No valid TallyPrime XML response received.',
    };
  }

  const readInt = (tag: string): number => {
    const match = xml.match(new RegExp(`<${tag}>\\s*(\\d+)\\s*</${tag}>`, 'i'));
    return match ? Number(match[1]) : 0;
  };

  const createdCount = readInt('CREATED');
  const alteredCount = readInt('ALTERED');
  const errorCount = readInt('ERRORS');

  const lineErrors: string[] = [];
  const lineErrRegex = /<LINEERROR>([\s\S]*?)<\/LINEERROR>/gi;
  let m: RegExpExecArray | null = null;
  while ((m = lineErrRegex.exec(xml)) !== null) {
    const cleaned = m[1].trim();
    if (cleaned) lineErrors.push(cleaned);
  }

  const verified = (createdCount > 0 || alteredCount > 0) && errorCount === 0 && lineErrors.length === 0;
  return {
    verified,
    createdCount,
    alteredCount,
    errorCount,
    lineErrors,
    summary: verified
      ? `TallyPrime verified: Created=${createdCount}, Altered=${alteredCount}, Errors=0`
      : `TallyPrime rejected/unverified: Created=${createdCount}, Errors=${errorCount}${
          lineErrors.length > 0 ? ` — ${lineErrors.join('; ')}` : ''
        }`,
  };
}

/**
 * Localhost-only sender for Windows bridge execution.
 */
export async function sendXmlToLocalTally(xmlPayload: string): Promise<TallyVerificationResult> {
  const localUrl = process.env.TALLY_LOCAL_URL || 'http://127.0.0.1:9000';
  const parsed = new URL(localUrl);
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error('Security policy: Tally connector may ONLY connect to 127.0.0.1 or localhost.');
  }

  const res = await fetch(localUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    body: xmlPayload,
  });

  const responseXml = await res.text();
  return verifyTallyXmlResponse(responseXml);
}
