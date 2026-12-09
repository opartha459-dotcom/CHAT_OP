import React, { useState, useEffect, useCallback } from 'react';
import {
  Code2, ShieldCheck, Clock, XCircle, Plus, Edit3, Trash2,
  Loader2, Check, AlertCircle, ToggleLeft, ToggleRight, ExternalLink, Sparkles, Bug
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { useSocket } from '../../context/SocketContext';
import { AppFormModal, AppBugReportsModal } from '../admin/ExploreAppsAdminTab';

export const DeveloperModePanel = () => {
  const { user, token, updateUser } = useAuth();
  const { socket } = useSocket();
  const { isFeatureEnabled } = useFeatureFlags();
  const devModeAllowed = isFeatureEnabled('developerModeEnabled');

  const isAdmin = user?.role === 'admin';
  const [devAccess, setDevAccess] = useState(() => {
    const base = user?.developerAccess || { status: 'none', enabled: false };
    return isAdmin ? { ...base, status: 'approved', enabled: base.enabled !== false } : base;
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [myApps, setMyApps] = useState([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [modalApp, setModalApp] = useState(null); // null=closed, false=new, {obj}=edit
  const [bugModalApp, setBugModalApp] = useState(null);
  const [msg, setMsg] = useState({ text: '', type: '' });

  // Request form
  const [organization, setOrganization] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [reason, setReason] = useState('');

  const showMsg = (text, type = 'success') => {
    setMsg({ text, type });
    setTimeout(() => setMsg({ text: '', type: '' }), 3500);
  };

  const fetchStatus = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/explore-apps/developer/status', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setDevAccess(data.developerAccess);
        updateUser?.({ developerAccess: data.developerAccess });
      }
    } catch {}
    setLoading(false);
  }, [token]);

  const fetchMyApps = useCallback(async () => {
    if (!token) return;
    setLoadingApps(true);
    try {
      const res = await fetch('/api/explore-apps/developer/my-apps', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setMyApps(data.apps || []);
    } catch {}
    setLoadingApps(false);
  }, [token]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (devAccess?.status === 'approved' && devAccess?.enabled) {
      fetchMyApps();
    }
  }, [devAccess?.status, devAccess?.enabled, fetchMyApps]);

  useEffect(() => {
    if (!socket) return;
    const onDevAccessUpdated = (payload) => {
      if (payload?.developerAccess) {
        setDevAccess(payload.developerAccess);
        updateUser?.({ developerAccess: payload.developerAccess });
      } else {
        fetchStatus();
      }
    };
    const onAppsUpdated = () => {
      fetchMyApps();
    };
    socket.on('developer:access_updated', onDevAccessUpdated);
    socket.on('explore_apps:updated', onAppsUpdated);
    return () => {
      socket.off('developer:access_updated', onDevAccessUpdated);
      socket.off('explore_apps:updated', onAppsUpdated);
    };
  }, [socket, fetchStatus, fetchMyApps, updateUser]);

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      showMsg('Please explain why you want Developer access.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/explore-apps/developer/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason, organization, portfolioUrl })
      });
      const data = await res.json();
      if (data.success) {
        setDevAccess(data.developerAccess);
        updateUser?.({ developerAccess: data.developerAccess });
        showMsg('Verification request sent to Admin Panel!');
      } else {
        showMsg(data.message || 'Failed to submit request.', 'error');
      }
    } catch {
      showMsg('Network error.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleMode = async () => {
    setToggling(true);
    try {
      const res = await fetch('/api/explore-apps/developer/toggle', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ enabled: !devAccess.enabled })
      });
      const data = await res.json();
      if (data.success) {
        setDevAccess(data.developerAccess);
        updateUser?.({ developerAccess: data.developerAccess });
        showMsg(data.developerAccess.enabled ? 'Developer Mode enabled!' : 'Developer Mode disabled.');
      } else {
        showMsg(data.message || 'Toggle failed.', 'error');
      }
    } catch {
      showMsg('Network error.', 'error');
    } finally {
      setToggling(false);
    }
  };

  const handleSavedApp = (savedApp, isNew) => {
    if (isNew) {
      setMyApps((prev) => [savedApp, ...prev]);
    } else {
      setMyApps((prev) => prev.map((a) => (a._id === savedApp._id ? savedApp : a)));
    }
    showMsg(isNew ? 'App published to Explore Apps!' : 'App updated!');
  };

  const handleDeleteApp = async (id) => {
    if (!window.confirm('Delete this application?')) return;
    try {
      const res = await fetch(`/api/explore-apps/developer/my-apps/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setMyApps((prev) => prev.filter((a) => a._id !== id));
        showMsg('App deleted.');
      } else {
        showMsg(data.message || 'Delete failed.', 'error');
      }
    } catch {
      showMsg('Network error.', 'error');
    }
  };

  if (!devModeAllowed) {
    return (
      <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-6 text-center space-y-2 max-w-xl">
        <Code2 size={28} className="text-slate-500 mx-auto" />
        <div className="text-white font-semibold text-sm">Developer Mode is Disabled</div>
        <p className="text-xs text-slate-400">The administrator has temporarily disabled Developer Mode.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <Loader2 className="animate-spin text-violet-400" size={28} />
      </div>
    );
  }

  const status = isAdmin ? 'approved' : (devAccess?.status || 'none');

  return (
    <div className="space-y-4 max-w-xl">
      {modalApp !== null && (
        <AppFormModal
          app={modalApp || null}
          onClose={() => setModalApp(null)}
          onSaved={handleSavedApp}
          token={token}
          showMsg={(t) => showMsg(t)}
          apiBase="/api/explore-apps/developer/my-apps"
          uploadEndpoint="/api/explore-apps/developer/upload"
          allowAdminControls={false}
        />
      )}

      {bugModalApp && (
        <AppBugReportsModal
          app={bugModalApp}
          token={token}
          allowBulkDelete={false}
          onClose={() => setBugModalApp(null)}
          onUpdated={(updated) => {
            setBugModalApp(updated);
            setMyApps((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
          }}
        />
      )}

      {msg.text && (
        <div
          className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs ${
            msg.type === 'error'
              ? 'bg-red-900/30 text-red-300 border border-red-800/40'
              : 'bg-emerald-900/30 text-emerald-300 border border-emerald-800/40'
          }`}
        >
          {msg.type === 'error' ? <AlertCircle size={14} /> : <Check size={14} />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Status Card */}
      {status === 'approved' ? (
        <div className="space-y-4">
          <div className="bg-[#1E1833] border border-emerald-700/40 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div>
                <div className="text-white text-sm font-bold flex items-center gap-1.5">
                  Verified Developer
                  <span className="text-[10px] bg-emerald-950/60 text-emerald-300 border border-emerald-700/40 px-2 py-0.5 rounded-full">
                    Approved
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Toggle Developer Mode to publish and manage apps in Explore Apps.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleMode}
              disabled={toggling}
              className={`transition-colors cursor-pointer ${devAccess.enabled ? 'text-violet-400' : 'text-slate-600'}`}
              title={devAccess.enabled ? 'Turn off Developer Mode' : 'Turn on Developer Mode'}
            >
              {devAccess.enabled ? <ToggleRight size={34} /> : <ToggleLeft size={34} />}
            </button>
          </div>

          {devAccess.enabled && (
            <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-white font-bold text-sm flex items-center gap-1.5">
                    <Sparkles size={14} className="text-violet-400" />
                    My Published Apps ({myApps.length})
                  </div>
                  <div className="text-xs text-slate-400">Apps you add appear in Explore Apps.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalApp(false)}
                  className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold px-3 py-2 rounded-xl cursor-pointer"
                >
                  <Plus size={14} /> Add App
                </button>
              </div>

              {loadingApps ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="animate-spin text-violet-400" size={22} />
                </div>
              ) : myApps.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  You haven&apos;t added any apps yet. Click &quot;Add App&quot; to publish your first app.
                </div>
              ) : (
                <div className="space-y-2">
                  {myApps.map((app) => (
                    <div
                      key={app._id}
                      className="bg-[#120e24] border border-violet-900/40 rounded-xl p-3 flex items-center gap-3"
                    >
                      {app.iconUrl ? (
                        <img src={app.iconUrl} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-violet-900/40 flex items-center justify-center text-violet-300 font-bold text-sm shrink-0">
                          {app.name?.[0]?.toUpperCase() || 'A'}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-white truncate">{app.name}</span>
                          {app.category && (
                            <span className="text-[10px] bg-violet-900/40 text-violet-300 px-2 py-0.5 rounded-full">
                              {app.category}
                            </span>
                          )}
                          {app.approvalStatus === 'pending' && (
                            <span className="text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full">
                              Pending Admin Approval
                            </span>
                          )}
                          {app.approvalStatus === 'rejected' && (
                            <span className="text-[10px] bg-rose-500/15 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded-full">
                              Rejected
                            </span>
                          )}
                          {(!app.approvalStatus || app.approvalStatus === 'approved') && (
                            <span className="text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                              Approved
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{app.applicationUrl}</div>
                        {app.approvalStatus === 'rejected' && app.approvalNote && (
                          <div className="text-[10px] text-rose-300 mt-0.5">Reason: {app.approvalNote}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setBugModalApp(app)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-700/40 text-amber-300 hover:bg-amber-900/20 text-[11px] font-semibold cursor-pointer"
                          title="Bug reports"
                        >
                          <Bug size={12} />
                          <span>{(app.bugReports || []).filter((b) => b.status !== 'resolved').length}</span>
                        </button>
                        <a
                          href={app.applicationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg hover:bg-violet-900/30 text-slate-400"
                        >
                          <ExternalLink size={13} />
                        </a>
                        <button
                          type="button"
                          onClick={() => setModalApp(app)}
                          className="p-1.5 rounded-lg hover:bg-violet-900/30 text-violet-400 cursor-pointer"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteApp(app._id)}
                          className="p-1.5 rounded-lg hover:bg-red-900/30 text-red-400 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : status === 'pending' ? (
        <div className="bg-[#1E1833] border border-amber-700/40 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <div className="text-white text-sm font-bold">Verification Pending Admin Review</div>
              <div className="text-xs text-slate-400">
                Your developer verification request has been sent to the Admin Panel. Once approved, you can enable Developer Mode and add apps.
              </div>
            </div>
          </div>
          {devAccess.organization && (
            <div className="text-xs text-slate-300 bg-[#120e24] rounded-xl p-3 space-y-1">
              <div><span className="text-slate-500">Organization:</span> {devAccess.organization}</div>
              {devAccess.portfolioUrl && <div><span className="text-slate-500">Website:</span> {devAccess.portfolioUrl}</div>}
              {devAccess.reason && <div><span className="text-slate-500">Reason:</span> {devAccess.reason}</div>}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleRequestSubmit} className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-5 space-y-4">
          {(status === 'rejected' || status === 'revoked') && (
            <div className="bg-rose-950/50 border border-rose-800/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-rose-200">
              <XCircle size={15} className="text-rose-400 mt-0.5 shrink-0" />
              <div>
                <div className="font-bold">
                  {status === 'revoked' ? 'Developer Access Revoked' : 'Previous Request Declined'}
                </div>
                {devAccess.rejectionReason && <div className="text-rose-300/80 mt-0.5">{devAccess.rejectionReason}</div>}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-400 shrink-0">
              <Code2 size={20} />
            </div>
            <div>
              <div className="text-white text-sm font-bold">Enable Developer Option</div>
              <div className="text-xs text-slate-400">
                Request admin verification to unlock app publishing in Explore Apps.
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-violet-300 mb-1">Organization / Developer Name (optional)</label>
              <input
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. Acme Studio"
                className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-xs text-violet-300 mb-1">Portfolio / Website URL (optional)</label>
              <input
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://yourwebsite.com"
                className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-xs text-violet-300 mb-1">Why do you want Developer access? *</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Describe the app(s) you plan to publish..."
                className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            Request Admin Verification
          </button>
        </form>
      )}
    </div>
  );
};
