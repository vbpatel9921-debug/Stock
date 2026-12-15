import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  Cloud,
  Download,
  Edit3,
  History,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ALL_MODULES,
  ERP_ROLES_12,
  type ErpRoleCode,
  type ErpUser,
  type ModuleId,
} from '../types';
import type { ErpStore } from '../useErpStore';
import { downloadJsonBackup, formatDateShort } from '../exportUtils';
import { MODULE_LABELS, tx, type UiLanguage } from '../i18n';

interface UsersPermissionsViewProps {
  store: ErpStore;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  lang?: UiLanguage;
}

export const UsersPermissionsView: React.FC<UsersPermissionsViewProps> = ({
  store,
  onNotify,
  lang = 'hi',
}) => {
  const {
    state,
    currentUser,
    cloudUser,
    cloudSyncStatus,
    saveUser,
    activateUserFirebaseLogin,
    syncAllStaffLoginsToFirebase,
    sendPasswordReset,
    deleteUser,
    importJsonState,
    resetDemoData,
    clearAllData,
    syncNowToCloud,
    appendAuditLog,
  } = store;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [syncingAllAuth, setSyncingAllAuth] = useState(false);

  const primaryAdmin = state.users.find((u) => u.isAdmin && u.active) || state.users[0];

  const [form, setForm] = useState({
    id: undefined as string | undefined,
    fullName: '',
    roleTitle: 'Production Manager',
    roleCode: 'production_manager' as ErpRoleCode,
    email: '',
    password: '',
    isAdmin: false,
    active: true,
    permissions: ['dashboard', 'production_workflow'] as ModuleId[],
  });

  const openCreateModal = () => {
    const defaultRole = ERP_ROLES_12[3];
    setForm({
      id: undefined,
      fullName: '',
      roleTitle: lang === 'hi' ? defaultRole.nameHi : defaultRole.name,
      roleCode: defaultRole.code,
      email: '',
      password: '',
      isAdmin: false,
      active: true,
      permissions: [...defaultRole.defaultModules],
    });
    setShowModal(true);
  };

  const openEditModal = (user: ErpUser) => {
    setForm({
      id: user.id,
      fullName: user.fullName,
      roleTitle: user.roleTitle,
      roleCode: user.roleCode || (user.isAdmin ? 'super_admin' : 'production_manager'),
      email: user.email,
      password: user.password,
      isAdmin: user.isAdmin,
      active: user.active,
      permissions: [...user.permissions],
    });
    setShowModal(true);
  };

  const applyRolePreset = (roleCode: ErpRoleCode) => {
    const found = ERP_ROLES_12.find((r) => r.code === roleCode);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      roleCode: found.code,
      roleTitle: lang === 'hi' ? found.nameHi : found.name,
      isAdmin: found.code === 'super_admin',
      permissions: [...found.defaultModules],
    }));
  };

  const togglePermission = (modId: ModuleId) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(modId)
        ? prev.permissions.filter((p) => p !== modId)
        : [...prev.permissions, modId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    const res = await saveUser(form);
    setSavingUser(false);
    if (!res.ok) {
      onNotify(res.error || 'Could not save user.', 'error');
      return;
    }
    appendAuditLog(
      'users_permissions',
      form.id ? 'USER_UPDATED' : 'USER_CREATED',
      form.email.trim().toLowerCase(),
      `${form.fullName.trim()} (${form.roleTitle}) · ${form.permissions.length} modules`
    );
    onNotify(res.message || 'Staff account saved.', 'success');
    setShowModal(false);
  };

  const handleActivateLogin = async (userId: string) => {
    setActivatingId(userId);
    const res = await activateUserFirebaseLogin(userId);
    setActivatingId(null);
    onNotify(
      res.ok ? res.message || 'Login activated.' : res.error || 'Could not activate login.',
      res.ok ? 'success' : 'error'
    );
  };

  const handleSyncAllStaffLogins = async () => {
    setSyncingAllAuth(true);
    const res = await syncAllStaffLoginsToFirebase();
    setSyncingAllAuth(false);
    onNotify(
      res.ok ? res.message || 'Staff logins synced.' : res.error || 'Sync failed.',
      res.ok ? 'success' : 'error'
    );
  };

  const handleSendResetEmail = async (email: string) => {
    setActivatingId(`reset-${email}`);
    const res = await sendPasswordReset(email);
    setActivatingId(null);
    onNotify(
      res.ok ? res.message || 'Password reset email sent.' : res.error || 'Could not send reset email.',
      res.ok ? 'success' : 'error'
    );
  };

  const handleDelete = (id: string) => {
    const target = state.users.find((u) => u.id === id);
    const res = deleteUser(id);
    setConfirmDeleteId(null);
    if (!res.ok) {
      onNotify(res.error || 'Could not delete user.', 'error');
      return;
    }
    if (target) {
      appendAuditLog(
        'users_permissions',
        'USER_DELETED',
        target.email,
        `Removed ${target.fullName} (${target.roleTitle})`
      );
    }
    onNotify(res.message || 'User removed.', 'success');
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    const res = await syncNowToCloud();
    setSyncing(false);
    onNotify(
      res.ok ? res.message || 'Synced to Cloud.' : res.error || 'Cloud sync failed.',
      res.ok ? 'success' : 'error'
    );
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
            {tx(lang, 'एडमिन कंट्रोल · 12 रोल व सिस्टम ऑडिट', 'Admin Access Control · 12 Roles & Audit')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {tx(lang, 'यूज़र मैनेजमेंट, रोल अनुमतियाँ व ऑडिट लॉग', 'Users, 12-Role Permissions & Audit Logs')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {tx(
              lang,
              'Firebase Console में बनाए गए Email & Password यूज़र्स के लिए यहाँ से ERP रोल और मॉड्यूल अनुमतियाँ मैनेज करें।',
              'Manage 12-role ERP module permissions for users created in Firebase Console (Email & Password authentication).'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleCloudSync()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-amber-500 hover:bg-amber-50 disabled:opacity-60 whitespace-nowrap"
          >
            {syncing ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-600" />
            ) : (
              <Cloud className="h-3.5 w-3.5 text-emerald-600" />
            )}
            {tx(lang, `क्लाउड सिंक (${cloudSyncStatus})`, `Cloud Sync (${cloudSyncStatus})`)}
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4 text-amber-400" />
            {tx(lang, 'नया स्टाफ रोल मैप करें', 'Add Staff Role Profile')}
          </button>
        </div>
      </div>

      {/* Firebase Email & Password Auth Banner */}
      {primaryAdmin && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-slate-900 p-2 text-emerald-400 shrink-0">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                {tx(lang, 'Firebase Email & Password ऑटो-लॉगिन सक्रिय', 'Firebase Email & Password Auto-Provisioning Active')}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {tx(lang, 'वर्तमान साइन-इन ईमेल:', 'Signed-in Email:')}{' '}
                <span className="font-mono text-slate-800">{cloudUser?.email || primaryAdmin.email}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {tx(
                  lang,
                  'यहाँ बनाया गया हर नया स्टाफ खाता अपने आप Firebase Auth में जुड़ जाता है। पहले से बने हुए किसी यूज़र का लॉगिन चालू करने के लिए नीचे "लॉगिन एक्टिवेट" या दाईं ओर "सभी लॉगिन सिंक करें" पर क्लिक करें।',
                  'Every staff account created here is automatically provisioned in Firebase Auth. For any existing staff user created earlier, click "Activate Login" or "Sync All Staff Logins".'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
            <button
              type="button"
              disabled={syncingAllAuth}
              onClick={() => void handleSyncAllStaffLogins()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
            >
              {syncingAllAuth ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserCheck className="h-3.5 w-3.5" />
              )}
              {tx(lang, 'सभी लॉगिन सिंक करें', 'Sync All Staff Logins')}
            </button>

            <button
              type="button"
              onClick={() => openEditModal(primaryAdmin)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Edit3 className="h-3.5 w-3.5 text-emerald-400" />
              {tx(lang, 'एडमिन प्रोफ़ाइल संपादित करें', 'Edit Admin Profile')}
            </button>
          </div>
        </div>
      )}

      {/* Sub Tabs: Users vs Audit Logs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'users'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {tx(lang, `स्टाफ यूज़र्स व 12 रोल (${state.users.length})`, `Staff Users & 12 Roles (${state.users.length})`)}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'audit'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          {tx(lang, `सिस्टम ऑडिट लॉग्स (${state.auditLogs.length})`, `Immutable Audit Logs (${state.auditLogs.length})`)}
        </button>
      </div>

      {activeTab === 'users' ? (
        <>
          {/* Staff Accounts Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {tx(lang, `फैक्ट्री स्टाफ डायरेक्टरी (${state.users.length})`, `Factory Staff Directory (${state.users.length})`)}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'प्रत्येक यूज़र को केवल उनके चुने हुए मॉड्यूल ही दिखाई देते हैं।',
                    'Each user only sees and operates the exact modules assigned to their role.'
                  )}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">{tx(lang, 'नाम व रोल', 'Staff Name & Role')}</th>
                    <th className="px-4 py-3">{tx(lang, 'लॉगिन ईमेल व पासवर्ड', 'Login Email & Password')}</th>
                    <th className="px-4 py-3">{tx(lang, 'अधिकृत मॉड्यूल', 'Permitted Modules')}</th>
                    <th className="px-4 py-3">{tx(lang, 'स्थिति', 'Status')}</th>
                    <th className="px-5 py-3 text-right">{tx(lang, 'कार्रवाई', 'Actions')}</th>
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
                              · Super Admin
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {user.roleTitle} · {formatDateShort(user.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">
                        <div className="font-semibold text-slate-800">{user.email}</div>
                        <div className="text-slate-400">Pass: {user.password}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-sm">
                        <div className="font-medium text-slate-800 font-mono">
                          {user.permissions.length} / {ALL_MODULES.length} {tx(lang, 'मॉड्यूल', 'Modules')}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                          {user.permissions
                            .slice(0, 6)
                            .map((pid) =>
                              lang === 'hi'
                                ? MODULE_LABELS[pid]?.hi || pid
                                : MODULE_LABELS[pid]?.en || pid
                            )
                            .join(' · ')}
                          {user.permissions.length > 6 ? ` +${user.permissions.length - 6}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span className={user.active ? 'text-emerald-700' : 'text-rose-700'}>
                          {user.active ? tx(lang, 'सक्रिय', 'Active') : tx(lang, 'निष्क्रिय', 'Disabled')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={activatingId === user.id}
                            onClick={() => void handleActivateLogin(user.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
                            title={tx(lang, 'इस यूज़र का Firebase लॉगिन एक्टिवेट/जाँचें', 'Activate or verify Firebase Auth login for this user')}
                          >
                            {activatingId === user.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <KeyRound className="h-3.5 w-3.5" />
                            )}
                            {tx(lang, 'लॉगिन एक्टिवेट', 'Activate Login')}
                          </button>

                          <button
                            type="button"
                            disabled={activatingId === `reset-${user.email}`}
                            onClick={() => void handleSendResetEmail(user.email)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:border-amber-500 hover:text-amber-700 disabled:opacity-60 whitespace-nowrap"
                            title={tx(lang, 'पासवर्ड रीसेट ईमेल भेजें', 'Send password reset email')}
                          >
                            <Mail className="h-3.5 w-3.5" />
                            {tx(lang, 'रीसेट', 'Reset')}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-amber-500 hover:bg-amber-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> {tx(lang, 'बदलें', 'Edit')}
                          </button>

                          {currentUser?.id !== user.id &&
                            (confirmDeleteId === user.id ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(user.id)}
                                className="rounded-md bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                              >
                                {tx(lang, 'हटाएं पुष्टि', 'Confirm Delete')}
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
                  {tx(lang, 'ERP डेटा बैकअप, रिस्टोर व रीसेट', 'Factory ERP Data Backup & System Reset')}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'क्लाउड सिंक के साथ-साथ पूरा JSON बैकअप डाउनलोड या अपलोड करें।',
                    'Export or restore full SOMYA TOUCH ERP state alongside Firebase Cloud Firestore sync.'
                  )}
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
                {tx(lang, 'पूरा JSON बैकअप डाउनलोड करें', 'Export Full JSON Backup')}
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
                {tx(lang, 'JSON बैकअप रिस्टोर करें', 'Import JSON Backup')}
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearAll(false);
                    setConfirmReset(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  {tx(lang, 'सैंपल डेटा रीसेट', 'Reset Sample Dataset')}
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs">
                  <span className="font-semibold text-amber-950">
                    {tx(lang, 'क्या पूरा डेटा सैंपल पर रीसेट करें?', 'Reset entire ERP to sample data?')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const res = resetDemoData();
                      setConfirmReset(false);
                      onNotify(res.message || 'Demo data restored.', 'success');
                    }}
                    className="rounded bg-amber-700 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
                  >
                    {tx(lang, 'हाँ, रीसेट करें', 'Confirm Reset')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                </div>
              )}

              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    setConfirmClearAll(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  {tx(lang, 'सभी डेटा डिलीट करें (Delete All Data)', 'Delete All Factory Data')}
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-rose-900">
                    {tx(
                      lang,
                      'क्या सभी स्टॉक, ऑर्डर, डिज़ाइन, प्रेस, QR और लॉग्स स्थायी रूप से डिलीट करें? (लॉगिन सुरक्षित रहेंगे)',
                      'Permanently delete ALL stock, orders, designs, press, QR & logs? (Logins stay safe)'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const res = clearAllData();
                      setConfirmClearAll(false);
                      onNotify(res.message || 'All data permanently cleared.', 'success');
                    }}
                    className="rounded bg-rose-700 px-3 py-1 font-semibold text-white hover:bg-rose-800"
                  >
                    {tx(lang, 'हाँ, सब डिलीट करें', 'Yes, Delete Everything')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* Immutable System Audit Logs Tab */
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {tx(lang, 'अपरिवर्तनीय सिस्टम ऑडिट लॉग (Append-Only)', 'Immutable System Audit Trail (Append-Only)')}
            </h2>
            <p className="text-xs text-slate-500">
              {tx(
                lang,
                'सभी प्रमुख फैक्ट्री, खरीद, QR, टैली और यूज़र बदलाव यहाँ स्थायी रूप से दर्ज हैं।',
                'Every key action across Purchase, Production, QR Traceability, Tally, and Users is permanently logged.'
              )}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">{tx(lang, 'समय', 'Timestamp')}</th>
                  <th className="px-4 py-3">{tx(lang, 'यूज़र / रोल', 'Actor & Role')}</th>
                  <th className="px-4 py-3">{tx(lang, 'मॉड्यूल', 'Module')}</th>
                  <th className="px-4 py-3">{tx(lang, 'कार्रवाई', 'Action')}</th>
                  <th className="px-4 py-3">{tx(lang, 'संदर्भ व विवरण', 'Reference & Details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                      {log.timestamp.replace('T', ' ').slice(0, 16)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{log.actorName}</div>
                      <div className="text-[11px] text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {lang === 'hi'
                        ? MODULE_LABELS[log.moduleKey]?.hi || log.moduleKey
                        : MODULE_LABELS[log.moduleKey]?.en || log.moduleKey}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-amber-800">{log.action}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="font-mono font-semibold text-slate-900">{log.entityRef}</span> —{' '}
                      {log.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Staff Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {form.id
                    ? tx(lang, 'यूज़र खाता व अनुमतियाँ संपादित करें', 'Edit Staff Account & Permissions')
                    : tx(lang, 'नया स्टाफ यूज़र बनाएं (12 रोल)', 'Create New Staff User (12 Roles)')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'सेव होते ही यूज़र इस ईमेल व पासवर्ड से तुरंत लॉगिन कर सकता है।',
                    'User can sign in immediately with these Email & Password credentials.'
                  )}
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

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {tx(lang, 'पूरा नाम *', 'Full Name *')}
                  </label>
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
                  <label className="block text-xs font-semibold text-slate-700">
                    {tx(lang, 'पद / रोल टाइटल *', 'Role Title *')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Press Operator / Accountant"
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {tx(lang, 'लॉगिन ईमेल ID *', 'Login Email ID *')}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="staff@somyatouch.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {tx(lang, 'लॉगिन पासवर्ड * (कम से कम 6 अक्षर)', 'Password * (min 6 characters)')}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    placeholder="e.g. somya123 (min 6 chars)"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              {/* All 12 Official ERP Role Presets */}
              <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {tx(lang, '12 आधिकारिक ERP रोल प्रीसेट (क्लिक करके अनुमतियाँ भरें)', '12 Official ERP Role Presets')}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ERP_ROLES_12.map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => applyRolePreset(preset.code)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        form.roleCode === preset.code
                          ? 'border-amber-600 bg-slate-900 text-amber-300'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:bg-amber-50'
                      }`}
                    >
                      {lang === 'hi' ? `${preset.nameHi} (${preset.name})` : preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Module Permission Checkboxes (All 18 Modules) */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {tx(
                      lang,
                      `मॉड्यूल अनुमतियाँ (${form.permissions.length} / ${ALL_MODULES.length} चयनित)`,
                      `Module Permissions (${form.permissions.length} / ${ALL_MODULES.length} selected)`
                    )}
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isAdmin}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          isAdmin: e.target.checked,
                          roleCode: e.target.checked ? 'super_admin' : prev.roleCode,
                          permissions: e.target.checked
                            ? ALL_MODULES.map((m) => m.id)
                            : prev.permissions,
                        }))
                      }
                      className="rounded border-slate-300 text-amber-600"
                    />
                    {tx(lang, 'सुपर एडमिन अधिकार', 'Super Admin Privileges')}
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {ALL_MODULES.map((mod) => {
                    const checked = form.permissions.includes(mod.id);
                    const bi = MODULE_LABELS[mod.id];
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => togglePermission(mod.id)}
                        className={`flex items-start gap-2 rounded-lg border p-2.5 text-left transition-colors ${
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
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {lang === 'hi' ? bi?.hi || mod.label : bi?.en || mod.label}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{mod.description}</div>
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
                  {tx(lang, 'खाता सक्रिय (लॉगिन की अनुमति)', 'Account Active (Can Sign In)')}
                </label>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {tx(lang, 'रद्द करें', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingUser}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingUser && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {savingUser
                      ? tx(lang, 'लॉगिन सेव हो रहा है...', 'Provisioning Login...')
                      : form.id
                      ? tx(lang, 'परिवर्तन सेव करें', 'Save Changes')
                      : tx(lang, 'स्टाफ खाता बनाएं', 'Create Staff Account')}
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
