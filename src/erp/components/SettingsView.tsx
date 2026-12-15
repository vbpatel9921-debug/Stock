import React, { useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  Cloud,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Sliders,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import { downloadCsv, downloadJsonBackup } from '../exportUtils';
import { tx, type UiLanguage } from '../i18n';

interface SettingsViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang: UiLanguage;
}

type DeleteSectionKey =
  | 'stock'
  | 'orders'
  | 'production'
  | 'raw_materials'
  | 'designs'
  | 'parties'
  | 'logs';

export const SettingsView: React.FC<SettingsViewProps> = ({ store, onNotify, lang }) => {
  const {
    state,
    masterSettings,
    cloudSyncStatus,
    updateMasterSettings,
    deleteSelectedData,
    clearAllData,
    importJsonState,
    resetDemoData,
    syncNowToCloud,
  } = store;

  const [activeTab, setActiveTab] = useState<'masters' | 'gsm' | 'backup' | 'delete'>('masters');

  // Add inputs for Master Lists
  const [newCategory, setNewCategory] = useState('');
  const [newThickness, setNewThickness] = useState('');
  const [newThicknessBom, setNewThicknessBom] = useState('4.5');
  const [newFinish, setNewFinish] = useState('');
  const [newTissueGsm, setNewTissueGsm] = useState('');
  const [newKraftGsm, setNewKraftGsm] = useState('');

  // Inline Edit state
  const [editing, setEditing] = useState<{
    group: 'categories' | 'thicknesses' | 'finishes' | 'tissueGsm' | 'kraftGsm';
    index: number;
    value: string;
    bomValue?: string;
  } | null>(null);

  // Backup / Sync states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Delete section states
  const [selectedSections, setSelectedSections] = useState<DeleteSectionKey[]>([]);
  const [confirmSelectiveDelete, setConfirmSelectiveDelete] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmResetSample, setConfirmResetSample] = useState(false);

  const saveSettings = (patch: Partial<typeof masterSettings>, customMsg?: string) => {
    const res = updateMasterSettings(patch);
    onNotify(res.ok ? customMsg || res.message || 'Saved.' : res.error || 'Error', res.ok ? 'success' : 'error');
  };

  // --- Category CRUD ---
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCategory.trim();
    if (!val) return;
    if (masterSettings.categories.some((c) => c.toLowerCase() === val.toLowerCase())) {
      onNotify(tx(lang, `"${val}" पहले से मौजूद है।`, `"${val}" already exists.`), 'error');
      return;
    }
    saveSettings(
      { categories: [...masterSettings.categories, val] },
      tx(lang, `नई कैटेगरी "${val}" जोड़ दी गई।`, `Added category "${val}".`)
    );
    setNewCategory('');
  };

  const handleDeleteCategory = (cat: string) => {
    if (masterSettings.categories.length <= 1) {
      onNotify(tx(lang, 'कम से कम 1 कैटेगरी रहना ज़रूरी है।', 'At least 1 category must remain.'), 'error');
      return;
    }
    saveSettings(
      { categories: masterSettings.categories.filter((c) => c !== cat) },
      tx(lang, `कैटेगरी "${cat}" हटा दी गई।`, `Removed category "${cat}".`)
    );
  };

  // --- Thickness CRUD ---
  const handleAddThickness = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newThickness.trim();
    if (!raw) return;
    const val = /^\d+(\.\d+)?$/.test(raw) ? `${raw}mm` : raw;
    if (masterSettings.thicknesses.some((t) => t.toLowerCase() === val.toLowerCase())) {
      onNotify(tx(lang, `"${val}" पहले से मौजूद है।`, `"${val}" already exists.`), 'error');
      return;
    }
    const bom = Math.max(0.5, Number(newThicknessBom) || 4.5);
    saveSettings(
      {
        thicknesses: [...masterSettings.thicknesses, val],
        thicknessKraftBom: { ...masterSettings.thicknessKraftBom, [val]: bom },
      },
      tx(lang, `नई थिकनेस "${val}" (${bom} Kraft/sh) जोड़ दी गई।`, `Added thickness "${val}".`)
    );
    setNewThickness('');
  };

  const handleDeleteThickness = (th: string) => {
    if (masterSettings.thicknesses.length <= 1) {
      onNotify(tx(lang, 'कम से कम 1 थिकनेस रहना ज़रूरी है।', 'At least 1 thickness must remain.'), 'error');
      return;
    }
    const nextBom = { ...masterSettings.thicknessKraftBom };
    delete nextBom[th];
    saveSettings(
      {
        thicknesses: masterSettings.thicknesses.filter((t) => t !== th),
        thicknessKraftBom: nextBom,
      },
      tx(lang, `थिकनेस "${th}" हटा दी गई।`, `Removed thickness "${th}".`)
    );
  };

  // --- Finish CRUD ---
  const handleAddFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newFinish.trim();
    if (!val) return;
    if (masterSettings.finishes.some((f) => f.toLowerCase() === val.toLowerCase())) {
      onNotify(tx(lang, `"${val}" पहले से मौजूद है।`, `"${val}" already exists.`), 'error');
      return;
    }
    saveSettings(
      { finishes: [...masterSettings.finishes, val] },
      tx(lang, `नई फ़िनिश "${val}" जोड़ दी गई।`, `Added finish "${val}".`)
    );
    setNewFinish('');
  };

  const handleDeleteFinish = (fin: string) => {
    if (masterSettings.finishes.length <= 1) {
      onNotify(tx(lang, 'कम से कम 1 फ़िनिश रहना ज़रूरी है।', 'At least 1 finish must remain.'), 'error');
      return;
    }
    saveSettings(
      { finishes: masterSettings.finishes.filter((f) => f !== fin) },
      tx(lang, `फ़िनिश "${fin}" हटा दी गई।`, `Removed finish "${fin}".`)
    );
  };

  // --- GSM CRUD (28 GSM Tissue/Overlay + Kraft GSM) ---
  const handleAddTissueGsm = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(newTissueGsm));
    if (!Number.isFinite(num) || num <= 0) {
      onNotify(tx(lang, 'कृपया मान्य GSM संख्या दर्ज करें (जैसे 28)।', 'Enter a valid GSM number (e.g. 28).'), 'error');
      return;
    }
    if (masterSettings.tissueOverlayGsmOptions.includes(num)) {
      onNotify(tx(lang, `${num} GSM पहले से सूची में है।`, `${num} GSM already exists.`), 'error');
      return;
    }
    saveSettings(
      { tissueOverlayGsmOptions: [...masterSettings.tissueOverlayGsmOptions, num].sort((a, b) => a - b) },
      tx(lang, `${num} GSM टिश्यू/ओवरले सूची में जुड़ गया।`, `Added ${num} GSM to Tissue/Overlay list.`)
    );
    setNewTissueGsm('');
  };

  const handleDeleteTissueGsm = (gsm: number) => {
    if (masterSettings.tissueOverlayGsmOptions.length <= 1) {
      onNotify(tx(lang, 'कम से कम 1 GSM विकल्प रहना ज़रूरी है।', 'At least 1 GSM option must remain.'), 'error');
      return;
    }
    const nextList = masterSettings.tissueOverlayGsmOptions.filter((g) => g !== gsm);
    const nextDefault =
      masterSettings.defaultTissueGsm === gsm ? nextList[0] : masterSettings.defaultTissueGsm;
    saveSettings(
      { tissueOverlayGsmOptions: nextList, defaultTissueGsm: nextDefault },
      tx(lang, `${gsm} GSM हटा दिया गया।`, `Removed ${gsm} GSM.`)
    );
  };

  const handleAddKraftGsm = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(newKraftGsm));
    if (!Number.isFinite(num) || num <= 0) {
      onNotify(tx(lang, 'कृपया मान्य क्राफ्ट GSM दर्ज करें (जैसे 145, 170)।', 'Enter a valid Kraft GSM (e.g. 145, 170).'), 'error');
      return;
    }
    if (masterSettings.kraftGsmOptions.includes(num)) {
      onNotify(tx(lang, `${num} GSM पहले से सूची में है।`, `${num} GSM already exists.`), 'error');
      return;
    }
    saveSettings(
      { kraftGsmOptions: [...masterSettings.kraftGsmOptions, num].sort((a, b) => a - b) },
      tx(lang, `${num} GSM क्राफ्ट सूची में जुड़ गया।`, `Added ${num} GSM to Kraft list.`)
    );
    setNewKraftGsm('');
  };

  const handleDeleteKraftGsm = (gsm: number) => {
    if (masterSettings.kraftGsmOptions.length <= 1) {
      onNotify(tx(lang, 'कम से कम 1 क्राफ्ट GSM रहना ज़रूरी है।', 'At least 1 Kraft GSM must remain.'), 'error');
      return;
    }
    saveSettings(
      { kraftGsmOptions: masterSettings.kraftGsmOptions.filter((g) => g !== gsm) },
      tx(lang, `${gsm} GSM हटा दिया गया।`, `Removed ${gsm} GSM.`)
    );
  };

  // --- Inline Edit Commit ---
  const commitEdit = () => {
    if (!editing) return;
    const val = editing.value.trim();
    if (!val) {
      setEditing(null);
      return;
    }

    if (editing.group === 'categories') {
      const next = masterSettings.categories.map((item, idx) => (idx === editing.index ? val : item));
      saveSettings({ categories: next }, tx(lang, 'कैटेगरी अपडेट हो गई।', 'Category updated.'));
    } else if (editing.group === 'thicknesses') {
      const oldKey = masterSettings.thicknesses[editing.index];
      const nextVal = /^\d+(\.\d+)?$/.test(val) ? `${val}mm` : val;
      const next = masterSettings.thicknesses.map((item, idx) => (idx === editing.index ? nextVal : item));
      const nextBom = { ...masterSettings.thicknessKraftBom };
      const parsedBom = Math.max(0.5, Number(editing.bomValue) || nextBom[oldKey] || 4.5);
      delete nextBom[oldKey];
      nextBom[nextVal] = parsedBom;
      saveSettings(
        { thicknesses: next, thicknessKraftBom: nextBom },
        tx(lang, 'थिकनेस व Kraft BOM अपडेट हो गया।', 'Thickness updated.')
      );
    } else if (editing.group === 'finishes') {
      const next = masterSettings.finishes.map((item, idx) => (idx === editing.index ? val : item));
      saveSettings({ finishes: next }, tx(lang, 'फ़िनिश अपडेट हो गई।', 'Finish updated.'));
    } else if (editing.group === 'tissueGsm') {
      const num = Math.round(Number(val));
      if (!Number.isFinite(num) || num <= 0) return;
      const oldVal = masterSettings.tissueOverlayGsmOptions[editing.index];
      const next = masterSettings.tissueOverlayGsmOptions
        .map((item, idx) => (idx === editing.index ? num : item))
        .sort((a, b) => a - b);
      const nextDefault = masterSettings.defaultTissueGsm === oldVal ? num : masterSettings.defaultTissueGsm;
      saveSettings(
        { tissueOverlayGsmOptions: next, defaultTissueGsm: nextDefault },
        tx(lang, `GSM ${oldVal} → ${num} अपडेट हो गया।`, `Updated GSM ${oldVal} -> ${num}.`)
      );
    } else if (editing.group === 'kraftGsm') {
      const num = Math.round(Number(val));
      if (!Number.isFinite(num) || num <= 0) return;
      const next = masterSettings.kraftGsmOptions
        .map((item, idx) => (idx === editing.index ? num : item))
        .sort((a, b) => a - b);
      saveSettings({ kraftGsmOptions: next }, tx(lang, 'क्राफ्ट GSM अपडेट हो गया।', 'Kraft GSM updated.'));
    }

    setEditing(null);
  };

  // --- Database Export / Import / Backup ---
  const handleCloudSync = async () => {
    setSyncing(true);
    const res = await syncNowToCloud();
    setSyncing(false);
    onNotify(res.ok ? res.message || 'Cloud synced.' : res.error || 'Sync failed.', res.ok ? 'success' : 'error');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importJsonState(String(reader.result || ''));
      onNotify(res.ok ? res.message || 'Database restored.' : res.error || 'Import failed.', res.ok ? 'success' : 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportTableCsv = (table: 'stock' | 'designs' | 'raw_materials' | 'orders' | 'parties' | 'press_qr') => {
    const today = new Date().toISOString().slice(0, 10);
    if (table === 'stock') {
      downloadCsv(
        `SomyaTouch_LiveStock_${today}.csv`,
        ['Folder', 'DesignCode', 'DesignName', 'Category', 'Thickness', 'Finish', 'Grade', 'LooseSheets', 'OrderReadySheets', 'TotalSheets', 'RackLocation'],
        state.warehouseStock.map((w) => [
          w.folder, w.designCode, w.designName, w.category, w.thickness, w.finish, w.grade,
          w.godownLooseSheets, w.orderReadySheets, w.godownLooseSheets + w.orderReadySheets, w.rackLocation,
        ])
      );
    } else if (table === 'designs') {
      downloadCsv(
        `SomyaTouch_Designs_${today}.csv`,
        ['DesignCode', 'DesignName', 'Folder', 'Category', 'Thicknesses', 'Finishes', 'TissueRequired', 'Status'],
        state.designs.map((d) => [
          d.designCode, d.designName, d.folder, d.category,
          d.allowedThicknesses.join(' | '), d.availableFinishes.join(' | '), d.tissueRequired ? 'Yes' : 'No', d.status,
        ])
      );
    } else if (table === 'raw_materials') {
      downloadCsv(
        `SomyaTouch_RawMaterials_${today}.csv`,
        ['SKU', 'Name', 'Category', 'StorageZone', 'StockQty', 'Unit', 'ReorderLevel', 'GSM', 'RollBatchNo', 'Supplier'],
        state.rawMaterials.map((m) => [
          m.sku, m.name, m.category, m.storageZone, m.stockQty, m.unit, m.reorderLevel, m.gsm || '', m.rollBatchNo || '', m.supplier,
        ])
      );
    } else if (table === 'orders') {
      downloadCsv(
        `SomyaTouch_Orders_${today}.csv`,
        ['OrderNo', 'Date', 'PartyName', 'Folder', 'Status', 'DispatchStage', 'TotalSheets', 'VehicleNo', 'Transport'],
        state.orders.map((o) => [
          o.orderNo, o.date, o.partyName, o.folder, o.status, o.dispatchStage9 || '',
          o.items.reduce((s, i) => s + i.quantity, 0), o.vehicleNo || '', o.transportName || '',
        ])
      );
    } else if (table === 'parties') {
      downloadCsv(
        `SomyaTouch_Parties_${today}.csv`,
        ['Code', 'Name', 'Type', 'City', 'Phone', 'GSTIN'],
        state.parties.map((p) => [p.code, p.name, p.partyType, p.city, p.phone, p.gstin || ''])
      );
    } else if (table === 'press_qr') {
      downloadCsv(
        `SomyaTouch_PressQR_${today}.csv`,
        ['LoadQR', 'Token', 'Date', 'PressNo', 'LoadNo', 'DesignCode', 'Thickness', 'Finish', 'OutputQty', 'Status'],
        state.qrStickers.map((q) => [
          q.loadQrId || '', q.token, q.productionDate, q.pressNo, q.loadNo, q.designCode, q.thickness, q.finish, q.outputQty || '', q.status,
        ])
      );
    }
    onNotify(tx(lang, 'Excel / CSV डेटा डाउनलोड हो गया।', 'CSV table exported.'), 'success');
  };

  const toggleSection = (sec: DeleteSectionKey) => {
    setSelectedSections((prev) =>
      prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec]
    );
  };

  const DELETE_SECTIONS: { key: DeleteSectionKey; hi: string; en: string; count: number }[] = [
    { key: 'stock', hi: 'लाइव गोदाम स्टॉक व 4-गोदाम मूवमेंट', en: 'Live Godown Stock & 4-Godown Movements', count: state.warehouseStock.length + state.godownStocks.length },
    { key: 'orders', hi: 'होलसेल ऑर्डर, डिस्पैच व कोटेशन', en: 'Wholesale Orders, Dispatch & Quotations', count: state.orders.length + state.quotations.length },
    { key: 'production', hi: 'उत्पादन, रेज़िन, ड्रायर, AC रूम, प्रेस, QC व QR', en: 'Production, Resin, Dryer, AC Room, Press, QC & QR', count: state.pressBatches.length + state.qrStickers.length + state.productionJobs.length },
    { key: 'raw_materials', hi: 'कच्चा माल स्टोर, GRN व परचेज़ ऑर्डर (PO)', en: 'Raw Materials, GRNs & Purchase Orders', count: state.rawMaterials.length + state.purchaseOrders.length },
    { key: 'designs', hi: 'डिज़ाइन मास्टर व कैटलॉग फ़ोल्डर', en: 'Design Master & Catalog Folders', count: state.designs.length + state.folders.length },
    { key: 'parties', hi: 'पार्टी डायरेक्टरी, टैली मैपिंग व कर्मचारी/HR', en: 'Parties, Tally Queue & Employees/HR', count: state.parties.length + state.employees.length },
    { key: 'logs', hi: 'ऑडिट लॉग, QR स्कैन लॉग व इवेंट हिस्ट्री', en: 'Audit Logs, QR Scan Logs & Event History', count: state.auditLogs.length + state.qrScanLogs.length },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'सिस्टम सेटिंग्स व मास्टर कंट्रोल', 'System Settings & Master Control')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {tx(lang, 'सेटिंग्स: कैटेगरी, थिकनेस, फ़िनिश, GSM, बैकअप व डेटा डिलीट', 'Settings: Masters, GSM, Backup & Data Control')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {tx(
              lang,
              'यहाँ से नई कैटेगरी, थिकनेस, फ़िनिश और 28 GSM/क्राफ्ट GSM जोड़ें या बदलें — सभी बदलाव पूरे ERP में तुरंत लागू होंगे।',
              'Add, edit, or remove Categories, Thicknesses, Finishes, and GSM options (including 28 GSM). Changes apply live across the entire ERP.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            downloadJsonBackup(state);
            onNotify(tx(lang, 'पूरा डेटाबेस बैकअप डाउनलोड हो गया।', 'Full database JSON downloaded.'), 'success');
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-amber-400" />
          {tx(lang, 'पूरा डेटाबेस डाउनलोड (JSON)', 'Download Full Database')}
        </button>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('masters')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'masters'
              ? 'bg-[#0F172A] text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Sliders className="h-3.5 w-3.5 text-amber-400" />
          {tx(lang, 'कैटेगरी, थिकनेस व फ़िनिश', 'Categories, Thicknesses & Finishes')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('gsm')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'gsm'
              ? 'bg-[#0F172A] text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Layers className="h-3.5 w-3.5 text-emerald-400" />
          {tx(lang, `GSM मैनेजर (${masterSettings.defaultTissueGsm} GSM व क्राफ्ट)`, `GSM Manager (${masterSettings.defaultTissueGsm} GSM & Kraft)`)}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('backup')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'backup'
              ? 'bg-[#0F172A] text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Database className="h-3.5 w-3.5 text-sky-400" />
          {tx(lang, 'डेटाबेस डाउनलोड, एक्सपोर्ट/इम्पोर्ट व बैकअप', 'Database Download, Export/Import & Backup')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('delete')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'delete'
              ? 'bg-rose-700 text-white'
              : 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {tx(lang, 'डेटा डिलीट कंट्रोल', 'Data Delete Controls')}
        </button>
      </div>

      {/* TAB 1: CATEGORIES, THICKNESSES & FINISHES */}
      {activeTab === 'masters' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* 1. Categories */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  {tx(lang, '1. कैटेगरी (Categories)', '1. Categories')}
                </h2>
                <span className="font-mono text-xs font-bold text-slate-500">
                  {masterSettings.categories.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {tx(lang, 'डिज़ाइन मास्टर, कच्चा माल व लाइव स्टॉक में उपयोग होने वाली श्रेणियाँ।', 'Used in Design Master, Raw Materials, and Live Stock.')}
              </p>

              <form onSubmit={handleAddCategory} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder={tx(lang, 'जैसे: Marble, Metallic, Acrylic...', 'e.g. Marble, Metallic...')}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5 text-amber-400" />
                  {tx(lang, 'जोड़ें', 'Add')}
                </button>
              </form>

              <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {masterSettings.categories.map((cat, idx) => {
                  const isEd = editing?.group === 'categories' && editing.index === idx;
                  return (
                    <div key={`${cat}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      {isEd ? (
                        <input
                          type="text"
                          autoFocus
                          value={editing.value}
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
                          className="flex-1 rounded border border-amber-500 px-2 py-1 text-xs font-semibold"
                        />
                      ) : (
                        <span className="font-semibold text-slate-800">{cat}</span>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        {isEd ? (
                          <>
                            <button type="button" onClick={commitEdit} className="rounded p-1 text-emerald-700 hover:bg-emerald-50">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditing({ group: 'categories', index: idx, value: cat })}
                              className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. All Thicknesses (+ Kraft BOM sheets/sheet) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  {tx(lang, '2. ऑल थिकनेस (All Thicknesses)', '2. All Thicknesses')}
                </h2>
                <span className="font-mono text-xs font-bold text-slate-500">
                  {masterSettings.thicknesses.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {tx(lang, 'नई मोटाई (जैसे 1.00mm, 1.25mm) व प्रति शीट क्राफ्ट BOM सेट करें।', 'Add new thicknesses (e.g. 1.00mm, 1.25mm) and Kraft sheets/sheet BOM.')}
              </p>

              <form onSubmit={handleAddThickness} className="mt-3 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newThickness}
                    onChange={(e) => setNewThickness(e.target.value)}
                    placeholder={tx(lang, 'जैसे: 1.00mm, 1.25mm', 'e.g. 1.00mm')}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={newThicknessBom}
                    onChange={(e) => setNewThicknessBom(e.target.value)}
                    title={tx(lang, 'प्रति शीट क्राफ्ट पेपर', 'Kraft sheets per sheet')}
                    placeholder="Kraft"
                    className="w-20 rounded-lg border border-slate-300 px-2 py-2 font-mono text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5 text-amber-400" />
                    {tx(lang, 'जोड़ें', 'Add')}
                  </button>
                </div>
                <div className="text-[11px] text-slate-400">
                  {tx(lang, 'दूसरा बॉक्स = हॉट प्रेस के लिए Kraft/Sheet (जैसे 0.92mm → 5.5)', 'Second box = Hot Press Kraft sheets/sheet (e.g. 0.92mm -> 5.5)')}
                </div>
              </form>

              <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {masterSettings.thicknesses.map((th, idx) => {
                  const isEd = editing?.group === 'thicknesses' && editing.index === idx;
                  const bomVal = masterSettings.thicknessKraftBom[th] ?? 4.5;
                  return (
                    <div key={`${th}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      {isEd ? (
                        <div className="flex flex-1 items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={editing.value}
                            onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                            onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
                            className="w-24 rounded border border-amber-500 px-2 py-1 font-mono text-xs font-semibold"
                          />
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={editing.bomValue ?? String(bomVal)}
                            onChange={(e) => setEditing({ ...editing, bomValue: e.target.value })}
                            className="w-16 rounded border border-slate-300 px-1.5 py-1 font-mono text-xs"
                          />
                        </div>
                      ) : (
                        <div>
                          <span className="font-mono font-bold text-slate-900">{th}</span>
                          <span className="ml-2 font-mono text-[11px] text-slate-400">
                            ({bomVal} Kraft/sh)
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        {isEd ? (
                          <>
                            <button type="button" onClick={commitEdit} className="rounded p-1 text-emerald-700 hover:bg-emerald-50">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setEditing({
                                  group: 'thicknesses',
                                  index: idx,
                                  value: th,
                                  bomValue: String(bomVal),
                                })
                              }
                              className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteThickness(th)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Available Finishes */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  {tx(lang, '3. अवेलेबल फ़िनिश (Finishes)', '3. Available Finishes')}
                </h2>
                <span className="font-mono text-xs font-bold text-slate-500">
                  {masterSettings.finishes.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {tx(lang, 'डिज़ाइन, मोल्ड प्लेट, हॉट प्रेस, ऑर्डर व लाइव स्टॉक की सभी फ़िनिश।', 'Available across Designs, Mold Plates, Hot Press, Orders & Live Stock.')}
              </p>

              <form onSubmit={handleAddFinish} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newFinish}
                  onChange={(e) => setNewFinish(e.target.value)}
                  placeholder={tx(lang, 'जैसे: Suede, Matte, Zero Gloss...', 'e.g. Suede, Matte, Texture...')}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5 text-amber-400" />
                  {tx(lang, 'जोड़ें', 'Add')}
                </button>
              </form>

              <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {masterSettings.finishes.map((fin, idx) => {
                  const isEd = editing?.group === 'finishes' && editing.index === idx;
                  return (
                    <div key={`${fin}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      {isEd ? (
                        <input
                          type="text"
                          autoFocus
                          value={editing.value}
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
                          className="flex-1 rounded border border-amber-500 px-2 py-1 text-xs font-semibold"
                        />
                      ) : (
                        <span className="font-semibold text-slate-800">{fin}</span>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        {isEd ? (
                          <>
                            <button type="button" onClick={commitEdit} className="rounded p-1 text-emerald-700 hover:bg-emerald-50">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditing({ group: 'finishes', index: idx, value: fin })}
                              className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFinish(fin)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GSM MANAGER (28 GSM TISSUE / OVERLAY & KRAFT PAPER GSM) */}
      {activeTab === 'gsm' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Tissue / Overlay & Design Paper GSM (28 GSM manager) */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {tx(lang, 'टिश्यू / ओवरले व डिज़ाइन पेपर GSM (28 GSM मैनेजर)', 'Tissue / Overlay & Design Paper GSM (28 GSM Manager)')}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {tx(
                    lang,
                    'यहाँ से 28 GSM टिश्यू / ओवरले व डिज़ाइन पेपर के सभी GSM विकल्प जोड़ें, बदलें या डिफ़ॉल्ट टिश्यू GSM चुनें।',
                    'Manage 28 GSM Tissue/Overlay and Design Paper GSM options, and choose the default Tissue GSM used across Raw Material Store & AC Room.'
                  )}
                </p>
              </div>
              <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 whitespace-nowrap">
                {tx(lang, 'डिफ़ॉल्ट:', 'Default:')} {masterSettings.defaultTissueGsm} GSM
              </span>
            </div>

            <form onSubmit={handleAddTissueGsm} className="flex gap-2">
              <input
                type="number"
                min="10"
                max="300"
                value={newTissueGsm}
                onChange={(e) => setNewTissueGsm(e.target.value)}
                placeholder={tx(lang, 'नया GSM लिखें (जैसे: 26, 28, 32, 75)', 'Add GSM (e.g. 26, 28, 32, 75)')}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5 text-amber-400" />
                {tx(lang, 'GSM जोड़ें', 'Add GSM')}
              </button>
            </form>

            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {masterSettings.tissueOverlayGsmOptions.map((gsm, idx) => {
                const isEd = editing?.group === 'tissueGsm' && editing.index === idx;
                const isDefault = masterSettings.defaultTissueGsm === gsm;
                return (
                  <div key={`${gsm}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    {isEd ? (
                      <input
                        type="number"
                        autoFocus
                        min="10"
                        max="300"
                        value={editing.value}
                        onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                        onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
                        className="w-28 rounded border border-amber-500 px-2 py-1 font-mono text-xs font-bold"
                      />
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">{gsm} GSM</span>
                        {isDefault && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                            {tx(lang, 'डिफ़ॉल्ट टिश्यू', 'Default Tissue')}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      {!isDefault && !isEd && (
                        <button
                          type="button"
                          onClick={() =>
                            saveSettings(
                              { defaultTissueGsm: gsm },
                              tx(lang, `डिफ़ॉल्ट टिश्यू पेपर ${gsm} GSM सेट किया गया।`, `Default Tissue GSM set to ${gsm} GSM.`)
                            )
                          }
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
                        >
                          {tx(lang, 'डिफ़ॉल्ट बनाएं', 'Set Default')}
                        </button>
                      )}
                      {isEd ? (
                        <>
                          <button type="button" onClick={commitEdit} className="rounded p-1 text-emerald-700 hover:bg-emerald-50">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditing({ group: 'tissueGsm', index: idx, value: String(gsm) })}
                            className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                            title="Edit GSM"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTissueGsm(gsm)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete GSM"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Kraft Paper Roll GSM Manager */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {tx(lang, 'क्राफ्ट पेपर रोल GSM (Kraft Paper GSM)', 'Kraft Paper Roll GSM Options')}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {tx(
                  lang,
                  'रॉ मटेरियल स्टोर में क्राफ्ट रोल जोड़ते समय दिखने वाले सभी GSM विकल्प (जैसे 145, 155, 170, 180 GSM)।',
                  'Manage Kraft Paper GSM dropdown options used in Raw Material Store & Kraft Dryer.'
                )}
              </p>
            </div>

            <form onSubmit={handleAddKraftGsm} className="flex gap-2">
              <input
                type="number"
                min="50"
                max="500"
                value={newKraftGsm}
                onChange={(e) => setNewKraftGsm(e.target.value)}
                placeholder={tx(lang, 'नया क्राफ्ट GSM लिखें (जैसे: 120, 140, 180)', 'Add Kraft GSM (e.g. 120, 140, 180)')}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5 text-amber-400" />
                {tx(lang, 'GSM जोड़ें', 'Add GSM')}
              </button>
            </form>

            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {masterSettings.kraftGsmOptions.map((gsm, idx) => {
                const isEd = editing?.group === 'kraftGsm' && editing.index === idx;
                return (
                  <div key={`${gsm}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    {isEd ? (
                      <input
                        type="number"
                        autoFocus
                        min="50"
                        max="500"
                        value={editing.value}
                        onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                        onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
                        className="w-28 rounded border border-amber-500 px-2 py-1 font-mono text-xs font-bold"
                      />
                    ) : (
                      <span className="font-mono text-sm font-bold text-slate-900">{gsm} GSM</span>
                    )}
                    <div className="flex items-center gap-1">
                      {isEd ? (
                        <>
                          <button type="button" onClick={commitEdit} className="rounded p-1 text-emerald-700 hover:bg-emerald-50">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditing({ group: 'kraftGsm', index: idx, value: String(gsm) })}
                            className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                            title="Edit Kraft GSM"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteKraftGsm(gsm)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete Kraft GSM"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DATABASE DOWNLOAD, EXPORT / IMPORT & BACKUP */}
      {activeTab === 'backup' && (
        <div className="space-y-6">
          {/* Primary Full Database Download, Import & Cloud Backup */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="inline-flex rounded-lg bg-slate-900 p-2 text-amber-400">
                  <Database className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                  {tx(lang, 'डेटाबेस डाउनलोड (Full Backup)', 'Download Full Database')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {tx(
                    lang,
                    'पूरे ERP डेटाबेस (स्टॉक, डिज़ाइन, ऑर्डर, प्रेस, QR, पार्टी, सेटिंग्स व लॉग्स) की एक सुरक्षित JSON बैकअप फ़ाइल अपने कंप्यूटर/फ़ोन में सेव करें।',
                    'Download a complete JSON snapshot of your entire ERP database (stock, designs, orders, press, QR, parties, settings & logs).'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  downloadJsonBackup(state);
                  onNotify(tx(lang, 'पूरा डेटाबेस JSON बैकअप डाउनलोड हुआ।', 'Full database JSON backup downloaded.'), 'success');
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4 text-amber-400" />
                {tx(lang, 'डेटाबेस डाउनलोड करें (.JSON)', 'Download Database (.JSON)')}
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="inline-flex rounded-lg bg-emerald-100 p-2 text-emerald-700">
                  <Upload className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                  {tx(lang, 'डेटाबेस इम्पोर्ट / रिस्टोर करें', 'Import / Restore Backup')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {tx(
                    lang,
                    'पहले से डाउनलोड की गई बैकअप (.JSON) फ़ाइल अपलोड करके पूरा डेटा तुरंत वापस रिस्टोर करें।',
                    'Upload a previously exported JSON backup file to restore your entire ERP workspace immediately.'
                  )}
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Upload className="h-4 w-4" />
                  {tx(lang, 'बैकअप फ़ाइल इम्पोर्ट करें', 'Import Backup (.JSON)')}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="inline-flex rounded-lg bg-sky-100 p-2 text-sky-700">
                  <Cloud className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                  {tx(lang, 'क्लाउड बैकअप व लाइव सिंक', 'Cloud Backup & Live Sync')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {tx(
                    lang,
                    `वर्तमान स्थिति: ${cloudSyncStatus.toUpperCase()} — अभी Firebase Cloud Firestore में सभी 6 डेटा शार्ड्स सेव करें।`,
                    `Current status: ${cloudSyncStatus.toUpperCase()} — immediately save all 6 ERP domain shards to Firebase Cloud Firestore.`
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleCloudSync()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:border-amber-500 hover:bg-amber-50 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 text-emerald-600 ${syncing ? 'animate-spin' : ''}`} />
                {tx(lang, 'अभी क्लाउड बैकअप सेव करें', 'Save Cloud Backup Now')}
              </button>
            </div>
          </div>

          {/* Excel / CSV Table Exports */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {tx(lang, 'Excel / CSV डेटा एक्सपोर्ट (टेबल अनुसार)', 'Export Excel / CSV Data by Module')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tx(lang, 'किसी भी मॉड्यूल का लाइव डेटा सीधे Excel में खोलने के लिए CSV फ़ाइल डाउनलोड करें।', 'Download individual live ERP tables as Excel-compatible CSV spreadsheets.')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {[
                { key: 'stock' as const, hi: 'लाइव गोदाम स्टॉक', en: 'Live Godown Stock', count: state.warehouseStock.length },
                { key: 'designs' as const, hi: 'डिज़ाइन मास्टर', en: 'Design Master', count: state.designs.length },
                { key: 'raw_materials' as const, hi: 'कच्चा माल व रोल स्टोर', en: 'Raw Materials & Rolls', count: state.rawMaterials.length },
                { key: 'orders' as const, hi: 'होलसेल ऑर्डर व डिस्पैच', en: 'Orders & Dispatch', count: state.orders.length },
                { key: 'parties' as const, hi: 'पार्टी डायरेक्टरी', en: 'Party Directory', count: state.parties.length },
                { key: 'press_qr' as const, hi: 'प्रेस लोड व QR रजिस्टर', en: 'Press Loads & QR', count: state.qrStickers.length },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => exportTableCsv(t.key)}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-emerald-500 hover:bg-emerald-50/50 transition-colors"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{lang === 'hi' ? t.hi : t.en}</div>
                    <div className="font-mono text-[11px] text-slate-500">{t.count} records</div>
                  </div>
                  <Download className="h-4 w-4 text-emerald-700 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DATA DELETE CONTROLS (SELECTIVE + DELETE ALL) */}
      {activeTab === 'delete' && (
        <div className="space-y-6">
          {/* Selective Module Data Delete */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                {tx(lang, 'चुनिंदा डेटा डिलीट करें (Selective Data Delete)', 'Selective Module Data Delete')}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {tx(
                  lang,
                  'केवल वही सेक्शन चुनें जिनका डेटा आप साफ़ करना चाहते हैं — बाकी डेटा, यूज़र लॉगिन और आपकी सेटिंग्स सुरक्षित रहेंगी।',
                  'Choose specific data modules to clear. Unselected data, user logins, and master settings remain untouched.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {DELETE_SECTIONS.map((sec) => {
                const checked = selectedSections.includes(sec.key);
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => {
                      setConfirmSelectiveDelete(false);
                      toggleSection(sec.key);
                    }}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left text-xs transition-colors ${
                      checked
                        ? 'border-rose-400 bg-rose-50 text-rose-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 font-semibold">
                      {checked ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-rose-600" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      {lang === 'hi' ? sec.hi : sec.en}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-500 shrink-0">
                      {sec.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!confirmSelectiveDelete ? (
                <button
                  type="button"
                  disabled={selectedSections.length === 0}
                  onClick={() => setConfirmSelectiveDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {tx(
                    lang,
                    `चुने हुए ${selectedSections.length} सेक्शन डिलीट करें`,
                    `Delete ${selectedSections.length} Selected Section(s)`
                  )}
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs">
                  <span className="font-semibold text-rose-900">
                    {tx(lang, 'क्या चुने हुए सेक्शन का डेटा स्थायी रूप से डिलीट करें?', 'Permanently delete selected sections?')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const res = deleteSelectedData(selectedSections);
                      setSelectedSections([]);
                      setConfirmSelectiveDelete(false);
                      onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
                    }}
                    className="rounded bg-rose-700 px-3 py-1 font-semibold text-white hover:bg-rose-800"
                  >
                    {tx(lang, 'हाँ, डिलीट करें', 'Confirm Delete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSelectiveDelete(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Delete ALL Factory Data + Sample Reset */}
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-6 shadow-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-rose-100 p-2 text-rose-700">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-rose-950">
                  {tx(lang, 'पूरा फैक्ट्री डेटा डिलीट या सैंपल रीसेट करें', 'Delete All Factory Data or Reset Sample Data')}
                </h3>
                <p className="mt-1 text-xs text-rose-900/80">
                  {tx(
                    lang,
                    'डिलीट करने से पहले ऊपर "पूरा डेटाबेस डाउनलोड" बटन से JSON बैकअप सेव कर सकते हैं। आपका Firebase लॉगिन और मास्टर सेटिंग्स सुरक्षित रहेंगी।',
                    'Download a JSON database backup first if needed. Your Firebase login and master settings remain safe.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!confirmDeleteAll ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetSample(false);
                    setConfirmDeleteAll(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  <Trash2 className="h-4 w-4" />
                  {tx(lang, 'सभी डेटा डिलीट करें (Delete All Data)', 'Delete All Factory Data')}
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs">
                  <span className="font-semibold text-rose-900">
                    {tx(lang, 'क्या पूरा फैक्ट्री डेटा स्थायी रूप से मिटा दें?', 'Permanently wipe ALL factory data?')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const res = clearAllData();
                      setConfirmDeleteAll(false);
                      onNotify(res.message || 'All data cleared.', res.ok ? 'success' : 'error');
                    }}
                    className="rounded bg-rose-700 px-3 py-1 font-semibold text-white hover:bg-rose-800"
                  >
                    {tx(lang, 'हाँ, सारा डेटा डिलीट करें', 'Yes, Delete All')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                </div>
              )}

              {!confirmResetSample ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteAll(false);
                    setConfirmResetSample(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  {tx(lang, 'सैंपल डेटा रीसेट', 'Reset Sample Dataset')}
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs">
                  <span className="font-semibold text-amber-950">
                    {tx(lang, 'क्या सैंपल डेटा वापस लोड करें?', 'Restore sample demo dataset?')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const res = resetDemoData();
                      setConfirmResetSample(false);
                      onNotify(res.message || 'Sample restored.', res.ok ? 'success' : 'error');
                    }}
                    className="rounded bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-800"
                  >
                    {tx(lang, 'हाँ, रीसेट करें', 'Confirm Reset')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetSample(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
