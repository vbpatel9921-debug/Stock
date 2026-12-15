# SOMYA TOUCH ERP — REST API Documentation

Base URL: `http://localhost:3000` (Express backend in `server.ts`)

## 1. System Health & Metadata
- **`GET /api/health`**
  - Returns service status, timestamp, and company info.
- **`GET /api/erp/info`**
  - Returns ERP module list, supported Tally voucher types, and 50mm × 25mm QR label specification.

## 2. TallyPrime XML Builder & Strict Response Verification
- **`POST /api/tally/build-xml`**
  - Builds properly XML-escaped TallyPrime Import Envelope XML for `Sales`, `Purchase`, `Receipt`, `Payment`, `Credit Note`, or `Debit Note`.
  - **Request Body:**
    ```json
    {
      "companyName": "Somya Touch Laminate Pvt. Ltd.",
      "voucherType": "Sales",
      "voucherNo": "INV-ST-1024",
      "voucherDate": "2026-12-15",
      "partyLedger": "Shreeji Ply & Laminate Hub",
      "counterLedger": "Sales - Decorative Laminates 18%",
      "amount": 155366,
      "gstAmount": 23166,
      "narration": "Decorative laminate wholesale invoice"
    }
    ```
  - **Response:** `{ "ok": true, "xml": "<ENVELOPE>...</ENVELOPE>" }`

- **`POST /api/tally/verify-response`**
  - Strictly parses TallyPrime XML response. Only marks a voucher as **Verified Synced** if `ERRORS === 0` AND (`CREATED >= 1` OR `ALTERED >= 1`).
  - **Request Body:**
    ```json
    {
      "responseXml": "<RESPONSE><CREATED>1</CREATED><ALTERED>0</ALTERED><ERRORS>0</ERRORS></RESPONSE>"
    }
    ```
  - **Response:**
    ```json
    {
      "ok": true,
      "verified": true,
      "created": 1,
      "altered": 0,
      "errors": 0,
      "message": "Verified by TallyPrime (Created: 1, Altered: 0, Errors: 0)"
    }
    ```

## 3. Cloud Persistence (Firebase Firestore)
- Real-time operational state is sharded across `/erpStateShards/{shardId}`.
- Strictly immutable append-only audit collections (`allow update, delete: if false` in `firestore.rules`):
  - `/erpProductionEvents/{eventId}`
  - `/erpQrScanLogs/{logId}`
  - `/erpTallySyncLogs/{logId}`
  - `/erpAuditLogs/{logId}`
