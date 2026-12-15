import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  Edit3,
  RotateCcw,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { ALL_MODULES, type ErpUser, type ModuleId } from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadJsonBackup, formatDateShort } from '../exportUtils';

interface UsersPermissionsViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const ROLE_PRESETS: { label: string; permissions: ModuleId[] }[] = [
  {
    label: 'Full Admin',
    permissions: ALL_MODULES.map((m) => m.id),
  },
  {
    label: 'Chemical & Dryer Supervisor',
    permissions: ['dashboard', 'raw_materials', 'resin_kitchen', 'impregnation_ac'],
  },
  {
    label: 'AC Room & Press Supervisor',
    permissions: ['dashboard', 'design_master', 'impregnation_ac', 'hot_press'],
  },
  {
    label: 'QC & Sorting Supervisor',
    permissions: ['dashboard', 'sorting_qc', 'warehouse'],
  },
  {
    label: 'Loading & Dispatch Supervisor',
    permissions: ['dashboard', 'warehouse', 'wholesale_orders'],
  },
];

export const UsersPermissionsView: React.FC<UsersPermissionsViewProps> = ({
  store,
  onNotify,
}) => {
  const { state, currentUser, saveUser, deleteUser, importJsonState, resetDemoData } = store;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    id: undefined as string | undefined,
    fullName: '',
    roleTitle: 'Production Supervisor',
    email: '',
    password: '',
    isAdmin: false,
    active: true,
    permissions: ['dashboard', 'impregnation_ac'] as ModuleId[],
  });

  const openCreateModal = () => {
    setForm({
      id: undefined,
      fullName: '',
      roleTitle: 'Dryer & AC Room Supervisor',
      email: '',
      password: '',
      isAdmin: false,
      active: true,
      permissions: ['dashboard', 'impregnation_ac'],
    });
    setShowModal(true);
  };

  const openEditModal = (user: ErpUser) => {
    setForm({
      id: user.id,
      fullName: user.fullName,
      roleTitle: user.roleTitle,
      email: user.email,
      password: user.password,
      isAdmin: user.isAdmin,
      active: user.active,
      permissions: [...user.permissions],
    });
    setShowModal(true);
  };

  const togglePermission = (modId: ModuleId) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(modId)
        ? prev.permissions.filter((p) => p !== modId)
        : [...prev.permissions, modId],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveUser(form);
    if (!res.ok) {
      onNotify(res.error || 'Could not save user.', 'error');
      return;
    }
    onNotify(res.message || 'Staff account saved.', 'success');
    setShowModal(false);
  };

  const handleDelete = (id: string) => {
    const res = deleteUser(id);
    setConfirmDeleteId(null);
    if (!res.ok) {
      onNotify(res.error || 'Could not delete user.', 'error');
      return;
    }
    onNotify(res.message || 'User removed.', 'success');
  };

  const handleUploadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importJsonState(String(reader.result || ''));
      onNotify(
        res.ok ? res.message || 'Backup restored.' : res.error || 'Import failed.',
        res.ok ? 'success' : 'error'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            Module 01 · Admin Access Control &amp; Staff Accounts
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Users &amp; Module Permissions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create Supervisor accounts with Email &amp; Password and control exact module visibility across Somya Touch Laminate Pvt. Ltd.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <UserPlus className="h-4 w-4 text-amber-400" />
          Create Supervisor / Staff User
        </button>
      </div>

      {/* Staff Accounts Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Factory Staff Directory ({state.users.length})
            </h2>
            <p className="text-xs text-slate-500">
              Supervisors signing in with these credentials only see their checked modules.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Staff Name &amp; Role</th>
                <th className="px-4 py-3">Login Email &amp; Password</th>
                <th className="px-4 py-3">Permitted Modules</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.users.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{user.fullName}</span>
                      {user.isAdmin && (
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                          · Admin
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {user.roleTitle} · Added {formatDateShort(user.createdAt)}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs">
                    <div className="font-semibold text-slate-800">{user.email}</div>
                    <div className="text-slate-400">Pass: {user.password}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 max-w-sm">
                    <div className="font-medium text-slate-800">
                      {user.permissions.length} / {ALL_MODULES.length} Modules
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                      {user.permissions
                        .map((pid) => ALL_MODULES.find((m) => m.id === pid)?.label || pid)
                        .join(' · ')}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold">
                    <span className={user.active ? 'text-emerald-700' : 'text-rose-700'}>
                      {user.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(user)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-amber-500 hover:bg-amber-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>

                      {currentUser?.id !== user.id &&
                        (confirmDeleteId === user.id ? (
                          <button
                            type="button"
                            onClick={() => handleDelete(user.id)}
                            className="rounded-md bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(user.id)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-600"
                            title="Delete user"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Backup & Reset Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-amber-600" />
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Factory ERP Data Backup &amp; System Reset
            </h2>
            <p className="text-xs text-slate-500">
              Export or restore complete Morbi plant data (`localStorage` persists all records across refreshes).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              downloadJsonBackup(state);
              onNotify('Downloaded full Somya Touch ERP JSON backup.', 'success');
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4 text-amber-400" />
            Export Full JSON Backup
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleUploadJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Import JSON Backup
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Sample Dataset
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs">
              <span className="font-semibold text-rose-900">Reset entire ERP to sample data?</span>
              <button
                type="button"
                onClick={() => {
                  const res = resetDemoData();
                  setConfirmReset(false);
                  onNotify(res.message || 'Demo data restored.', 'success');
                }}
                className="rounded bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Staff Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {form.id ? 'Edit Staff Account & Permissions' : 'Create New Supervisor / Staff User'}
                </h3>
                <p className="text-xs text-slate-500">
                  User can sign in immediately with these Email &amp; Password credentials
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sureshbhai Makwana"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Role Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. QC & Sorting Supervisor"
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Login Email ID *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="supervisor@somyatouch.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Password *</label>
                  <input
                    type="text"
                    required
                    placeholder="Create login password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              {/* Quick Presets */}
              <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Quick Permission Presets
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ROLE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          roleTitle: prev.id ? prev.roleTitle : preset.label,
                          isAdmin: preset.label === 'Full Admin',
                          permissions: [...preset.permissions],
                        }))
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-amber-500 hover:bg-amber-50"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Module Permission Checkboxes */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Module-Level Permissions ({form.permissions.length} selected)
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isAdmin}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          isAdmin: e.target.checked,
                          permissions: e.target.checked
                            ? ALL_MODULES.map((m) => m.id)
                            : prev.permissions,
                        }))
                      }
                      className="rounded border-slate-300 text-amber-600"
                    />
                    Admin Privileges
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ALL_MODULES.map((mod) => {
                    const checked = form.permissions.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => togglePermission(mod.id)}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                          checked
                            ? 'border-slate-900 bg-slate-900/5'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{mod.label}</div>
                          <div className="text-[11px] text-slate-500">{mod.description}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Account Active (Can Sign In)
                </label>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {form.id ? 'Save Changes' : 'Create Staff Account'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
