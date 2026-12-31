import React, { useState, useEffect, useCallback } from 'react';
import { History, RotateCcw, Trash2, Eye, Loader2, CircleDashed, Film, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { getPlainTextFromHtml } from '../../utils/storyRichText';

export const StoryHistorySection = ({
  mode = 'user', // 'user' | 'business' | 'official'
  businessId = null,
  onReuse,
  title = 'Story History'
}) => {
  const { token } = useAuth();
  const { socket } = useSocket();
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    if (mode === 'business' && !businessId) return;
    setLoading(true);
    try {
      const endpoint =
        mode === 'official'
          ? '/api/admin/stories'
          : mode === 'business'
            ? `/api/business/${businessId}/stories/history`
            : '/api/status/history';
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) {
        setStories(data.statuses || data.stories || []);
      }
    } catch {}
    finally {
      setLoading(false);
    }
  }, [mode, businessId, token]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Real-time sync when stories are deleted or published
  useEffect(() => {
    if (!socket) return;
    const onDeleted = (payload) => {
      const delId = String(payload?.statusId || payload?.storyId || '');
      if (!delId) {
        loadHistory();
        return;
      }
      if (payload?.softDeleted) {
        // User/business soft-delete: keep visible in Story History labeled Deleted
        setStories((prev) =>
          prev.map((s) => (String(s._id) === delId ? { ...s, isDeleted: true } : s))
        );
      } else {
        // Admin permanent purge: remove from Story History immediately
        setStories((prev) => prev.filter((s) => String(s._id) !== delId));
      }
    };
    const onCreated = () => loadHistory();
    socket.on('status:deleted', onDeleted);
    socket.on('business:story_deleted', onDeleted);
    if (mode === 'business') socket.on('business:story_created', onCreated);
    else if (mode === 'official') socket.on('status:admin_story_created', onCreated);
    else socket.on('status:new', onCreated);
    return () => {
      socket.off('status:deleted', onDeleted);
      socket.off('business:story_deleted', onDeleted);
      socket.off('business:story_created', onCreated);
      socket.off('status:admin_story_created', onCreated);
      socket.off('status:new', onCreated);
    };
  }, [socket, mode, loadHistory]);

  const handleDelete = async (storyId) => {
    if (!window.confirm('Remove this story from the active feed? It will remain in your Story History until Admin permanently deletes it.')) return;
    const endpoint =
      mode === 'official'
        ? `/api/admin/stories/${storyId}`
        : mode === 'business'
          ? `/api/business/${businessId}/stories/${storyId}`
          : `/api/status/${storyId}`;
    try {
      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) {
        if (data.softDeleted) {
          setStories((prev) =>
            prev.map((s) => (String(s._id) === String(storyId) ? { ...s, isDeleted: true } : s))
          );
        } else {
          setStories((prev) => prev.filter((s) => String(s._id) !== String(storyId)));
        }
      }
    } catch {}
  };

  return (
    <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800/80">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
          <History className="w-4 h-4 text-accent" />
          <span>{title} ({stories.length})</span>
        </h4>
      </div>

      {loading ? (
        <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading story history...</span>
        </div>
      ) : stories.length === 0 ? (
        <div className="py-6 px-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
          <CircleDashed className="w-5 h-5 opacity-60" />
          <span>No previous stories yet. Stories you publish will appear here so you can reuse them anytime.</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
          {stories.map((st) => {
            const isActive = !st.expiresAt || new Date(st.expiresAt) > new Date();
            const views = Array.isArray(st.viewers)
              ? st.viewers.length
              : Array.isArray(st.views)
                ? st.views.length
                : 0;
            const previewText = getPlainTextFromHtml(st.richText || st.text || '').trim();
            const isVideo = st.mediaType === 'video' || (st.mediaUrl && /\.(mp4|webm|mov)(\?|$)/i.test(st.mediaUrl));

            return (
              <div
                key={st._id}
                className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 flex flex-col"
              >
                <div
                  className="relative h-28 p-2.5 flex items-center justify-center overflow-hidden"
                  style={{ background: st.style?.background || st.backgroundColor || '#1e1b4b' }}
                >
                  {st.backgroundImageUrl && !st.mediaUrl && (
                    <img src={st.backgroundImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" />
                  )}
                  {st.mediaUrl && !isVideo && (
                    <img src={st.mediaUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  {st.mediaUrl && isVideo && (
                    <video src={st.mediaUrl} muted playsInline className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  <div className="absolute inset-0 bg-black/30" />

                  <span
                    className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                      st.isDeleted
                        ? 'bg-rose-500/85 text-white'
                        : isActive
                          ? 'bg-emerald-500/85 text-white'
                          : 'bg-black/65 text-slate-300'
                    }`}
                  >
                    {st.isDeleted ? 'Deleted' : isActive ? 'Active' : 'Expired'}
                  </span>

                  {st.mediaUrl && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                      {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    </span>
                  )}

                  {previewText && (
                    <p className="relative z-10 text-[10px] font-semibold text-white text-center line-clamp-2 drop-shadow">
                      {previewText}
                    </p>
                  )}
                </div>

                <div className="p-2 bg-slate-900 space-y-1.5">
                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                    <span>
                      {new Date(st.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    <span className="flex items-center gap-0.5"><Eye className="w-2.5 h-2.5" />{views}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {onReuse && (
                      <button
                        type="button"
                        onClick={() => onReuse(st)}
                        className="flex-1 py-1 px-2 rounded-lg bg-accent bg-accent-hover text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer truncate"
                        title={`Reuse story from ${new Date(st.createdAt).toLocaleString()}`}
                      >
                        <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">
                          Reuse · {new Date(st.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                        </span>
                      </button>
                    )}
                    {!st.isDeleted && (
                      <button
                        type="button"
                        onClick={() => handleDelete(st._id)}
                        className="p-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                        title="Remove from live feed (kept in history)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
