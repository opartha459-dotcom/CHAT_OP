import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  User,
  CircleDashed,
  Trash2,
  Image as ImageIcon,
  FileWarning,
  AtSign,
  Loader2,
  MessageSquare,
  Pencil,
  ShieldAlert,
  Building2,
  Smartphone,
  Film,
  Eye,
  Clock,
  CheckCircle2,
  XCircle,
  CheckSquare,
  RotateCcw,
  Calendar,
  Users,
  Grid3x3
} from 'lucide-react';
import { SmartImage } from '../common/SmartImage';
import { Avatar } from '../common/Avatar';

const TABS = [
  { id: 'overview', label: 'Overview', icon: User },
  { id: 'stories', label: 'Stories', icon: CircleDashed },
  { id: 'deleted', label: 'Deleted', icon: Trash2 },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'businesses', label: 'Business', icon: Building2 },
  { id: 'apps', label: 'Apps', icon: Grid3x3 },
  { id: 'media', label: 'Media', icon: ImageIcon },
  { id: 'requests', label: 'Requests', icon: FileWarning },
  { id: 'mentions', label: 'Mentions', icon: AtSign }
];

const formatBytes = (bytes = 0) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const formatDate = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
};

export const AdminUserDetailsDrawer = ({
  isOpen,
  targetUser,
  token,
  onClose,
  onChat,
  onEdit,
  onBanToggle
}) => {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedBizIds, setSelectedBizIds] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState('');

  // Gesture state: drag down (mobile) or swipe right to close, swipe left/right to switch tabs
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [tabShiftX, setTabShiftX] = useState(0);
  const dragRef = useRef(null);
  const swipeTabRef = useRef(null);

  const stepTab = useCallback((delta) => {
    setActiveTab((prev) => {
      const idx = TABS.findIndex((t) => t.id === prev);
      if (idx === -1) return prev;
      const next = Math.max(0, Math.min(TABS.length - 1, idx + delta));
      if (next === idx) return prev;
      setTabShiftX(delta > 0 ? 24 : -24);
      requestAnimationFrame(() => setTabShiftX(0));
      return TABS[next].id;
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
      else if (e.key === 'ArrowRight') stepTab(1);
      else if (e.key === 'ArrowLeft') stepTab(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, stepTab]);

  const loadDetails = useCallback(() => {
    if (!targetUser?._id) return;
    setLoading(true);
    setError('');
    fetch(`/api/admin/users/${targetUser._id}/details`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setDetails(data);
        else setError(data.message || 'Failed to load user details.');
      })
      .catch(() => {
        setError('Network error while loading user details.');
      })
      .finally(() => setLoading(false));
  }, [targetUser?._id, token]);

  useEffect(() => {
    if (!isOpen || !targetUser?._id) return;
    setActiveTab('overview');
    setEditMode(false);
    setSelectedIds([]);
    setSelectedBizIds([]);
    setFromDate('');
    setToDate('');
    setBulkFeedback('');
    setDragY(0);
    loadDetails();
  }, [isOpen, targetUser?._id, loadDetails]);

  useEffect(() => {
    setSelectedIds([]);
    setSelectedBizIds([]);
    setBulkFeedback('');
  }, [activeTab]);

  const isEditableTab =
    activeTab === 'stories' ||
    activeTab === 'deleted' ||
    activeTab === 'groups' ||
    activeTab === 'businesses' ||
    activeTab === 'apps' ||
    activeTab === 'media';

  const toggleItem = (id, isBiz = false) => {
    if (isBiz) {
      setSelectedBizIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    } else {
      setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    }
  };

  const applyDateSelection = (list) => {
    if (!fromDate && !toDate) return;
    const start = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : -Infinity;
    const end = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : Infinity;
    const nextUserIds = [];
    const nextBizIds = [];
    list.forEach((it) => {
      const ts = new Date(it.deletedAt || it.createdAt).getTime();
      if (!Number.isNaN(ts) && ts >= start && ts <= end) {
        if (it.isBusiness) nextBizIds.push(it._id);
        else nextUserIds.push(it._id);
      }
    });
    setSelectedIds(nextUserIds);
    setSelectedBizIds(nextBizIds);
    setBulkFeedback(`Selected ${nextUserIds.length + nextBizIds.length} item(s) in date range.`);
  };

  const runBulkAction = async (action, useDateRange = false) => {
    if (!targetUser?._id) return;
    const target =
      activeTab === 'media'
        ? 'media'
        : activeTab === 'groups'
        ? 'groups'
        : activeTab === 'businesses'
        ? 'businesses'
        : activeTab === 'apps'
        ? 'apps'
        : 'stories';
    const totalSel = selectedIds.length + selectedBizIds.length;
    if (!useDateRange && totalSel === 0) return;
    if (action === 'purge') {
      const ok = window.confirm(
        `Permanently purge ${useDateRange ? 'items in this date range' : `${totalSel} selected item(s)`} from the database? This cannot be undone.`
      );
      if (!ok) return;
    }
    setBulkBusy(true);
    setBulkFeedback('');
    try {
      const res = await fetch(`/api/admin/users/${targetUser._id}/bulk-items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({
          target,
          action,
          ids: useDateRange ? [] : selectedIds,
          businessIds: useDateRange ? [] : selectedBizIds,
          fromDate: useDateRange ? fromDate : undefined,
          toDate: useDateRange ? toDate : undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setBulkFeedback(data.message || 'Done.');
        setSelectedIds([]);
        setSelectedBizIds([]);
        loadDetails();
      } else {
        setBulkFeedback(data.message || 'Bulk action failed.');
      }
    } catch {
      setBulkFeedback('Network error running bulk action.');
    } finally {
      setBulkBusy(false);
    }
  };

  if (!isOpen || !targetUser) return null;

  const u = details?.user || targetUser;
  const sum = details?.summary || {};
  const storiesActive = [
    ...(details?.stories?.active || []),
    ...(details?.stories?.businessActive || []).map((s) => ({ ...s, isBusiness: true }))
  ];
  const storiesDeleted = [
    ...(details?.stories?.deleted || []),
    ...(details?.stories?.businessDeleted || []).map((s) => ({ ...s, isBusiness: true }))
  ];
  const allRequests = [
    ...(details?.requests?.recovery || []).map((r) => ({ ...r, source: 'Recovery' })),
    ...(details?.requests?.entityData || []).map((r) => ({ ...r, source: r.entityType || 'Data' }))
  ];
  const reportsAgainst = details?.reports?.against || [];
  const reportsFiled = details?.reports?.filed || [];

  return createPortal(
    <div
      style={{
        backgroundColor: `rgba(2, 6, 23, ${Math.max(0.25, 0.8 - dragY / 380)})`
      }}
      className="fixed inset-0 z-[200] backdrop-blur-md flex items-end sm:items-stretch sm:justify-end overscroll-none animate-fadeIn"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="w-full sm:max-w-2xl h-[92dvh] sm:h-full rounded-t-3xl sm:rounded-none sm:rounded-l-3xl bg-[#0D0A1A] border-t sm:border-t-0 sm:border-l border-violet-800/40 shadow-2xl flex flex-col overflow-hidden text-white will-change-transform"
      >
        {/* Mobile Swipe-Down Handle */}
        <div
          onPointerDown={(e) => {
            dragRef.current = { startY: e.clientY, dy: 0 };
            setDragging(true);
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dy = e.clientY - dragRef.current.startY;
            dragRef.current.dy = dy;
            setDragY(dy > 0 ? dy : 0);
          }}
          onPointerUp={() => {
            const dy = dragRef.current?.dy || 0;
            dragRef.current = null;
            setDragging(false);
            if (dy >= 95) {
              setDragY(0);
              onClose?.();
            } else {
              setDragY(0);
            }
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            setDragging(false);
            setDragY(0);
          }}
          className="sm:hidden pt-2.5 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none shrink-0"
        >
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-violet-900/40 flex items-center justify-between gap-3 shrink-0 bg-[#130E26]/80">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar user={u} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white truncate">
                  {u.nickname || u.username}
                </h2>
                {u.isBanned && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    Banned
                  </span>
                )}
                {u.isOfficial && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-md bg-violet-500/20 text-violet-300 border border-violet-500/30">
                    Official
                  </span>
                )}
              </div>
              <p className="text-xs text-violet-300/70 truncate">
                @{u.username} • {u.email || 'No email'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isEditableTab && (
              <button
                type="button"
                onClick={() => {
                  setEditMode((v) => !v);
                  setSelectedIds([]);
                  setSelectedBizIds([]);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer flex items-center gap-1 transition ${
                  editMode
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                }`}
                title="Toggle bulk Edit Mode (select & move to Trash DB)"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>{editMode ? 'Done' : 'Edit'}</span>
              </button>
            )}
            {onChat && (
              <button
                type="button"
                onClick={() => onChat(u._id)}
                className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 cursor-pointer"
                title="Direct Chat"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(u)}
                className="p-2 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border border-violet-500/25 cursor-pointer"
                title="Edit User"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            {onBanToggle && (
              <button
                type="button"
                onClick={() => onBanToggle(u)}
                className={`p-2 rounded-xl border cursor-pointer ${
                  u.isBanned
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/25'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/25'
                }`}
                title={u.isBanned ? 'Unban User' : 'Ban User'}
              >
                <ShieldAlert className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-violet-900/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-[#110C22]">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const badge =
              t.id === 'stories'
                ? sum.activeStoriesCount
                : t.id === 'deleted'
                ? sum.deletedStoriesCount
                : t.id === 'groups'
                ? sum.groupsCount
                : t.id === 'businesses'
                ? sum.businessesCount
                : t.id === 'apps'
                ? sum.appsCount
                : t.id === 'media'
                ? sum.totalUploads
                : t.id === 'requests'
                ? (sum.requestsCount || 0) + (sum.reportsAgainstCount || 0)
                : t.id === 'mentions'
                ? (sum.mentionsReceivedCount || 0) + (sum.mentionsSentCount || 0)
                : null;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer border transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-violet-400/40 shadow-md'
                    : 'bg-white/[0.04] text-violet-200/75 border-white/10 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {typeof badge === 'number' && badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-black/30 text-[10px] font-mono">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bulk Edit & Date Range Control Bar (Admin Trash DB architecture) */}
        {editMode && isEditableTab && (() => {
          const currentList =
            activeTab === 'stories'
              ? storiesActive
              : activeTab === 'deleted'
              ? storiesDeleted
              : activeTab === 'groups'
              ? (details?.groups || [])
              : activeTab === 'businesses'
              ? (details?.businesses || [])
              : activeTab === 'apps'
              ? (details?.apps || [])
              : (details?.media?.logs || []);
          const selectedCount = selectedIds.length + selectedBizIds.length;
          return (
            <div className="px-4 sm:px-6 py-2.5 border-b border-amber-500/30 bg-[#1A132F] space-y-2 shrink-0 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextU = [];
                    const nextB = [];
                    currentList.forEach((it) => {
                      if (it.isBusiness) nextB.push(it._id);
                      else nextU.push(it._id);
                    });
                    setSelectedIds(nextU);
                    setSelectedBizIds(nextB);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                >
                  Select All ({currentList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setSelectedBizIds([]);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-violet-200 cursor-pointer"
                >
                  Clear
                </button>
                <div className="flex items-center gap-1 ml-auto flex-wrap">
                  <Calendar className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="px-2 py-0.5 rounded-lg bg-slate-950/80 border border-violet-700/50 text-white text-[10px]"
                    title="From date"
                  />
                  <span className="text-violet-300/60">→</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="px-2 py-0.5 rounded-lg bg-slate-950/80 border border-violet-700/50 text-white text-[10px]"
                    title="To date"
                  />
                  <button
                    type="button"
                    disabled={!fromDate && !toDate}
                    onClick={() => applyDateSelection(currentList)}
                    className="px-2 py-1 rounded-lg bg-violet-600/80 hover:bg-violet-500 disabled:opacity-40 text-white font-semibold cursor-pointer"
                  >
                    Match Date
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-violet-200/80 font-medium">
                  {selectedCount} selected{bulkFeedback ? ` • ${bulkFeedback}` : ''}
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeTab !== 'deleted' && (
                    <button
                      type="button"
                      disabled={bulkBusy || (selectedCount === 0 && !fromDate && !toDate)}
                      onClick={() => runBulkAction('trash', selectedCount === 0)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{selectedCount === 0 && (fromDate || toDate) ? 'Trash Date Range' : 'Move to Trash DB'}</span>
                    </button>
                  )}
                  {(activeTab === 'deleted' || activeTab === 'groups' || activeTab === 'businesses' || activeTab === 'apps') && (
                    <>
                      <button
                        type="button"
                        disabled={bulkBusy || (selectedCount === 0 && !fromDate && !toDate)}
                        onClick={() => runBulkAction('restore', selectedCount === 0)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy || (selectedCount === 0 && !fromDate && !toDate)}
                        onClick={() => runBulkAction('purge', selectedCount === 0)}
                        className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-40 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Purge DB</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Swipeable Content Area */}
        <div
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            swipeTabRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY
            };
          }}
          onTouchEnd={(e) => {
            const s = swipeTabRef.current;
            swipeTabRef.current = null;
            if (!s) return;
            const t = e.changedTouches?.[0];
            if (!t) return;
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.35) {
              stepTab(dx < 0 ? 1 : -1);
            }
          }}
          style={{
            transform: tabShiftX ? `translate3d(${tabShiftX}px, 0, 0)` : undefined,
            transition: tabShiftX ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 overscroll-contain"
        >
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-violet-300/70 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-violet-400" />
              <span>Loading complete user data...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { label: 'Active Stories', value: sum.activeStoriesCount ?? 0, color: 'text-emerald-300' },
                      { label: 'Deleted Stories', value: sum.deletedStoriesCount ?? 0, color: 'text-rose-300' },
                      { label: 'Uploaded Media', value: sum.totalUploads ?? 0, color: 'text-sky-300' },
                      { label: 'Storage Used', value: formatBytes(sum.totalUploadBytes), color: 'text-violet-300' },
                      { label: 'Requests', value: sum.requestsCount ?? 0, color: 'text-amber-300' },
                      { label: 'Reports Against', value: sum.reportsAgainstCount ?? 0, color: 'text-rose-300' }
                    ].map((stat) => (
                      <div key={stat.label} className="p-3.5 rounded-2xl bg-[#16102A] border border-violet-900/40">
                        <div className={`text-lg font-extrabold font-mono ${stat.color}`}>{stat.value}</div>
                        <div className="text-[11px] text-violet-300/65 mt-0.5">{stat.label}</div>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 rounded-2xl bg-[#16102A] border border-violet-900/40 space-y-2 text-xs">
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono text-violet-300">
                      Account Info
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-violet-200/85">
                      <div><span className="text-violet-400/70">Role:</span> {u.role || 'user'}</div>
                      <div><span className="text-violet-400/70">Verified:</span> {u.isEmailVerified ? 'Yes' : 'No'}</div>
                      <div><span className="text-violet-400/70">Joined:</span> {formatDate(u.createdAt)}</div>
                      <div><span className="text-violet-400/70">Last Seen:</span> {formatDate(u.lastSeen || u.updatedAt)}</div>
                      <div><span className="text-violet-400/70">Deletion Status:</span> {u.deletionStatus || 'active'}</div>
                      <div><span className="text-violet-400/70">Active Sessions:</span> {sum.activeSessionsCount ?? 0}</div>
                    </div>
                  </div>

                  {Array.isArray(details?.businesses) && details.businesses.length > 0 && (
                    <div className="p-4 rounded-2xl bg-[#16102A] border border-violet-900/40 space-y-2">
                      <h4 className="font-bold text-xs uppercase tracking-wider font-mono text-violet-300 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5" /> Owned Businesses ({details.businesses.length})
                      </h4>
                      <div className="space-y-1.5">
                        {details.businesses.map((b) => (
                          <div key={b._id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-white/[0.04]">
                            <span className="font-semibold text-white truncate">{b.name}</span>
                            <span className="text-[10px] text-violet-300/65">{b.category || 'Business'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(details?.sessions) && details.sessions.length > 0 && (
                    <div className="p-4 rounded-2xl bg-[#16102A] border border-violet-900/40 space-y-2">
                      <h4 className="font-bold text-xs uppercase tracking-wider font-mono text-violet-300 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5" /> Recent Sessions ({details.sessions.length})
                      </h4>
                      <div className="space-y-1.5">
                        {details.sessions.slice(0, 6).map((s) => (
                          <div key={s._id} className="text-[11px] p-2 rounded-xl bg-white/[0.04] flex items-center justify-between gap-2">
                            <span className="truncate text-violet-100">{s.device || s.userAgent || 'Browser session'}</span>
                            <span className="text-violet-300/60 shrink-0 font-mono">{formatDate(s.lastActive || s.createdAt)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ACTIVE & DELETED STORIES */}
              {(activeTab === 'stories' || activeTab === 'deleted') && (() => {
                const list = activeTab === 'stories' ? storiesActive : storiesDeleted;
                if (list.length === 0) {
                  return (
                    <div className="py-16 text-center text-xs text-violet-300/60">
                      No {activeTab === 'deleted' ? 'deleted' : 'active'} stories found for this user.
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {list.map((st) => {
                      const isSelected = st.isBusiness
                        ? selectedBizIds.includes(st._id)
                        : selectedIds.includes(st._id);
                      return (
                      <div
                        key={st._id}
                        onClick={() => {
                          if (editMode) toggleItem(st._id, Boolean(st.isBusiness));
                        }}
                        className={`rounded-2xl overflow-hidden bg-[#16102A] border flex flex-col transition ${
                          editMode ? 'cursor-pointer active:scale-[0.98]' : ''
                        } ${isSelected ? 'border-amber-400 ring-2 ring-amber-400/60' : 'border-violet-900/40'}`}
                      >
                        <div className="aspect-[9/12] relative bg-slate-900 flex items-center justify-center overflow-hidden">
                          {editMode && (
                            <span className={`absolute top-2 right-2 z-10 w-5 h-5 rounded-md border flex items-center justify-center text-[10px] font-bold ${
                              isSelected ? 'bg-amber-400 border-amber-300 text-slate-950' : 'bg-black/60 border-white/40 text-transparent'
                            }`}>
                              ✓
                            </span>
                          )}
                          {st.mediaUrl ? (
                            st.mediaType === 'video' ? (
                              <video src={st.mediaUrl} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                            ) : (
                              <SmartImage
                                src={st.mediaUrl}
                                alt="Story"
                                wrapperClassName="w-full h-full"
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center p-3 text-center text-[11px] font-semibold text-white"
                              style={{ background: st.backgroundColor || '#312e81' }}
                            >
                              {(st.text || 'Text Story').slice(0, 70)}
                            </div>
                          )}
                          <span className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase ${
                            activeTab === 'deleted'
                              ? 'bg-rose-600/90 text-white'
                              : st.isBusiness
                              ? 'bg-amber-500/90 text-slate-950'
                              : 'bg-emerald-500/90 text-slate-950'
                          }`}>
                            {activeTab === 'deleted' ? 'Deleted' : st.isBusiness ? 'Business' : st.isGroupStory ? 'Group' : 'Active'}
                          </span>
                        </div>
                        <div className="p-2.5 text-[10px] text-violet-200/80 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1"><Eye className="w-3 h-3" /> {st.views?.length || 0}</span>
                            <span className="truncate">{formatDate(st.deletedAt || st.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* GROUPS CREATED / ADMINISTERED */}
              {activeTab === 'groups' && (() => {
                const groups = details?.groups || [];
                if (groups.length === 0) {
                  return (
                    <div className="py-16 text-center text-xs text-violet-300/60">
                      No groups created or managed by this user.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {groups.map((g) => {
                      const isSel = selectedIds.includes(g._id);
                      return (
                        <div
                          key={g._id}
                          onClick={() => { if (editMode) toggleItem(g._id, false); }}
                          className={`p-3 rounded-2xl bg-[#16102A] border flex items-center justify-between gap-3 text-xs transition ${
                            editMode ? 'cursor-pointer' : ''
                          } ${isSel ? 'border-amber-400 ring-1 ring-amber-400/60' : 'border-violet-900/40'}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {editMode && (
                              <span className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center text-[9px] font-bold ${
                                isSel ? 'bg-amber-400 border-amber-300 text-slate-950' : 'border-white/30 text-transparent'
                              }`}>✓</span>
                            )}
                            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0 overflow-hidden">
                              {g.avatar ? (
                                <SmartImage src={g.avatar} alt={g.name} wrapperClassName="w-full h-full" className="w-full h-full object-cover" />
                              ) : (
                                <Users className="w-4 h-4 text-indigo-300" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{g.name}</span>
                                {g.isOwner && <span className="px-1.5 py-0.2 rounded text-[9px] bg-violet-500/25 text-violet-200">Owner</span>}
                                {!g.isOwner && g.isAdmin && <span className="px-1.5 py-0.2 rounded text-[9px] bg-sky-500/25 text-sky-200">Admin</span>}
                                {g.isDeleted && <span className="px-1.5 py-0.2 rounded text-[9px] bg-rose-500/30 text-rose-200">Trash DB</span>}
                              </div>
                              <div className="text-[10px] text-violet-300/65">
                                {g.membersCount} members • {formatDate(g.deletedAt || g.createdAt)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* BUSINESSES OWNED */}
              {activeTab === 'businesses' && (() => {
                const businesses = details?.businesses || [];
                if (businesses.length === 0) {
                  return (
                    <div className="py-16 text-center text-xs text-violet-300/60">
                      No businesses created by this user.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {businesses.map((b) => {
                      const isSel = selectedIds.includes(b._id);
                      const isTrashed = b.status === 'deleted';
                      return (
                        <div
                          key={b._id}
                          onClick={() => { if (editMode) toggleItem(b._id, false); }}
                          className={`p-3 rounded-2xl bg-[#16102A] border flex items-center justify-between gap-3 text-xs transition ${
                            editMode ? 'cursor-pointer' : ''
                          } ${isSel ? 'border-amber-400 ring-1 ring-amber-400/60' : 'border-violet-900/40'}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {editMode && (
                              <span className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center text-[9px] font-bold ${
                                isSel ? 'bg-amber-400 border-amber-300 text-slate-950' : 'border-white/30 text-transparent'
                              }`}>✓</span>
                            )}
                            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 overflow-hidden">
                              {b.logo ? (
                                <SmartImage src={b.logo} alt={b.name} wrapperClassName="w-full h-full" className="w-full h-full object-cover" />
                              ) : (
                                <Building2 className="w-4 h-4 text-amber-300" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{b.name}</span>
                                <span className={`px-1.5 py-0.2 rounded text-[9px] uppercase font-bold ${
                                  isTrashed ? 'bg-rose-500/30 text-rose-200' : 'bg-emerald-500/20 text-emerald-200'
                                }`}>{isTrashed ? 'Trash DB' : (b.status || 'active')}</span>
                              </div>
                              <div className="text-[10px] text-violet-300/65">
                                {b.category || 'Business'} • {formatDate(b.deletedAt || b.createdAt)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* SUBMITTED APPS */}
              {activeTab === 'apps' && (() => {
                const apps = details?.apps || [];
                if (apps.length === 0) {
                  return (
                    <div className="py-16 text-center text-xs text-violet-300/60">
                      No apps submitted by this user.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {apps.map((app) => {
                      const isSel = selectedIds.includes(app._id);
                      return (
                        <div
                          key={app._id}
                          onClick={() => { if (editMode) toggleItem(app._id, false); }}
                          className={`p-3 rounded-2xl bg-[#16102A] border flex items-center justify-between gap-3 text-xs transition ${
                            editMode ? 'cursor-pointer' : ''
                          } ${isSel ? 'border-amber-400 ring-1 ring-amber-400/60' : 'border-violet-900/40'}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {editMode && (
                              <span className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center text-[9px] font-bold ${
                                isSel ? 'bg-amber-400 border-amber-300 text-slate-950' : 'border-white/30 text-transparent'
                              }`}>✓</span>
                            )}
                            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0 overflow-hidden">
                              {app.iconUrl ? (
                                <SmartImage src={app.iconUrl} alt={app.name} wrapperClassName="w-full h-full" className="w-full h-full object-cover" />
                              ) : (
                                <Grid3x3 className="w-4 h-4 text-sky-300" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{app.name}</span>
                                <span className={`px-1.5 py-0.2 rounded text-[9px] uppercase font-bold ${
                                  app.isDeleted ? 'bg-rose-500/30 text-rose-200' : app.approvalStatus === 'approved' ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200'
                                }`}>{app.isDeleted ? 'Trash DB' : (app.approvalStatus || 'pending')}</span>
                              </div>
                              <div className="text-[10px] text-violet-300/65 truncate">
                                {app.category || 'App'} • {formatDate(app.deletedAt || app.createdAt)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* MEDIA UPLOADS */}
              {activeTab === 'media' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="p-3 rounded-2xl bg-[#16102A] border border-violet-900/40">
                      <div className="text-base font-bold text-sky-300 font-mono">{sum.photoUploads ?? 0}</div>
                      <div className="text-[10px] text-violet-300/65">Photos</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#16102A] border border-violet-900/40">
                      <div className="text-base font-bold text-fuchsia-300 font-mono">{sum.videoUploads ?? 0}</div>
                      <div className="text-[10px] text-violet-300/65">Videos</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#16102A] border border-violet-900/40">
                      <div className="text-base font-bold text-emerald-300 font-mono">{formatBytes(sum.totalUploadBytes)}</div>
                      <div className="text-[10px] text-violet-300/65">Total Size</div>
                    </div>
                  </div>

                  {details?.media?.avatars?.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase font-mono text-violet-300">Uploaded Avatars</h4>
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                        {details.media.avatars.map((url, idx) => (
                          <div key={idx} className="aspect-square rounded-xl overflow-hidden border border-violet-900/40 bg-slate-900">
                            <SmartImage src={url} alt={`Avatar ${idx + 1}`} wrapperClassName="w-full h-full" className="w-full h-full object-cover" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase font-mono text-violet-300">Upload History Log</h4>
                    {(details?.media?.logs || []).length === 0 ? (
                      <div className="p-6 text-center text-xs text-violet-300/60 bg-[#16102A] rounded-2xl border border-violet-900/40">
                        No upload logs recorded yet.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {details.media.logs.map((log) => {
                          const isSelected = selectedIds.includes(log._id);
                          return (
                          <div
                            key={log._id}
                            onClick={() => {
                              if (editMode) toggleItem(log._id, false);
                            }}
                            className={`p-2.5 rounded-xl bg-[#16102A] border flex items-center justify-between gap-2 text-xs transition ${
                              editMode ? 'cursor-pointer' : ''
                            } ${isSelected ? 'border-amber-400 ring-1 ring-amber-400/60' : 'border-violet-900/40'}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {editMode && (
                                <span className={`w-4 h-4 rounded border shrink-0 flex items-center justify-center text-[9px] font-bold ${
                                  isSelected ? 'bg-amber-400 border-amber-300 text-slate-950' : 'border-white/30 text-transparent'
                                }`}>
                                  ✓
                                </span>
                              )}
                              {log.mediaType === 'video' ? (
                                <Film className="w-4 h-4 text-fuchsia-400 shrink-0" />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-white capitalize truncate">
                                  {log.mediaType} • {log.scope || 'user'}
                                </div>
                                <div className="text-[10px] text-violet-300/60">
                                  {formatBytes(log.fileSize)}{log.durationSeconds ? ` • ${Math.round(log.durationSeconds)}s` : ''}
                                </div>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-violet-300/65 shrink-0">{formatDate(log.createdAt)}</span>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* REQUESTS & REPORTS */}
              {activeTab === 'requests' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase font-mono text-violet-300">
                      Account &amp; Data Requests ({allRequests.length})
                    </h4>
                    {allRequests.length === 0 ? (
                      <div className="p-5 text-center text-xs text-violet-300/60 bg-[#16102A] rounded-2xl border border-violet-900/40">
                        No requests submitted by this user.
                      </div>
                    ) : (
                      allRequests.map((r) => (
                        <div key={r._id} className="p-3 rounded-2xl bg-[#16102A] border border-violet-900/40 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">{r.source} • {r.requestType || r.type || 'Request'}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              r.status === 'approved' || r.status === 'resolved'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : r.status === 'rejected'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}>
                              {r.status || 'pending'}
                            </span>
                          </div>
                          {r.reason && <p className="text-violet-200/75 text-[11px]">{r.reason}</p>}
                          <div className="text-[10px] text-violet-300/55 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {formatDate(r.createdAt)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase font-mono text-rose-300">
                      Reports Against User ({reportsAgainst.length})
                    </h4>
                    {reportsAgainst.length === 0 ? (
                      <div className="p-4 text-center text-xs text-violet-300/60 bg-[#16102A] rounded-2xl border border-violet-900/40">
                        No reports against this user.
                      </div>
                    ) : (
                      reportsAgainst.map((rep) => (
                        <div key={rep._id} className="p-3 rounded-2xl bg-rose-950/20 border border-rose-900/40 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-rose-200">{rep.reason}</span>
                            <span className="text-[10px] font-mono text-rose-300/80 uppercase">{rep.status}</span>
                          </div>
                          {rep.description && <p className="text-rose-100/75 text-[11px]">{rep.description}</p>}
                          <div className="text-[10px] text-rose-300/60">
                            By @{rep.reporter?.username || 'unknown'} • {formatDate(rep.createdAt)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {reportsFiled.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase font-mono text-violet-300">
                        Reports Filed ({reportsFiled.length})
                      </h4>
                      {reportsFiled.map((rep) => (
                        <div key={rep._id} className="p-3 rounded-2xl bg-[#16102A] border border-violet-900/40 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">{rep.reason}</span>
                            <span className="text-[10px] font-mono text-violet-300/70 uppercase">{rep.status}</span>
                          </div>
                          <div className="text-[10px] text-violet-300/60">
                            Against @{rep.reportedUser?.username || 'unknown'} • {formatDate(rep.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* MENTIONS */}
              {activeTab === 'mentions' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase font-mono text-violet-300">
                      Mentions Received ({details?.mentions?.received?.length || 0})
                    </h4>
                    {(details?.mentions?.received || []).length === 0 ? (
                      <div className="p-5 text-center text-xs text-violet-300/60 bg-[#16102A] rounded-2xl border border-violet-900/40">
                        No mentions received yet.
                      </div>
                    ) : (
                      details.mentions.received.map((m) => (
                        <div key={m._id} className="p-3 rounded-2xl bg-[#16102A] border border-violet-900/40 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-white">@{m.sender?.username || 'user'} in {m.contextType}</span>
                            <span className="text-[10px] font-mono text-violet-300/60">{formatDate(m.createdAt)}</span>
                          </div>
                          {m.snippet && <p className="text-[11px] text-violet-200/80">{m.snippet}</p>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Gesture Hint */}
        <div className="px-4 py-2 border-t border-violet-900/30 bg-[#110C22] text-[10px] text-violet-300/55 flex items-center justify-between shrink-0">
          <span>Swipe left/right to switch tabs • Drag down to close</span>
          <span className="hidden sm:inline font-mono">← → / Esc</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
