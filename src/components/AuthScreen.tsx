import { useState, type FormEvent } from 'react';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { ExternalLink, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { auth, FIREBASE_AUTH_PROVIDERS_URL, googleProvider } from '../lib/firebase';

export function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailAuthSetup, setNeedsEmailAuthSetup] = useState(false);

  async function handleEmailPasswordLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsEmailAuthSetup(false);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Please enter your Email ID and Password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        setNeedsEmailAuthSetup(true);
        setError('Email/Password sign-in is not enabled in Firebase Console yet.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid Email ID or Password. Please check with Somya Touch Admin.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a few minutes and try again.');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid Email ID.');
      } else {
        const msg = err instanceof Error ? err.message : 'Login failed. Please try again.';
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOwnerGoogleSignIn() {
    setGoogleSigningIn(true);
    setError(null);
    setNeedsEmailAuthSetup(false);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setGoogleSigningIn(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-8">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {/* Company Brand Header */}
        <div className="px-6 pt-8 pb-6 border-b border-slate-200 text-center space-y-3">
          <img
            src="/assets/aistudio/Soumuya-AqFjB6Wc_84638f9d.png"
            alt="Somya Touch Laminate Pvt. Ltd."
            className="h-20 w-auto object-contain mx-auto"
          />
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900">
              Factory &amp; Godown Portal
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Enter your Email ID &amp; Password to open your department directly
            </p>
          </div>
        </div>

        {/* Direct Email & Password Login Form */}
        <form onSubmit={handleEmailPasswordLogin} className="p-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email ID
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                placeholder="staff@somyatouch.com"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Enter your password"
                className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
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

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
              <p>{error}</p>
              {needsEmailAuthSetup && (
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                >
                  Open Firebase Console → Enable Email/Password
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleSigningIn}
            className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Signing In...' : 'Login'}
          </button>

          {/* Subtle Owner Google Sign-In Option */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-[11px] text-center text-slate-400">
              Company Owner Admin Access
            </div>
            <button
              type="button"
              onClick={handleOwnerGoogleSignIn}
              disabled={googleSigningIn || submitting}
              className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.98h5.35c-.23 1.24-.94 2.29-2 2.99v2.48h3.23c1.89-1.74 2.98-4.3 2.98-7.35 0-.69-.06-1.36-.21-2.1z"
                />
                <path
                  fill="currentColor"
                  d="M12 22c2.7 0 4.96-.9 6.62-2.45l-3.23-2.48c-.9.6-2.05.96-3.39.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.56C4.72 19.75 8.1 22 12 22z"
                />
                <path
                  fill="currentColor"
                  d="M6.41 13.91A5.99 5.99 0 0 1 6.1 12c0-.66.11-1.31.31-1.91V7.53H3.07A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.07 4.47l3.34-2.56z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.97c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2 8.1 2 4.72 4.25 3.07 7.53l3.34 2.56c.79-2.36 2.99-4.12 5.59-4.12z"
                />
              </svg>
              {googleSigningIn ? 'Signing in...' : 'Owner Sign In with Google'}
            </button>
          </div>
        </form>
      </div>

      <p className="mt-5 text-[11px] text-slate-400 text-center">
        Somya Touch Laminate Pvt. Ltd. · Internal Stock, Press, QC Sorting &amp; Dispatch System
      </p>
    </div>
  );
}
