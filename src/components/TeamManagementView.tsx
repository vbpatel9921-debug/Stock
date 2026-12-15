import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Factory,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { FIREBASE_AUTH_PROVIDERS_URL } from '../lib/firebase';
import {
  createTeamMember,
  deleteTeamMember,
  sendTeamPasswordReset,
  updateTeamMember,
} from '../lib/stockService';
import type { DepartmentRole, TeamMember } from '../types/inventory';

export const ROLE_META: Record<
  DepartmentRole,
  {
    label: string;
    shortLabel: string;
    accessSummary: string;
    icon: typeof ShieldCheck;
    colorClass: string;
  }
> = {
  admin: {
    label: 'Admin (Owner + Team Control)',
    shortLabel: 'Admin',
    accessSummary: 'Full access to all modules + Create/Manage Team Email & Password logins',
    icon: ShieldCheck,
    colorClass: 'text-slate-900',
  },
  dispatch: {
    label: 'Dispatch (Full Admin Access)',
    shortLabel: 'Dispatch',
    accessSummary:
      'Full Admin-like access: Overview, Live Stock, Design Master, Press, Sorting, Godown Stock, Barcodes, Orders, Ready Material, Dispatch & AI',
    icon: Truck,
    colorClass: 'text-blue-700',
  },
  sorting: {
    label: 'QC Sorting & Godown',
    shortLabel: 'QC Sorting & Godown',
    accessSummary: 'QC Sorting (5-Grade), Godown Stock Inventory, Live Stock & Print Barcodes',
    icon: ClipboardCheck,
    colorClass: 'text-emerald-700',
  },
  press: {
    label: 'Press Department',
    shortLabel: 'Press Dept',
    accessSummary: 'Press Planning, Print Barcodes (46.7×23 / 50×25), Live Stock & Design Master',
    icon: Factory,
    colorClass: 'text-amber-700',
  },
};

interface TeamManagementViewProps {
  uid: string;
  teamMembers: TeamMember[];
  onNotify: (msg: string) => void;
}

