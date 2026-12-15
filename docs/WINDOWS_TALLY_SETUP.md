# Windows Local TallyPrime Connector Setup Guide

This guide explains how to connect **SOMYA TOUCH ERP** to **TallyPrime** running on your Morbi factory accounts Windows PC using `tally-connector/somya-tally-bridge.ts`.

## Security Notice
- TallyPrime's XML HTTP server listens ONLY on `http://127.0.0.1:9000` (localhost).
- Never expose port `9000` directly to the public internet.
- Every voucher must pass the **Financial Approval Gate** inside the ERP before XML export/push.

## Step 1: Enable TallyPrime XML Server (Port 9000)
1. Open **TallyPrime** on the Accounts Windows PC and open the company **Somya Touch Laminate Pvt. Ltd.**.
2. Press **`F1` (Help) → Settings → Connectivity → Client/Server Configuration**.
3. Set:
   - **TallyPrime acts as:** `Both` (or `Server`)
   - **Enable ODBC Server:** `Yes`
   - **Port:** `9000`
4. Restart TallyPrime and verify in a browser that `http://127.0.0.1:9000` responds with `<RESPONSE>TallyPrime Server is Running</RESPONSE>`.

## Step 2: Configure Ledger & GST Mappings in SOMYA TOUCH ERP
1. Open **टैली प्राइम सिंक (TallyPrime Sync) → लेजर मैपिंग (Ledger Mappings)**.
2. Match your exact TallyPrime ledger names:
   - Sales Ledger (e.g. `Sales - Decorative Laminates 18%`)
   - Purchase Ledger (e.g. `Purchase - Kraft & Design Paper`)
   - GST Output / Input Ledgers (`Output CGST 9%`, `Output SGST 9%`, `Output IGST 18%`)
   - Party Ledgers (exact Tally spelling)

## Step 3: Approve & Sync Vouchers
1. In **टैली प्राइम सिंक**, create or queue a voucher (`Sales`, `Purchase`, `Receipt`, `Payment`, `Credit Note`, `Debit Note`).
2. An Accountant or Admin clicks **वित्तीय स्वीकृति (Approve)** to unlock XML generation.
3. Either:
   - Download the XML file and import via **TallyPrime → Import → Vouchers**, OR
   - Run the local bridge (`npx tsx tally-connector/somya-tally-bridge.ts`) on the Windows PC to POST the XML directly to `http://127.0.0.1:9000`.
4. Paste/return TallyPrime's XML response into the ERP verifier — the voucher is marked **Verified Synced** ONLY when `<CREATED> >= 1` or `<ALTERED> >= 1` and `<ERRORS> == 0`.
