import React, { useState, useEffect, useRef } from 'react';
import { useGSAP } from '@gsap/react';
import { animateStaggerItems } from '../utils/gsapAnimations';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Lock, User, Mail, KeyRound, AlertCircle, ArrowRight, Sparkles, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeatureFlags } from '../context/FeatureFlagsContext';
import { useMaintenance } from '../context/MaintenanceContext';
import { PulseLogo } from '../components/common/PulseLogo';
import { STORAGE_KEYS } from '../constants';

const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80'
];

export const RegisterPage = () => {
  const { register } = useAuth();
  const { featureFlags } = useFeatureFlags();
  const { isFeatureInMaintenance } = useMaintenance();
  const navigate = useNavigate();
  const location = useLocation();
  const pageRef = useRef(null);

  useGSAP(
    () => {
      animateStaggerItems(pageRef.current, '[data-gsap-item]', { y: 14, stagger: 0.05, duration: 0.34 });
    },
    { scope: pageRef }
  );

  const isRegistrationInMaintenance = isFeatureInMaintenance('registration');
  const isRegistrationDisabled = featureFlags.userRegistrationEnabled === false || isRegistrationInMaintenance;

  let from = '/chat';
  if (location.state?.from) {
    if (typeof location.state.from === 'string') {
      from = location.state.from;
    } else if (location.state.from?.pathname) {
      from = `${location.state.from.pathname}${location.state.from.search || ''}`;
    }
  }
  if (from === '/' || from.startsWith('/login') || from.startsWith('/register') || from.includes('undefined')) {
    from = '/chat';
  }

  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // If user has a pending email verification stage, return them directly to it after reload
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PENDING_EMAIL_VERIFICATION);
      if (!raw) return;
      const pending = JSON.parse(raw);
      if (pending?.email) {
        navigate(`/verify-email?email=${encodeURIComponent(pending.email)}`, { replace: true });
      }
    } catch {}
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);

    try {
      const res = await register({
        username: username.trim().toLowerCase(),
        nickname: nickname.trim() || username.trim(),
        fullName: nickname.trim() || username.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        businessName: businessName.trim(),
        password,
        avatar: selectedAvatar
      });

      if (res?.requiresEmailVerification) {
        const cleanEmail = email.trim().toLowerCase();
        try {
          localStorage.setItem(
            STORAGE_KEYS.PENDING_EMAIL_VERIFICATION,
            JSON.stringify({ email: cleanEmail, status: 'pending', code: '', updatedAt: Date.now() })
          );
        } catch {}
        navigate(`/verify-email?email=${encodeURIComponent(cleanEmail)}`, { replace: true });
        return;
      }
      navigate(from, { replace: true });
    } catch (err) {
      if (err.requiresRecovery) {
        navigate('/account-recovery', {
          state: {
            email: err.recoveryData?.email || email.trim().toLowerCase(),
            username: err.recoveryData?.username,
            recoveryDeadline: err.recoveryData?.recoveryDeadline
          }
        });
        return;
      }
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden selection:bg-indigo-500 selection:text-white">
      {/* Background glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[320px] bg-indigo-600/15 rounded-full blur-[130px] pointer-events-none" />

      {/* Creative Brand Logo */}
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
          <h2 className="text-xl font-bold text-white tracking-tight">Create Your Account</h2>
          <p className="text-xs text-slate-400 mt-1">End-to-End Encrypted messaging starts here</p>
        </div>

        {isRegistrationDisabled && (
          <div className="mb-4 p-3 bg-amber-950/60 border border-amber-900 text-amber-300 rounded-2xl text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-400" />
            <span>
              {isRegistrationInMaintenance
                ? 'User registration is temporarily unavailable due to scheduled maintenance.'
                : 'New user registration is currently disabled by administrators.'}
            </span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 bg-rose-950/60 border border-rose-900 text-rose-400 rounded-2xl text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Avatar selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2 text-center">
              Choose Avatar
            </label>
            <div className="flex items-center justify-center space-x-2.5">
              {PRESET_AVATARS.map((avUrl, i) => (
                <img
                  key={i}
                  src={avUrl}
                  alt={`Avatar ${i}`}
                  onClick={() => setSelectedAvatar(avUrl)}
                  className={`w-9 h-9 rounded-full object-cover cursor-pointer transition ring-2 ${
                    selectedAvatar === avUrl
                      ? 'ring-indigo-500 scale-110'
                      : 'ring-transparent opacity-60 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="reg-username" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Username *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-username"
                type="text"
                required
                minLength={3}
                maxLength={30}
                placeholder="alice_wonder"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-fullname" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Full Name <span className="text-slate-500 font-normal normal-case">(optional)</span>
            </label>
            <input
              id="reg-fullname"
              type="text"
              maxLength={50}
              placeholder="Alice Sharma"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Email Address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-email"
                type="email"
                required
                placeholder="alice@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Phone <span className="text-slate-500 font-normal normal-case">(optional)</span>
              </label>
              <input
                id="reg-phone"
                type="tel"
                maxLength={25}
                placeholder="+91 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>
            <div>
              <label htmlFor="reg-biz" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Business Name <span className="text-slate-500 font-normal normal-case">(optional)</span>
              </label>
              <input
                id="reg-biz"
                type="text"
                maxLength={120}
                placeholder="Sharma Traders"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Password * (min 6 characters)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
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
            disabled={loading || isRegistrationDisabled}
            className="w-full py-3 px-4 mt-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-lg shadow-indigo-600/25 flex items-center justify-center space-x-2 transition hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>{loading ? 'Creating Account & Keys...' : 'Create Account'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="text-indigo-400 hover:text-indigo-300 font-semibold hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
