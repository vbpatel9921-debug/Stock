# SOMYA TOUCH ERP — Manufacturing & Wholesale ERP

Complete enterprise manufacturing ERP built for **Somya Touch Laminate Pvt. Ltd. (Morbi, Gujarat, India)**.

## Key Features
- **Hindi Default UI + Instant Bilingual Switch (`हिन्दी / EN`)**: Dark Navy Blue (`#0F172A`), White, Slate, and Gold (`#D97706`) industrial interface.
- **Google Admin Sign-In + System-Managed Staff Accounts**:
  - Super Admin signs in via **Google Sign-In** (automatically connecting real-time Firebase Cloud Firestore sync).
  - Inside **यूज़र, रोल व ऑडिट (Users, Roles & Audit)**, Admin sets/updates their own Email & Password and creates/manages staff accounts across **12 Official Roles** (`Super Admin`, `Factory Manager`, `Purchase Manager`, `Production Manager`, `Press Operator`, `Dryer Supervisor`, `Stock Manager`, `Quality Manager`, `Dispatch Manager`, `Accountant`, `Sales Executive`, `HR Manager`) with granular 18-module access control.
- **Purchase Management & Raw Material Store**: 4 Purchase Categories (`Chemical Purchase`, `Design Roll Purchase`, `Control Purchase`, `Raw Material Purchase`), PO Approval Gate, GRN auto-stock update, and Supplier Ledger.
- **4-Godown Inventory Management**: `Stock Godown`, `Roll Godown`, `Raw Material Godown`, and `AC Room` (18–22°C, 40–48% RH) with Stock In/Out/Transfer/Adjustment/Damaged/Reserved tracking.
- **13-Step Decorative Laminate Production Workflow**: MD Paper Order → Stock Godown → Wrapping → Press Manager → AC Room → Dryer Department → Roll Inspection → Press Loading → Cutting → Sorting → Quality Check → Packing → Dispatch, alongside dedicated Resin Kitchen (PF/MF), Kraft & Design Dryer Lines, Auto-BOM Hot Press, and 5-Grade QC Sorting.
- **Exact 50mm × 25mm Thermal QR & Bundle Traceability**:
  - Supports both structured Load QR (`ST-P01-YYMMDD-001`) and Blind/Confidential opaque tokens (`STL-XXXX-XXX`) so outsiders cannot read manufacturing dates.
  - Print exact **50mm × 25mm** vector thermal PDF labels, Bundle QR labels (`BDL-YYMMDD-XXX`) with partial-dispatch sheet reconciliation, camera QR scanner, immutable event timeline, and authorized correction logs.
- **Party Management, Separate CASH & BILLING Ledgers, and 9-Stage Dispatch**: Dealer/Wholesaler/Customer/Supplier master, quotations, rate lists, WhatsApp order copy, and printable Gate Pass / Delivery Challan.
- **TallyPrime XML Integration**: Ledger & GST mapping, Financial Approval Gate, XML builder, strict `<CREATED>/<ALTERED>/<ERRORS>` XML verification, and localhost-only Windows bridge connector (`/tally-connector/somya-tally-bridge.ts`).
- **Employee HR & Reports Center**: Attendance, shifts, salary calculation, and 13 PDF/CSV reports.

## Local Development
```bash
npm install
npm run dev
```

## Documentation
- API Reference: `docs/API.md`
- Windows TallyPrime Bridge Setup: `docs/WINDOWS_TALLY_SETUP.md`
- PostgreSQL / Prisma Reference Schema (30 tables): `prisma/schema.prisma`
