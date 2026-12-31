import React, { useState, useRef } from 'react';
import { useGSAP } from '@gsap/react';
import { animateStaggerItems } from '../utils/gsapAnimations';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  User, KeyRound, AlertCircle, ArrowRight, Mail, Send,
  ShieldAlert, Eye, EyeOff, Ban, WifiOff, ServerCrash, Info
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PulseLogo } from '../components/common/PulseLogo';
import { STORAGE_KEYS } from '../constants';

// Map raw error messages to friendlier text
const friendlyMessage = (raw = '') => {
  const msg = raw.toLowerCase();
  if (msg.includes('invalid credentials') || msg.includes('invalid password')) {
    return 'The username/email or password you entered is incorrect. Please try again.';
  }
  if (msg.includes('not found') || msg.includes('no account')) {
    return 'No account found with that username or email address.';
  }
  if (msg.includes('provide username') || msg.includes('provide email')) {
    return 'Please fill in both your username/email and password.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch') || msg.includes('load failed')) {
    return 'Could not connect to the server. Check your internet connection and try again.';
  }
  if (msg.includes('503') || msg.includes('maintenance') || msg.includes('unavailable')) {
    return 'The server is currently under maintenance. Please try again in a few minutes.';
  }
  if (msg.includes('500') || msg.includes('internal server')) {
    return 'An unexpected server error occurred. Please try again shortly.';
  }
  return raw || 'Login failed. Please check your credentials and try again.';
};

