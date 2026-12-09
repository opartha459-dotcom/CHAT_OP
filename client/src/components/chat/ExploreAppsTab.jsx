import React, { useState, useEffect, useCallback } from 'react';
import {
  Grid3x3, ExternalLink, Star, Loader2, Search, Tag, ArrowLeft,
  Heart, MessageCircle, Send, Trash2, Play, Monitor, Info, Sparkles,
  Smile, Check, Plus, Bug, UserCheck, X, ShoppingBasket, PanelLeftOpen,
  PanelLeftClose, Pin, ArrowUp, ArrowDown, Edit3
} from 'lucide-react';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useSocket } from '../../context/SocketContext';
import { AppFormModal } from '../admin/ExploreAppsAdminTab';
import {
  getBasket,
  addToBasket,
  removeFromBasket,
  togglePinInBasket,
  setBasketItemTag,
  moveBasketItem
} from '../../utils/appBasket';

const REACTION_EMOJIS = ['❤️', '🔥', '👍', '🎉', '😍'];

const getPublisherName = (app) => {
  if (app?.createdBy?.nickname) return `${app.createdBy.nickname} (@${app.createdBy.username})`;
  if (app?.createdBy?.username) return `@${app.createdBy.username}`;
  return 'Official PulseChat';
};

const SafeBanner = ({ src, alt, children }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="h-20 bg-gradient-to-br from-violet-900/40 via-indigo-900/30 to-[#120e24] relative flex items-center justify-end px-3">
        {children}
      </div>
    );
  }
  return (
    <div className="h-32 overflow-hidden relative bg-[#120e24]">
      <img
        src={src}
        alt={alt}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
      {children}
    </div>
  );
};

const SafeIcon = ({ src, name, sizeClass = 'w-11 h-11 rounded-xl text-lg' }) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} bg-gradient-to-br from-violet-600/40 to-indigo-600/40 border border-violet-500/30 flex items-center justify-center shrink-0 text-violet-200 font-bold`}
      >
        {name?.[0]?.toUpperCase() || 'A'}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className={`${sizeClass} object-cover shrink-0 border border-violet-900/40 bg-[#120e24]`}
    />
  );
};

