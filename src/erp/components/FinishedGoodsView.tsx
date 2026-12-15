import React, { useMemo, useRef, useState } from 'react';
import {
  Boxes,
  Download,
  Edit3,
  Layers,
  LayoutGrid,
  PackageCheck,
  Plus,
  Search,
  Table2,
  Upload,
  Warehouse,
  X,
} from 'lucide-react';
import {
  SHEET_GRADES,
  type DesignCategory,
  type LaminateFinish,
  type LaminateThickness,
  type SheetGrade,
  type WarehouseStockItem,
} from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadCsv, formatDateShort } from '../exportUtils';
import { tx, type UiLanguage } from '../i18n';

interface FinishedGoodsViewProps {
  store: ErpStore;
  operatorName: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang?: UiLanguage;
}

interface DesignLiveGroup {
  designCode: string;
  designName: string;
  folder: string;
  category: DesignCategory;
  totalLoose: number;
  totalOrderReady: number;
  totalPhysical: number;
  gradeTotals: Record<SheetGrade, number>;
  specs: {
    thickness: LaminateThickness;
    finish: LaminateFinish;
    loose: number;
    orderReady: number;
    total: number;
  }[];
  racks: string[];
  hasLowStock: boolean;
  isOutOfStock: boolean;
  lastUpdated: string;
  items: WarehouseStockItem[];
}

