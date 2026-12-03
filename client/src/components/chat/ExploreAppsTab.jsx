import React, { useState, useEffect, useCallback } from 'react';
import {
  Grid3x3, ExternalLink, Star, Loader2, Search, Tag, ArrowLeft,
  Heart, MessageCircle, Send, Trash2, Play, Monitor, Info, Sparkles,
  Smile, Check, Plus, Bug, UserCheck, X
} from 'lucide-react';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { AppFormModal } from '../admin/ExploreAppsAdminTab';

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

const AppCard = ({ app, onOpen }) => {
  const likesCount = app.likes?.length || 0;
  const commentsCount = app.comments?.length || 0;
  const publisher = getPublisherName(app);

  return (
    <div
      onClick={() => onOpen(app)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpen(app); }}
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
          <span className="inline-flex items-center gap-1.5 bg-violet-600 group-hover:bg-violet-500 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors">
            Open App
          </span>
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

const AppDetailWorkspace = ({ app, onClose, onAppUpdated }) => {
  const { token, user } = useAuth();
  const [viewMode, setViewMode] = useState('app'); // 'app' | 'media'
  const [showComments, setShowComments] = useState(false);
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
            <div className="p-6 max-w-3xl mx-auto space-y-5">
              {app.bannerUrl && (
                <img
                  src={app.bannerUrl}
                  alt={app.name}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  className="w-full max-h-64 object-cover rounded-2xl border border-violet-900/40"
                />
              )}
              {app.videoUrl && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
                    <Play size={13} /> Preview Video
                  </div>
                  <video
                    src={app.videoUrl}
                    controls
                    className="w-full max-h-80 rounded-2xl border border-violet-900/40 bg-black"
                  />
                </div>
              )}
              <div className="bg-[#161229] border border-violet-900/40 rounded-2xl p-5 space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-white">{app.name}</h3>
                  <div className="text-xs text-emerald-300/90 mt-0.5 flex items-center gap-1.5">
                    <UserCheck size={12} /> Published by {publisher}
                  </div>
                  {app.description && (
                    <p className="text-sm text-slate-300 leading-relaxed mt-2">{app.description}</p>
                  )}
                </div>

                {app.about && (
                  <div className="pt-3 border-t border-violet-900/30 space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-violet-300">About This App</div>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{app.about}</p>
                  </div>
                )}

                {app.features?.length > 0 && (
                  <div className="pt-3 border-t border-violet-900/30 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-violet-300">Key Features</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {app.features.map((feat, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 text-xs text-slate-200 bg-[#1E1833] border border-violet-900/30 px-3 py-2 rounded-xl"
                        >
                          <Check size={13} className="text-emerald-400 shrink-0" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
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
  const { selectedExploreApp, setSelectedExploreApp } = useChat();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [addModalOpen, setAddModalOpen] = useState(false);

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
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-violet-600/20">
              <Sparkles size={18} />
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
            {isVerifiedDev && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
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
                    <AppCard key={app._id} app={app} onOpen={setSelectedExploreApp} />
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
                  <AppCard key={app._id} app={app} onOpen={setSelectedExploreApp} />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
