import React, { useState } from 'react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { AdminProfile } from '../../types.js';
import { apiFetchJson, CLOUD_SESSION_TOKEN } from '../../lib/apiClient.js';
import { supabase } from '../../lib/supabase.js';
import { isVerifiedAdminEmail, signInWithFirebaseEmail } from '../../lib/firebase.js';
import { useFirebase } from '../../context/FirebaseContext.js';

const AUTHORIZED_ADMIN_EMAIL = 'armaan8307481063@gmail.com';

interface AdminLoginProps {
  onLoginSuccess: (token: string, admin: AdminProfile, mode?: 'backend' | 'cloud') => void;
  onBackToWebsite: () => void;
}

function buildCloudAdminProfile(email: string, name?: string | null): AdminProfile {
  return {
    email,
    name: name || 'Divire Ads TV Administrator',
    role: 'Super Admin',
    avatarUrl: '/logo.jpg',
    lastLogin: new Date().toISOString(),
    notifyOnNewLead: true,
    notifyEmail: email,
  };
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess, onBackToWebsite }) => {
  const [email, setEmail] = useState(AUTHORIZED_ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { signInWithGoogle, signOutFirebase, signingIn: googleSigningIn } = useFirebase();

  // Forgot password flow
  const [view, setView] = useState<'login' | 'forgot' | 'reset'>('login');
  const [resetEmail, setResetEmail] = useState(AUTHORIZED_ADMIN_EMAIL);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [generatedCodeHint, setGeneratedCodeHint] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError('Please enter your administrator email address.');
      return;
    }
    if (!password) {
      setError('Please enter your administrator password.');
      return;
    }

    setLoading(true);

    try {
      // 1. Primary custom backend authentication (passes raw password untouched to preserve special chars)
      const apiRes = await apiFetchJson<{
        success?: boolean;
        token?: string;
        admin?: AdminProfile;
        error?: string;
      }>('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, password }),
      });

      if (apiRes.ok && apiRes.data?.success && apiRes.data?.token) {
        onLoginSuccess(
          apiRes.data.token,
          apiRes.data.admin || buildCloudAdminProfile(normalizedEmail),
          'backend'
        );
        return;
      }

      // If the custom backend responded with valid JSON (e.g. 400/401 incorrect credentials), surface its message
      if (!apiRes.endpointUnavailable) {
        throw new Error(apiRes.error || 'Incorrect administrator email or password.');
      }

      // 2. Fallback when deployed on static Firebase Hosting (where /api/* is unavailable or returns HTML)
      let cloudAuthReason: string | null = null;
      let providerNotConfigured = false;

      // 2a. Try Supabase Auth SDK (signInWithPassword handles all special characters cleanly)
      try {
        const { data: sbData, error: sbError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (!sbError && sbData?.session && sbData.user) {
          const userEmail = (sbData.user.email || '').trim().toLowerCase();
          if (userEmail !== AUTHORIZED_ADMIN_EMAIL) {
            await supabase.auth.signOut();
            throw new Error('This account is not authorized as a Divire Ads TV administrator.');
          }
          onLoginSuccess(
            CLOUD_SESSION_TOKEN,
            buildCloudAdminProfile(sbData.user.email || normalizedEmail),
            'cloud'
          );
          return;
        }

        if (sbError) {
          cloudAuthReason = sbError.message;
        }
      } catch (sbCatch) {
        if (sbCatch instanceof Error && sbCatch.message.includes('not authorized')) {
          throw sbCatch;
        }
      }

      // 2b. Try Firebase Email/Password Auth SDK
      try {
        const fbCred = await signInWithFirebaseEmail(normalizedEmail, password);
        const fbUser = fbCred.user;
        const fbEmail = (fbUser.email || '').trim().toLowerCase();
        if (fbEmail !== AUTHORIZED_ADMIN_EMAIL) {
          await signOutFirebase();
          throw new Error('This account is not authorized as a Divire Ads TV administrator.');
        }
        onLoginSuccess(
          CLOUD_SESSION_TOKEN,
          buildCloudAdminProfile(fbUser.email || normalizedEmail, fbUser.displayName),
          'cloud'
        );
        return;
      } catch (fbErr: unknown) {
        const fbCode =
          typeof fbErr === 'object' && fbErr !== null && 'code' in fbErr
            ? String((fbErr as { code: unknown }).code)
            : '';

        if (fbErr instanceof Error && fbErr.message.includes('not authorized')) {
          throw fbErr;
        }
        if (fbCode === 'auth/operation-not-allowed') {
          providerNotConfigured = true;
        } else if (
          fbCode === 'auth/wrong-password' ||
          fbCode === 'auth/invalid-credential' ||
          fbCode === 'auth/user-not-found'
        ) {
          cloudAuthReason = 'Incorrect administrator email or password.';
        } else if (fbCode === 'auth/too-many-requests') {
          throw new Error('Too many failed sign-in attempts. Please wait a few minutes and try again.');
        }
      }

      if (apiRes.isHtml && providerNotConfigured) {
        throw new Error(
          'This static Firebase site cannot reach /api/admin/login (HTML was returned instead of JSON). Use "Continue with Google" below or configure VITE_API_BASE_URL to point to your Express server.'
        );
      }

      if (cloudAuthReason === 'Invalid login credentials' || cloudAuthReason === 'Incorrect administrator email or password.') {
        throw new Error(
          apiRes.isHtml
            ? 'Incorrect email/password for cloud authentication, or /api/admin/login is unavailable on this static host. You can also sign in with Google below.'
            : 'Incorrect administrator email or password.'
        );
      }

      throw new Error(
        apiRes.error || cloudAuthReason || 'Unable to sign in. Please verify your credentials or sign in with Google below.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setError(null);
    const firebaseUser = await signInWithGoogle();
    if (!firebaseUser) return;

    if (!isVerifiedAdminEmail(firebaseUser.email, firebaseUser.emailVerified)) {
      await signOutFirebase();
      setError(
        `Access denied for ${firebaseUser.email || 'this Google account'}. Please sign in with ${AUTHORIZED_ADMIN_EMAIL}.`
      );
      return;
    }

    onLoginSuccess(
      CLOUD_SESSION_TOKEN,
      buildCloudAdminProfile(firebaseUser.email || AUTHORIZED_ADMIN_EMAIL, firebaseUser.displayName),
      'cloud'
    );
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetMessage(null);
    setLoading(true);

    try {
      const apiRes = await apiFetchJson<{
        success?: boolean;
        code?: string;
        message?: string;
        error?: string;
      }>('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail.trim() }),
      });

      if (apiRes.endpointUnavailable) {
        throw new Error(
          'Password reset OTP requires the backend server API. On static Firebase Hosting, please use Google Sign-In below.'
        );
      }

      if (!apiRes.ok || !apiRes.data?.success) {
        throw new Error(apiRes.error || 'Failed to request reset code.');
      }

      setGeneratedCodeHint(apiRes.data.code || null);
      setResetMessage(apiRes.data.message || 'Verification code sent!');
      setView('reset');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error generating reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetMessage(null);
    setLoading(true);

    try {
      const apiRes = await apiFetchJson<{
        success?: boolean;
        error?: string;
      }>('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: resetCode.trim(), newPassword }),
      });

      if (apiRes.endpointUnavailable) {
        throw new Error('Password reset endpoint is unavailable on this static host.');
      }

      if (!apiRes.ok || !apiRes.data?.success) {
        throw new Error(apiRes.error || 'Failed to reset password.');
      }

      setResetMessage('Password reset successfully! You can now log in.');
      setPassword(newPassword);
      setView('login');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error resetting password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1C4813] via-[#15380e] to-[#0d2208] text-white flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative selection:bg-[#D9A51B]/30 selection:text-white">
      {/* Decorative ambient background accents */}
      <div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(40, 101, 27, 0.35) 0%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(217, 165, 27, 0.15) 0%, transparent 70%)' }}
      />

      {/* Top Header with Back to Website */}
      <header className="relative z-10 flex items-center justify-between max-w-6xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <img
            src="/logo.jpg"
            alt="Divire Ads TV"
            className="w-9 h-9 object-contain rounded-xl bg-white shadow-md p-0.5"
          />
          <div>
            <span className="font-bold tracking-tight text-white text-base">Divire Ads TV</span>
            <span className="text-[10px] text-[#D9A51B] block font-semibold uppercase tracking-widest">
              Executive Console
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToWebsite}
          className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-300 hover:text-white bg-white/10 hover:bg-white/15 px-3.5 py-2 rounded-xl transition-colors cursor-pointer border border-white/10"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Website</span>
        </button>
      </header>

      {/* Center Auth Card */}
      <main className="relative z-10 w-full max-w-md mx-auto my-auto py-8">
        <div className="bg-white text-neutral-900 rounded-3xl p-6 sm:p-8 shadow-2xl border border-white/40">
          
          {/* Header Icon */}
          <div className="text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-[#28651B] text-[#D9A51B] flex items-center justify-center mx-auto mb-3 shadow-lg ring-4 ring-[#28651B]/10">
              {view === 'login' ? <Lock className="w-7 h-7" /> : <KeyRound className="w-7 h-7" />}
            </div>
            <h1 className="text-2xl font-bold text-neutral-900 tracking-tight">
              {view === 'login' && 'Administrator Portal'}
              {view === 'forgot' && 'Reset Password'}
              {view === 'reset' && 'Enter Verification Code'}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 mt-1 max-w-xs mx-auto">
              {view === 'login' && 'Authorized personnel only. Manage leads, projects, media, and site content.'}
              {view === 'forgot' && 'Enter your registered administrator email to receive a 6-digit OTP verification code.'}
              {view === 'reset' && 'Enter the 6-digit code and your new secure administrator password.'}
            </p>
          </div>

          {/* Feedback Banners */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {resetMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{resetMessage}</p>
                {generatedCodeHint && (
                  <p className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200 inline-block text-xs font-bold text-[#1C4813]">
                    OTP: {generatedCodeHint}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* VIEW: LOGIN FORM */}
          {view === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="armaan8307481063@gmail.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-100 hover:bg-neutral-50 focus:bg-white border border-neutral-200 rounded-xl text-sm text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-[#28651B]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setView('forgot');
                    }}
                    className="text-xs font-medium text-[#28651B] hover:text-[#1C4813] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-neutral-100 hover:bg-neutral-50 focus:bg-white border border-neutral-200 rounded-xl text-sm text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-[#28651B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1 text-neutral-400 hover:text-neutral-700 absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || googleSigningIn}
                className="w-full mt-2 py-3 bg-[#28651B] hover:bg-[#1C4813] text-white font-bold text-sm rounded-xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Sign In to Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-neutral-200" />
                </div>
                <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                  <span className="bg-white px-2.5 text-neutral-400 font-semibold">or</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                disabled={loading || googleSigningIn}
                className="w-full py-2.5 px-4 bg-white hover:bg-neutral-50 text-neutral-800 font-semibold text-xs sm:text-sm rounded-xl border border-neutral-300 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-70 shadow-2xs"
              >
                {googleSigningIn ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#28651B]" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>Continue with Google (Firebase Admin)</span>
              </button>
            </form>
          )}

          {/* VIEW: FORGOT PASSWORD REQUEST */}
          {view === 'forgot' && (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="armaan8307481063@gmail.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-100 hover:bg-neutral-50 focus:bg-white border border-neutral-200 rounded-xl text-sm text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-[#28651B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#28651B] hover:bg-[#1C4813] text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send 6-Digit Reset Code'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView('login');
                }}
                className="w-full py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer text-center"
              >
                ← Back to Login
              </button>
            </form>
          )}

          {/* VIEW: VERIFY OTP AND SET NEW PASSWORD */}
          {view === 'reset' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
                  6-Digit Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="e.g. 849201"
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-100 font-mono tracking-widest text-center text-base font-bold text-neutral-900 border border-neutral-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#28651B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
                  New Password (min. 6 characters)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-100 hover:bg-neutral-50 focus:bg-white border border-neutral-200 rounded-xl text-sm text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-[#28651B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#28651B] hover:bg-[#1C4813] text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirm Password Change'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView('login');
                }}
                className="w-full py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer text-center"
              >
                ← Cancel and Return to Login
              </button>
            </form>
          )}

        </div>

        {/* Security watermark */}
        <div className="mt-6 text-center text-xs text-white/50 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#D9A51B]" />
          <span>Protected by Divire Ads TV End-to-End Authentication</span>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 text-center text-xs text-white/40 max-w-6xl mx-auto w-full pt-4">
        &copy; {new Date().getFullYear()} Divire Ads TV · Kaithal, Haryana · All administrative actions are logged.
      </footer>
    </div>
  );
};