export const FinishedGoodsView: React.FC<FinishedGoodsViewProps> = ({
  store,
  operatorName,
  onNotify,
  lang = 'hi',
}) => {
  const { state, masterSettings, addWarehouseReadyStock, bulkImportWarehouseReadyStock } = store;

  const [viewMode, setViewMode] = useState<'design_wise' | 'sku_matrix'>('design_wise');
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('ALL');
  const [thicknessFilter, setThicknessFilter] = useState<'ALL' | LaminateThickness>('ALL');
  const [finishFilter, setFinishFilter] = useState<'ALL' | LaminateFinish>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | SheetGrade>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_STOCK' | 'LOW' | 'OUT'>('ALL');

  // Add / Adjust Ready Godown Stock Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalTab, setModalTab] = useState<'single' | 'bulk'>('single');
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    designCode: '',
    designName: '',
    folder: state.folders[0]?.name || 'Senzo Fab',
    customFolder: '',
    category: (masterSettings.categories[0] || 'Fabric') as DesignCategory,
    thickness: (masterSettings.thicknesses[masterSettings.thicknesses.length - 1] || '0.92mm') as LaminateThickness,
    finish: (masterSettings.finishes[0] || 'SF') as LaminateFinish,
    grade: 'A Grade' as SheetGrade,
    godownLooseSheets: '',
    orderReadySheets: '0',
    rackLocation: 'Bay A-01',
    reorderLevel: '100',
    mode: 'add' as 'add' | 'set',
    remarks: '',
  });

  const totals = useMemo(() => {
    let godownLoose = 0;
    let orderReady = 0;
    let lowStockSkus = 0;
    const designCodes = new Set<string>();
    for (const item of state.warehouseStock) {
      godownLoose += item.godownLooseSheets;
      orderReady += item.orderReadySheets;
      designCodes.add(item.designCode.toUpperCase());
      if (item.godownLooseSheets <= item.reorderLevel) lowStockSkus += 1;
    }
    return {
      godownLoose,
      orderReady,
      totalPhysical: godownLoose + orderReady,
      lowStockSkus,
      uniqueDesigns: designCodes.size,
    };
  }, [state.warehouseStock]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.warehouseStock.filter((w) => {
      if (folderFilter !== 'ALL' && w.folder !== folderFilter) return false;
      if (thicknessFilter !== 'ALL' && w.thickness !== thicknessFilter) return false;
      if (finishFilter !== 'ALL' && w.finish !== finishFilter) return false;
      if (gradeFilter !== 'ALL' && w.grade !== gradeFilter) return false;

      if (statusFilter === 'OUT' && w.godownLooseSheets > 0) return false;
      if (
        statusFilter === 'LOW' &&
        !(w.godownLooseSheets > 0 && w.godownLooseSheets <= w.reorderLevel)
      )
        return false;
      if (statusFilter === 'IN_STOCK' && w.godownLooseSheets <= w.reorderLevel) return false;

      if (!q) return true;
      return (
        w.designCode.toLowerCase().includes(q) ||
        w.designName.toLowerCase().includes(q) ||
        w.folder.toLowerCase().includes(q) ||
        w.rackLocation.toLowerCase().includes(q) ||
        w.grade.toLowerCase().includes(q)
      );
    });
  }, [
    state.warehouseStock,
    search,
    folderFilter,
    thicknessFilter,
    finishFilter,
    gradeFilter,
    statusFilter,
  ]);

  // Design-wise live aggregation
  const designGroups = useMemo<DesignLiveGroup[]>(() => {
    const map = new Map<string, DesignLiveGroup>();

    for (const item of filtered) {
      const key = item.designCode.trim().toUpperCase();
      let grp = map.get(key);
      if (!grp) {
        grp = {
          designCode: key,
          designName: item.designName,
          folder: item.folder,
          category: item.category,
          totalLoose: 0,
          totalOrderReady: 0,
          totalPhysical: 0,
          gradeTotals: {
            'A Grade': 0,
            'B Super': 0,
            'B Grade': 0,
            'C Grade': 0,
            Bubble: 0,
          },
          specs: [],
          racks: [],
          hasLowStock: false,
          isOutOfStock: true,
          lastUpdated: item.lastUpdated,
          items: [],
        };
        map.set(key, grp);
      }

      const itemPhys = item.godownLooseSheets + item.orderReadySheets;
      grp.totalLoose += item.godownLooseSheets;
      grp.totalOrderReady += item.orderReadySheets;
      grp.totalPhysical += itemPhys;
      grp.gradeTotals[item.grade] = (grp.gradeTotals[item.grade] || 0) + itemPhys;
      if (item.godownLooseSheets > 0) grp.isOutOfStock = false;
      if (item.godownLooseSheets > 0 && item.godownLooseSheets <= item.reorderLevel) {
        grp.hasLowStock = true;
      }
      if (item.lastUpdated > grp.lastUpdated) grp.lastUpdated = item.lastUpdated;
      if (item.rackLocation && !grp.racks.includes(item.rackLocation)) {
        grp.racks.push(item.rackLocation);
      }
      grp.items.push(item);

      const spec = grp.specs.find(
        (s) => s.thickness === item.thickness && s.finish === item.finish
      );
      if (spec) {
        spec.loose += item.godownLooseSheets;
        spec.orderReady += item.orderReadySheets;
        spec.total += itemPhys;
      } else {
        grp.specs.push({
          thickness: item.thickness,
          finish: item.finish,
          loose: item.godownLooseSheets,
          orderReady: item.orderReadySheets,
          total: itemPhys,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalPhysical - a.totalPhysical);
  }, [filtered]);

  const openAddModal = (prefill?: Partial<WarehouseStockItem>, mode: 'add' | 'set' = 'add') => {
    setModalTab('single');
    setForm({
      designCode: prefill?.designCode || '',
      designName: prefill?.designName || '',
      folder: prefill?.folder || state.folders[0]?.name || 'Senzo Fab',
      customFolder: '',
      category: prefill?.category || masterSettings.categories[0] || 'Fabric',
      thickness: prefill?.thickness || masterSettings.thicknesses[masterSettings.thicknesses.length - 1] || '0.92mm',
      finish: prefill?.finish || masterSettings.finishes[0] || 'SF',
      grade: prefill?.grade || 'A Grade',
      godownLooseSheets:
        mode === 'set' && prefill?.godownLooseSheets !== undefined
          ? String(prefill.godownLooseSheets)
          : '',
      orderReadySheets:
        mode === 'set' && prefill?.orderReadySheets !== undefined
          ? String(prefill.orderReadySheets)
          : '0',
      rackLocation: prefill?.rackLocation || 'Bay A-01',
      reorderLevel: String(prefill?.reorderLevel ?? 100),
      mode,
      remarks: '',
    });
    setShowAddModal(true);
  };

  const handleSelectDesignMaster = (designCode: string) => {
    const found = state.designs.find(
      (d) => d.designCode.toUpperCase() === designCode.toUpperCase()
    );
    if (!found) {
      setForm((prev) => ({ ...prev, designCode }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      designCode: found.designCode,
      designName: found.designName,
      folder: found.folder,
      category: found.category,
      thickness: found.allowedThicknesses[0] || prev.thickness,
      finish: found.availableFinishes[0] || prev.finish,
    }));
  };

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedFolder =
      form.folder === '__custom__' ? form.customFolder.trim() || 'General' : form.folder;

    const res = addWarehouseReadyStock({
      designCode: form.designCode,
      designName: form.designName,
      folder: resolvedFolder,
      category: form.category,
      thickness: form.thickness,
      finish: form.finish,
      grade: form.grade,
      godownLooseSheets: Number(form.godownLooseSheets) || 0,
      orderReadySheets: Number(form.orderReadySheets) || 0,
      rackLocation: form.rackLocation,
      reorderLevel: Number(form.reorderLevel) || 0,
      mode: form.mode,
      actor: operatorName,
      remarks: form.remarks,
    });

    onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
    if (res.ok) {
      setShowAddModal(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    downloadCsv(
      'SomyaTouch_Opening_Godown_Stock_Template.csv',
      [
        'DesignCode',
        'DesignName',
        'Folder',
        'Category',
        'Thickness',
        'Finish',
        'Grade',
        'GodownLooseSheets',
        'OrderReadySheets',
        'RackLocation',
        'ReorderLevel',
      ],
      [
        ['ST-1042', 'Linen Weave Ivory', 'Senzo Fab', 'Fabric', '0.92mm', 'SF', 'A Grade', 250, 40, 'Bay A-01', 100],
        ['ST-2108', 'Burma Teak Natural', 'Lam Craft', 'Wooden', '0.82mm', 'Structure', 'A Grade', 180, 0, 'Bay B-03', 80],
        ['ST-3015', 'Nordic Sage Pastel', 'Senzo Color', 'Plain/Pastel Color', '0.72mm', 'HG/SMT', 'B Super', 120, 20, 'Bay C-02', 50],
      ]
    );
    onNotify(
      tx(lang, 'सैंपल CSV टेम्पलेट डाउनलोड हो गया।', 'Sample CSV template downloaded.'),
      'success'
    );
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length < 2) {
        onNotify(
          tx(lang, 'CSV में हेडर और कम से कम 1 डेटा पंक्ति होनी चाहिए।', 'CSV must include header + at least 1 row.'),
          'error'
        );
        return;
      }
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const rawCat = cols[3] as DesignCategory;
        const rawThick = cols[4] as LaminateThickness;
        const rawFinish = cols[5] as LaminateFinish;
        const rawGrade = cols[6] as SheetGrade;
        return {
          designCode: cols[0] || '',
          designName: cols[1] || cols[0] || '',
          folder: cols[2] || state.folders[0]?.name || 'Senzo Fab',
          category: rawCat ? rawCat : (masterSettings.categories[0] || 'Fabric'),
          thickness: rawThick ? rawThick : (masterSettings.thicknesses[masterSettings.thicknesses.length - 1] || '0.92mm'),
          finish: rawFinish ? rawFinish : (masterSettings.finishes[0] || 'SF'),
          grade: SHEET_GRADES.includes(rawGrade) ? rawGrade : ('A Grade' as SheetGrade),
          godownLooseSheets: Number(cols[7]) || 0,
          orderReadySheets: Number(cols[8]) || 0,
          rackLocation: cols[9] || 'Bay A-01',
          reorderLevel: Number(cols[10]) || 100,
        };
      });

      const res = bulkImportWarehouseReadyStock(rows, operatorName);
      onNotify(res.message || res.error || '', res.ok ? 'success' : 'error');
      if (res.ok) setShowAddModal(false);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (viewMode === 'design_wise') {
      downloadCsv(
        `SomyaTouch_DesignWise_LiveStock_${today}.csv`,
        [
          'Design Code',
          'Design Name',
          'Folder / Brand',
          'Category',
          'Godown Loose Sheets',
          'Order Ready (Wrapped)',
          'Total Live Stock',
          'A Grade',
          'B Super',
          'B Grade',
          'C Grade',
          'Bubble',
          'Specs (Thickness x Finish)',
          'Rack Locations',
        ],
        designGroups.map((g) => [
          g.designCode,
          g.designName,
          g.folder,
          g.category,
          g.totalLoose,
          g.totalOrderReady,
          g.totalPhysical,
          g.gradeTotals['A Grade'],
          g.gradeTotals['B Super'],
          g.gradeTotals['B Grade'],
          g.gradeTotals['C Grade'],
          g.gradeTotals.Bubble,
          g.specs.map((s) => `${s.thickness} ${s.finish}: ${s.total}`).join(' | '),
          g.racks.join(' / '),
        ])
      );
      return;
    }

    downloadCsv(
      `SomyaTouch_SKU_GodownStock_${today}.csv`,
      [
        'Folder / Brand',
        'Design Code',
        'Design Name',
        'Thickness',
        'Finish',
        'Grade',
        'Godown Loose Stock',
        'Order Ready Stock (Wrapped)',
        'Total Physical Stock',
        'Rack Location',
      ],
      filtered.map((w) => [
        w.folder,
        w.designCode,
        w.designName,
        w.thickness,
        w.finish,
        w.grade,
        w.godownLooseSheets,
        w.orderReadySheets,
        w.godownLooseSheets + w.orderReadySheets,
        w.rackLocation,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'लाइव गोदाम स्टॉक · डिज़ाइन-वाइज़ तैयार माल', 'Live Godown Stock · Design-Wise Ready Material')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {tx(lang, 'डिज़ाइन-वाइज़ लाइव स्टॉक (गोदाम तैयार माल)', 'Design-Wise Live Godown Stock')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {tx(
              lang,
              'गोदाम में पड़ा हुआ सारा तैयार माल (खुला + बंडल पैक) डिज़ाइन के अनुसार लाइव देखें और नया या पुराना ओपनिंग रेडी माल सीधे जोड़ें।',
              'View all ready laminate sheets in your godown live by Design Code, and add existing or opening ready stock directly.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openAddModal(undefined, 'add')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-amber-400" />
            {tx(lang, 'रेडी माल / ओपनिंग स्टॉक जोड़ें', 'Add Ready Godown Stock')}
          </button>

          <button
            type="button"
            onClick={() => {
              setModalTab('bulk');
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            {tx(lang, 'CSV बल्क अपलोड', 'Bulk CSV Upload')}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {tx(lang, 'CSV डाउनलोड', 'Export CSV')}
          </button>
        </div>
      </div>

      {/* Live Stock KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 text-white shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
            <span>{tx(lang, 'कुल लाइव गोदाम स्टॉक', 'Total Live Godown Stock')}</span>
            <Warehouse className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {totals.totalPhysical.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-slate-300">{tx(lang, 'शीट', 'sh')}</span>
          </div>
          <div className="mt-1 text-xs text-amber-400">
            {tx(lang, 'खुला स्टॉक + बंडल पैक रेडी', 'Godown Loose + Order Ready')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>{tx(lang, 'गोदाम खुला स्टॉक (Loose)', 'Godown Loose (Unpacked)')}</span>
            <Boxes className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totals.godownLoose.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-slate-500">{tx(lang, 'शीट', 'sh')}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {tx(lang, 'ऑर्डर पिकिंग के लिए उपलब्ध', 'Free & available for order picking')}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-800">
            <span>{tx(lang, 'ऑर्डर रेडी / बंडल पैक', 'Order Ready (Wrapped)')}</span>
            <PackageCheck className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-950">
            {totals.orderReady.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-medium text-amber-800">{tx(lang, 'शीट', 'sh')}</span>
          </div>
          <div className="mt-1 text-xs text-amber-800">
            {tx(lang, 'गाड़ी लोडिंग के लिए पैक बंडल', 'Wrapped bundles awaiting dispatch')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>{tx(lang, 'लाइव डिज़ाइन संख्या', 'Active Designs in Stock')}</span>
            <Layers className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totals.uniqueDesigns}{' '}
            <span className="text-xs font-medium text-slate-500">
              {tx(lang, 'डिज़ाइन', 'Designs')}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {state.warehouseStock.length} SKUs · {totals.lowStockSkus}{' '}
            {tx(lang, 'कम स्टॉक अलर्ट', 'low stock')}
          </div>
        </div>
      </div>

      {/* View Switcher + Multi-Facet Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('design_wise')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'design_wise'
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-amber-400" />
              {tx(lang, `डिज़ाइन वाइज़ लाइव स्टॉक (${designGroups.length})`, `Design-Wise Live Stock (${designGroups.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sku_matrix')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'sku_matrix'
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              {tx(lang, `ग्रेड व रैक डिटेल (${filtered.length})`, `Grade & Rack Matrix (${filtered.length})`)}
            </button>
          </div>

          <span className="text-xs font-medium text-slate-500">
            {tx(
              lang,
              `फ़िल्टर परिणाम: ${designGroups.length} डिज़ाइन · ${filtered.reduce((s, w) => s + w.godownLooseSheets + w.orderReadySheets, 0).toLocaleString('en-IN')} शीट`,
              `Showing ${designGroups.length} designs · ${filtered.reduce((s, w) => s + w.godownLooseSheets + w.orderReadySheets, 0).toLocaleString('en-IN')} sheets`
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tx(lang, 'डिज़ाइन कोड, नाम या रैक खोजें...', 'Search design code, name, bay...')}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">{tx(lang, 'सभी फ़ोल्डर / ब्रांड', 'All Folders / Brands')}</option>
            {state.folders.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
          <select
            value={thicknessFilter}
            onChange={(e) => setThicknessFilter(e.target.value as 'ALL' | LaminateThickness)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium"
          >
            <option value="ALL">{tx(lang, 'सभी मोटाई', 'All Thicknesses')}</option>
            {masterSettings.thicknesses.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={finishFilter}
            onChange={(e) => setFinishFilter(e.target.value as 'ALL' | LaminateFinish)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">{tx(lang, 'सभी फ़िनिश', 'All Finishes')}</option>
            {masterSettings.finishes.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value as 'ALL' | SheetGrade)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium"
            >
              <option value="ALL">{tx(lang, 'सभी ग्रेड', 'All Grades')}</option>
              {SHEET_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'IN_STOCK' | 'LOW' | 'OUT')
              }
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium"
            >
              <option value="ALL">{tx(lang, 'सभी स्थिति', 'All Status')}</option>
              <option value="IN_STOCK">{tx(lang, 'स्टॉक उपलब्ध', 'In Stock')}</option>
              <option value="LOW">{tx(lang, 'कम स्टॉक', 'Low Stock')}</option>
              <option value="OUT">{tx(lang, 'ख़त्म', 'Out of Stock')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Empty State when Godown is Empty */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Warehouse className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 font-display text-base font-bold text-slate-900">
            {state.warehouseStock.length === 0
              ? tx(lang, 'गोदाम में अभी कोई रेडी स्टॉक दर्ज नहीं है', 'No Ready Material Added to Godown Yet')
              : tx(lang, 'इस फ़िल्टर में कोई डिज़ाइन नहीं मिला', 'No Matching Designs Found')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            {tx(
              lang,
              'अपने गोदाम में पहले से पड़ा हुआ तैयार लेमिनेट माल सीधे "रेडी माल जोड़ें" या "CSV बल्क अपलोड" से जोड़ें — वह तुरंत डिज़ाइन-वाइज़ लाइव स्टॉक में दिखेगा।',
              'Add existing ready laminate stock directly using "Add Ready Godown Stock" or "Bulk CSV Upload" to see live design-wise counts.'
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openAddModal(undefined, 'add')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4 text-amber-400" />
              {tx(lang, 'पहला रेडी माल जोड़ें', 'Add Ready Godown Stock')}
            </button>
            <button
              type="button"
              onClick={() => {
                setModalTab('bulk');
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-emerald-600" />
              {tx(lang, 'CSV से एक साथ अपलोड करें', 'Bulk Upload via CSV')}
            </button>
          </div>
        </div>
      ) : viewMode === 'design_wise' ? (
        /* DESIGN-WISE LIVE STOCK VIEW */
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {designGroups.map((grp) => (
            <div
              key={grp.designCode}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-amber-400 transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                {/* Top Row: Design Identity + Total Live Sheets */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-extrabold text-slate-950">
                        {grp.designCode}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {grp.folder}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {grp.category}
                      </span>
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-800 truncate">
                      {grp.designName}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {tx(lang, 'कुल लाइव स्टॉक', 'Live Total')}
                    </div>
                    <div className="font-mono text-2xl font-extrabold tabular-nums text-slate-950 leading-none mt-0.5">
                      {grp.totalPhysical.toLocaleString('en-IN')}
                      <span className="ml-1 text-xs font-medium text-slate-500">
                        {tx(lang, 'शीट', 'sh')}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-slate-600">
                      {tx(lang, 'खुला', 'Loose')}: <strong>{grp.totalLoose.toLocaleString('en-IN')}</strong> ·{' '}
                      <span className="text-amber-700">
                        {tx(lang, 'पैक', 'Ready')}: <strong>{grp.totalOrderReady.toLocaleString('en-IN')}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Spec-wise Breakdown (Thickness x Finish) */}
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {grp.specs.map((sp) => (
                    <div
                      key={`${sp.thickness}-${sp.finish}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono font-bold text-slate-800">
                        {sp.thickness} · {sp.finish}
                      </span>
                      <span className="ml-2 font-mono font-extrabold text-emerald-700">
                        {sp.total.toLocaleString('en-IN')} {tx(lang, 'शीट', 'sh')}
                      </span>
                    </div>
                  ))}
                </div>

                {/* 5-Grade Breakdown Strip */}
                <div className="mt-3 grid grid-cols-5 gap-1.5 text-center">
                  {SHEET_GRADES.map((g) => {
                    const count = grp.gradeTotals[g] || 0;
                    return (
                      <div
                        key={g}
                        className={`rounded-lg border px-1.5 py-1.5 ${
                          count === 0
                            ? 'border-slate-100 bg-slate-50/50 text-slate-400'
                            : g === 'A Grade'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : g === 'Bubble'
                            ? 'border-rose-200 bg-rose-50 text-rose-900'
                            : 'border-amber-200 bg-amber-50/60 text-amber-950'
                        }`}
                      >
                        <div className="text-[10px] font-bold truncate">{g}</div>
                        <div className="font-mono text-xs font-extrabold tabular-nums">
                          {count.toLocaleString('en-IN')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer: Racks + Status + Quick Add Stock Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <div className="text-slate-500 truncate max-w-[65%]">
                  <span className="font-semibold text-slate-700">
                    {tx(lang, 'रैक:', 'Rack:')} {grp.racks.join(', ') || '—'}
                  </span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span
                    className={`font-semibold ${
                      grp.isOutOfStock
                        ? 'text-rose-700'
                        : grp.hasLowStock
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {grp.isOutOfStock
                      ? tx(lang, 'स्टॉक ख़त्म', 'Out of Stock')
                      : grp.hasLowStock
                      ? tx(lang, 'कम स्टॉक अलर्ट', 'Low Stock')
                      : tx(lang, 'उपलब्ध', 'In Stock')}
                  </span>
                  <span className="ml-1.5 text-[11px] text-slate-400">
                    ({formatDateShort(grp.lastUpdated)})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openAddModal(grp.items[0], 'add')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:border-amber-500 hover:bg-amber-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5 text-amber-600" />
                  {tx(lang, 'स्टॉक जोड़ें', 'Add Stock')}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* DETAILED SKU & RACK MATRIX TABLE */
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">{tx(lang, 'फ़ोल्डर / डिज़ाइन', 'Folder / Design')}</th>
                  <th className="px-4 py-3">{tx(lang, 'मोटाई, फ़िनिश व ग्रेड', 'Spec & Grade')}</th>
                  <th className="px-4 py-3 text-right">{tx(lang, 'गोदाम खुला', 'Godown Loose')}</th>
                  <th className="px-4 py-3 text-right text-amber-700">{tx(lang, 'ऑर्डर रेडी (पैक)', 'Order Ready')}</th>
                  <th className="px-4 py-3 text-right text-slate-900">{tx(lang, 'कुल लाइव', 'Total Live')}</th>
                  <th className="px-4 py-3 text-right">{tx(lang, 'रैक / स्थिति', 'Bay / Status')}</th>
                  <th className="px-5 py-3 text-right">{tx(lang, 'कार्रवाई', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const totalPhys = item.godownLooseSheets + item.orderReadySheets;
                  const isOut = item.godownLooseSheets === 0;
                  const isLow =
                    item.godownLooseSheets > 0 && item.godownLooseSheets <= item.reorderLevel;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">
                          {item.designCode} — {item.designName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.folder} · {item.category}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-mono font-semibold text-slate-800">
                          {item.thickness} · {item.finish}
                        </div>
                        <div
                          className={`mt-0.5 font-semibold ${
                            item.grade === 'A Grade'
                              ? 'text-emerald-700'
                              : item.grade === 'Bubble'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.grade}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900">
                        {item.godownLooseSheets.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-amber-700">
                        {item.orderReadySheets.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-extrabold text-slate-950">
                        {totalPhys.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs">
                        <div className="font-medium text-slate-700">{item.rackLocation}</div>
                        <div
                          className={`mt-0.5 font-semibold ${
                            isOut
                              ? 'text-rose-700'
                              : isLow
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {isOut
                            ? tx(lang, 'ख़त्म', 'Out')
                            : isLow
                            ? tx(lang, 'कम स्टॉक', 'Low')
                            : tx(lang, 'उपलब्ध', 'OK')}{' '}
                          · {formatDateShort(item.lastUpdated)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAddModal(item, 'add')}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" />
                            {tx(lang, 'जोड़ें', 'Add')}
                          </button>
                          <button
                            type="button"
                            onClick={() => openAddModal(item, 'set')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:border-amber-500 hover:bg-amber-50 whitespace-nowrap"
                          >
                            <Edit3 className="h-3 w-3" />
                            {tx(lang, 'बदलें', 'Edit')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Adjust Ready Godown Stock Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {form.mode === 'set' && modalTab === 'single'
                    ? tx(lang, 'गोदाम स्टॉक संख्या बदलें (Edit Stock)', 'Update Live Godown Stock')
                    : tx(lang, 'गोदाम का तैयार (रेडी) माल जोड़ें', 'Add Ready / Opening Godown Stock')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'पहले से गोदाम में पड़े तैयार माल की सीधी एंट्री करें — नया डिज़ाइन कोड अपने आप डिज़ाइन मास्टर में भी जुड़ जाएगा।',
                    'Directly add ready laminate sheets currently in your godown. New design codes are auto-registered in Design Master.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Tabs: Single Entry vs Bulk CSV Upload */}
            <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-6 py-2.5">
              <button
                type="button"
                onClick={() => setModalTab('single')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                  modalTab === 'single'
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tx(lang, 'एक-एक डिज़ाइन जोड़ें (Single Entry)', 'Single Design Entry')}
              </button>
              <button
                type="button"
                onClick={() => setModalTab('bulk')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                  modalTab === 'bulk'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                {tx(lang, 'Excel / CSV से बल्क अपलोड', 'Bulk Excel / CSV Import')}
              </button>
            </div>

            {modalTab === 'single' ? (
              <form onSubmit={handleSubmitSingle} className="space-y-4 p-6 text-xs">
                {/* Optional quick pick from existing Design Master */}
                {state.designs.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      {tx(lang, 'डिज़ाइन मास्टर से चुनें (वैकल्पिक — या नीचे नया कोड लिखें)', 'Quick Pick Existing Design (Optional — or type new below)')}
                    </label>
                    <select
                      value={
                        state.designs.some(
                          (d) => d.designCode.toUpperCase() === form.designCode.toUpperCase()
                        )
                          ? form.designCode.toUpperCase()
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) handleSelectDesignMaster(e.target.value);
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="">
                        {tx(lang, '-- मौजूदा डिज़ाइन चुनें या नीचे नया लिखें --', '-- Select existing design or enter new below --')}
                      </option>
                      {state.designs.map((d) => (
                        <option key={d.id} value={d.designCode}>
                          {d.designCode} — {d.designName} ({d.folder})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'डिज़ाइन कोड / नंबर *', 'Design Code / No. *')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. ST-1042"
                      value={form.designCode}
                      onChange={(e) =>
                        setForm({ ...form, designCode: e.target.value.toUpperCase() })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'डिज़ाइन का नाम *', 'Design Name *')}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Linen Weave Ivory"
                      value={form.designName}
                      onChange={(e) => setForm({ ...form, designName: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'फ़ोल्डर / ब्रांड *', 'Folder / Brand *')}
                    </label>
                    <select
                      value={form.folder}
                      onChange={(e) => setForm({ ...form, folder: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                    >
                      {state.folders.map((f) => (
                        <option key={f.id} value={f.name}>
                          {f.name}
                        </option>
                      ))}
                      <option value="__custom__">
                        {tx(lang, '+ नया फ़ोल्डर नाम लिखें...', '+ New Folder Name...')}
                      </option>
                    </select>
                    {form.folder === '__custom__' && (
                      <input
                        type="text"
                        required
                        placeholder={tx(lang, 'नया फ़ोल्डर नाम', 'Enter new folder name')}
                        value={form.customFolder}
                        onChange={(e) => setForm({ ...form, customFolder: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-amber-400 px-3 py-1.5 text-xs"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'श्रेणी (Category)', 'Category')}
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value as DesignCategory })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                    >
                      {masterSettings.categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'मोटाई (Thickness) *', 'Thickness *')}
                    </label>
                    <select
                      value={form.thickness}
                      onChange={(e) =>
                        setForm({ ...form, thickness: e.target.value as LaminateThickness })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold"
                    >
                      {masterSettings.thicknesses.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'फ़िनिश (Finish) *', 'Finish *')}
                    </label>
                    <select
                      value={form.finish}
                      onChange={(e) =>
                        setForm({ ...form, finish: e.target.value as LaminateFinish })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      {masterSettings.finishes.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'ग्रेड (Grade) *', 'Grade *')}
                    </label>
                    <select
                      value={form.grade}
                      onChange={(e) => setForm({ ...form, grade: e.target.value as SheetGrade })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      {SHEET_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'गोदाम खुला स्टॉक (शीट्स) *', 'Godown Loose Sheets *')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      placeholder="e.g. 250"
                      value={form.godownLooseSheets}
                      onChange={(e) => setForm({ ...form, godownLooseSheets: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'ऑर्डर रेडी / पैक बंडल (शीट्स)', 'Order Ready / Wrapped')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.orderReadySheets}
                      onChange={(e) => setForm({ ...form, orderReadySheets: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'रैक / बे लोकेशन', 'Rack / Bay Location')}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Bay A-01"
                      value={form.rackLocation}
                      onChange={(e) => setForm({ ...form, rackLocation: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'एंट्री मोड', 'Update Mode')}
                    </label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, mode: 'add' })}
                        className={`rounded-lg border px-3 py-2 font-semibold ${
                          form.mode === 'add'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {tx(lang, '+ मौजूदा में जोड़ें', '+ Add to Existing')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, mode: 'set' })}
                        className={`rounded-lg border px-3 py-2 font-semibold ${
                          form.mode === 'set'
                            ? 'border-amber-600 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {tx(lang, '= सटीक संख्या सेट करें', '= Set Exact Qty')}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">
                      {tx(lang, 'कम स्टॉक अलर्ट स्तर (Reorder Level)', 'Low Stock Alert Level')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.reorderLevel}
                      onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    {tx(lang, 'रिमार्क्स (वैकल्पिक)', 'Remarks (Optional)')}
                  </label>
                  <input
                    type="text"
                    placeholder={tx(lang, 'जैसे: ओपनिंग गोदाम स्टॉक फिजिकल काउंट', 'e.g. Opening physical godown stock count')}
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-5 py-2 font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4 text-amber-400" />
                    {form.mode === 'set'
                      ? tx(lang, 'लाइव स्टॉक अपडेट करें', 'Update Live Stock')
                      : tx(lang, 'गोदाम स्टॉक में जोड़ें', 'Add to Live Stock')}
                  </button>
                </div>
              </form>
            ) : (
              /* Bulk CSV Upload Tab */
              <div className="space-y-4 p-6 text-xs">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                  <div className="font-bold text-emerald-950">
                    {tx(
                      lang,
                      'सारा पुराना गोदाम स्टॉक एक साथ Excel / CSV से अपलोड करें',
                      'Upload Entire Existing Godown Stock at Once via Excel / CSV'
                    )}
                  </div>
                  <p className="leading-relaxed text-emerald-900">
                    {tx(
                      lang,
                      '1. पहले नीचे से सैंपल CSV फ़ाइल डाउनलोड करें। 2. Excel में अपने गोदाम के सभी डिज़ाइन कोड, मोटाई, फ़िनिश, ग्रेड और शीट्स भरकर CSV के रूप में सेव करें। 3. नीचे फ़ाइल अपलोड करें — सारा माल तुरंत डिज़ाइन-वाइज़ लाइव स्टॉक में जुड़ जाएगा।',
                      '1. Download the Sample CSV template below. 2. Fill in your godown design codes, thickness, finish, grade, and sheet counts in Excel and save as CSV. 3. Upload here to populate Design-Wise Live Stock immediately.'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4 text-amber-600" />
                    {tx(lang, 'सैंपल CSV टेम्पलेट डाउनलोड करें', 'Download Sample CSV Template')}
                  </button>

                  <input
                    ref={csvFileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800"
                  >
                    <Upload className="h-4 w-4" />
                    {tx(lang, 'CSV फ़ाइल चुनें व अपलोड करें', 'Choose & Upload CSV File')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
