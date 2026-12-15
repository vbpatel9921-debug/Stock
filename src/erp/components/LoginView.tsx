import React, { useState } from 'react';
import { AlertCircle, KeyRound, Lock, LogIn, Mail, ShieldCheck } from 'lucide-react';
import type { ErpStore } from '../useErpStore';

interface LoginViewProps {
  store: ErpStore;
  onLoginSuccess: (message: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ store, onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = store.login(email, password);
    if (!res.ok) {
      setError(res.error || 'Login failed.');
      return;
    }
    onLoginSuccess(res.message || 'Signed in successfully.');
  };

  const fillAdminDemo = () => {
    setEmail('admin@somyatouch.com');
    setPassword('admin123');
    setError(null);
  };

  const quickFillUser = (uEmail: string, uPassword: string) => {
    setEmail(uEmail);
    setPassword(uPassword);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#0F172A] flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-800 bg-white shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Left Industrial Brand Panel */}
        <div className="bg-slate-900 p-8 text-white lg:col-span-5 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-sm">
                <img
                  src="/assets/aistudio/Soumuya-AqFjB6Wc_84638f9d.png"
                  alt="Somya Touch Laminate Pvt. Ltd."
                  className="h-full w-full object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
              <div>
                <div className="font-display text-lg font-bold tracking-tight text-white">
                  Somya Touch Laminate
                </div>
                <div className="text-xs font-semibold text-amber-400">
                  Pvt. Ltd. · Morbi, Gujarat
                </div>
              </div>
            </div>

            <div className="mt-8">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">
                Manufacturing &amp; Wholesale ERP
              </p>
              <h1 className="mt-2 font-display text-2xl font-bold leading-snug text-white">
                End-to-End Decorative Laminate Factory Operations
              </h1>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Role-restricted staff access covering Design Master, Raw Store, Resin Kitchen,
                Kraft &amp; Design Dryers, AC Room Conditioning, Auto-BOM Hot Press, 5-Grade QC
                Sorting, 3-Bucket Godown, and Wholesale Truck Dispatch.
              </p>
            </div>
          </div>

          {/* Supervisor Demo Accounts Quick Reference */}
          <div className="mt-8 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Active Staff Directory ({store.state.users.filter((u) => u.active).length})
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Click any staff account below to prefill credentials and test module permissions:
            </p>
            <div className="mt-2.5 space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {store.state.users
                .filter((u) => u.active)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => quickFillUser(u.email, u.password)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-left text-[11px] hover:border-amber-500/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">{u.roleTitle}</div>
                      <div className="truncate font-mono text-slate-400">{u.email}</div>
                    </div>
                    <span className="ml-2 font-mono text-[10px] font-semibold text-amber-400 shrink-0">
                      {u.permissions.length} mod
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="p-8 sm:p-10 lg:col-span-7 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Staff &amp; Admin Sign In
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Enter your company email ID and password issued by Admin.
              </p>
            </div>
            <button
              type="button"
              onClick={fillAdminDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-700" />
              Fill Demo Admin Login
            </button>
          </div>

          {error && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Company Email ID
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@somyatouch.com"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <LogIn className="h-4 w-4 text-amber-400" />
              Sign In to Factory ERP
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>Demo Admin: admin@somyatouch.com / admin123</span>
            <span className="font-mono text-[11px] text-slate-400">
              Wholesale &amp; Manufacturing Unit
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
