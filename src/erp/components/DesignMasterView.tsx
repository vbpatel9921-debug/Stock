import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowUpDown,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  type DesignCategory,
  type DesignMasterItem,
  type LaminateFinish,
  type LaminateThickness,
} from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadCsv } from '../exportUtils';

interface DesignMasterViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface ParsedExcelDesignRow {
  designCode: string;
  designName: string;
  folder: string;
  category: string;
  allowedThicknesses: string[];
  availableFinishes: string[];
  tissueRequired: boolean;
  status: 'Active' | 'Discontinued';
  isExisting: boolean;
}

export const DesignMasterView: React.FC<DesignMasterViewProps> = ({ store, onNotify }) => {
  const {
    state,
    masterSettings,
    createFolder,
    renameFolder,
    saveDesign,
    deleteDesign,
    bulkImportDesigns,
    importDesignExcelRows,
  } = store;

  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'code_asc' | 'code_desc' | 'name_asc'>('code_asc');
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<{ id: string; name: string } | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderDescInput, setFolderDescInput] = useState('');

  const [showDesignModal, setShowDesignModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [excelTargetFolder, setExcelTargetFolder] = useState<string>(
    state.folders[0]?.name || 'Senzo Fab'
  );
  const [excelFileName, setExcelFileName] = useState('');
  const [excelPreviewRows, setExcelPreviewRows] = useState<ParsedExcelDesignRow[]>([]);
  const [excelParseError, setExcelParseError] = useState('');
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkText, setBulkText] = useState(
    'ST-1102, Ivory Twill Weave, Senzo Fab, Fabric, SF\nST-2190, Smoked Walnut Plank, Lam Craft, Wooden, Structure\nST-3120, Pearl Grey Pastel, Senzo Color, Plain/Pastel Color, HG/SMT'
  );

  const [designForm, setDesignForm] = useState({
    id: undefined as string | undefined,
    designCode: '',
    designName: '',
    folder: state.folders[0]?.name || 'Senzo Fab',
    category: (masterSettings.categories[0] || 'Fabric') as DesignCategory,
    allowedThicknesses: [...masterSettings.thicknesses] as LaminateThickness[],
    availableFinishes: masterSettings.finishes.slice(0, 2) as LaminateFinish[],
    tissueRequired: true,
    status: 'Active' as 'Active' | 'Discontinued',
    standardRate: 0,
  });

  const filteredDesigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = state.designs.filter((d) => {
      if (selectedFolder !== 'ALL' && d.folder !== selectedFolder) return false;
      if (!q) return true;
      return (
        d.designCode.toLowerCase().includes(q) ||
        d.designName.toLowerCase().includes(q) ||
        d.folder.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      );
    });

    const natCompare = (a: string, b: string) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

    return [...matched].sort((a, b) => {
      if (sortBy === 'name_asc') {
        const nameCmp = natCompare(a.designName, b.designName);
        return nameCmp !== 0 ? nameCmp : natCompare(a.designCode, b.designCode);
      }
      const codeCmp = natCompare(a.designCode, b.designCode);
      const primary = sortBy === 'code_desc' ? -codeCmp : codeCmp;
      return primary !== 0 ? primary : natCompare(a.designName, b.designName);
    });
  }, [state.designs, selectedFolder, search, sortBy]);

  const openCreateFolder = () => {
    setEditingFolder(null);
    setFolderNameInput('');
    setFolderDescInput('');
    setShowFolderModal(true);
  };

  const openRenameFolder = (id: string, currentName: string) => {
    setEditingFolder({ id, name: currentName });
    setFolderNameInput(currentName);
    setShowFolderModal(true);
  };

  const handleSaveFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingFolder
      ? renameFolder(editingFolder.id, folderNameInput)
      : createFolder(folderNameInput, folderDescInput);
    if (!res.ok) {
      onNotify(res.error || 'Could not save folder.', 'error');
      return;
    }
    if (editingFolder && selectedFolder === editingFolder.name) {
      setSelectedFolder(folderNameInput.trim());
    }
    onNotify(res.message || 'Folder updated.', 'success');
    setShowFolderModal(false);
  };

  const openCreateDesign = () => {
    setDesignForm({
      id: undefined,
      designCode: '',
      designName: '',
      folder: selectedFolder !== 'ALL' ? selectedFolder : state.folders[0]?.name || 'Senzo Fab',
      category: masterSettings.categories[0] || 'Fabric',
      allowedThicknesses: [...masterSettings.thicknesses],
      availableFinishes: masterSettings.finishes.slice(0, 2),
      tissueRequired: true,
      status: 'Active',
      standardRate: 0,
    });
    setShowDesignModal(true);
  };

  const openEditDesign = (d: DesignMasterItem) => {
    setDesignForm({
      id: d.id,
      designCode: d.designCode,
      designName: d.designName,
      folder: d.folder,
      category: d.category,
      allowedThicknesses: [...d.allowedThicknesses],
      availableFinishes: [...d.availableFinishes],
      tissueRequired: d.tissueRequired,
      status: d.status,
      standardRate: d.standardRate || 620,
    });
    setShowDesignModal(true);
  };

  const handleSaveDesign = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveDesign(designForm);
    if (!res.ok) {
      onNotify(res.error || 'Could not save design.', 'error');
      return;
    }
    onNotify(res.message || 'Design saved.', 'success');
    setShowDesignModal(false);
  };

  const handleBulkImport = (e: React.FormEvent) => {
    e.preventDefault();
    const fallback = selectedFolder !== 'ALL' ? selectedFolder : state.folders[0]?.name || 'Senzo Fab';
    const res = bulkImportDesigns(bulkText, fallback);
    if (!res.ok) {
      onNotify(res.error || 'Bulk import failed.', 'error');
      return;
    }
    onNotify(res.message || 'Designs imported.', 'success');
    setShowBulkModal(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `SomyaTouch_DesignMaster_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Design Code',
        'Design Name',
        'Folder / Brand',
        'Category',
        'Allowed Thicknesses',
        'Available Finishes',
        'Tissue Required',
        'Status',
      ],
      filteredDesigns.map((d) => [
        d.designCode,
        d.designName,
        d.folder,
        d.category,
        d.allowedThicknesses.join(' / '),
        d.availableFinishes.join(' / '),
        d.tissueRequired ? 'Yes' : 'No',
        d.status,
      ])
    );
  };

  const handleExportExcel = () => {
    const rows = filteredDesigns.map((d) => ({
      'Design Code': d.designCode,
      'Design Name': d.designName,
      'Folder / Brand': d.folder,
      Category: d.category,
      'Allowed Thicknesses': d.allowedThicknesses.join(', '),
      'Available Finishes': d.availableFinishes.join(', '),
      'Tissue Required': d.tissueRequired ? 'Yes' : 'No',
      Status: d.status,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet['!cols'] = [
      { wch: 15 },
      { wch: 28 },
      { wch: 18 },
      { wch: 20 },
      { wch: 24 },
      { wch: 22 },
      { wch: 16 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Design Master');
    XLSX.writeFile(wb, `SomyaTouch_DesignMaster_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onNotify('Design Master Excel (.xlsx) डाउनलोड हो गया।', 'success');
  };

  const handleDownloadSampleExcel = () => {
    const f1 = state.folders[0]?.name || 'Senzo Fab';
    const f2 = state.folders[1]?.name || 'Lam Craft';
    const f3 = state.folders[2]?.name || 'Senzo Color';
    const allTh = masterSettings.thicknesses.join(', ');
    const sampleRows = [
      {
        'Design Code': 'ST-1102',
        'Design Name': 'Ivory Twill Weave',
        'Folder / Brand': f1,
        Category: masterSettings.categories[0] || 'Fabric',
        'Allowed Thicknesses': allTh,
        'Available Finishes': masterSettings.finishes.slice(0, 2).join(', '),
        'Tissue Required': 'Yes',
        Status: 'Active',
      },
      {
        'Design Code': 'ST-2190',
        'Design Name': 'Smoked Walnut Plank',
        'Folder / Brand': f2,
        Category: masterSettings.categories[1] || 'Wooden',
        'Allowed Thicknesses': allTh,
        'Available Finishes': masterSettings.finishes.join(', '),
        'Tissue Required': 'Yes',
        Status: 'Active',
      },
      {
        'Design Code': 'ST-3120',
        'Design Name': 'Pearl Grey Pastel',
        'Folder / Brand': f3,
        Category: masterSettings.categories[2] || 'Plain/Pastel Color',
        'Allowed Thicknesses': masterSettings.thicknesses[0] || '0.72mm',
        'Available Finishes': masterSettings.finishes[0] || 'SF',
        'Tissue Required': 'No',
        Status: 'Active',
      },
    ];
    const sheet = XLSX.utils.json_to_sheet(sampleRows);
    sheet['!cols'] = [
      { wch: 15 },
      { wch: 26 },
      { wch: 18 },
      { wch: 20 },
      { wch: 24 },
      { wch: 22 },
      { wch: 16 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Design Master Template');
    XLSX.writeFile(wb, 'SomyaTouch_DesignMaster_Sample_Template.xlsx');
    onNotify('Sample Excel Template (.xlsx) डाउनलोड हो गया।', 'success');
  };

  const openExcelImportModal = () => {
    const defaultFolder =
      selectedFolder !== 'ALL' ? selectedFolder : state.folders[0]?.name || 'Senzo Fab';
    setExcelTargetFolder(defaultFolder);
    setExcelFileName('');
    setExcelPreviewRows([]);
    setExcelParseError('');
    setShowExcelModal(true);
  };

  const handleExcelFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelFileName(file.name);
    setExcelParseError('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          setExcelParseError('Excel फाइल में कोई शीट नहीं मिली।');
          setExcelPreviewRows([]);
          return;
        }
        const sheet = workbook.Sheets[firstSheetName];
        const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: '',
        });

        const nonEmptyRows = rawMatrix.filter(
          (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
        );
        if (nonEmptyRows.length === 0) {
          setExcelParseError('चयनित Excel शीट खाली है।');
          setExcelPreviewRows([]);
          return;
        }

        // Detect whether row 0 is a header row
        const firstRowStrings = (nonEmptyRows[0] as unknown[]).map((c) =>
          String(c ?? '')
            .trim()
            .toLowerCase()
        );
        const looksLikeHeader = firstRowStrings.some(
          (h) =>
            h.includes('code') ||
            h.includes('design') ||
            h.includes('folder') ||
            h.includes('brand') ||
            h.includes('category') ||
            h.includes('finish') ||
            h.includes('thickness')
        );

        const findCol = (matchers: string[], fallbackIdx: number): number => {
          if (!looksLikeHeader) return fallbackIdx;
          const exactIdx = firstRowStrings.findIndex((h) => matchers.some((m) => h === m));
          if (exactIdx !== -1) return exactIdx;
          const partialIdx = firstRowStrings.findIndex((h) =>
            matchers.some((m) => h.includes(m))
          );
          return partialIdx;
        };

        const codeCol = findCol(['design code', 'design no', 'code', 'design_code', 'sku', 'no'], 0);
        const nameCol = findCol(['design name', 'name', 'design_name', 'title', 'description'], 1);
        const folderCol = findCol(['folder / brand', 'folder', 'brand', 'catalogue', 'catalog', 'book'], 2);
        const catCol = findCol(['category', 'cat', 'type', 'group'], 3);
        const thickCol = findCol(['allowed thicknesses', 'thickness', 'thick', 'mm'], 4);
        const finishCol = findCol(['available finishes', 'finish', 'finishes', 'surface', 'texture'], 5);
        const tissueCol = findCol(['tissue required', 'tissue', 'overlay'], 6);
        const statusCol = findCol(['status', 'active'], 7);

        const dataRows = looksLikeHeader ? nonEmptyRows.slice(1) : nonEmptyRows;
        const existingCodeSet = new Set(
          state.designs.map((d) => d.designCode.trim().toUpperCase())
        );

        const splitList = (val: string): string[] =>
          val
            .split(/[,/|;]+/)
            .map((x) => x.trim())
            .filter(Boolean);

        const parsed: ParsedExcelDesignRow[] = [];
        for (const r of dataRows) {
          const cells = r as unknown[];
          const getVal = (idx: number) => (idx >= 0 && idx < cells.length ? String(cells[idx] ?? '').trim() : '');

          const code = getVal(codeCol >= 0 ? codeCol : 0).toUpperCase();
          if (!code) continue;

          const name = getVal(nameCol >= 0 ? nameCol : 1) || code;
          const folder = getVal(folderCol) || excelTargetFolder || state.folders[0]?.name || 'Senzo Fab';
          const category = getVal(catCol) || masterSettings.categories[0] || 'Fabric';

          const rawThickStr = getVal(thickCol);
          const allowedThicknesses = rawThickStr
            ? splitList(rawThickStr)
            : [...masterSettings.thicknesses];

          const rawFinishStr = getVal(finishCol);
          const availableFinishes = rawFinishStr
            ? splitList(rawFinishStr)
            : masterSettings.finishes.slice(0, 2);

          const rawTissue = getVal(tissueCol).toLowerCase();
          const tissueRequired = rawTissue
            ? !['no', 'n', 'false', '0', 'nahi', 'नहीं'].includes(rawTissue)
            : category.toLowerCase() !== 'liner';

          const rawStatus = getVal(statusCol).toLowerCase();
          const status: 'Active' | 'Discontinued' =
            rawStatus.includes('discont') || rawStatus === 'inactive'
              ? 'Discontinued'
              : 'Active';

          parsed.push({
            designCode: code,
            designName: name,
            folder,
            category,
            allowedThicknesses,
            availableFinishes,
            tissueRequired,
            status,
            isExisting: existingCodeSet.has(code),
          });
        }

        if (parsed.length === 0) {
          setExcelParseError(
            'कोई वैध डिज़ाइन नहीं मिला। कृपया सुनिश्चित करें कि पहले कॉलम में Design Code है।'
          );
          setExcelPreviewRows([]);
          return;
        }

        setExcelPreviewRows(parsed);
      } catch {
        setExcelParseError(
          'Excel फाइल पढ़ी नहीं जा सकी। कृपया मान्य .xlsx, .xls या .csv फाइल अपलोड करें।'
        );
        setExcelPreviewRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmExcelImport = () => {
    if (excelPreviewRows.length === 0) return;
    const res = importDesignExcelRows(excelPreviewRows, excelTargetFolder);
    if (!res.ok) {
      onNotify(res.error || 'Excel import failed.', 'error');
      return;
    }
    onNotify(res.message || 'Excel designs imported.', 'success');
    setShowExcelModal(false);
    setExcelPreviewRows([]);
    setExcelFileName('');
  };

  const toggleThickness = (t: LaminateThickness) => {
    setDesignForm((prev) => ({
      ...prev,
      allowedThicknesses: prev.allowedThicknesses.includes(t)
        ? prev.allowedThicknesses.filter((x) => x !== t)
        : [...prev.allowedThicknesses, t],
    }));
  };

  const toggleFinish = (f: LaminateFinish) => {
    setDesignForm((prev) => ({
      ...prev,
      availableFinishes: prev.availableFinishes.includes(f)
        ? prev.availableFinishes.filter((x) => x !== f)
        : [...prev.availableFinishes, f],
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 02 · Dynamic Catalog Sync Engine
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Folder-Wise Design Master
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage Brand Folders and Designs. Changes automatically sync to Raw Material Rolls, Design Dryer, AC Room, Hot Press, Warehouse, and Wholesale Orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openExcelImportModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-600 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel Import (.xlsx / .csv)
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-amber-600" />
            Bulk Paste
          </button>
          <button
            type="button"
            onClick={openCreateFolder}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="h-3.5 w-3.5 text-amber-600" />
            Create Folder
          </button>
          <button
            type="button"
            onClick={openCreateDesign}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-amber-400" />
            Add Design
          </button>
        </div>
      </div>

      {/* Folder Rail + Design Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Folder Sidebar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-3 h-fit">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Catalog Folders ({state.folders.length})
            </span>
          </div>

          <div className="mt-2.5 space-y-1">
            <button
              type="button"
              onClick={() => setSelectedFolder('ALL')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                selectedFolder === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>All Folders</span>
              <span className="font-mono text-[11px]">{state.designs.length}</span>
            </button>

            {state.folders.map((folder) => {
              const count = state.designs.filter((d) => d.folder === folder.name).length;
              const isSelected = selectedFolder === folder.name;
              return (
                <div
                  key={folder.id}
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 transition-colors ${
                    isSelected ? 'bg-amber-50 border border-amber-200' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolder(folder.name)}
                    className="flex flex-1 items-center justify-between px-1 text-left text-xs font-semibold text-slate-800 min-w-0"
                  >
                    <span className="truncate">{folder.name}</span>
                    <span className="ml-2 font-mono text-[11px] text-slate-500">{count}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openRenameFolder(folder.id, folder.name)}
                    className="ml-1 rounded p-1 text-slate-400 hover:bg-white hover:text-amber-700"
                    title="Rename folder"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Design Catalog Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden lg:col-span-9">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {selectedFolder === 'ALL' ? 'All Catalog Designs' : `${selectedFolder} — Folder`}
              </h2>
              <p className="text-xs text-slate-500">
                Showing {filteredDesigns.length} design{filteredDesigns.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                <ArrowUpDown className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'code_asc' | 'code_desc' | 'name_asc')
                  }
                  className="bg-transparent font-semibold text-slate-800 focus:outline-none"
                  aria-label="Sort designs"
                >
                  <option value="code_asc">Code क्रम (501 → 999 ↑)</option>
                  <option value="code_desc">Code क्रम (999 → 501 ↓)</option>
                  <option value="name_asc">Name क्रम (A → Z)</option>
                </select>
              </div>
              <div className="relative flex-1 sm:w-60 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search code, design name..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-3 text-center">#</th>
                  <th className="px-4 py-3">Design Code &amp; Name</th>
                  <th className="px-4 py-3">Folder / Category</th>
                  <th className="px-4 py-3">Thicknesses &amp; Finishes</th>
                  <th className="px-4 py-3">Tissue</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDesigns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                      No designs found in this folder. Add a design or use Excel Import.
                    </td>
                  </tr>
                ) : (
                  filteredDesigns.map((d, index) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-slate-400">
                        {index + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-bold text-slate-900">{d.designCode}</div>
                        <div className="text-xs font-medium text-slate-600">{d.designName}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-semibold text-slate-900">{d.folder}</div>
                        <div className="text-slate-500">{d.category}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-mono font-semibold text-slate-800">
                          {d.allowedThicknesses.join(' · ')}
                        </div>
                        <div className="text-slate-500">{d.availableFinishes.join(' / ')}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                        {d.tissueRequired ? 'Yes (Overlay)' : 'No'}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            d.status === 'Active' ? 'text-emerald-700' : 'text-slate-400'
                          }
                        >
                          {d.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditDesign(d)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-amber-500"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = deleteDesign(d.id);
                              if (res.ok) onNotify(res.message || 'Deleted.', 'success');
                            }}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-600"
                            title="Delete design"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create / Rename Folder Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingFolder ? `Rename Folder "${editingFolder.name}"` : 'Create New Brand Folder'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveFolder} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Folder / Brand Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Royal Acrylic"
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {!editingFolder && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Description</label>
                  <input
                    type="text"
                    placeholder="Catalog notes..."
                    value={folderDescInput}
                    onChange={(e) => setFolderDescInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFolderModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {editingFolder ? 'Rename Across ERP' : 'Create Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Design Modal */}
      {showDesignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-amber-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  {designForm.id ? 'Edit Design Entry' : 'Add Design to Catalog Folder'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDesignModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDesign} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Design Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ST-1125"
                    value={designForm.designCode}
                    onChange={(e) => setDesignForm({ ...designForm, designCode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Folder / Brand *
                  </label>
                  <select
                    value={designForm.folder}
                    onChange={(e) => setDesignForm({ ...designForm, folder: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {state.folders.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Design Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Classic Herringbone Sand"
                  value={designForm.designName}
                  onChange={(e) => setDesignForm({ ...designForm, designName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Category</label>
                <select
                  value={designForm.category}
                  onChange={(e) =>
                    setDesignForm({
                      ...designForm,
                      category: e.target.value as DesignCategory,
                      standardRate: 0,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {masterSettings.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Allowed Thicknesses
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {masterSettings.thicknesses.map((t) => {
                    const active = designForm.allowedThicknesses.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleThickness(t)}
                        className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Available Finishes
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {masterSettings.finishes.map((f) => {
                    const active = designForm.availableFinishes.includes(f);
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => toggleFinish(f)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          active
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tissue / Overlay Required
                  </label>
                  <select
                    value={designForm.tissueRequired ? 'yes' : 'no'}
                    onChange={(e) =>
                      setDesignForm({ ...designForm, tissueRequired: e.target.value === 'yes' })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="yes">Yes ({masterSettings.defaultTissueGsm} GSM Overlay)</option>
                    <option value="no">No</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Status</label>
                  <select
                    value={designForm.status}
                    onChange={(e) =>
                      setDesignForm({
                        ...designForm,
                        status: e.target.value as 'Active' | 'Discontinued',
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Active">Active</option>
                    <option value="Discontinued">Discontinued</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDesignModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Save Design
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Paste / CSV Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Bulk Paste / CSV Import Designs
                </h3>
                <p className="text-xs text-slate-500">
                  Format per line: <span className="font-mono">Design Code, Design Name, Folder, Category, Finish</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleBulkImport} className="space-y-4 p-6">
              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed focus:border-amber-600 focus:outline-none"
              />
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Import Designs Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel (.xlsx / .xls / .csv) Upload & Preview Modal */}
      {showExcelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Excel Data Import — Folder-Wise Design Master
                  </h3>
                  <p className="text-xs text-slate-500">
                    सीधे Excel (.xlsx / .xls) या .csv फाइल अपलोड करें — नए फ़ोल्डर, कैटेगरी, थिकनेस व फ़िनिश अपने आप सिंक हो जाएंगे।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExcelModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Step 1: Default Folder + Sample Template */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <label className="block font-semibold text-slate-700">
                    डिफ़ॉल्ट फ़ोल्डर (यदि Excel में Folder कॉलम न हो)
                  </label>
                  <select
                    value={excelTargetFolder}
                    onChange={(e) => setExcelTargetFolder(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    {state.folders.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col justify-between">
                  <span className="font-semibold text-slate-700">
                    सैंपल Excel फ़ॉर्मेट डाउनलोड करें (.xlsx)
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    className="mt-1.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Sample Excel Template (.xlsx)
                  </button>
                </div>
              </div>

              {/* Step 2: Upload Excel File Picker */}
              <div className="rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center">
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileSelected}
                  className="hidden"
                />
                <FileSpreadsheet className="mx-auto h-9 w-9 text-emerald-600" />
                <div className="mt-2 font-display text-sm font-bold text-slate-900">
                  {excelFileName
                    ? `चयनित फाइल: ${excelFileName}`
                    : 'अपनी Design Master Excel (.xlsx / .xls / .csv) फाइल चुनें'}
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Columns: <span className="font-mono font-semibold">Design Code, Design Name, Folder / Brand, Category, Allowed Thicknesses, Available Finishes, Tissue Required, Status</span>
                </p>
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-600 shadow-xs"
                >
                  <Upload className="h-4 w-4" />
                  {excelFileName ? 'दूसरी Excel फाइल चुनें' : 'Excel फाइल चुनें (Choose Excel File)'}
                </button>
                {excelParseError && (
                  <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {excelParseError}
                  </p>
                )}
              </div>

              {/* Step 3: Parsed Rows Preview */}
              {excelPreviewRows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>
                        कुल {excelPreviewRows.length} डिज़ाइन पढ़े गए (
                        {excelPreviewRows.filter((r) => !r.isExisting).length} नए ·{' '}
                        {excelPreviewRows.filter((r) => r.isExisting).length} अपडेट)
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      पहले {Math.min(10, excelPreviewRows.length)} रिकॉर्ड का प्रीव्यू
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Design Name</th>
                          <th className="px-3 py-2">Folder</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2">Thickness &amp; Finish</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {excelPreviewRows.slice(0, 10).map((row, idx) => (
                          <tr key={`${row.designCode}-${idx}`} className="bg-white">
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">
                              {row.designCode}
                            </td>
                            <td className="px-3 py-2 text-slate-700">{row.designName}</td>
                            <td className="px-3 py-2 font-semibold text-slate-800">{row.folder}</td>
                            <td className="px-3 py-2 text-slate-600">{row.category}</td>
                            <td className="px-3 py-2 text-[11px]">
                              <div className="font-mono text-slate-800">
                                {row.allowedThicknesses.join(' · ')}
                              </div>
                              <div className="text-slate-500">
                                {row.availableFinishes.join(' / ')}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              <span
                                className={
                                  row.isExisting ? 'text-amber-700' : 'text-emerald-700'
                                }
                              >
                                {row.isExisting ? 'Update' : 'New'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowExcelModal(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={excelPreviewRows.length === 0}
                onClick={handleConfirmExcelImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-amber-400" />
                Import {excelPreviewRows.length > 0 ? `${excelPreviewRows.length} ` : ''}Designs into Master
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
