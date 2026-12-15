export type UiLanguage = 'hi' | 'en';

export interface BiText {
  hi: string;
  en: string;
}

export function tx(lang: UiLanguage, hi: string, en: string): string {
  return lang === 'hi' ? hi : en;
}

export const MODULE_LABELS: Record<string, BiText> = {
  dashboard: { hi: 'मुख्य डैशबोर्ड', en: 'Main Dashboard' },
  purchase_mgmt: { hi: 'खरीद प्रबंधन (PO)', en: 'Purchase Management' },
  raw_materials: { hi: 'कच्चा माल स्टोर (GRN)', en: 'Raw Material Store' },
  inventory_godowns: { hi: '4-गोदाम इन्वेंटरी', en: '4-Godown Inventory' },
  design_master: { hi: 'डिज़ाइन मास्टर (फोल्डर)', en: 'Design Master' },
  production_workflow: { hi: '13-चरणीय उत्पादन', en: '13-Step Production' },
  resin_kitchen: { hi: 'रेज़िन किचन (PF / MF)', en: 'Resin Kitchen' },
  impregnation_ac: { hi: 'ड्रायर लाइन व AC रूम', en: 'Dryer Lines & AC Room' },
  hot_press: { hi: 'हाइड्रोलिक हॉट प्रेस', en: 'Hydraulic Hot Press' },
  qr_traceability: { hi: 'QR व बंडल ट्रेसेबिलिटी', en: 'QR & Bundle Traceability' },
  sorting_qc: { hi: '5-ग्रेड सॉर्टिंग व QC', en: '5-Grade Sorting & QC' },
  warehouse: { hi: 'लाइव स्टॉक (गोदाम)', en: 'Live Stock (Godown)' },
  party_sales: { hi: 'पार्टी व डीलर डायरेक्टरी', en: 'Party & Dealer Directory' },
  wholesale_orders: { hi: 'ऑर्डर व 9-चरण डिस्पैच', en: 'Orders & 9-Stage Dispatch' },
  tally_sync: { hi: 'टैली प्राइम सिंक', en: 'TallyPrime Sync' },
  employees_hr: { hi: 'कर्मचारी व उपस्थिति (HR)', en: 'Employees & Attendance' },
  reports_center: { hi: 'रिपोर्ट्स (PDF / Excel)', en: 'Reports Center' },
  users_permissions: { hi: 'यूज़र, रोल व ऑडिट', en: 'Users, Roles & Audit' },
  settings: { hi: 'सेटिंग्स (मास्टर व बैकअप)', en: 'Settings & Master Config' },
};

export const NAV_GROUP_LABELS: Record<string, BiText> = {
  overview: { hi: 'अवलोकन व मास्टर', en: 'Overview & Master' },
  purchase_stock: { hi: 'खरीद व 4-गोदाम स्टॉक', en: 'Purchase & 4-Godown Stock' },
  production_qr: { hi: 'उत्पादन, प्रेस व QR', en: 'Production, Press & QR' },
  sales_accounts: { hi: 'पार्टी, ऑर्डर व डिस्पैच', en: 'Parties, Orders & Dispatch' },
  admin_hr: { hi: 'कर्मचारी, रिपोर्ट व एडमिन', en: 'HR, Reports & Admin' },
};

export const PRODUCTION_STEPS_13: {
  step: number;
  key: string;
  hi: string;
  en: string;
  department: string;
}[] = [
  { step: 1, key: 'md_paper_order', hi: '1. MD पेपर ऑर्डर', en: '1. MD Paper Order', department: 'Purchase & MD Desk' },
  { step: 2, key: 'stock_godown', hi: '2. स्टॉक गोदाम', en: '2. Stock Godown', department: 'Stock Godown' },
  { step: 3, key: 'wrapping', hi: '3. रैपिंग', en: '3. Wrapping', department: 'Wrapping Section' },
  { step: 4, key: 'press_manager', hi: '4. प्रेस मैनेजर प्लान', en: '4. Press Manager', department: 'Press Planning' },
  { step: 5, key: 'ac_room', hi: '5. AC रूम स्टोरेज', en: '5. AC Room', department: 'AC Room' },
  { step: 6, key: 'dryer_dept', hi: '6. ड्रायर विभाग', en: '6. Dryer Department', department: 'Dryer Lines' },
  { step: 7, key: 'roll_inspection', hi: '7. रोल इंस्पेक्शन', en: '7. Roll Inspection', department: 'Roll QC' },
  { step: 8, key: 'press_loading', hi: '8. प्रेस लोडिंग', en: '8. Press Loading', department: 'Hydraulic Hot Press' },
  { step: 9, key: 'cutting', hi: '9. कटिंग व सैंडिंग', en: '9. Cutting', department: 'Cutting & Sanding' },
  { step: 10, key: 'sorting', hi: '10. 5-ग्रेड सॉर्टिंग', en: '10. Sorting', department: 'Sorting Floor' },
  { step: 11, key: 'quality_check', hi: '11. क्वालिटी चेक (QC)', en: '11. Quality Check', department: 'Quality Lab' },
  { step: 12, key: 'packing', hi: '12. पैकिंग व बंडल', en: '12. Packing', department: 'Packing Bay' },
  { step: 13, key: 'dispatch', hi: '13. डिस्पैच (रवानगी)', en: '13. Dispatch', department: 'Dispatch Gate' },
];

export const DISPATCH_STAGES_9: {
  stage: number;
  key: string;
  hi: string;
  en: string;
}[] = [
  { stage: 1, key: 'Order Received', hi: '1. ऑर्डर प्राप्त', en: '1. Order Received' },
  { stage: 2, key: 'Stock Verification', hi: '2. स्टॉक सत्यापन', en: '2. Stock Verification' },
  { stage: 3, key: 'Production Pending', hi: '3. उत्पादन प्रतीक्षारत', en: '3. Production Pending' },
  { stage: 4, key: 'Production Completed', hi: '4. उत्पादन पूर्ण', en: '4. Production Completed' },
  { stage: 5, key: 'Quality Checked', hi: '5. क्वालिटी जांच पूर्ण', en: '5. Quality Checked' },
  { stage: 6, key: 'Packing Completed', hi: '6. पैकिंग पूर्ण', en: '6. Packing Completed' },
  { stage: 7, key: 'Ready to Dispatch', hi: '7. डिस्पैच हेतु तैयार', en: '7. Ready to Dispatch' },
  { stage: 8, key: 'Dispatched', hi: '8. डिस्पैच हो गया', en: '8. Dispatched' },
  { stage: 9, key: 'Delivered', hi: '9. डिलीवर हो गया', en: '9. Delivered' },
];

export const GODOWN_TYPES_4: {
  code: 'stock_godown' | 'roll_godown' | 'raw_material_godown' | 'ac_room';
  hi: string;
  en: string;
  climate: string;
}[] = [
  { code: 'stock_godown', hi: 'स्टॉक गोदाम (तैयार शीट)', en: 'Stock Godown', climate: 'Ambient · Dry Rack' },
  { code: 'roll_godown', hi: 'रोल गोदाम (क्राफ्ट व डिज़ाइन रोल)', en: 'Roll Godown', climate: 'Ambient · Pallet Bay' },
  { code: 'raw_material_godown', hi: 'कच्चा माल गोदाम (केमिकल/प्लेट)', en: 'Raw Material Godown', climate: 'Chemical Safe Zone' },
  { code: 'ac_room', hi: 'AC रूम (ट्रीटेड डिज़ाइन व टिश्यू)', en: 'AC Room', climate: '18–22°C · 40–48% RH' },
];
