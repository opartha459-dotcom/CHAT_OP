import React, { useState, useEffect, useCallback } from 'react';
import {
  Users2, MapPin, UserPlus, SkipForward, Eye, RefreshCw, Loader2,
  Heart, Settings, Check, ArrowLeft, Sparkles, RotateCcw, Globe
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';

const ConsentScreen = ({ onAccept, onDecline }) => (
  <div className="flex flex-col items-center justify-center h-full px-6 py-12 text-center space-y-6">
    <div className="w-16 h-16 bg-violet-900/30 border border-violet-500/30 rounded-2xl flex items-center justify-center">
      <MapPin size={32} className="text-violet-400" />
    </div>
    <div>
      <h2 className="text-xl font-bold text-white mb-2">Friend Match uses your location</h2>
      <p className="text-slate-400 text-sm max-w-sm">
        We use the city/region from your saved address to find nearby users. <strong className="text-slate-200">Your exact address is never shared.</strong>
      </p>
    </div>
    <div className="bg-[#161229] border border-violet-900/40 rounded-2xl p-4 text-left space-y-2.5 w-full max-w-sm">
      {[
        'Only approximate distance is shown to others',
        'You can disable this at any time',
        'You must save an address first under Settings → My Locations'
      ].map((t, i) => (
        <div key={i} className="flex items-start gap-2.5 text-xs text-slate-300">
          <Check size={14} className="text-emerald-400 mt-0.5 shrink-0" />
          <span>{t}</span>
        </div>
      ))}
    </div>
    <div className="flex gap-3">
      <button
        type="button"
        onClick={onDecline}
        className="px-5 py-2.5 rounded-xl border border-violet-900/40 text-slate-400 text-sm hover:bg-slate-800 cursor-pointer"
      >
        Not now
      </button>
      <button
        type="button"
        onClick={onAccept}
        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-sm font-semibold shadow-lg shadow-violet-600/20 cursor-pointer"
      >
        Enable Friend Match
      </button>
    </div>
  </div>
);

const RecommendationCard = ({ rec, onRequest, onSkip, onView, loading }) => (
  <div className="bg-[#161229] border border-violet-900/40 rounded-3xl overflow-hidden shadow-2xl">
    <div className="relative">
      {rec.avatarUrl ? (
        <img src={rec.avatarUrl} alt="" className="w-full h-64 object-cover" />
      ) : (
        <div className="w-full h-64 bg-gradient-to-br from-violet-900/40 to-indigo-900/40 flex items-center justify-center">
          <div className="w-24 h-24 rounded-full bg-violet-800/60 border border-violet-500/30 flex items-center justify-center text-4xl font-bold text-white">
            {(rec.displayName || rec.username || '?')[0].toUpperCase()}
          </div>
        </div>
      )}
      <div className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-md text-xs font-semibold text-violet-200 px-3 py-1 rounded-full flex items-center gap-1.5 border border-white/10">
        <MapPin size={12} className="text-violet-400" /> {rec.distance}
      </div>
    </div>
    <div className="p-5 space-y-4">
      <div>
        <div className="font-bold text-white text-xl">{rec.displayName || rec.username}</div>
        {rec.username && rec.displayName && rec.username !== rec.displayName && (
          <div className="text-xs text-slate-400 mt-0.5">@{rec.username}</div>
        )}
        {rec.bio && <p className="text-slate-300 text-sm mt-2 leading-relaxed line-clamp-3">{rec.bio}</p>}
      </div>
      <div className="flex gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onSkip(rec._id)}
          disabled={loading}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-violet-900/40 text-slate-300 hover:bg-slate-800 text-sm font-semibold cursor-pointer"
        >
          <SkipForward size={15} /> Skip
        </button>
        <button
          type="button"
          onClick={() => onView(rec)}
          className="flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl border border-violet-900/40 text-slate-300 hover:bg-slate-800 text-sm cursor-pointer"
          title="View Profile"
        >
          <Eye size={15} />
        </button>
        <button
          type="button"
          onClick={() => onRequest(rec._id)}
          disabled={loading}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-sm font-semibold shadow-lg shadow-violet-600/20 cursor-pointer"
        >
          <UserPlus size={15} /> Add Friend
        </button>
      </div>
    </div>
  </div>
);

const SCOPE_LABELS = {
  city: 'Same City',
  state: 'Expanded to District / State',
  country: 'Expanded to Country',
  global: 'Global Discovery'
};

export const FriendMatchTab = ({ onNavigateSettings, onBack }) => {
  const { token } = useAuth();
  const { isFeatureEnabled } = useFeatureFlags();
  const [loc, setLoc] = useState(null);
  const [recs, setRecs] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loadingLoc, setLoadingLoc] = useState(true);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [scope, setScope] = useState('city');
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState('');
  const [profileModalUser, setProfileModalUser] = useState(null);

  const friendMatchOn = isFeatureEnabled('friendMatchEnabled');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchLoc = useCallback(async () => {
    setLoadingLoc(true);
    try {
      const res = await fetch('/api/friend-match/location', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setLoc(data.location);
    } catch {}
    setLoadingLoc(false);
  }, [token]);

  const fetchRecs = useCallback(async ({ expand = false, append = false, excludeIds = [] } = {}) => {
    if (append) setLoadingMore(true);
    else {
      setLoadingRecs(true);
      setReason('');
    }
    try {
      const params = new URLSearchParams();
      params.set('limit', '10');
      if (expand) params.set('expand', 'true');
      if (excludeIds.length) params.set('exclude', excludeIds.join(','));

      const res = await fetch(`/api/friend-match/recommendations?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        const incoming = data.recommendations || [];
        if (data.scope) setScope(data.scope);
        if (append) {
          setRecs((prev) => {
            const existing = new Set(prev.map((r) => r._id));
            return [...prev, ...incoming.filter((r) => !existing.has(r._id))];
          });
        } else {
          setRecs(incoming);
          setCurrentIdx(0);
        }
        if (data.reason) setReason(data.reason);
      }
    } catch {
      if (!append) setReason('error');
    }
    setLoadingRecs(false);
    setLoadingMore(false);
  }, [token]);

  useEffect(() => {
    fetchLoc();
  }, [fetchLoc]);

  useEffect(() => {
    if (loc?.locationConsent && loc?.friendMatchEnabled) {
      fetchRecs();
    }
  }, [loc, fetchRecs]);

  // Auto-load next batch seamlessly when user reaches the last 2 cards or finishes a batch
  const advanceAndMaybeLoadMore = async () => {
    const nextIdx = currentIdx + 1;
    setCurrentIdx(nextIdx);
    if (nextIdx >= recs.length - 1 && !loadingMore) {
      const excludeIds = recs.map((r) => r._id);
      await fetchRecs({ append: true, excludeIds });
    }
  };

  const handleConsent = async () => {
    try {
      const res = await fetch('/api/friend-match/location', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ locationConsent: true })
      });
      const data = await res.json();
      if (data.success) {
        setLoc(data.location);
        fetchRecs();
      }
    } catch {}
  };

  const handleDecline = async () => {
    setLoc((l) => ({ ...l, locationConsent: false }));
  };

  const recordAction = async (recommendedUserId, action) => {
    try {
      await fetch('/api/friend-match/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ recommendedUserId, action })
      });
    } catch {}
  };

  const handleSkip = async (id) => {
    setActionLoading(true);
    await recordAction(id, 'skipped');
    await advanceAndMaybeLoadMore();
    setActionLoading(false);
  };

  const handleRequest = async (id) => {
    setActionLoading(true);
    await recordAction(id, 'requested');
    try {
      await fetch(`/api/users/${id}/friend-request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {}
    showToast('Friend request sent!');
    await advanceAndMaybeLoadMore();
    setActionLoading(false);
  };

  const handleResetSkipped = async () => {
    setLoadingRecs(true);
    try {
      await fetch('/api/friend-match/reset-skipped', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      await fetchRecs({ expand: scope === 'global' });
    } catch {}
    setLoadingRecs(false);
  };

  if (!friendMatchOn) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 space-y-4">
        <div className="w-16 h-16 bg-slate-800/80 rounded-2xl flex items-center justify-center border border-slate-700">
          <Users2 size={30} className="text-slate-500" />
        </div>
        <div>
          <div className="text-white font-bold text-lg">Friend Match is Disabled</div>
          <div className="text-slate-400 text-sm mt-1">This feature has been temporarily disabled by the administrator.</div>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="md:hidden px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
          >
            Back to Chats
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0B0F19]">
      {/* Profile Quick-View Modal */}
      {profileModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#161229] border border-violet-900/50 rounded-2xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center gap-3">
              {profileModalUser.avatarUrl ? (
                <img src={profileModalUser.avatarUrl} alt="" className="w-14 h-14 rounded-2xl object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-violet-800/60 flex items-center justify-center text-xl font-bold text-white">
                  {(profileModalUser.displayName || profileModalUser.username || '?')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-bold text-white text-base truncate">{profileModalUser.displayName}</div>
                <div className="text-xs text-slate-400">@{profileModalUser.username}</div>
                <div className="text-xs text-violet-300 flex items-center gap-1 mt-0.5">
                  <MapPin size={11} /> {profileModalUser.distance}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {profileModalUser.bio || 'No bio added yet.'}
            </p>
            <button
              type="button"
              onClick={() => setProfileModalUser(null)}
              className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-violet-900/30 bg-[#110D22]/80 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-2 rounded-xl bg-[#1E1833] text-violet-200 border border-violet-900/40"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white shadow-md shadow-violet-600/20">
            <Heart size={18} className="fill-white" />
          </div>
          <div>
            <h2 className="font-bold text-white text-base flex items-center gap-1.5">
              Friend Match
              <Sparkles size={13} className="text-violet-400" />
            </h2>
            <p className="text-xs text-slate-400">
              {SCOPE_LABELS[scope] || 'Discover people near your saved location'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchRecs()}
            disabled={loadingRecs}
            className="p-2 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-300 border border-violet-900/40 cursor-pointer"
            title="Refresh recommendations"
          >
            <RefreshCw size={15} className={loadingRecs ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => onNavigateSettings?.('locations')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-slate-300 border border-violet-900/40 text-xs font-semibold cursor-pointer"
            title="Location settings"
          >
            <Settings size={14} />
            <span className="hidden sm:inline">My Locations</span>
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="mx-5 mt-3 flex items-center gap-2 bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 text-xs px-3.5 py-2.5 rounded-xl">
          <Check size={14} /> {toast}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-6 flex items-center justify-center">
        {loadingLoc ? (
          <Loader2 className="animate-spin text-violet-400" size={32} />
        ) : !loc?.locationConsent ? (
          <ConsentScreen onAccept={handleConsent} onDecline={handleDecline} />
        ) : !loc?.hasResidential && !loc?.hasAlternative ? (
          <div className="flex flex-col items-center justify-center text-center space-y-4 max-w-sm">
            <div className="w-16 h-16 bg-violet-900/30 border border-violet-500/30 rounded-2xl flex items-center justify-center">
              <MapPin size={30} className="text-violet-400" />
            </div>
            <div>
              <div className="text-white font-bold text-lg">No address saved</div>
              <div className="text-slate-400 text-sm mt-1">Save your location under Settings → My Locations to find nearby friends.</div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSettings?.('locations')}
              className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <Settings size={15} /> Go to My Locations
            </button>
          </div>
        ) : loadingRecs ? (
          <Loader2 className="animate-spin text-violet-400" size={32} />
        ) : !recs[currentIdx] ? (
          <div className="flex flex-col items-center justify-center text-center space-y-4 max-w-sm">
            <div className="w-16 h-16 bg-slate-800/80 border border-slate-700 rounded-2xl flex items-center justify-center">
              <Users2 size={30} className="text-slate-500" />
            </div>
            <div>
              <div className="text-white font-bold text-lg">No more recommendations right now</div>
              <div className="text-slate-400 text-sm mt-1">
                {reason === 'no_address'
                  ? 'Please save your address under My Locations.'
                  : 'You have viewed everyone available in this range. Expand globally or review skipped users.'}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => fetchRecs({ expand: true })}
                className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Globe size={14} /> Expand Globally
              </button>
              <button
                type="button"
                onClick={handleResetSkipped}
                className="flex items-center gap-1.5 border border-violet-700 text-violet-300 hover:bg-violet-900/20 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <RotateCcw size={14} /> Review Skipped
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md space-y-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400 px-1">
              <span>Match {currentIdx + 1} of {recs.length}{loadingMore ? ' (loading more...)' : ''}</span>
              <span className="text-violet-300">{SCOPE_LABELS[scope]}</span>
            </div>
            <RecommendationCard
              rec={recs[currentIdx]}
              onSkip={handleSkip}
              onRequest={handleRequest}
              onView={setProfileModalUser}
              loading={actionLoading}
            />
          </div>
        )}
      </div>
    </div>
  );
};
