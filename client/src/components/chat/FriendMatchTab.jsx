import React, { useState, useEffect, useCallback } from 'react';
import {
  Users2, MapPin, UserPlus, SkipForward, Eye, RefreshCw, Loader2,
  Heart, Settings, Check, ArrowLeft, Sparkles, RotateCcw, Globe,
  UserCheck, X, Clock, Inbox, Send
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { useSocket } from '../../context/SocketContext';
import { useChat } from '../../context/ChatContext';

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

const RecommendationCard = ({ rec, onRequest, onAccept, onDecline, onCancel, onSkip, onView, loading }) => {
  const isIncoming = rec.friendRequestStatus === 'incoming_pending';
  const isOutgoing = rec.friendRequestStatus === 'outgoing_pending';

  return (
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
        {isIncoming && (
          <div className="absolute top-3 left-3 bg-emerald-600/90 backdrop-blur-md text-[11px] font-bold text-white px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-400/30 shadow-lg">
            <UserCheck size={12} /> Sent you a request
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
          {isIncoming ? (
            <>
              <button
                type="button"
                onClick={() => onDecline(rec._id)}
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 text-sm font-semibold cursor-pointer"
              >
                <X size={15} /> Decline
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
                onClick={() => onAccept(rec._id)}
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-semibold shadow-lg shadow-emerald-600/20 cursor-pointer"
              >
                <UserCheck size={15} /> Accept Request
              </button>
            </>
          ) : isOutgoing ? (
            <>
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
                onClick={() => onCancel(rec._id)}
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-sm font-semibold cursor-pointer"
              >
                <X size={15} /> Cancel Request
              </button>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const SCOPE_LABELS = {
  city: 'Same City',
  state: 'Expanded to District / State',
  country: 'Expanded to Country',
  global: 'Global Discovery'
};

export const FriendMatchTab = ({ onNavigateSettings, onBack }) => {
  const { token } = useAuth();
  const { isFeatureEnabled } = useFeatureFlags();
  const { socket } = useSocket();
  const { fetchConversations } = useChat();
  const [activeView, setActiveView] = useState('discover'); // 'discover' | 'requests' | 'sent'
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

  // Scalable paginated incoming/outgoing friend requests state
  const [incomingReqs, setIncomingReqs] = useState([]);
  const [incomingTotal, setIncomingTotal] = useState(0);
  const [incomingPage, setIncomingPage] = useState(1);
  const [incomingHasMore, setIncomingHasMore] = useState(false);
  const [loadingIncoming, setLoadingIncoming] = useState(false);

  const [outgoingReqs, setOutgoingReqs] = useState([]);
  const [outgoingTotal, setOutgoingTotal] = useState(0);
  const [outgoingPage, setOutgoingPage] = useState(1);
  const [outgoingHasMore, setOutgoingHasMore] = useState(false);
  const [loadingOutgoing, setLoadingOutgoing] = useState(false);

  const friendMatchOn = isFeatureEnabled('friendMatchEnabled');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const fetchCounts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/friends/requests/counts', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setIncomingTotal(data.incoming || 0);
        setOutgoingTotal(data.outgoing || 0);
        window.dispatchEvent(new CustomEvent('pulse:friend-counts-updated', { detail: data }));
      }
    } catch {}
  }, [token]);

  const fetchIncoming = useCallback(async (pageNum = 1, append = false) => {
    if (!token) return;
    setLoadingIncoming(true);
    try {
      const res = await fetch(`/api/friends/requests/incoming?page=${pageNum}&limit=20`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setIncomingReqs((prev) => {
          if (!append) return data.requests || [];
          const seen = new Set(prev.map((r) => r._id));
          return [...prev, ...(data.requests || []).filter((r) => !seen.has(r._id))];
        });
        setIncomingTotal(data.total || 0);
        setIncomingPage(pageNum);
        setIncomingHasMore(Boolean(data.hasMore));
      }
    } catch {}
    setLoadingIncoming(false);
  }, [token]);

  const fetchOutgoing = useCallback(async (pageNum = 1, append = false) => {
    if (!token) return;
    setLoadingOutgoing(true);
    try {
      const res = await fetch(`/api/friends/requests/outgoing?page=${pageNum}&limit=20`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setOutgoingReqs((prev) => {
          if (!append) return data.requests || [];
          const seen = new Set(prev.map((r) => r._id));
          return [...prev, ...(data.requests || []).filter((r) => !seen.has(r._id))];
        });
        setOutgoingTotal(data.total || 0);
        setOutgoingPage(pageNum);
        setOutgoingHasMore(Boolean(data.hasMore));
      }
    } catch {}
    setLoadingOutgoing(false);
  }, [token]);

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
    fetchCounts();
  }, [fetchLoc, fetchCounts]);

  useEffect(() => {
    if (activeView === 'requests') {
      fetchIncoming(1, false);
    } else if (activeView === 'sent') {
      fetchOutgoing(1, false);
    }
  }, [activeView, fetchIncoming, fetchOutgoing]);

  // Real-time socket updates for friend requests, acceptances, and cancellations
  useEffect(() => {
    if (!socket) return;

    const handleReceived = ({ requestId, sender, createdAt }) => {
      if (!sender?._id) return;
      setIncomingReqs((prev) => {
        if (prev.some((r) => r._id === requestId || r.sender?._id === sender._id)) return prev;
        return [{ _id: requestId, sender, createdAt }, ...prev];
      });
      // If this user is currently in our recommendation cards, flip their button to Accept Request!
      setRecs((prev) =>
        prev.map((r) =>
          r._id === sender._id
            ? { ...r, friendRequestStatus: 'incoming_pending', friendRequestId: requestId }
            : r
        )
      );
      fetchCounts();
      showToast(`${sender.displayName || sender.username} sent you a friend request!`);
    };

    const handleCancelled = ({ requestId, senderId, recipientId }) => {
      setIncomingReqs((prev) => prev.filter((r) => r._id !== requestId && r.sender?._id !== senderId));
      setOutgoingReqs((prev) => prev.filter((r) => r._id !== requestId && r.recipient?._id !== recipientId));
      // Revert any recommendation card back to normal ("Add Friend")
      setRecs((prev) =>
        prev.map((r) =>
          r._id === senderId || r._id === recipientId
            ? { ...r, friendRequestStatus: 'none', friendRequestId: null }
            : r
        )
      );
      fetchCounts();
    };

    const handleAccepted = ({ requestId, senderId, recipientId, acceptedBy }) => {
      setIncomingReqs((prev) => prev.filter((r) => r._id !== requestId && r.sender?._id !== senderId));
      setOutgoingReqs((prev) => prev.filter((r) => r._id !== requestId && r.recipient?._id !== recipientId));
      setRecs((prev) => prev.filter((r) => r._id !== senderId && r._id !== recipientId));
      fetchCounts();
      fetchConversations?.();
      if (acceptedBy?.displayName || acceptedBy?.username) {
        showToast(`${acceptedBy.displayName || acceptedBy.username} accepted your friend request!`);
      }
    };

    socket.on('friend:request_received', handleReceived);
    socket.on('friend:request_cancelled', handleCancelled);
    socket.on('friend:request_accepted', handleAccepted);
    return () => {
      socket.off('friend:request_received', handleReceived);
      socket.off('friend:request_cancelled', handleCancelled);
      socket.off('friend:request_accepted', handleAccepted);
    };
  }, [socket, fetchCounts, fetchConversations, showToast]);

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
    try {
      const res = await fetch(`/api/friends/request/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        if (data.status === 'accepted') {
          showToast('Mutual match! Friend request accepted.');
          fetchConversations?.();
        } else {
          showToast('Friend request sent!');
        }
        fetchCounts();
        await advanceAndMaybeLoadMore();
      } else {
        showToast(data.message || 'Could not send request');
      }
    } catch {
      showToast('Failed to send friend request');
    }
    setActionLoading(false);
  };

  const handleAccept = async (userIdOrReqId, fromCard = false) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/friends/accept/${userIdOrReqId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setIncomingReqs((prev) =>
          prev.filter((r) => r._id !== userIdOrReqId && r.sender?._id !== userIdOrReqId)
        );
        fetchCounts();
        fetchConversations?.();
        showToast('Friend request accepted! You can now chat.');
        if (fromCard) {
          await advanceAndMaybeLoadMore();
        }
      } else {
        showToast(data.message || 'Failed to accept request');
      }
    } catch {
      showToast('Failed to accept request');
    }
    setActionLoading(false);
  };

  const handleDeclineRequest = async (userIdOrReqId, fromCard = false) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/friends/decline/${userIdOrReqId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setIncomingReqs((prev) =>
          prev.filter((r) => r._id !== userIdOrReqId && r.sender?._id !== userIdOrReqId)
        );
        setRecs((prev) =>
          prev.map((r) =>
            r._id === userIdOrReqId || r.friendRequestId === userIdOrReqId
              ? { ...r, friendRequestStatus: 'none', friendRequestId: null }
              : r
          )
        );
        fetchCounts();
        showToast('Friend request declined.');
        if (fromCard) {
          await advanceAndMaybeLoadMore();
        }
      }
    } catch {}
    setActionLoading(false);
  };

  const handleCancelOutgoing = async (userIdOrReqId) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/friends/cancel/${userIdOrReqId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setOutgoingReqs((prev) =>
          prev.filter((r) => r._id !== userIdOrReqId && r.recipient?._id !== userIdOrReqId)
        );
        setRecs((prev) =>
          prev.map((r) =>
            r._id === userIdOrReqId || r.friendRequestId === userIdOrReqId
              ? { ...r, friendRequestStatus: 'none', friendRequestId: null }
              : r
          )
        );
        fetchCounts();
        showToast('Friend request cancelled.');
      }
    } catch {}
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
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-violet-900/30 bg-[#110D22]/80 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-2 rounded-xl bg-[#1E1833] text-violet-200 border border-violet-900/40"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white shadow-md shadow-violet-600/20 shrink-0">
            <Heart size={18} className="fill-white" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-white text-base flex items-center gap-1.5">
              Friend Match
              <Sparkles size={13} className="text-violet-400" />
            </h2>
            <p className="text-xs text-slate-400 truncate">
              {SCOPE_LABELS[scope] || 'Discover people near your saved location'}
            </p>
          </div>
        </div>

        {/* Inline View Switcher: Discover | Requests | Sent */}
        <div className="flex items-center gap-1.5 bg-[#0B0817] p-1 rounded-2xl border border-violet-900/30 order-3 sm:order-2 w-full sm:w-auto justify-center sm:justify-start overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveView('discover')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
              activeView === 'discover'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/20'
                : 'text-slate-300 hover:text-white hover:bg-violet-900/30'
            }`}
          >
            <Sparkles size={13} />
            <span>Discover</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('requests')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
              activeView === 'requests'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20'
                : 'text-slate-300 hover:text-white hover:bg-violet-900/30'
            }`}
          >
            <Inbox size={13} />
            <span>Requests</span>
            {incomingTotal > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white leading-none">
                {incomingTotal > 99 ? '99+' : incomingTotal}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('sent')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
              activeView === 'sent'
                ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-600/20'
                : 'text-slate-300 hover:text-white hover:bg-violet-900/30'
            }`}
          >
            <Send size={13} />
            <span>Sent</span>
            {outgoingTotal > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-200 leading-none">
                {outgoingTotal > 99 ? '99+' : outgoingTotal}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 order-2 sm:order-3">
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
        <div className="mx-5 mt-3 flex items-center gap-2 bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 text-xs px-3.5 py-2.5 rounded-xl shrink-0">
          <Check size={14} /> {toast}
        </div>
      )}

      {/* Body */}
      <div className={`flex-1 overflow-y-auto px-5 py-6 ${activeView === 'discover' ? 'flex items-center justify-center' : ''}`}>
        {activeView === 'requests' ? (
          <div className="w-full max-w-lg mx-auto space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Incoming Friend Requests ({incomingTotal})</h3>
              <button
                type="button"
                onClick={() => fetchIncoming(1, false)}
                disabled={loadingIncoming}
                className="text-xs text-violet-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={12} className={loadingIncoming ? 'animate-spin' : ''} /> Refresh
              </button>
            </div>
            {loadingIncoming && incomingReqs.length === 0 ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="animate-spin text-violet-400" size={28} />
              </div>
            ) : incomingReqs.length === 0 ? (
              <div className="py-14 text-center space-y-2 bg-[#161229]/60 border border-violet-900/30 rounded-2xl p-6">
                <Inbox size={32} className="mx-auto text-slate-500" />
                <div className="text-sm font-semibold text-white">No pending friend requests</div>
                <div className="text-xs text-slate-400">When someone sends you a friend request, it will appear here.</div>
              </div>
            ) : (
              <>
                {incomingReqs.map((req) => {
                  const u = req.sender;
                  if (!u) return null;
                  return (
                    <div
                      key={req._id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#161229] border border-violet-900/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-violet-800/60 flex items-center justify-center text-base font-bold text-white shrink-0">
                            {(u.displayName || u.username || '?')[0].toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white text-sm truncate">{u.displayName || u.username}</div>
                          <div className="text-xs text-slate-400 truncate">@{u.username}</div>
                          {u.bio && <div className="text-[11px] text-slate-400 truncate mt-0.5">{u.bio}</div>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeclineRequest(u._id)}
                          disabled={actionLoading}
                          className="px-2.5 py-1.5 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer"
                          title="Decline"
                        >
                          <X size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAccept(u._id)}
                          disabled={actionLoading}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          <UserCheck size={13} /> Accept
                        </button>
                      </div>
                    </div>
                  );
                })}
                {incomingHasMore && (
                  <button
                    type="button"
                    onClick={() => fetchIncoming(incomingPage + 1, true)}
                    disabled={loadingIncoming}
                    className="w-full py-2.5 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-300 border border-violet-900/40 text-xs font-semibold cursor-pointer"
                  >
                    {loadingIncoming ? 'Loading...' : 'Load More Requests'}
                  </button>
                )}
              </>
            )}
          </div>
        ) : activeView === 'sent' ? (
          <div className="w-full max-w-lg mx-auto space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Sent Friend Requests ({outgoingTotal})</h3>
              <button
                type="button"
                onClick={() => fetchOutgoing(1, false)}
                disabled={loadingOutgoing}
                className="text-xs text-violet-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={12} className={loadingOutgoing ? 'animate-spin' : ''} /> Refresh
              </button>
            </div>
            {loadingOutgoing && outgoingReqs.length === 0 ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="animate-spin text-violet-400" size={28} />
              </div>
            ) : outgoingReqs.length === 0 ? (
              <div className="py-14 text-center space-y-2 bg-[#161229]/60 border border-violet-900/30 rounded-2xl p-6">
                <Clock size={32} className="mx-auto text-slate-500" />
                <div className="text-sm font-semibold text-white">No pending sent requests</div>
                <div className="text-xs text-slate-400">Requests you send will appear here until accepted or cancelled.</div>
              </div>
            ) : (
              <>
                {outgoingReqs.map((req) => {
                  const u = req.recipient;
                  if (!u) return null;
                  return (
                    <div
                      key={req._id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#161229] border border-violet-900/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-violet-800/60 flex items-center justify-center text-base font-bold text-white shrink-0">
                            {(u.displayName || u.username || '?')[0].toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white text-sm truncate">{u.displayName || u.username}</div>
                          <div className="text-xs text-slate-400 truncate">@{u.username}</div>
                          <div className="text-[11px] text-amber-300/80 flex items-center gap-1 mt-0.5">
                            <Clock size={10} /> Pending
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCancelOutgoing(u._id)}
                        disabled={actionLoading}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold cursor-pointer shrink-0"
                      >
                        <X size={13} /> Cancel
                      </button>
                    </div>
                  );
                })}
                {outgoingHasMore && (
                  <button
                    type="button"
                    onClick={() => fetchOutgoing(outgoingPage + 1, true)}
                    disabled={loadingOutgoing}
                    className="w-full py-2.5 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-300 border border-violet-900/40 text-xs font-semibold cursor-pointer"
                  >
                    {loadingOutgoing ? 'Loading...' : 'Load More Sent'}
                  </button>
                )}
              </>
            )}
          </div>
        ) : loadingLoc ? (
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
              onAccept={(id) => handleAccept(id, true)}
              onDecline={(id) => handleDeclineRequest(id, true)}
              onCancel={handleCancelOutgoing}
              onView={setProfileModalUser}
              loading={actionLoading}
            />
          </div>
        )}
      </div>
    </div>
  );
};
