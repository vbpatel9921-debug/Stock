import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  Globe,
  Layers,
  Loader2,
  Lock,
  LogIn,
  Mail,
  QrCode,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { ErpStore } from '../useErpStore';
import { tx, type UiLanguage } from '../i18n';

interface LoginViewProps {
  store: ErpStore;
  lang: UiLanguage;
  onToggleLang: () => void;
  onLoginSuccess: (message: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  store,
  lang,
  onToggleLang,
  onLoginSuccess,
}) => {
  const [mode, setMode] = useState<'signin' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!email.trim() || !password) {
      setError(
        tx(
          lang,
          'कृपया अपना ईमेल और पासवर्ड दर्ज करें।',
          'Please enter your registered email address and password.'
        )
      );
      return;
    }
    setSubmitting(true);
    const res = await store.loginWithEmailPassword(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || tx(lang, 'लॉगिन विफल रहा।', 'Sign-in failed.'));
      return;
    }
    onLoginSuccess(res.message || tx(lang, 'सफलतापूर्वक लॉगिन हुआ।', 'Signed in successfully.'));
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setError(
        tx(
          lang,
          'पासवर्ड रीसेट लिंक पाने के लिए अपना ईमेल दर्ज करें।',
          'Please enter your registered email address to receive a reset link.'
        )
      );
      return;
    }
    setSubmitting(true);
    const res = await store.sendPasswordReset(email);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || tx(lang, 'रीसेट ईमेल नहीं भेजा जा सका।', 'Could not send reset email.'));
      return;
    }
    setSuccessMsg(
      res.message ||
        tx(
          lang,
          'पासवर्ड रीसेट ईमेल भेज दिया गया है। कृपया अपना इनबॉक्स (या स्पैम) जांचें।',
          'Password reset email sent. Please check your inbox or spam folder.'
        )
    );
  };

  const features = [
    {
      icon: FolderKanban,
      title: tx(lang, 'डिज़ाइन मास्टर व ड्रायर लाइन', 'Design Master & Dryer Lines'),
      desc: tx(
        lang,
        'कैटलॉग फ़ोल्डर, क्राफ्ट व डिज़ाइन ड्रायर रन, और AC रूम ट्रीटेड पेपर स्टॉक ट्रैकिंग।',
        'Catalog folders, Kraft & Design impregnation runs, and real-time AC Room inventory.'
      ),
    },
    {
      icon: QrCode,
      title: tx(lang, 'हॉट प्रेस व कॉन्फिडेंशियल QR', 'Hot Press & Blind QR Labels'),
      desc: tx(
        lang,
        '14-डेलाइट प्रेस बैच प्रबंधन व 50×25mm गोपनीय QR स्टिकर ट्रेसबिलिटी।',
        '14-daylight press batching with confidential 50×25mm QR traceability stickers.'
      ),
    },
    {
      icon: Layers,
      title: tx(lang, '5-ग्रेड QC व 4-गोदाम स्टॉक', '5-Grade QC & 4-Godown Stock'),
      desc: tx(
        lang,
        'A, B Super, B, C और Bubble ग्रेड सॉर्टिंग व चार गोदामों का लाइव स्टॉक।',
        'Exact load reconciliation across 5 quality grades and 4 factory godown zones.'
      ),
    },
    {
      icon: Truck,
      title: tx(lang, 'होलसेल ऑर्डर व डिस्पैच', 'Wholesale Orders & Dispatch'),
      desc: tx(
        lang,
        'ऑर्डर बुकिंग, बंडल पैकिंग, गेट पास और व्हाट्सएप डिस्पैच शेयरिंग।',
        'Order booking, bundle wrapping, gate pass generation, and WhatsApp dispatch.'
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl grid grid-cols-1 lg:grid-cols-2">
        {/* Left Dark Navy Showcase Panel */}
        <div className="bg-[#0B1324] px-8 py-9 sm:px-11 sm:py-12 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold tracking-wide text-emerald-400">
                Somya Touch ERP
              </span>
              <button
                type="button"
                onClick={onToggleLang}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-500/70 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="h-3.5 w-3.5 text-emerald-400" />
                {lang === 'hi' ? 'EN' : 'हिन्दी'}
              </button>
            </div>

            <h1 className="mt-5 font-display text-3xl sm:text-[34px] font-bold leading-[1.16] tracking-tight text-white [text-wrap:balance]">
              {tx(
                lang,
                'सौम्या टच लेमिनेट मैन्युफैक्चरिंग व फैक्ट्री ERP',
                'Decorative Mica Laminate Manufacturing ERP'
              )}
            </h1>

            <p className="mt-5 text-sm leading-relaxed text-slate-300/90">
              {tx(
                lang,
                'Somya Touch Laminate Pvt. Ltd. (Morbi, Gujarat) के लिए पूर्ण उत्पादन संचालन — रॉ मटेरियल, रेज़िन किचन, ड्रायर लाइन, हॉट प्रेस, QR ट्रेसबिलिटी, 5-ग्रेड QC और होलसेल डिस्पैच एक ही सुरक्षित सिस्टम में।',
                'Manage every operation at Somya Touch Laminate Pvt. Ltd., Morbi — from Raw Material Store, Resin Kitchen, and Dryer Lines to Hot Press QR traceability, 5-Grade QC sorting, and Wholesale Dispatch.'
              )}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{feat.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Pure White Workspace Access Form Panel */}
        <div className="bg-white px-8 py-10 sm:px-12 sm:py-14 flex flex-col justify-center">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{tx(lang, 'वर्कस्पेस एक्सेस', 'Workspace Access')}</span>
          </div>

          {mode === 'signin' ? (
            <>
              <h2 className="mt-3 font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
                {tx(lang, 'ईमेल व पासवर्ड से साइन इन करें', 'Sign in with Email & Password')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                {tx(
                  lang,
                  'अपना रजिस्टर्ड ईमेल (Gmail) और पासवर्ड दर्ज करके अपना ERP वर्कस्पेस खोलें।',
                  'Apna registered Email (Gmail) aur Password enter karke apna ERP workspace kholein.'
                )}
              </p>

              {error && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="leading-relaxed">{successMsg}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSignIn(e)} className="mt-7 space-y-5">
                <div>
                  <label
                    htmlFor="erp-login-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {tx(lang, 'ईमेल एड्रेस (Gmail) *', 'Email Address (Gmail) *')}
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="erp-login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="erp-login-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {tx(lang, 'पासवर्ड *', 'Password *')}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccessMsg(null);
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                    >
                      {tx(lang, 'पासवर्ड भूल गए?', 'Forgot password?')}
                    </button>
                  </div>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="erp-login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tx(lang, 'अपना पासवर्ड दर्ज करें', 'Enter your password')}
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700 transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#047857] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#065F46] disabled:opacity-60 transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  <span>
                    {submitting
                      ? tx(lang, 'साइन इन हो रहा है...', 'Signing in...')
                      : tx(lang, 'ERP में साइन इन करें', 'Sign In to ERP')}
                  </span>
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="mt-3 font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
                {tx(lang, 'पासवर्ड रीसेट करें', 'Reset your password')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                {tx(
                  lang,
                  'अपना रजिस्टर्ड ईमेल एड्रेस दर्ज करें — हम आपको Firebase पासवर्ड रीसेट लिंक भेज देंगे।',
                  'Enter your registered Email address and we will send you a password reset link.'
                )}
              </p>

              {error && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="leading-relaxed">{successMsg}</span>
                </div>
              )}

              <form onSubmit={(e) => void handlePasswordReset(e)} className="mt-7 space-y-5">
                <div>
                  <label
                    htmlFor="erp-reset-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {tx(lang, 'रजिस्टर्ड ईमेल एड्रेस *', 'Registered Email Address *')}
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="erp-reset-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#047857] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#065F46] disabled:opacity-60 transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span>
                    {submitting
                      ? tx(lang, 'रीसेट ईमेल भेजा जा रहा है...', 'Sending reset email...')
                      : tx(lang, 'पासवर्ड रीसेट ईमेल भेजें', 'Send Password Reset Email')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('signin');
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {tx(lang, 'साइन इन पर वापस जाएँ', 'Back to Sign In')}
                </button>
              </form>
            </>
          )}

          {/* Bottom Privacy Footer matching mockup */}
          <div className="mt-8 border-t border-slate-100 pt-5 flex items-start gap-2.5 text-xs text-slate-500">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p className="leading-relaxed">
              {tx(
                lang,
                'आपका फैक्ट्री स्टॉक, उत्पादन बैच, QR ट्रेसबिलिटी और ऑर्डर केवल अधिकृत खातों के लिए सुरक्षित रहते हैं। नए यूज़र केवल एडमिन द्वारा बनाए जाते हैं।',
                'Your factory stock, production batches, QR traceability, and orders remain strictly private to authorized Somya Touch accounts.'
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
