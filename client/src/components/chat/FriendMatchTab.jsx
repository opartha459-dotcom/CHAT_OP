import React, { useState, useEffect, useCallback } from 'react';
import {
  Users2, MapPin, UserPlus, SkipForward, Eye, RefreshCw, Loader2,
  Heart, Settings, Check, ArrowLeft, Sparkles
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
          onClick={() => onView(rec._id)}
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

export const FriendMatchTab = ({ onNavigateSettings, onBack }) => {
  const { token } = useAuth();
  const { isFeatureEnabled } = useFeatureFlags();
  const [loc, setLoc] = useState(null);
  const [recs, setRecs] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loadingLoc, setLoadingLoc] = useState(true);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState('');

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

  const fetchRecs = useCallback(async () => {
    setLoadingRecs(true);
    setReason('');
    try {
      const res = await fetch('/api/friend-match/recommendations', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setRecs(data.recommendations || []);
        setCurrentIdx(0);
        if (data.reason) setReason(data.reason);
      }
    } catch {
      setReason('error');
    }
    setLoadingRecs(false);
  }, [token]);

  useEffect(() => {
    fetchLoc();
  }, [fetchLoc]);

  useEffect(() => {
    if (loc?.locationConsent && loc?.friendMatchEnabled) {
      fetchRecs();
    }
  }, [loc, fetchRecs]);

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
    setCurrentIdx((i) => i + 1);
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
    setCurrentIdx((i) => i + 1);
    setActionLoading(false);
  };

  const handleView = () => {
    showToast('Profile view coming soon!');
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
            <p className="text-xs text-slate-400">Discover people near your saved location</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchRecs}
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
              <div className="text-white font-bold text-lg">No recommendations right now</div>
              <div className="text-slate-400 text-sm mt-1">
                {reason === 'no_nearby'
                  ? 'No users found nearby. Try refreshing later.'
                  : reason === 'no_address'
                  ? 'Please save your address under My Locations.'
                  : "You've seen everyone nearby. Check back later!"}
              </div>
            </div>
            <button
              type="button"
              onClick={fetchRecs}
              className="flex items-center gap-2 border border-violet-700 text-violet-300 hover:bg-violet-900/20 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        ) : (
          <div className="w-full max-w-md space-y-3">
            <div className="text-xs font-medium text-slate-400 text-center">
              Recommendation {currentIdx + 1} of {recs.length}
            </div>
            <RecommendationCard
              rec={recs[currentIdx]}
              onSkip={handleSkip}
              onRequest={handleRequest}
              onView={handleView}
              loading={actionLoading}
            />
          </div>
        )}
      </div>
    </div>
  );
};