export const LoginPage = () => {
  const { login, resendVerification } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const pageRef = useRef(null);

  useGSAP(
    () => {
      animateStaggerItems(pageRef.current, '[data-gsap-item]', { y: 14, stagger: 0.06, duration: 0.36 });
    },
    { scope: pageRef }
  );

  const searchParams = new URLSearchParams(location.search);
  const forceDeleted = searchParams.get('deleted') === '1';
  const forceReason = searchParams.get('reason');

  const from = '/chat';

  const [identifier, setIdentifier] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PENDING_EMAIL_VERIFICATION);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.email || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorType, setErrorType] = useState('generic'); // 'generic' | 'credentials' | 'network' | 'server'

  const [adminDeletionNotice, setAdminDeletionNotice] = useState(() => {
    if (forceDeleted) {
      return {
        reason: forceReason ? decodeURIComponent(forceReason) : 'Your account was deleted by an administrator.',
        appealUrl: '/deletion-appeal'
      };
    }
    return null;
  });

  const [bannedNotice, setBannedNotice] = useState(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendStatus, setResendStatus] = useState({ loading: false, msg: '', type: '' });
  const [resendCooldown, setResendCooldown] = useState(0);

  const clearErrors = () => {
    setError('');
    setErrorType('generic');
    setAdminDeletionNotice(null);
    setBannedNotice(null);
    setUnverifiedEmail('');
    setResendStatus({ loading: false, msg: '', type: '' });
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    clearErrors();
    setLoading(true);

    try {
      await login(identifier, password);
      navigate(from, { replace: true });
    } catch (err) {
      // Admin-deleted account
      if (err.isDeletedByAdmin) {
        setAdminDeletionNotice({
          reason: err.deletionReason || err.adminMessage || 'Your account was deleted by an administrator.',
          deletedAt: err.deletedAt,
          recoveryDeadline: err.recoveryDeadline,
          appealUrl: err.appealUrl || `/deletion-appeal?email=${encodeURIComponent(err.email || identifier)}`,
          appealStatus: err.appealStatus || null,
          appealDecisionReason: err.appealDecisionReason || '',
          appealDecidedAt: err.appealDecidedAt || null
        });
        return;
      }
      // Pending deletion / retention
      if (err.requiresRecovery) {
        navigate('/account-recovery', {
          state: {
            email: err.recoveryData?.email,
            username: err.recoveryData?.username,
            recoveryDeadline: err.recoveryData?.recoveryDeadline
          }
        });
        return;
      }
      // Email not verified
      if (err.requiresEmailVerification) {
        const targetEmail = (err.email || identifier).trim().toLowerCase();
        setUnverifiedEmail(targetEmail);
        setPendingVerifyEmail(targetEmail);
        try {
          localStorage.setItem(
            STORAGE_KEYS.PENDING_EMAIL_VERIFICATION,
            JSON.stringify({ email: targetEmail, status: 'pending', code: '', updatedAt: Date.now() })
          );
        } catch {}
        setError(err.message || 'Email verification is mandatory before logging in.');
        setErrorType('verify');
        return;
      }
      // Banned account
      if (err.isBanned) {
        setBannedNotice({
          reason: err.banReason || 'Terms of service violation.'
        });
        return;
      }
      // Network / connection error
      const rawMsg = err.message || '';
      if (
        rawMsg.toLowerCase().includes('failed to fetch') ||
        rawMsg.toLowerCase().includes('network') ||
        rawMsg.toLowerCase().includes('load failed')
      ) {
        setError(friendlyMessage(rawMsg));
        setErrorType('network');
      } else if (rawMsg.includes('500') || rawMsg.toLowerCase().includes('server error')) {
        setError(friendlyMessage(rawMsg));
        setErrorType('server');
      } else {
        setError(friendlyMessage(rawMsg));
        setErrorType(rawMsg.toLowerCase().includes('invalid') ? 'credentials' : 'generic');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const emailOrId = unverifiedEmail || identifier;
    if (!emailOrId) return;
    setResendStatus({ loading: true, msg: '', type: '' });
    try {
      await resendVerification(emailOrId);
      navigate(`/verify-email?waiting=true&email=${encodeURIComponent(unverifiedEmail || identifier)}`, { replace: false });
    } catch (err) {
      setResendStatus({ loading: false, msg: err.message || 'Failed to resend email.', type: 'error' });
    }
  };

  // Icon & colour per error type
  const errorConfig = {
    credentials: { icon: <KeyRound className="w-4 h-4 flex-shrink-0 text-orange-400" />, colour: 'bg-orange-950/60 border-orange-800 text-orange-300' },
    network:     { icon: <WifiOff    className="w-4 h-4 flex-shrink-0 text-sky-400"    />, colour: 'bg-sky-950/60 border-sky-800 text-sky-300'       },
    server:      { icon: <ServerCrash className="w-4 h-4 flex-shrink-0 text-amber-400" />, colour: 'bg-amber-950/60 border-amber-800 text-amber-300'  },
    verify:      { icon: <Info        className="w-4 h-4 flex-shrink-0 text-amber-400" />, colour: 'bg-amber-950/60 border-amber-800 text-amber-300'  },
    generic:     { icon: <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400"  />, colour: 'bg-rose-950/60 border-rose-900 text-rose-400'    },
  };
  const ec = errorConfig[errorType] || errorConfig.generic;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden selection:bg-indigo-500 selection:text-white">
      {/* Background glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none" />

      {/* Brand Logo */}
      <Link to="/" className="mb-8 group transition-transform duration-200 hover:scale-105 active:scale-95">
        <PulseLogo size="lg" animated={true} />
      </Link>

      {/* Card */}
      <div
        ref={pageRef}
        data-gsap-item
        className="w-full max-w-md bg-slate-900/90 border border-white/10 rounded-3xl p-8 shadow-2xl backdrop-blur-xl relative z-10"
      >
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold text-white tracking-tight">Welcome Back</h2>
          <p className="text-xs text-slate-400 mt-1">Sign in to your encrypted chat workspace</p>
        </div>

        {/* ── Pending Email Verification Resume Banner ── */}
        {pendingVerifyEmail && !adminDeletionNotice && (
          <div className="mb-4 p-3.5 bg-indigo-950/70 border border-indigo-500/40 rounded-2xl text-xs space-y-2.5">
            <div className="flex items-center space-x-2 text-indigo-200 font-bold">
              <KeyRound className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Email Verification Pending</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Your account (<strong className="text-white">{pendingVerifyEmail}</strong>) is waiting for verification code.
            </p>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem(STORAGE_KEYS.PENDING_EMAIL_VERIFICATION);
                  } catch {}
                  setPendingVerifyEmail('');
                }}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
              <Link
                to={`/verify-email?email=${encodeURIComponent(pendingVerifyEmail)}`}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-[11px] flex items-center gap-1.5"
              >
                <KeyRound className="w-3 h-3" />
                <span>Resume Verification</span>
              </Link>
            </div>
          </div>
        )}

        {/* ── Admin-deleted account notice ── */}
        {adminDeletionNotice && (
          <div className="mb-5 p-4 bg-rose-950/70 border-2 border-rose-600/70 rounded-2xl text-xs space-y-3 animate-in fade-in shadow-lg shadow-rose-950/50">
            <div className="flex items-center space-x-2 text-rose-300 font-bold">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
              <span className="text-sm">Account Deleted by Administrator</span>
            </div>
            <div className="p-3 bg-slate-950/80 rounded-xl border border-rose-900/60 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                Message Left by Administrator:
              </span>
              <p className="text-white font-semibold text-xs leading-relaxed">
                "{adminDeletionNotice.reason}"
              </p>
            </div>
            {adminDeletionNotice.appealStatus === 'rejected' && (
              <div className="p-3 bg-rose-950/80 rounded-xl border border-rose-500/50 space-y-1">
                <span className="text-[10px] uppercase font-bold text-rose-300 tracking-wider block">
                  Previous Appeal Rejected — Reason:
                </span>
                <p className="text-white font-semibold text-xs leading-relaxed">
                  {adminDeletionNotice.appealDecisionReason || 'Your appeal did not meet restoration requirements.'}
                </p>
              </div>
            )}
            {adminDeletionNotice.appealStatus === 'pending' && (
              <div className="p-2.5 bg-amber-950/60 rounded-xl border border-amber-500/40 text-amber-200 text-xs font-medium">
                Your deletion appeal is currently pending administrator review.
              </div>
            )}
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Your account has been deactivated and moved to Trash DB retention. If you believe this was an error, you can submit a deletion appeal.
            </p>
            <div className="pt-1 flex items-center gap-2">
              <Link
                to={adminDeletionNotice.appealUrl || '/deletion-appeal'}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold text-xs transition flex items-center space-x-1.5 shadow-sm cursor-pointer"
              >
                <span>Submit Deletion Appeal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* ── Banned account notice ── */}
        {bannedNotice && (
          <div className="mb-5 p-4 bg-red-950/70 border-2 border-red-600/70 rounded-2xl text-xs space-y-3 animate-in fade-in shadow-lg shadow-red-950/50">
            <div className="flex items-center space-x-2 text-red-300 font-bold">
              <Ban className="w-5 h-5 text-red-400 shrink-0" />
              <span className="text-sm">Account Suspended</span>
            </div>
            <div className="p-3 bg-slate-950/80 rounded-xl border border-red-900/60 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                Reason:
              </span>
              <p className="text-white font-semibold text-xs leading-relaxed">
                {bannedNotice.reason}
              </p>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Your account has been suspended by an administrator. If you believe this was done in error, please contact support.
            </p>
          </div>
        )}

        {/* ── Generic / credentials / network / server error ── */}
        {error && (
          <div className={`mb-4 p-3.5 border rounded-2xl text-xs flex items-start space-x-2.5 animate-in fade-in ${ec.colour}`}>
            {ec.icon}
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* ── Email verification required ── */}
        {unverifiedEmail && (
          <div className="mb-4 p-3.5 bg-amber-950/40 border border-amber-800/60 rounded-2xl text-xs space-y-2.5 animate-in fade-in">
            <div className="flex items-center space-x-2 text-amber-300 font-semibold">
              <Mail className="w-4 h-4 flex-shrink-0" />
              <span>Email Verification Required</span>
            </div>
            <p className="text-[11px] text-amber-200/80 leading-relaxed">
              Your account has not been verified yet. Click the link in your inbox or request a new verification code below.
            </p>
            <div className="pt-1 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={resendStatus.loading || resendCooldown > 0}
                onClick={handleResend}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl font-bold text-[11px] transition flex items-center space-x-1.5 cursor-pointer shadow-xs"
              >
                <Send className="w-3 h-3" />
                <span>
                  {resendStatus.loading
                    ? 'Sending...'
                    : resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend Email'}
                </span>
              </button>
              <Link
                to={`/verify-email?email=${encodeURIComponent(unverifiedEmail || identifier)}`}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-[11px] transition flex items-center space-x-1.5 shadow-xs"
              >
                <KeyRound className="w-3 h-3" />
                <span>Enter Code</span>
              </Link>
            </div>
            {resendStatus.msg && (
              <p className={`text-[11px] font-medium ${resendStatus.type === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {resendStatus.msg}
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Username or Email
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                placeholder="alice or alice@example.com"
                value={identifier}
                onChange={(e) => { setIdentifier(e.target.value); if (error || bannedNotice) clearErrors(); }}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Password
              </label>
              <Link to="/reset-password" className="text-[11px] text-indigo-400 hover:text-indigo-300 hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (error || bannedNotice) clearErrors(); }}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-lg shadow-indigo-600/25 flex items-center justify-center space-x-2 transition hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Footer link */}
        <div className="mt-6 text-center text-xs text-slate-400">
          Don't have an account yet?{' '}
          <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-semibold hover:underline">
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
};
