import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Trash2,
  RefreshCw,
  Search,
  Eye,
  Users,
  Building2,
  ShieldCheck,
  Layers,
  CheckSquare,
  Square,
  Loader2,
  Film,
  Image as ImageIcon,
  RotateCcw
} from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { getPlainTextFromHtml } from '../../utils/storyRichText';

const FOLDERS = [
  { id: 'all', label: 'All Stories', icon: Layers },
  { id: 'user', label: 'User Stories', icon: Users },
  { id: 'business', label: 'Business Stories', icon: Building2 },
  { id: 'official', label: 'Official Stories', icon: ShieldCheck },
  { id: 'deleted', label: 'Deleted / Trash', icon: Trash2 }
];

export const AdminAllStoriesTab = ({ authHeaders, showMsg }) => {
  const { socket } = useSocket();
  const [folder, setFolder] = useState('all');
  const [stories, setStories] = useState([]);
  const [counts, setCounts] = useState({ all: 0, user: 0, business: 0, official: 0, deleted: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set()); // `${scope}:${id}`
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async (targetFolder = folder) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/all-stories?type=${targetFolder}`, {
        headers: authHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setStories(data.stories || []);
        if (data.counts) setCounts(data.counts);
      }
    } catch {
      showMsg?.('Failed to load stories.');
    } finally {
      setLoading(false);
    }
  }, [folder, authHeaders, showMsg]);

  useEffect(() => {
    loadAll(folder);
    setSelected(new Set());
  }, [folder, loadAll]);

  // Real-time sync — deletes & new stories reflect directly without reload
  useEffect(() => {
    if (!socket) return;
    const handleDeleted = (payload) => {
      const delId = String(payload?.statusId || payload?.storyId || '');
      if (!delId) {
        loadAll(folder);
        return;
      }
      setStories((prev) => prev.filter((s) => String(s._id) !== delId));
      setSelected((prev) => {
        const next = new Set(prev);
        for (const k of next) {
          if (k.endsWith(`:${delId}`)) next.delete(k);
        }
        return next;
      });
      loadAll(folder);
    };
    const handleNew = () => loadAll(folder);

    socket.on('status:deleted', handleDeleted);
    socket.on('business:story_deleted', handleDeleted);
    socket.on('status:new', handleNew);
    socket.on('status:admin_story_created', handleNew);
    socket.on('business:story_created', handleNew);

    return () => {
      socket.off('status:deleted', handleDeleted);
      socket.off('business:story_deleted', handleDeleted);
      socket.off('status:new', handleNew);
      socket.off('status:admin_story_created', handleNew);
      socket.off('business:story_created', handleNew);
    };
  }, [socket, folder, loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stories;
    return stories.filter((s) => {
      const txt = getPlainTextFromHtml(s.text || '').toLowerCase();
      return (
        txt.includes(q) ||
        (s.ownerName || '').toLowerCase().includes(q) ||
        (s.ownerSub || '').toLowerCase().includes(q)
      );
    });
  }, [stories, search]);

  const toggleSelect = (s) => {
    const key = `${s.scope}:${s._id}`;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === filtered.length && filtered.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((s) => `${s.scope}:${s._id}`)));
    }
  };

  const handleRestoreOne = async (s) => {
    try {
      const res = await fetch(`/api/admin/all-stories/${s.scope}/${s._id}/restore`, {
        method: 'POST',
        headers: authHeaders()
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.('Story restored live.');
        loadAll(folder);
      } else {
        showMsg?.(data.message || 'Restore failed.');
      }
    } catch {
      showMsg?.('Network error restoring story.');
    }
  };

  const handleDeleteOne = async (s) => {
    if (!window.confirm(`PERMANENTLY delete this ${s.scope} story from "${s.ownerName}" from the database? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/admin/all-stories/${s.scope}/${s._id}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setStories((prev) => prev.filter((item) => String(item._id) !== String(s._id)));
        showMsg?.('Story deleted live across all active screens.');
      } else {
        showMsg?.(data.message || 'Delete failed.');
      }
    } catch {
      showMsg?.('Network error deleting story.');
    }
  };

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    if (!window.confirm(`Delete ${selected.size} selected story(ies)? They will vanish immediately for all users.`)) return;
    setDeleting(true);
    try {
      const items = Array.from(selected).map((key) => {
        const [scope, id] = key.split(':');
        return { scope, id };
      });
      const res = await fetch('/api/admin/all-stories/bulk-delete', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      const data = await res.json();
      if (data.success) {
        setSelected(new Set());
        showMsg?.(data.message || 'Selected stories deleted live.');
        loadAll(folder);
      } else {
        showMsg?.(data.message || 'Bulk delete failed.');
      }
    } catch {
      showMsg?.('Network error during bulk delete.');
    } finally {
      setDeleting(false);
    }
  };

  const scopeBadge = (scope) => {
    if (scope === 'official') return 'bg-violet-500/20 text-violet-300 border-violet-500/30';
    if (scope === 'business') return 'bg-orange-500/20 text-orange-300 border-orange-500/30';
    return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
  };

  return (
    <div className="space-y-4">
      {/* Sub-folder tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {FOLDERS.map((f) => {
            const Icon = f.icon;
            const active = folder === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFolder(f.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer border ${
                  active
                    ? 'bg-accent text-white border-accent shadow-lg'
                    : 'bg-[#1C1530] border-violet-900/30 text-violet-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{f.label}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/30 text-[10px] font-mono">
                  {counts[f.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-violet-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search owner or text..."
              className="pl-8 pr-3 py-2 rounded-xl bg-[#1C1530] border border-violet-900/40 text-xs text-white placeholder-violet-400/50 outline-none focus:border-accent"
            />
          </div>
          <button
            type="button"
            onClick={() => loadAll(folder)}
            className="p-2 rounded-xl bg-[#1C1530] border border-violet-900/40 text-violet-300 hover:text-white cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Bulk action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#1C1530] border border-violet-900/40 text-xs">
        <button
          type="button"
          onClick={toggleSelectAll}
          className="flex items-center gap-2 text-violet-200 hover:text-white font-semibold cursor-pointer"
        >
          {selected.size === filtered.length && filtered.length > 0 ? (
            <CheckSquare className="w-4 h-4 text-accent" />
          ) : (
            <Square className="w-4 h-4 text-violet-400" />
          )}
          <span>{selected.size > 0 ? `${selected.size} selected` : `Select All (${filtered.length})`}</span>
        </button>

        {selected.size > 0 && (
          <button
            type="button"
            disabled={deleting}
            onClick={handleBulkDelete}
            className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            <span>Delete Selected Live</span>
          </button>
        )}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="py-12 flex items-center justify-center text-violet-300 text-xs gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading stories...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 rounded-2xl bg-[#1C1530]/60 border border-violet-900/30 text-center text-xs text-violet-300/70">
          No stories found in this folder.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((s) => {
            const key = `${s.scope}:${s._id}`;
            const isSel = selected.has(key);
            const plain = getPlainTextFromHtml(s.text || '').trim();
            const isVideo = s.mediaType === 'video' || (s.mediaUrl && /\.(mp4|webm|mov)(\?|$)/i.test(s.mediaUrl));

            return (
              <div
                key={key}
                className={`rounded-2xl overflow-hidden border transition bg-[#1C1530] ${
                  isSel ? 'border-accent ring-1 ring-accent' : 'border-violet-900/30'
                }`}
              >
                <div
                  className="relative h-32 p-2.5 flex items-center justify-center overflow-hidden"
                  style={{ background: s.style?.background || '#1e1b4b' }}
                >
                  {s.backgroundImageUrl && !s.mediaUrl && (
                    <img src={s.backgroundImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-75" />
                  )}
                  {s.mediaUrl && !isVideo && (
                    <img src={s.mediaUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  {s.mediaUrl && isVideo && (
                    <video src={s.mediaUrl} muted playsInline className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  <div className="absolute inset-0 bg-black/30" />

                  <button
                    type="button"
                    onClick={() => toggleSelect(s)}
                    className="absolute top-2 left-2 z-10 w-6 h-6 rounded-lg bg-black/60 text-white flex items-center justify-center cursor-pointer"
                  >
                    {isSel ? <CheckSquare className="w-3.5 h-3.5 text-accent" /> : <Square className="w-3.5 h-3.5" />}
                  </button>

                  <span className={`absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full text-[9px] font-bold border uppercase ${scopeBadge(s.scope)}`}>
                    {s.scope}
                  </span>

                  {s.mediaUrl && (
                    <span className="absolute bottom-2 right-2 z-10 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                      {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    </span>
                  )}

                  {plain && (
                    <p className="relative z-10 text-[11px] font-semibold text-white text-center line-clamp-2 drop-shadow">
                      {plain}
                    </p>
                  )}
                </div>

                <div className="p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{s.ownerName}</div>
                      <div className="text-[10px] text-violet-300/60 truncate">{s.ownerSub}</div>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                        s.isDeleted
                          ? 'bg-rose-500/25 text-rose-300'
                          : s.isActive
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-700/60 text-slate-300'
                      }`}
                    >
                      {s.isDeleted ? 'Deleted' : s.isActive ? 'Active' : 'Expired'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-violet-300/70 pt-1 border-t border-violet-900/30">
                    <span>{new Date(s.createdAt).toLocaleString()}</span>
                    <span className="flex items-center gap-1"><Eye className="w-3 h-3" />{s.viewsCount}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {s.isDeleted && (
                      <button
                        type="button"
                        onClick={() => handleRestoreOne(s)}
                        className="flex-1 py-1.5 px-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-600 text-emerald-300 hover:text-white font-bold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer truncate"
                        title={`Reuse story from ${new Date(s.createdAt).toLocaleString()}`}
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          Reuse · {new Date(s.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteOne(s)}
                      className="flex-1 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                      title="Permanently delete from database"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{s.isDeleted ? 'Purge DB' : 'Delete DB'}</span>
                    </button>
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