const AppCard = ({ app, onOpen, inBasket, onToggleBasket }) => {
  const likesCount = app.likes?.length || 0;
  const commentsCount = app.comments?.length || 0;
  const publisher = getPublisherName(app);

  return (
    <div
      onClick={() => onOpen(app, 'media')}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpen(app, 'media'); }}
      className="bg-[#161229] border border-violet-900/40 rounded-2xl overflow-hidden hover:border-violet-500/60 hover:shadow-lg hover:shadow-violet-950/50 transition-all group cursor-pointer flex flex-col"
    >
      <SafeBanner src={app.bannerUrl} alt={app.name}>
        {app.videoUrl && (
          <span className="absolute top-2.5 right-2.5 flex items-center gap-1 text-[10px] font-semibold bg-black/70 backdrop-blur-md text-white px-2 py-0.5 rounded-full border border-white/15">
            <Play size={10} className="fill-white" /> Video
          </span>
        )}
      </SafeBanner>

      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-start gap-3">
            <SafeIcon src={app.iconUrl} name={app.name} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-white text-sm truncate">{app.name}</span>
                {app.isFeatured && (
                  <span className="shrink-0 flex items-center gap-0.5 text-[10px] font-semibold bg-amber-950/60 text-amber-300 px-2 py-0.5 rounded-full border border-amber-700/40">
                    <Star size={9} className="fill-amber-300" /> Featured
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-violet-400 truncate mt-0.5">
                {app.category && <span>{app.category}</span>}
                <span>·</span>
                <span className="text-slate-400 truncate">by {publisher}</span>
              </div>
            </div>
          </div>

          {app.description && (
            <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{app.description}</p>
          )}
        </div>

        <div className="pt-2 border-t border-violet-900/25 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <Heart size={12} className="text-rose-400" /> {likesCount}
            </span>
            <span className="flex items-center gap-1">
              <MessageCircle size={12} className="text-violet-400" /> {commentsCount}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleBasket(app._id);
              }}
              className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                inBasket
                  ? 'bg-emerald-950/60 border-emerald-600/50 text-emerald-300'
                  : 'bg-[#1E1833] border-violet-900/40 text-violet-200 hover:border-violet-500'
              }`}
              title={inBasket ? 'Remove from Basket' : 'Add to Basket'}
            >
              <ShoppingBasket size={12} />
              <span>{inBasket ? 'Saved' : '+ Basket'}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen(app, 'app');
              }}
              className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            >
              Open App
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const BugReportModal = ({ app, token, onClose, onSubmitted }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError('Please provide both a title and description.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/bug-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title, description })
      });
      const data = await res.json();
      if (data.success) {
        onSubmitted(data.bugReports);
        onClose();
      } else {
        setError(data.message || 'Failed to submit bug report.');
      }
    } catch {
      setError('Network error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#13102a] border border-violet-900/50 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bug size={16} className="text-amber-400" />
            <span className="font-bold text-white text-sm">Report Bug to Developer</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
            <X size={16} />
          </button>
        </div>

        <div className="text-xs text-slate-400">
          App: <strong className="text-white">{app.name}</strong> · Sent to{' '}
          <span className="text-violet-300">{getPublisherName(app)}</span>
        </div>

        {error && (
          <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-800/40 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs text-violet-300 mb-1">Issue Title *</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Login button not responding"
            maxLength={120}
            className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="block text-xs text-violet-300 mb-1">Details / Steps to Reproduce *</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Describe what happened and how to reproduce it..."
            className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 resize-none"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 rounded-xl border border-violet-900/40 text-slate-400 text-xs hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Send Bug Report
          </button>
        </div>
      </form>
    </div>
  );
};

const AppDetailWorkspace = ({ app, onClose, onAppUpdated, inBasket, onToggleBasket, initialViewMode = 'media' }) => {
  const { token, user } = useAuth();
  const { isLiveAppOpen, setIsLiveAppOpen } = useChat();
  const [viewMode, setViewMode] = useState(() => {
    try {
      const saved = sessionStorage.getItem('pulse_explore_view_mode');
      return saved === 'app' || saved === 'media' ? saved : initialViewMode;
    } catch {
      return initialViewMode;
    }
  }); // 'app' | 'media'
  const [showComments, setShowComments] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem('pulse_explore_view_mode', viewMode);
    } catch {}
  }, [viewMode]);

  const prevAppIdRef = React.useRef(app._id);
  useEffect(() => {
    if (prevAppIdRef.current !== app._id) {
      prevAppIdRef.current = app._id;
      setViewMode(initialViewMode);
    }
  }, [app._id, initialViewMode]);

  useEffect(() => {
    setIsLiveAppOpen(viewMode === 'app');
    return () => setIsLiveAppOpen(false);
  }, [viewMode, setIsLiveAppOpen]);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [bugToast, setBugToast] = useState('');
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [togglingLike, setTogglingLike] = useState(false);
  const [reacting, setReacting] = useState(false);

  const myId = user?._id?.toString();
  const likes = app.likes || [];
  const isLiked = myId ? likes.some((id) => id?.toString() === myId) : false;
  const reactions = app.reactions || [];
  const myReaction = myId ? reactions.find((r) => r.userId?.toString() === myId)?.emoji : null;
  const comments = app.comments || [];
  const publisher = getPublisherName(app);

  const reactionCounts = REACTION_EMOJIS.reduce((acc, em) => {
    const count = reactions.filter((r) => r.emoji === em).length;
    if (count > 0) acc[em] = count;
    return acc;
  }, {});

  const handleToggleLove = async () => {
    if (!token || togglingLike) return;
    setTogglingLike(true);
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        onAppUpdated({ ...app, likes: data.likes });
      }
    } catch {}
    setTogglingLike(false);
  };

  const handleReact = async (emoji) => {
    if (!token || reacting) return;
    setReacting(true);
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ emoji })
      });
      const data = await res.json();
      if (data.success) {
        onAppUpdated({ ...app, reactions: data.reactions });
      }
    } catch {}
    setReacting(false);
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!token || !commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: commentText.trim() })
      });
      const data = await res.json();
      if (data.success) {
        onAppUpdated({ ...app, comments: data.comments });
        setCommentText('');
      }
    } catch {}
    setSubmittingComment(false);
  };

  const handleDeleteComment = async (commentId) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        onAppUpdated({ ...app, comments: data.comments });
      }
    } catch {}
  };

  return (
    <div className="flex flex-col h-full bg-[#0B0F19]">
      {bugModalOpen && (
        <BugReportModal
          app={app}
          token={token}
          onClose={() => setBugModalOpen(false)}
          onSubmitted={(bugReports) => {
            onAppUpdated({ ...app, bugReports });
            setBugToast('Bug report sent to the developer!');
            setTimeout(() => setBugToast(''), 3500);
          }}
        />
      )}

      {/* Top App Bar */}
      <div className="px-4 py-3 border-b border-violet-900/30 bg-[#110D22] flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {viewMode === 'app' && (
            <button
              type="button"
              onClick={() => setIsLiveAppOpen((v) => !v)}
              className="hidden md:flex items-center justify-center p-1.5 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-200 border border-violet-900/40 transition cursor-pointer shrink-0"
              title={isLiveAppOpen ? 'Show Left Sidebar' : 'Hide Left Sidebar'}
            >
              {isLiveAppOpen ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-200 text-xs font-semibold border border-violet-900/40 transition cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>All Apps</span>
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <SafeIcon src={app.iconUrl} name={app.name} sizeClass="w-9 h-9 rounded-lg text-sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-white text-sm truncate">{app.name}</span>
                {app.category && (
                  <span className="text-[10px] font-semibold bg-violet-900/40 text-violet-300 px-2 py-0.5 rounded-full border border-violet-700/30">
                    {app.category}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-[11px] text-emerald-300/90 truncate">
                <UserCheck size={11} className="shrink-0" />
                <span className="truncate">Published by {publisher}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-[#1A1530] border border-violet-900/40 rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('app')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === 'app' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor size={12} /> Live App
            </button>
            <button
              type="button"
              onClick={() => setViewMode('media')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === 'media' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Info size={12} /> Media & Info
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleBasket(app._id)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 ${
              inBasket
                ? 'bg-emerald-950/60 border-emerald-600/50 text-emerald-300'
                : 'bg-[#1E1833] hover:bg-violet-900/40 text-violet-200 border-violet-900/40'
            }`}
            title={inBasket ? 'Remove from Basket' : 'Add to Basket'}
          >
            <ShoppingBasket size={13} />
            <span className="hidden sm:inline">{inBasket ? 'In Basket' : '+ Basket'}</span>
          </button>

          {token && (
            <button
              type="button"
              onClick={() => setBugModalOpen(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-950/50 hover:bg-amber-900/50 text-amber-300 text-xs font-semibold border border-amber-700/40 transition cursor-pointer shrink-0"
              title="Report a bug to the developer"
            >
              <Bug size={13} />
              <span className="hidden sm:inline">Report Bug</span>
            </button>
          )}

          <a
            href={app.applicationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1E1833] hover:bg-violet-900/40 text-violet-300 text-xs font-semibold border border-violet-900/40 transition shrink-0"
            title="Open in new browser tab"
          >
            <ExternalLink size={13} />
            <span className="hidden sm:inline">New Tab</span>
          </a>
        </div>
      </div>

      {bugToast && (
        <div className="mx-4 mt-2 flex items-center gap-2 bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 text-xs px-3 py-2 rounded-xl">
          <Check size={13} /> {bugToast}
        </div>
      )}

      {/* Main Content Stage */}
      <div className="flex-1 flex min-h-0 overflow-hidden flex-col lg:flex-row">
        <div className="flex-1 min-w-0 min-h-0 relative bg-[#080B14] overflow-y-auto">
          {viewMode === 'app' ? (
            <iframe
              src={app.applicationUrl}
              title={app.name}
              className="w-full h-full border-0 bg-white"
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals"
            />
          ) : (
            <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5">
              {/* Facebook-style Cover + Profile Header */}
              <div className="bg-[#161229] border border-violet-900/40 rounded-3xl overflow-hidden shadow-2xl">
                <div className="relative">
                  {app.bannerUrl ? (
                    <div className="h-44 sm:h-56 overflow-hidden bg-[#120e24]">
                      <img
                        src={app.bannerUrl}
                        alt={app.name}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="h-32 sm:h-40 bg-gradient-to-r from-violet-700/40 via-fuchsia-700/30 to-indigo-700/40" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#161229] via-[#161229]/20 to-transparent" />
                </div>

                <div className="px-5 pb-5 -mt-10 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="flex items-end gap-3.5 min-w-0">
                    <div className="p-[3px] rounded-full bg-gradient-to-tr from-violet-500 via-fuchsia-500 to-amber-400 shadow-xl shrink-0">
                      <div className="p-[3px] rounded-full bg-[#161229]">
                        <SafeIcon src={app.iconUrl} name={app.name} sizeClass="w-16 h-16 sm:w-20 sm:h-20 rounded-full text-2xl" />
                      </div>
                    </div>
                    <div className="min-w-0 pb-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg sm:text-xl font-extrabold text-white truncate">{app.name}</h3>
                        {app.isFeatured && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-950/70 text-amber-300 px-2 py-0.5 rounded-full border border-amber-700/40">
                            <Star size={9} className="fill-amber-300" /> Featured
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-emerald-300 font-medium inline-flex items-center gap-1">
                          <UserCheck size={12} /> {publisher}
                        </span>
                        {app.category && (
                          <>
                            <span>·</span>
                            <span className="text-violet-300">{app.category}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleBasket(app._id)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                        inBasket
                          ? 'bg-emerald-950/60 border-emerald-600/50 text-emerald-300'
                          : 'bg-[#1E1833] border-violet-900/40 text-violet-200 hover:border-violet-500'
                      }`}
                    >
                      <ShoppingBasket size={14} />
                      <span>{inBasket ? 'Saved' : 'Save'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('app')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs font-bold shadow-lg shadow-violet-600/25 cursor-pointer transition"
                    >
                      <Monitor size={14} />
                      <span>Open App</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Instagram-style Post Card (Media + Action Bar + Caption + Inline Comments) */}
              <div className="bg-[#161229] border border-violet-900/40 rounded-3xl overflow-hidden shadow-xl">
                {/* Post Header */}
                <div className="px-4 py-3 flex items-center justify-between border-b border-violet-900/25">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-[2px] rounded-full bg-gradient-to-tr from-violet-500 via-fuchsia-500 to-amber-400 shrink-0">
                      <div className="p-[1.5px] rounded-full bg-[#161229]">
                        <SafeIcon src={app.iconUrl} name={app.name} sizeClass="w-8 h-8 rounded-full text-xs" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{publisher}</div>
                      <div className="text-[10px] text-slate-400 truncate">{app.category || 'Application Showcase'}</div>
                    </div>
                  </div>
                  <a
                    href={app.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-violet-300 hover:text-white flex items-center gap-1"
                  >
                    <span>Visit</span>
                    <ExternalLink size={11} />
                  </a>
                </div>

                {/* Post Media (Video or Banner) */}
                {app.videoUrl ? (
                  <div className="bg-black flex items-center justify-center">
                    <video
                      src={app.videoUrl}
                      controls
                      className="w-full max-h-[420px] object-contain"
                    />
                  </div>
                ) : app.bannerUrl ? (
                  <div className="bg-[#0B0F19] flex items-center justify-center">
                    <img
                      src={app.bannerUrl}
                      alt={app.name}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-full max-h-[380px] object-cover"
                    />
                  </div>
                ) : null}

                {/* Instagram Action Strip */}
                <div className="px-4 py-3 flex items-center justify-between border-b border-violet-900/20">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={handleToggleLove}
                      disabled={!token || togglingLike}
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-rose-400 cursor-pointer"
                    >
                      <Heart size={20} className={isLiked ? 'fill-rose-500 text-rose-500' : ''} />
                      <span>{likes.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowComments((v) => !v)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-violet-400 cursor-pointer"
                    >
                      <MessageCircle size={20} />
                      <span>{comments.length}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      {REACTION_EMOJIS.map((em) => {
                        const active = myReaction === em;
                        const count = reactionCounts[em] || 0;
                        return (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleReact(em)}
                            disabled={!token || reacting}
                            className={`px-1.5 py-0.5 rounded-full text-xs cursor-pointer transition ${
                              active ? 'bg-violet-600/40 ring-1 ring-violet-400' : 'hover:bg-violet-900/30'
                            }`}
                          >
                            {em}{count > 0 ? ` ${count}` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBasket(app._id)}
                    className={`cursor-pointer transition ${
                      inBasket ? 'text-emerald-400' : 'text-slate-300 hover:text-white'
                    }`}
                    title={inBasket ? 'Saved in Basket' : 'Save to Basket'}
                  >
                    <ShoppingBasket size={20} />
                  </button>
                </div>

                {/* Caption, About & Features */}
                <div className="p-4 space-y-3">
                  <div className="text-sm text-slate-200 leading-relaxed">
                    <span className="font-bold text-white mr-2">{app.name}</span>
                    <span>{app.description || app.about || 'Explore this application inside PulseChat.'}</span>
                  </div>

                  {app.about && app.description && (
                    <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line bg-[#120e24] border border-violet-900/30 rounded-2xl p-3.5">
                      {app.about}
                    </p>
                  )}

                  {app.features?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {app.features.map((feat, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-200 bg-[#1E1833] border border-violet-900/40 px-2.5 py-1 rounded-full"
                        >
                          <Check size={11} className="text-emerald-400" />
                          {feat}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Inline Comments Preview */}
                  <div className="pt-3 border-t border-violet-900/25 space-y-2.5">
                    {comments.slice(-3).map((c) => (
                      <div key={c._id} className="text-xs text-slate-300 flex items-start justify-between gap-2">
                        <div>
                          <span className="font-bold text-white mr-1.5">{c.displayName || c.username || 'User'}</span>
                          <span>{c.text}</span>
                        </div>
                      </div>
                    ))}
                    <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-1">
                      <input
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder={token ? 'Add a comment...' : 'Login to comment'}
                        disabled={!token || submittingComment}
                        maxLength={500}
                        className="flex-1 bg-[#120e24] border border-violet-900/40 rounded-full px-3.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                      />
                      <button
                        type="submit"
                        disabled={!token || !commentText.trim() || submittingComment}
                        className="text-xs font-bold text-violet-400 hover:text-violet-300 disabled:opacity-40 cursor-pointer px-2"
                      >
                        Post
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Comments Drawer */}
        {showComments && (
          <div className="w-full lg:w-80 xl:w-96 h-72 lg:h-full border-t lg:border-t-0 lg:border-l border-violet-900/30 bg-[#110D22] flex flex-col shrink-0">
            <div className="px-4 py-3 border-b border-violet-900/30 flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <MessageCircle size={14} className="text-violet-400" />
                Comments ({comments.length})
              </span>
              <button
                type="button"
                onClick={() => setShowComments(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Hide
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {comments.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-8">
                  No comments yet. Be the first to share your thoughts!
                </div>
              ) : (
                comments.map((c) => {
                  const canDelete =
                    myId && (c.userId?.toString() === myId || user?.role === 'admin');
                  return (
                    <div key={c._id} className="bg-[#1A1530] border border-violet-900/30 rounded-xl p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-violet-300 truncate">
                          {c.displayName || c.username || 'User'}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-slate-500">
                            {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ''}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(c._id)}
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                              title="Delete comment"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-200 break-words">{c.text}</p>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleAddComment} className="p-3 border-t border-violet-900/30 flex gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={token ? 'Write a comment...' : 'Login to comment'}
                disabled={!token || submittingComment}
                maxLength={500}
                className="flex-1 bg-[#1A1530] border border-violet-900/40 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={!token || !commentText.trim() || submittingComment}
                className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs disabled:opacity-40 cursor-pointer"
              >
                {submittingComment ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Love / React / Comment Bar */}
      <div className="px-4 py-2.5 border-t border-violet-900/30 bg-[#110D22] flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleToggleLove}
            disabled={!token || togglingLike}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              isLiked
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-300'
                : 'bg-[#1A1530] border-violet-900/40 text-slate-300 hover:border-rose-500/40'
            }`}
          >
            <Heart size={14} className={isLiked ? 'fill-rose-400 text-rose-400' : 'text-rose-400'} />
            <span>Love</span>
            <span className="text-[11px] opacity-80">({likes.length})</span>
          </button>

          <div className="flex items-center gap-1 bg-[#1A1530] border border-violet-900/40 rounded-xl px-2 py-1">
            <Smile size={13} className="text-violet-400 mr-1 hidden sm:block" />
            {REACTION_EMOJIS.map((em) => {
              const active = myReaction === em;
              const count = reactionCounts[em] || 0;
              return (
                <button
                  key={em}
                  type="button"
                  onClick={() => handleReact(em)}
                  disabled={!token || reacting}
                  className={`flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs transition cursor-pointer ${
                    active ? 'bg-violet-600/40 ring-1 ring-violet-400' : 'hover:bg-violet-900/30'
                  }`}
                >
                  <span>{em}</span>
                  {count > 0 && <span className="text-[10px] text-slate-300">{count}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowComments((v) => !v)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            showComments
              ? 'bg-violet-600 border-violet-500 text-white'
              : 'bg-[#1A1530] border-violet-900/40 text-slate-300 hover:border-violet-500/40'
          }`}
        >
          <MessageCircle size={14} />
          <span>Comments ({comments.length})</span>
        </button>
      </div>
    </div>
  );
};

export const ExploreAppsTab = ({ onBack }) => {
  const { isFeatureEnabled } = useFeatureFlags();
  const { user, token } = useAuth();
  const { socket } = useSocket();
  const { selectedExploreApp, setSelectedExploreApp } = useChat();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [openAppMode, setOpenAppMode] = useState('media');
  const [mobileBasketOpen, setMobileBasketOpen] = useState(false);
  const [mobileBasketEdit, setMobileBasketEdit] = useState(false);
  const [editingTagId, setEditingTagId] = useState(null);
  const [tagDraft, setTagDraft] = useState('');

  const handleOpenApp = (app, mode = 'media') => {
    setOpenAppMode(mode);
    setSelectedExploreApp(app);
  };
  const [basketEntries, setBasketEntries] = useState(() => getBasket(user?._id));
  const [basketIds, setBasketIds] = useState(() =>
    new Set(getBasket(user?._id).map((i) => i.appId))
  );

  useEffect(() => {
    const sync = () => {
      const list = getBasket(user?._id);
      setBasketEntries(list);
      setBasketIds(new Set(list.map((i) => i.appId)));
    };
    sync();
    window.addEventListener('pulse:app-basket-updated', sync);
    return () => window.removeEventListener('pulse:app-basket-updated', sync);
  }, [user?._id]);

  const handleToggleBasket = (appId) => {
    if (basketIds.has(appId)) {
      removeFromBasket(user?._id, appId);
    } else {
      addToBasket(user?._id, appId);
    }
  };

  const exploreOn = isFeatureEnabled('exploreAppsEnabled');
  const devModeOn = isFeatureEnabled('developerModeEnabled');
  const isVerifiedDev =
    devModeOn &&
    (user?.role === 'admin' ||
      (user?.developerAccess?.status === 'approved' && user?.developerAccess?.enabled === true));

  const fetchApps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/explore-apps');
      const data = await res.json();
      if (data.success) setApps(data.apps || []);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (exploreOn) fetchApps();
    else setLoading(false);
  }, [exploreOn, fetchApps]);

  useEffect(() => {
    if (!socket || !exploreOn) return;
    const onAppsUpdated = () => fetchApps();
    socket.on('explore_apps:updated', onAppsUpdated);
    return () => socket.off('explore_apps:updated', onAppsUpdated);
  }, [socket, exploreOn, fetchApps]);

  const handleAppUpdated = (updated) => {
    setSelectedExploreApp(updated);
    setApps((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
  };

  if (!exploreOn) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 space-y-4">
        <div className="w-16 h-16 bg-slate-800/80 rounded-2xl flex items-center justify-center border border-slate-700">
          <Grid3x3 size={30} className="text-slate-500" />
        </div>
        <div>
          <div className="text-white font-bold text-lg">Explore Apps is Disabled</div>
          <div className="text-slate-400 text-sm mt-1">This feature has been disabled by the administrator.</div>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="md:hidden px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
          >
            Back to Apps
          </button>
        )}
      </div>
    );
  }

  if (selectedExploreApp) {
    return (
      <AppDetailWorkspace
        app={selectedExploreApp}
        initialViewMode={openAppMode}
        inBasket={basketIds.has(selectedExploreApp._id)}
        onToggleBasket={handleToggleBasket}
        onClose={() => {
          setSelectedExploreApp(null);
          if (onBack) onBack();
        }}
        onAppUpdated={handleAppUpdated}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin text-violet-400" size={32} />
      </div>
    );
  }

  const categories = ['All', ...Array.from(new Set(apps.map((a) => a.category).filter(Boolean)))];
  const featured = apps.filter((a) => a.isFeatured);
  const filtered = apps.filter((a) => {
    const matchSearch =
      !search ||
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.description?.toLowerCase().includes(search.toLowerCase());
    const matchCat = category === 'All' || a.category === category;
    return matchSearch && matchCat;
  });

  return (
    <div className="flex flex-col h-full bg-[#0B0F19]">
      {addModalOpen && (
        <AppFormModal
          app={null}
          onClose={() => setAddModalOpen(false)}
          onSaved={(newApp) => {
            setApps((prev) => [newApp, ...prev]);
          }}
          token={token}
          showMsg={() => {}}
          apiBase={user?.role === 'admin' ? '/api/admin/apps' : '/api/explore-apps/developer/my-apps'}
          uploadEndpoint={user?.role === 'admin' ? '/api/admin/upload' : '/api/explore-apps/developer/upload'}
          allowAdminControls={user?.role === 'admin'}
        />
      )}

      {/* Header */}
      <div className="px-5 py-4 border-b border-violet-900/30 bg-[#110D22]/80 backdrop-blur-md space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="md:hidden p-2 rounded-xl bg-[#1E1833] text-violet-200 border border-violet-900/40 cursor-pointer"
                title="Back"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
              <Grid3x3 size={18} />
            </div>
            <div>
              <h2 className="font-bold text-white text-base">Explore Apps</h2>
              <p className="text-xs text-slate-400">Select an app from the left or browse below</p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-60">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search apps..."
                className="w-full pl-9 pr-3 py-2 bg-[#161229] border border-violet-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileBasketOpen(true)}
              className="md:hidden flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1E1833] border border-violet-900/40 text-violet-200 text-xs font-semibold shrink-0 cursor-pointer"
              title="Open My App Basket"
            >
              <ShoppingBasket size={14} className="text-violet-400" />
              <span>Basket ({basketEntries.length})</span>
            </button>
            {isVerifiedDev && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shrink-0 cursor-pointer transition"
              >
                <Plus size={14} />
                <span>Add App</span>
              </button>
            )}
          </div>
        </div>

        {categories.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                  category === cat
                    ? 'border-violet-500 bg-violet-600/25 text-violet-200'
                    : 'border-violet-900/40 bg-[#161229] text-slate-400 hover:border-violet-700 hover:text-white'
                }`}
              >
                {cat !== 'All' && <Tag size={10} />} {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mobile App Basket Drawer */}
      {mobileBasketOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileBasketOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div className="relative w-4/5 max-w-xs bg-[#110D22] h-full border-r border-violet-900/40 z-10 flex flex-col">
            <div className="p-4 border-b border-violet-900/30 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShoppingBasket size={16} className="text-violet-400" />
                <span>My Basket ({basketEntries.length})</span>
              </div>
              <div className="flex items-center gap-1.5">
                {basketEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileBasketEdit((v) => !v);
                      setEditingTagId(null);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      mobileBasketEdit
                        ? 'bg-violet-600 border-violet-500 text-white'
                        : 'bg-[#1E1833] border-violet-900/40 text-violet-200'
                    }`}
                  >
                    {mobileBasketEdit ? 'Done' : 'Edit'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileBasketOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {(() => {
                const appMap = new Map(apps.map((a) => [a._id, a]));
                const sorted = [...basketEntries]
                  .map((entry) => ({ entry, app: appMap.get(entry.appId) }))
                  .filter(({ app }) => Boolean(app))
                  .sort((a, b) => {
                    if (a.entry.pinned !== b.entry.pinned) return a.entry.pinned ? -1 : 1;
                    return (a.entry.order || 0) - (b.entry.order || 0);
                  });

                if (sorted.length === 0) {
                  return (
                    <div className="py-12 px-4 text-center space-y-2">
                      <ShoppingBasket size={32} className="text-violet-400/60 mx-auto" />
                      <div className="text-xs font-semibold text-white">Your Basket is empty</div>
                      <p className="text-[11px] text-slate-400">
                        Tap <span className="text-violet-300 font-semibold">+ Basket</span> on any app in the market to save it here.
                      </p>
                    </div>
                  );
                }

                return sorted.map(({ entry, app }) => (
                  <div
                    key={app._id}
                    onClick={() => {
                      if (!mobileBasketEdit) {
                        setMobileBasketOpen(false);
                        handleOpenApp(app, 'media');
                      }
                    }}
                    className="p-2.5 rounded-2xl bg-[#161229] border border-violet-900/40 space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <SafeIcon src={app.iconUrl} name={app.name} sizeClass="w-10 h-10 rounded-xl text-sm" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          {entry.pinned && <Pin size={11} className="text-amber-400 fill-amber-400 shrink-0" />}
                          <span className="text-xs font-bold text-white truncate">{app.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {app.category || 'App'} · {getPublisherName(app)}
                        </div>
                        {entry.customTag && (
                          <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                            <Tag size={9} /> {entry.customTag}
                          </span>
                        )}
                      </div>
                    </div>

                    {mobileBasketEdit && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-1.5 border-t border-violet-900/30 flex items-center justify-between gap-1"
                      >
                        {editingTagId === app._id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              setBasketItemTag(user?._id, app._id, tagDraft);
                              setEditingTagId(null);
                            }}
                            className="flex items-center gap-1 flex-1"
                          >
                            <input
                              value={tagDraft}
                              onChange={(e) => setTagDraft(e.target.value)}
                              placeholder="Custom tag..."
                              maxLength={24}
                              autoFocus
                              className="flex-1 min-w-0 bg-[#120e24] border border-violet-500/50 rounded-lg px-2 py-1 text-[11px] text-white"
                            />
                            <button type="submit" className="px-2 py-1 rounded-lg bg-violet-600 text-white text-[10px] font-semibold">
                              Save
                            </button>
                          </form>
                        ) : (
                          <>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => togglePinInBasket(user?._id, app._id)}
                                className={`p-1 rounded-lg ${entry.pinned ? 'text-amber-400 bg-amber-500/15' : 'text-slate-400'}`}
                              >
                                <Pin size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTagId(app._id);
                                  setTagDraft(entry.customTag || '');
                                }}
                                className="p-1 rounded-lg text-slate-400"
                              >
                                <Tag size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveBasketItem(user?._id, app._id, 'up')}
                                className="p-1 rounded-lg text-slate-400"
                              >
                                <ArrowUp size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveBasketItem(user?._id, app._id, 'down')}
                                className="p-1 rounded-lg text-slate-400"
                              >
                                <ArrowDown size={12} />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromBasket(user?._id, app._id)}
                              className="p-1 rounded-lg text-rose-400"
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {apps.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-3 py-12">
            <Grid3x3 size={40} className="text-slate-700" />
            <div className="text-slate-400 text-sm">No applications available yet.</div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-slate-500 text-sm py-12">No apps match your search.</div>
        ) : (
          <>
            {featured.length > 0 && category === 'All' && !search && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <Star size={14} className="text-amber-400 fill-amber-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">Featured Apps</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {featured.map((app) => (
                    <AppCard
                      key={app._id}
                      app={app}
                      onOpen={handleOpenApp}
                      inBasket={basketIds.has(app._id)}
                      onToggleBasket={handleToggleBasket}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {search || category !== 'All'
                  ? `${filtered.length} App${filtered.length !== 1 ? 's' : ''}`
                  : featured.length > 0
                  ? 'All Applications'
                  : 'Applications'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {(search || category !== 'All' ? filtered : apps.filter((a) => !a.isFeatured)).map((app) => (
                  <AppCard
                    key={app._id}
                    app={app}
                    onOpen={handleOpenApp}
                    inBasket={basketIds.has(app._id)}
                    onToggleBasket={handleToggleBasket}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