export function TeamManagementView({ uid, teamMembers, onNotify }: TeamManagementViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<DepartmentRole>('press');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [needsEmailAuthSetup, setNeedsEmailAuthSetup] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const counts = useMemo(() => {
    return {
      total: teamMembers.length,
      active: teamMembers.filter((s) => s.active).length,
      press: teamMembers.filter((s) => s.role === 'press').length,
      sorting: teamMembers.filter((s) => s.role === 'sorting').length,
      dispatch: teamMembers.filter((s) => s.role === 'dispatch').length,
      admin: teamMembers.filter((s) => s.role === 'admin').length,
    };
  }, [teamMembers]);

  const openAddModal = () => {
    setEditingMember(null);
    setName('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setRole('press');
    setFormError(null);
    setNeedsEmailAuthSetup(false);
    setModalOpen(true);
  };

  const openEditModal = (member: TeamMember) => {
    setEditingMember(member);
    setName(member.name);
    setEmail(member.email);
    setPassword('');
    setShowPassword(false);
    setRole(member.role);
    setFormError(null);
    setNeedsEmailAuthSetup(false);
    setModalOpen(true);
  };

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      onNotify('Copied Somya Touch portal link — share it with your team along with their Email & Password.');
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      onNotify(`Share this link with your team: ${window.location.origin}`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setNeedsEmailAuthSetup(false);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName) {
      setFormError('Please enter staff name.');
      return;
    }

    if (!editingMember) {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setFormError('Please enter a valid Email ID (e.g. press@somyatouch.com).');
        return;
      }
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
    }

    setSaving(true);
    try {
      if (editingMember) {
        await updateTeamMember(editingMember.id, {
          name: cleanName,
          role,
        });
        onNotify(`Updated ${cleanName} (${ROLE_META[role].shortLabel}).`);
      } else {
        await createTeamMember(uid, {
          name: cleanName,
          email: cleanEmail,
          password,
          role,
        });
        onNotify(
          `Created login for ${cleanName} (${cleanEmail}). They can now sign in directly on the home page!`
        );
      }
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save team member.';
      if (msg === 'EMAIL_AUTH_NOT_ENABLED') {
        setNeedsEmailAuthSetup(true);
        setFormError(
          '1-Time Firebase Setup Required: Enable "Email/Password" in Firebase Console -> Authentication -> Sign-in method, then try again.'
        );
      } else {
        setFormError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: TeamMember) => {
    try {
      await updateTeamMember(member.id, { active: !member.active });
      onNotify(`${member.name} access ${member.active ? 'disabled' : 'enabled'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleSendReset = async (member: TeamMember) => {
    try {
      await sendTeamPasswordReset(member.email);
      onNotify(`Password reset link sent to ${member.email}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send reset email.';
      onNotify(
        msg === 'EMAIL_AUTH_NOT_ENABLED'
          ? 'Enable Email/Password in Firebase Console first.'
          : msg
      );
    }
  };

  const handleDelete = async (member: TeamMember) => {
    try {
      await deleteTeamMember(member.id);
      setConfirmDeleteId(null);
      onNotify(`Removed ${member.name} — their access to Somya Touch is revoked immediately.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove team member.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Somya Touch Team &amp; Direct Login Accounts
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Create an Email ID &amp; Password for each staff member. Anyone who opens this app link
            can log in directly on the home page and see their assigned department &amp; shared
            company stock.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyPortalLink()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? 'Link Copied' : 'Copy Login Link'}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add Team Member
          </button>
        </div>
      </div>

      {/* Role Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Total Team Logins</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {counts.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{counts.active} active accounts</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-amber-700">Press Department</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {counts.press}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Press Plan, Barcodes, Live Stock</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-emerald-700">QC Sorting &amp; Godown</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {counts.sorting}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            5-Grade Sort, Godown Stock, Barcodes
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-blue-700">Dispatch &amp; Admin</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {counts.dispatch + counts.admin}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {counts.dispatch} Dispatch (Full) · {counts.admin} Admin
          </div>
        </div>
      </div>

      {/* Team Members Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Authorized Somya Touch Team</h3>
          </div>
          <a
            href={FIREBASE_AUTH_PROVIDERS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            Firebase Email/Password Settings
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {teamMembers.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">No team members created yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add Email ID &amp; Password for your Press operator, QC Sorting &amp; Godown staff,
              and Dispatch manager. They will sign in directly from the home page on their own phone
              or PC.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Team Member
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Staff Name</th>
                  <th className="py-3 px-4 font-medium">Login Email ID</th>
                  <th className="py-3 px-4 font-medium">Department Role &amp; Access</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {teamMembers.map((member) => {
                  const meta = ROLE_META[member.role] || ROLE_META.press;
                  const Icon = meta.icon;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">{member.name}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-700">{member.email}</td>
                      <td className="py-3.5 px-4">
                        <div className={`inline-flex items-center gap-1.5 font-semibold ${meta.colorClass}`}>
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{meta.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-md">
                          {meta.accessSummary}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(member)}
                          className={`text-xs font-semibold hover:underline cursor-pointer ${
                            member.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {member.active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit Role
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSendReset(member)}
                            title="Send password reset email"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Reset
                          </button>
                          {confirmDeleteId === member.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(member)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                            >
                              Confirm Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(member.id)}
                              aria-label={`Remove ${member.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Team Member Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingMember ? `Edit Team Member — ${editingMember.name}` : 'Add New Team Member'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingMember
                    ? 'Update staff name or department access'
                    : 'Creates a direct Email ID & Password login for the home page'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Staff Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Mahesh Patel"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Login Email ID *
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingMember)}
                  maxLength={200}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. press@somyatouch.com"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              {!editingMember && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password * (min 6 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={72}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="e.g. somya@123"
                      className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Department &amp; Access Level *
                </label>
                <div className="space-y-2">
                  {(['press', 'sorting', 'dispatch', 'admin'] as DepartmentRole[]).map((r) => {
                    const meta = ROLE_META[r];
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`w-full p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-700 bg-blue-50/60'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{meta.label}</span>
                          {active && <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{meta.accessSummary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
                  <p>{formError}</p>
                  {needsEmailAuthSetup && (
                    <a
                      href={FIREBASE_AUTH_PROVIDERS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                    >
                      Open Firebase Console → Enable Email/Password Now
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingMember ? 'Save Changes' : 'Create Staff Login'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
