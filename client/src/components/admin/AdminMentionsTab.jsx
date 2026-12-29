import React, { useState, useEffect, useCallback } from 'react';
import { AtSign, Check, Trash2, RefreshCw, Loader2, MessageSquare, CircleDashed, Palette } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { useFeatureFlags, getMentionCapsuleClasses } from '../../context/FeatureFlagsContext';

export const AdminMentionsTab = ({ authHeaders, showMsg }) => {
  const { socket } = useSocket();
  const { mentionCapsuleConfig } = useFeatureFlags();
  const [capsuleForm, setCapsuleForm] = useState(mentionCapsuleConfig);
  const [savingCapsule, setSavingCapsule] = useState(false);

  useEffect(() => {
    if (mentionCapsuleConfig) setCapsuleForm(mentionCapsuleConfig);
  }, [mentionCapsuleConfig]);

  const handleSaveCapsule = async () => {
    setSavingCapsule(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({ mentionCapsuleConfig: capsuleForm })
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.('Mention capsule design saved & broadcast live!');
      } else {
        showMsg?.(data.message || 'Failed to save mention style.');
      }
    } catch {
      showMsg?.('Network error saving mention style.');
    } finally {
      setSavingCapsule(false);
    }
  };
  const [mentions, setMentions] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadMentions = useCallback(async (targetPage = 1, append = false) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/mentions?page=${targetPage}&limit=25`, {
        headers: authHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setMentions((prev) => (append ? [...prev, ...(data.mentions || [])] : (data.mentions || [])));
        setUnreadCount(data.unreadCount || 0);
        setTotal(data.total || 0);
        setHasMore(Boolean(data.hasMore));
        setPage(targetPage);
      }
    } catch {
      showMsg?.('Failed to load official mentions.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, showMsg]);

  useEffect(() => {
    loadMentions(1, false);
  }, [loadMentions]);

  // Real-time incoming official mentions
  useEffect(() => {
    if (!socket) return;
    const onMention = (payload) => {
      if (payload?.target === 'official') {
        loadMentions(1, false);
      }
    };
    socket.on('mention:notification', onMention);
    return () => socket.off('mention:notification', onMention);
  }, [socket, loadMentions]);

  const handleMarkRead = async (id) => {
    try {
      const res = await fetch(`/api/admin/mentions/${id}/read`, {
        method: 'POST',
        headers: authHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setMentions((prev) => prev.map((m) => (m._id === id ? { ...m, isRead: true } : m)));
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {}
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this mention log?')) return;
    try {
      const res = await fetch(`/api/admin/mentions/${id}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setMentions((prev) => prev.filter((m) => m._id !== id));
        setTotal((t) => Math.max(0, t - 1));
      }
    } catch {}
  };

  return (
    <div className="space-y-4">
      {/* Mention Capsule Customization Studio */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#1C1530] border border-violet-900/40 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-white text-sm flex items-center gap-2">
              <Palette className="w-4 h-4 text-fuchsia-400" />
              <span>Mention Capsule Design</span>
            </h4>
            <p className="text-[11px] text-violet-300/70">
              Customize shape, color, and animation for Official (@pulse) & User (@username) mention capsules live.
            </p>
          </div>
          <button
            type="button"
            disabled={savingCapsule}
            onClick={handleSaveCapsule}
            className="px-4 py-2 rounded-xl bg-accent bg-accent-hover text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {savingCapsule ? 'Saving...' : 'Save & Broadcast'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {[
            { key: 'official', label: 'Official (@pulse)', sample: '@pulse' },
            { key: 'user', label: 'User (@username)', sample: '@alex' }
          ].map((sec) => {
            const c = capsuleForm?.[sec.key] || { bgColor: '#7c3aed', textColor: '#ffffff', borderColor: '#c084fc', shape: 'pill', animation: 'none' };
            const update = (patch) =>
              setCapsuleForm((prev) => ({ ...prev, [sec.key]: { ...c, ...patch } }));
            return (
              <div key={sec.key} className="p-3.5 rounded-xl bg-black/30 border border-violet-900/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{sec.label}</span>
                  <span
                    className={getMentionCapsuleClasses(c.shape, c.animation)}
                    style={{ backgroundColor: c.bgColor, color: c.textColor, borderColor: c.borderColor }}
                  >
                    {sec.sample}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1 text-[10px] text-violet-300 font-semibold">
                    <span>BG Color</span>
                    <input type="color" value={c.bgColor} onChange={(e) => update({ bgColor: e.target.value })} className="w-full h-8 rounded border border-violet-800 bg-transparent cursor-pointer" />
                  </label>
                  <label className="space-y-1 text-[10px] text-violet-300 font-semibold">
                    <span>Text Color</span>
                    <input type="color" value={c.textColor} onChange={(e) => update({ textColor: e.target.value })} className="w-full h-8 rounded border border-violet-800 bg-transparent cursor-pointer" />
                  </label>
                  <label className="space-y-1 text-[10px] text-violet-300 font-semibold">
                    <span>Border</span>
                    <input type="color" value={c.borderColor} onChange={(e) => update({ borderColor: e.target.value })} className="w-full h-8 rounded border border-violet-800 bg-transparent cursor-pointer" />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-violet-300 font-semibold mr-1">Shape:</span>
                  {['pill', 'rounded', 'square', 'tag'].map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => update({ shape: sh })}
                      className={`px-2 py-1 rounded-lg capitalize text-[10px] font-bold cursor-pointer border ${
                        c.shape === sh ? 'bg-accent text-white border-accent' : 'bg-white/5 text-violet-300 border-white/10'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-violet-300 font-semibold mr-1">Animation:</span>
                  {['none', 'pulse', 'glow', 'bounce'].map((an) => (
                    <button
                      key={an}
                      type="button"
                      onClick={() => update({ animation: an })}
                      className={`px-2 py-1 rounded-lg capitalize text-[10px] font-bold cursor-pointer border ${
                        c.animation === an ? 'bg-accent text-white border-accent' : 'bg-white/5 text-violet-300 border-white/10'
                      }`}
                    >
                      {an}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-[#1C1530] border border-violet-900/40 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-white text-sm flex items-center gap-2">
            <AtSign className="w-4 h-4 text-fuchsia-400" />
            <span>Official & Admin Mentions</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 text-[10px] font-mono font-bold">
                {unreadCount} unread
              </span>
            )}
          </h4>
          <p className="text-[11px] text-violet-300/70 mt-0.5">
            Shows only the single mention snippet & sender (privacy-safe — full chat history is never exposed here). Total: {total}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadMentions(1, false)}
          className="p-2 rounded-xl bg-black/40 border border-violet-900/40 text-violet-300 hover:text-white cursor-pointer"
          title="Refresh mentions"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading && mentions.length === 0 ? (
        <div className="py-10 flex items-center justify-center text-xs text-violet-300 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading mentions...</span>
        </div>
      ) : mentions.length === 0 ? (
        <div className="py-10 rounded-2xl bg-[#1C1530]/60 border border-violet-900/30 text-center text-xs text-violet-300/70">
          No official mentions yet. Whenever anyone types @pulse or mentions an admin in a chat or story, only that mention snippet appears here.
        </div>
      ) : (
        <div className="space-y-2.5">
          {mentions.map((m) => {
            const isStory = m.contextType === 'story' || m.contextType === 'official_story';
            return (
              <div
                key={m._id}
                className={`p-3.5 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                  m.isRead
                    ? 'bg-[#150F26] border-violet-900/25 opacity-80'
                    : 'bg-[#1C1530] border-fuchsia-500/40 shadow-md'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">
                      {m.sender?.nickname || m.sender?.username || 'User'}
                    </span>
                    <span className="text-[10px] text-violet-400 font-mono">
                      @{m.sender?.username || 'user'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-white/10 text-violet-200 flex items-center gap-1">
                      {isStory ? <CircleDashed className="w-2.5 h-2.5" /> : <MessageSquare className="w-2.5 h-2.5" />}
                      <span>{isStory ? 'Story' : 'Chat'}</span>
                    </span>
                    {!m.isRead && (
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-fuchsia-500/25 text-fuchsia-200">
                        NEW
                      </span>
                    )}
                    <span className="text-[10px] text-violet-300/55">
                      {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-violet-100/90 break-words">
                    “{m.preview || 'Mentioned you'}”
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!m.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(m._id)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Read</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(m._id)}
                    className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white cursor-pointer"
                    title="Delete mention"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => loadMentions(page + 1, true)}
                className="px-4 py-2 rounded-xl bg-[#1C1530] border border-violet-900/40 text-violet-200 hover:text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Loading...' : 'Load More Mentions'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
