import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DESIGN_CATEGORIES,
  FINISHES,
  THICKNESSES,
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

export const DesignMasterView: React.FC<DesignMasterViewProps> = ({ store, onNotify }) => {
  const { state, createFolder, renameFolder, saveDesign, deleteDesign, bulkImportDesigns } = store;

  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<{ id: string; name: string } | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderDescInput, setFolderDescInput] = useState('');

  const [showDesignModal, setShowDesignModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState(
    'ST-1102, Ivory Twill Weave, Senzo Fab, Fabric, SF\nST-2190, Smoked Walnut Plank, Lam Craft, Wooden, Structure\nST-3120, Pearl Grey Pastel, Senzo Color, Plain/Pastel Color, HG/SMT'
  );

  const [designForm, setDesignForm] = useState({
    id: undefined as string | undefined,
    designCode: '',
    designName: '',
    folder: state.folders[0]?.name || 'Senzo Fab',
    category: 'Fabric' as DesignCategory,
    allowedThicknesses: ['0.72mm', '0.82mm', '0.92mm'] as LaminateThickness[],
    availableFinishes: ['SF', 'Structure'] as LaminateFinish[],
    tissueRequired: true,
    status: 'Active' as 'Active' | 'Discontinued',
    standardRate: 640,
  });

  const filteredDesigns = useMemo(() => {
    return state.designs.filter((d) => {
      if (selectedFolder !== 'ALL' && d.folder !== selectedFolder) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        d.designCode.toLowerCase().includes(q) ||
        d.designName.toLowerCase().includes(q) ||
        d.folder.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      );
    });
  }, [state.designs, selectedFolder, search]);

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
      category: 'Fabric',
      allowedThicknesses: ['0.72mm', '0.82mm', '0.92mm'],
      availableFinishes: ['SF', 'Structure'],
      tissueRequired: true,
      status: 'Active',
      standardRate: 640,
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
        'Standard Rate (INR)',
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
        d.standardRate || 0,
      ])
    );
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
            Bulk Paste / CSV Import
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
            <div className="relative w-full sm:w-64">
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

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Design Code &amp; Name</th>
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
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      No designs found in this folder. Add a design or use Bulk Paste Import.
                    </td>
                  </tr>
                ) : (
                  filteredDesigns.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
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

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={designForm.category}
                    onChange={(e) =>
                      setDesignForm({
                        ...designForm,
                        category: e.target.value as DesignCategory,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {DESIGN_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Wholesale Base Rate (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={designForm.standardRate}
                    onChange={(e) =>
                      setDesignForm({ ...designForm, standardRate: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Allowed Thicknesses
                </label>
                <div className="mt-1.5 flex gap-2">
                  {THICKNESSES.map((t) => {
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
                <div className="mt-1.5 flex gap-2">
                  {FINISHES.map((f) => {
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
                    <option value="yes">Yes (28 GSM Overlay)</option>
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
    </div>
  );
};
