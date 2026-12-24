import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Loader2, KeyRound, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BIOPULSE_LOGO } from '../lib/logo';

export const AdminLoginPage: React.FC = () => {
  const {
    adminProfile,
    memberProfile,
    isDemoMode,
    isPasswordRecovery,
    signIn,
    requestPasswordReset,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if ((adminProfile || memberProfile) && !isPasswordRecovery) {
      navigate('/admin', { replace: true });
    }
  }, [adminProfile, memberProfile, isPasswordRecovery, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const result = await signIn(usernameOrEmail, password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
    } else {
      navigate('/admin', { replace: true });
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const result = await requestPasswordReset(usernameOrEmail, newPassword);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
    } else if (result.message) {
      setSuccessMsg(result.message);
      setNewPassword('');
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    const result = await updatePassword(newPassword);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
    } else {
      setSuccessMsg('Password updated! You can now sign in.');
      setMode('login');
      clearPasswordRecovery();
    }
  };

  return (
    <div className="flex min-h-[75vh] items-center justify-center bg-slate-50 px-4 py-16">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
        <div className="text-center">
          <img
            src={BIOPULSE_LOGO}
            alt="BioPulse"
            className="mx-auto h-14 w-14 rounded-full object-cover ring-2 ring-[#164a75]/20"
          />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#164a75]/10 px-3 py-1 text-xs font-bold text-[#164a75]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#48a583]" />
            Admin &amp; Member Portal
          </div>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
            {isPasswordRecovery
              ? 'Set New Password'
              : mode === 'forgot'
                ? 'Reset Password'
                : 'Portal Sign In'}
          </h1>
          <p className="mt-1.5 text-xs text-slate-500">
            Admins (<strong>Founder</strong>, <strong>Co-Founder</strong>, <strong>CEO</strong>)
            and <strong>approved members</strong> can sign in here.
          </p>
        </div>

        {isPasswordRecovery ? (
          <form onSubmit={handleRecoverySubmit} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">New Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Confirm Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="bp-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              Update Password
            </button>
          </form>
        ) : mode === 'forgot' ? (
          <form onSubmit={handleForgotSubmit} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Username or Admin Email *
              </label>
              <input
                type="text"
                required
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
                placeholder="Enter your username or email"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
              />
            </div>

            {isDemoMode && (
              <div>
                <label className="block text-xs font-bold text-slate-700">New Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password (min 6 chars)"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            {successMsg && (
              <p className="flex items-start gap-2 rounded-xl bg-[#48a583]/15 px-3.5 py-2.5 text-xs font-semibold text-[#164a75]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#48a583]" />
                <span>{successMsg}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="bp-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              {isDemoMode ? 'Reset Password' : 'Send Reset Link'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setSuccessMsg(null);
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#164a75]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Username or Email *
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
                placeholder="Enter your username or email"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">Password *</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="text-xs font-semibold text-[#164a75] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            {successMsg && (
              <p className="flex items-start gap-2 rounded-xl bg-[#48a583]/15 px-3.5 py-2.5 text-xs font-semibold text-[#164a75]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#48a583]" />
                <span>{successMsg}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="bp-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Sign In to Dashboard
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
