import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus, Edit3, Trash2, Save, X, ExternalLink, Star, ToggleLeft, ToggleRight,
  Loader2, AlertCircle, Check, Grid3x3, Image as ImageIcon, Upload, Video,
  FileImage, Film, Code2, ShieldCheck, XCircle, Clock, Bug, MessageCircle, Search, Crop
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { ImageCropModal, parseCssImageUrl } from '../common/ImageCropModal';

const CATEGORY_PRESETS = [
  'Chat Application',
  'E-Commerce',
  'Social',
  'Productivity',
  'Entertainment',
  'Education',
  'Finance',
  'Utilities',
  'Developer Tools',
  'Gaming',
  'General'
];

const EMPTY_FORM = {
  name: '', description: '', about: '', features: [],
  iconUrl: '', bannerUrl: '', videoUrl: '',
  category: 'Chat Application', applicationUrl: '', isEnabled: true, isFeatured: false, displayOrder: 0
};

// ─── Reusable Media Upload Field ───────────────────────────────────────────
const MediaUploadField = ({
  label,
  value,
  onChange,
  accept,
  icon: Icon,
  token,
  hint,
  uploadEndpoint = '/api/admin/upload',
  initialAspectRatio = '16:9',
  allowAdminControls = true
}) => {
  const { isFeatureEnabled } = useFeatureFlags();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const [cropSrc, setCropSrc] = useState('');
  const [isCropOpen, setIsCropOpen] = useState(false);
  const blobUrlRef = useRef(null);

  const isImageField = Boolean(accept?.includes('image'));
  const uploadDisabledByAdmin =
    !allowAdminControls &&
    (!isFeatureEnabled('fileSharingEnabled') || (isImageField && !isFeatureEnabled('imageUploadEnabled')));

  const closeCropModal = () => {
    setIsCropOpen(false);
    setCropSrc('');
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');

    // For images, open the Crop / Zoom / Rotate editor first
    if (isImageField && file.type.startsWith('image/')) {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      const localUrl = URL.createObjectURL(file);
      blobUrlRef.current = localUrl;
      setCropSrc(localUrl);
      setIsCropOpen(true);
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await res.json();
      if (data.success && data.url) {
        onChange(data.url);
      } else {
        setErr(data.message || 'Upload failed.');
      }
    } catch {
      setErr('Network error.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div>
      <label className="block text-xs text-violet-300 mb-1">{label}</label>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="https://... or upload →"
          className="flex-1 bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
        />
        {isImageField && value && !uploadDisabledByAdmin && (
          <button
            type="button"
            onClick={() => {
              setCropSrc(value);
              setIsCropOpen(true);
            }}
            className="flex items-center gap-1 px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg shrink-0 cursor-pointer"
            title="Crop, zoom & rotate image"
          >
            <Crop size={12} />
            <span>Edit</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || uploadDisabledByAdmin}
          className="flex items-center gap-1 px-2.5 py-2 bg-violet-700 hover:bg-violet-600 text-white text-xs rounded-lg disabled:opacity-40 disabled:cursor-not-allowed shrink-0 cursor-pointer"
          title={uploadDisabledByAdmin ? 'Uploads disabled by administrator' : 'Upload file'}
        >
          {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
          {uploading ? 'Uploading...' : 'Upload'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFile}
          disabled={uploadDisabledByAdmin}
          className="hidden"
        />
      </div>
      {uploadDisabledByAdmin ? (
        <p className="text-[11px] text-amber-400 mt-0.5">File/image uploads are disabled by the administrator. You can still paste an external URL.</p>
      ) : (
        hint && <p className="text-xs text-slate-600 mt-0.5">{hint}</p>
      )}
      {err && <p className="text-xs text-red-400 mt-0.5">{err}</p>}
      {/* Preview */}
      {value && isImageField && (
        <div className="mt-1.5 w-14 h-14 rounded-lg border border-violet-900/40 overflow-hidden">
          <img src={value} alt="" className="w-full h-full object-cover" style={parseCssImageUrl(value).style} onError={e => e.target.style.display = 'none'} />
        </div>
      )}
      {value && accept?.includes('video') && (
        <div className="mt-1.5">
          <video src={value} controls className="max-w-full h-20 rounded-lg border border-violet-900/40" />
        </div>
      )}

      {isImageField && (
        <ImageCropModal
          isOpen={isCropOpen}
          onClose={closeCropModal}
          imageSrc={cropSrc}
          initialAspectRatio={initialAspectRatio}
          token={token}
          uploadEndpoint={uploadEndpoint}
          title={`Adjust ${label}`}
          onCropComplete={(finalUrl) => onChange(finalUrl)}
        />
      )}
    </div>
  );
};

export const AppFormModal = ({
  app,
  onClose,
  onSaved,
  token,
  showMsg,
  apiBase = '/api/admin/apps',
  uploadEndpoint = '/api/admin/upload',
  allowAdminControls = true
}) => {
  const [form, setForm] = useState(
    app ? { videoUrl: '', about: '', features: [], ...app } : { ...EMPTY_FORM }
  );
  const [useCustomCat, setUseCustomCat] = useState(() => {
    const initial = app?.category || EMPTY_FORM.category;
    return Boolean(initial && !CATEGORY_PRESETS.includes(initial));
  });
  const [featureInput, setFeatureInput] = useState('');
  const [saving, setSaving] = useState(false);

  const addFeature = () => {
    const val = featureInput.trim();
    if (!val) return;
    if (!(form.features || []).includes(val)) {
      setForm((f) => ({ ...f, features: [...(f.features || []), val] }));
    }
    setFeatureInput('');
  };

  const removeFeature = (idx) => {
    setForm((f) => ({ ...f, features: (f.features || []).filter((_, i) => i !== idx) }));
  };

  const h = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setField = (k) => (v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.applicationUrl.trim()) {
      showMsg('Name and URL are required.');
      return;
    }
    setSaving(true);
    try {
      const url = app ? `${apiBase}/${app._id}` : apiBase;
      const res = await fetch(url, {
        method: app ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (data.success) {
        onSaved(data.app, !app);
        onClose();
      } else {
        showMsg(data.message || 'Save failed.');
      }
    } catch {
      showMsg('Network error.');
    } finally {
      setSaving(false);
    }
  };

  const textField = (label, key, placeholder = '', type = 'text') => (
    <div key={key}>
      <label className="block text-xs text-violet-300 mb-1">{label}</label>
      <input
        type={type}
        value={form[key]}
        onChange={h(key)}
        placeholder={placeholder}
        className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
      />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-[#13102a] border border-violet-900/50 rounded-2xl w-full max-w-lg overflow-y-auto max-h-[90vh] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white">{app ? 'Edit App' : 'Add New App'}</span>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
            <X size={16} />
          </button>
        </div>

        {/* Basic info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {textField('App Name *', 'name', 'e.g. PulseNotes')}
          <div>
            <label className="block text-xs text-violet-300 mb-1">Category *</label>
            <select
              value={useCustomCat ? '__custom__' : (form.category || 'Chat Application')}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__') {
                  setUseCustomCat(true);
                  setForm((f) => ({ ...f, category: '' }));
                } else {
                  setUseCustomCat(false);
                  setForm((f) => ({ ...f, category: val }));
                }
              }}
              className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            >
              {CATEGORY_PRESETS.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              <option value="__custom__">+ Custom Category...</option>
            </select>
            {useCustomCat && (
              <input
                value={form.category}
                onChange={h('category')}
                placeholder="Enter custom category..."
                className="mt-2 w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            )}
          </div>
        </div>
        {textField('Application URL *', 'applicationUrl', 'https://example.com')}
        <div>
          <label className="block text-xs text-violet-300 mb-1">Short Description</label>
          <textarea
            value={form.description}
            onChange={h('description')}
            rows={2}
            placeholder="Brief tagline shown on app card..."
            className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 resize-none"
          />
        </div>
        <div>
          <label className="block text-xs text-violet-300 mb-1">About This App (Detailed Info)</label>
          <textarea
            value={form.about || ''}
            onChange={h('about')}
            rows={3}
            placeholder="Detailed information about what this app does, how to use it, etc..."
            className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 resize-none"
          />
        </div>

        {/* Features builder */}
        <div>
          <label className="block text-xs text-violet-300 mb-1">Key Features (Optional)</label>
          <div className="flex gap-2">
            <input
              value={featureInput}
              onChange={(e) => setFeatureInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addFeature();
                }
              }}
              placeholder="e.g. Live Chat, Fast Checkout, AI Search..."
              className="flex-1 bg-[#120e24] border border-violet-900/40 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
            <button
              type="button"
              onClick={addFeature}
              className="px-3 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold shrink-0"
            >
              Add
            </button>
          </div>
          {(form.features || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(form.features || []).map((feat, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 text-xs bg-violet-900/40 text-violet-200 border border-violet-700/40 px-2.5 py-1 rounded-full"
                >
                  <Check size={11} className="text-emerald-400" />
                  <span>{feat}</span>
                  <button
                    type="button"
                    onClick={() => removeFeature(idx)}
                    className="text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Media uploads */}
        <div className="space-y-3">
          <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider border-b border-violet-900/30 pb-1 flex items-center gap-1.5">
            <FileImage size={12} className="text-violet-400" /> Media
          </div>

          <MediaUploadField
            label="App Icon"
            value={form.iconUrl}
            onChange={setField('iconUrl')}
            accept="image/*"
            icon={ImageIcon}
            token={token}
            uploadEndpoint={uploadEndpoint}
            initialAspectRatio="1:1"
            allowAdminControls={allowAdminControls}
            hint="Recommended: 256×256 PNG or square image"
          />

          <MediaUploadField
            label="Banner Image"
            value={form.bannerUrl}
            onChange={setField('bannerUrl')}
            accept="image/*"
            icon={ImageIcon}
            token={token}
            uploadEndpoint={uploadEndpoint}
            initialAspectRatio="16:9"
            allowAdminControls={allowAdminControls}
            hint="Recommended: 1200×400 or 16:9 landscape image"
          />

          <MediaUploadField
            label="Preview Video (optional)"
            value={form.videoUrl}
            onChange={setField('videoUrl')}
            accept="video/*"
            icon={Film}
            token={token}
            uploadEndpoint={uploadEndpoint}
            allowAdminControls={allowAdminControls}
            hint="Short demo or preview clip (MP4 recommended)"
          />
        </div>

        {/* Order & toggles */}
        <div className="grid grid-cols-2 gap-3">
          {allowAdminControls && textField('Display Order', 'displayOrder', '0', 'number')}
          <div className="flex flex-col gap-2 justify-end">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.isEnabled} onChange={h('isEnabled')} className="w-4 h-4 accent-violet-500" />
              <span className="text-sm text-slate-300">Enabled</span>
            </label>
            {allowAdminControls && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.isFeatured} onChange={h('isFeatured')} className="w-4 h-4 accent-amber-500" />
                <span className="text-sm text-slate-300">Featured</span>
              </label>
            )}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-violet-900/40 text-slate-400 text-sm hover:bg-slate-800">
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {app ? 'Save Changes' : 'Add App'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AppBugReportsModal = ({ app, token, onClose, onUpdated, allowBulkDelete = true }) => {
  const [reports, setReports] = useState(app?.bugReports || []);
  const [savingId, setSavingId] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [notes, setNotes] = useState({});

  const updateStatus = async (reportId, status) => {
    setSavingId(reportId);
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/bug-reports/${reportId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          status,
          developerNote: notes[reportId] !== undefined ? notes[reportId] : undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setReports(data.bugReports || []);
        onUpdated?.({ ...app, bugReports: data.bugReports || [] });
      }
    } catch {}
    setSavingId(null);
  };

  const deleteSingleReport = async (reportId) => {
    if (!window.confirm('Delete this bug report from the database?')) return;
    setSavingId(reportId);
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/bug-reports/${reportId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setReports(data.bugReports || []);
        onUpdated?.({ ...app, bugReports: data.bugReports || [] });
      }
    } catch {}
    setSavingId(null);
  };

  const clearReports = async (onlyResolved) => {
    const msg = onlyResolved
      ? 'Delete all resolved bug reports for this app?'
      : 'Delete ALL bug reports for this app from the database?';
    if (!window.confirm(msg)) return;
    setClearing(true);
    try {
      const url = `/api/admin/apps/${app._id}/bug-reports${onlyResolved ? '?status=resolved' : ''}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setReports(data.bugReports || []);
        onUpdated?.({ ...app, bugReports: data.bugReports || [] });
      }
    } catch {}
    setClearing(false);
  };

  const resolvedCount = reports.filter((r) => r.status === 'resolved').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#13102a] border border-violet-900/50 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Bug size={16} className="text-amber-400" />
            <span className="font-bold text-white text-sm">Bug Reports — {app?.name}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {allowBulkDelete && resolvedCount > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={() => clearReports(true)}
                className="px-2.5 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-700/40 text-[11px] font-semibold cursor-pointer"
              >
                Clear Resolved ({resolvedCount})
              </button>
            )}
            {allowBulkDelete && reports.length > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={() => clearReports(false)}
                className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-700/40 text-[11px] font-semibold cursor-pointer"
              >
                Delete All
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5">
          {reports.length === 0 ? (
            <div className="text-center text-xs text-slate-500 py-8">No bug reports for this app yet.</div>
          ) : (
            reports.map((r) => (
              <div key={r._id} className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-white">{r.title}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        r.status === 'resolved'
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/40'
                          : r.status === 'in_progress'
                          ? 'bg-amber-950/60 text-amber-300 border-amber-700/40'
                          : 'bg-rose-950/60 text-rose-300 border-rose-700/40'
                      }`}
                    >
                      {r.status.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      disabled={savingId === r._id}
                      onClick={() => deleteSingleReport(r._id)}
                      className="p-1 rounded-lg hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Delete bug report"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-300">{r.description}</p>
                <div className="text-[10px] text-slate-500">
                  Reported by {r.displayName || r.username || 'User'} ·{' '}
                  {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ''}
                </div>
                <input
                  value={notes[r._id] ?? r.developerNote ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [r._id]: e.target.value }))}
                  placeholder="Optional developer note..."
                  className="w-full bg-[#120e24] border border-violet-900/40 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                />
                <div className="flex items-center gap-1.5">
                  {['open', 'in_progress', 'resolved'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={savingId === r._id}
                      onClick={() => updateStatus(r._id, st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                        r.status === st
                          ? 'bg-violet-600 border-violet-500 text-white'
                          : 'bg-[#120e24] border-violet-900/40 text-slate-400 hover:text-white'
                      }`}
                    >
                      {st === 'in_progress' ? 'In Progress' : st.charAt(0).toUpperCase() + st.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

const AppCommentsModal = ({ app, token, onClose, onUpdated }) => {
  const [comments, setComments] = useState(app?.comments || []);
  const [deletingId, setDeletingId] = useState(null);

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Delete this comment?')) return;
    setDeletingId(commentId);
    try {
      const res = await fetch(`/api/explore-apps/${app._id}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setComments(data.comments || []);
        onUpdated?.({ ...app, comments: data.comments || [] });
      }
    } catch {}
    setDeletingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#13102a] border border-violet-900/50 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle size={16} className="text-violet-400" />
            <span className="font-bold text-white text-sm">Comments — {app?.name} ({comments.length})</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-2">
          {comments.length === 0 ? (
            <div className="text-center text-xs text-slate-500 py-8">No comments on this app yet.</div>
          ) : (
            comments.map((c) => (
              <div key={c._id} className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-3 flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-semibold text-violet-300">{c.displayName || c.username || 'User'}</div>
                  <p className="text-xs text-slate-200 break-words">{c.text}</p>
                </div>
                <button
                  type="button"
                  disabled={deletingId === c._id}
                  onClick={() => handleDeleteComment(c._id)}
                  className="p-1.5 rounded-lg hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                  title="Delete comment"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const ExploreAppsAdminTab = ({ token, showMsg }) => {
  const [subTab, setSubTab] = useState('apps'); // 'apps' | 'developers'
  const [devFilter, setDevFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [appFilter, setAppFilter] = useState('all'); // 'all' | 'enabled' | 'disabled' | 'featured'
  const [appSearch, setAppSearch] = useState('');
  const [apps, setApps] = useState([]);
  const [bugModalApp, setBugModalApp] = useState(null);
  const [commentsModalApp, setCommentsModalApp] = useState(null);
  const [devRequests, setDevRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingDevs, setLoadingDevs] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);
  const [modalApp, setModalApp] = useState(null); // null=closed, false=new, {obj}=edit
  const [deleting, setDeleting] = useState(null);

  const fetchApps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/apps', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setApps(data.apps || []);
      else showMsg(data.message || 'Load failed.', 'error');
    } catch {
      showMsg('Network error.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchDevRequests = useCallback(async () => {
    setLoadingDevs(true);
    try {
      const res = await fetch('/api/admin/developers', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setDevRequests(data.requests || []);
    } catch {}
    setLoadingDevs(false);
  }, [token]);

  useEffect(() => {
    fetchApps();
    fetchDevRequests();
  }, [fetchApps, fetchDevRequests]);

  const handleReviewDeveloper = async (userId, action) => {
    let rejectionReason = '';
    if (action === 'reject' || action === 'revoke') {
      const input = window.prompt(
        action === 'reject' ? 'Optional rejection reason:' : 'Optional revocation reason:',
        ''
      );
      if (input === null) return;
      rejectionReason = input;
    }
    setReviewingId(userId);
    try {
      const res = await fetch(`/api/admin/developers/${userId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, rejectionReason })
      });
      const data = await res.json();
      if (data.success && data.user) {
        setDevRequests((prev) => prev.map((u) => (u._id === userId ? { ...u, ...data.user } : u)));
        showMsg(data.message || `Developer ${action}d.`);
      } else {
        showMsg(data.message || 'Action failed.');
      }
    } catch {
      showMsg('Network error.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleDeleteDeveloperRequest = async (userId) => {
    if (!window.confirm('Clear this developer request record from the database?')) return;
    setReviewingId(userId);
    try {
      const res = await fetch(`/api/admin/developers/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setDevRequests((prev) => prev.filter((u) => u._id !== userId));
        showMsg('Developer record cleared.');
      } else {
        showMsg(data.message || 'Failed to clear record.');
      }
    } catch {
      showMsg('Network error.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSaved = (app, isNew) => {
    if (isNew) {
      setApps(a => [app, ...a]);
    } else {
      setApps(a => a.map(x => x._id === app._id ? app : x));
    }
    showMsg(isNew ? 'App added!' : 'App updated!');
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this application?')) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/admin/apps/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setApps(a => a.filter(x => x._id !== id));
        showMsg('App deleted.');
      } else {
        showMsg(data.message || 'Delete failed.', 'error');
      }
    } catch {
      showMsg('Network error.', 'error');
    } finally {
      setDeleting(null);
    }
  };

  const handleReviewApp = async (app, action) => {
    let note = '';
    if (action === 'reject') {
      note = window.prompt('Reason for rejecting this app:') || '';
    }
    try {
      const res = await fetch(`/api/admin/apps/${app._id}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, note })
      });
      const data = await res.json();
      if (data.success && data.app) {
        setApps((prev) => prev.map((x) => (x._id === app._id ? { ...x, ...data.app } : x)));
        showMsg(data.message || `App ${action}d.`);
      } else {
        showMsg(data.message || 'Review failed.', 'error');
      }
    } catch {
      showMsg('Network error.', 'error');
    }
  };

  const handleToggle = async (app, field) => {
    try {
      const res = await fetch(`/api/admin/apps/${app._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ [field]: !app[field] })
      });
      const data = await res.json();
      if (data.success) {
        setApps(a => a.map(x => x._id === app._id ? data.app : x));
      }
    } catch {}
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <Loader2 className="animate-spin text-violet-400" size={28} />
      </div>
    );
  }

  const pendingCount = devRequests.filter((r) => r.developerAccess?.status === 'pending').length;
  const openBugsCount = apps.reduce(
    (acc, a) => acc + (a.bugReports || []).filter((b) => b.status !== 'resolved').length,
    0
  );
  const enabledAppsCount = apps.filter((a) => a.isEnabled).length;
  const featuredAppsCount = apps.filter((a) => a.isFeatured).length;

  const pendingAppsCount = apps.filter((a) => a.approvalStatus === 'pending').length;

  const filteredApps = apps.filter((a) => {
    const q = appSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      a.name?.toLowerCase().includes(q) ||
      a.category?.toLowerCase().includes(q) ||
      a.createdBy?.username?.toLowerCase().includes(q);
    if (!matchQ) return false;
    if (appFilter === 'pending') return a.approvalStatus === 'pending';
    if (appFilter === 'rejected') return a.approvalStatus === 'rejected';
    if (appFilter === 'enabled') return a.isEnabled;
    if (appFilter === 'disabled') return !a.isEnabled;
    if (appFilter === 'featured') return a.isFeatured;
    return true;
  });

  return (
    <div className="space-y-4">
      {modalApp !== null && (
        <AppFormModal
          app={modalApp || null}
          onClose={() => setModalApp(null)}
          onSaved={handleSaved}
          token={token}
          showMsg={showMsg}
        />
      )}

      {bugModalApp && (
        <AppBugReportsModal
          app={bugModalApp}
          token={token}
          onClose={() => setBugModalApp(null)}
          onUpdated={(updated) => {
            setBugModalApp(updated);
            setApps((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
          }}
        />
      )}

      {commentsModalApp && (
        <AppCommentsModal
          app={commentsModalApp}
          token={token}
          onClose={() => setCommentsModalApp(null)}
          onUpdated={(updated) => {
            setCommentsModalApp(updated);
            setApps((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
          }}
        />
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400 font-medium">Total Apps</div>
          <div className="text-xl font-bold text-white mt-0.5">{apps.length}</div>
          <div className="text-[10px] text-emerald-400">{enabledAppsCount} active</div>
        </div>
        <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400 font-medium">Featured</div>
          <div className="text-xl font-bold text-amber-300 mt-0.5">{featuredAppsCount}</div>
          <div className="text-[10px] text-slate-500">Highlighted apps</div>
        </div>
        <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400 font-medium">Open Bugs</div>
          <div className="text-xl font-bold text-rose-300 mt-0.5">{openBugsCount}</div>
          <div className="text-[10px] text-slate-500">Unresolved reports</div>
        </div>
        <div className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400 font-medium">Dev Requests</div>
          <div className="text-xl font-bold text-violet-300 mt-0.5">{pendingCount}</div>
          <div className="text-[10px] text-amber-400">Pending approval</div>
        </div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-white font-bold text-lg">Explore Apps &amp; Developers</h2>
          <p className="text-slate-400 text-xs mt-0.5">
            {apps.length} application{apps.length !== 1 ? 's' : ''} · {pendingCount} pending developer verification{pendingCount !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-[#120e24] border border-violet-900/40 rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('apps')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                subTab === 'apps' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Applications
            </button>
            <button
              type="button"
              onClick={() => setSubTab('developers')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                subTab === 'developers' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Code2 size={13} />
              <span>Developer Requests</span>
              {pendingCount > 0 && (
                <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                  {pendingCount}
                </span>
              )}
            </button>
          </div>
          {subTab === 'apps' && (
            <button
              onClick={() => setModalApp(false)}
              className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white text-sm px-3 py-2 rounded-lg cursor-pointer"
            >
              <Plus size={14} /> Add App
            </button>
          )}
        </div>
      </div>

      {subTab === 'developers' ? (
        loadingDevs ? (
          <div className="flex items-center justify-center h-40">
            <Loader2 className="animate-spin text-violet-400" size={28} />
          </div>
        ) : devRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Code2 size={36} className="text-slate-700 mb-3" />
            <div className="text-slate-500 text-sm">No developer verification requests yet.</div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: 'all', label: `All (${devRequests.length})` },
                { id: 'pending', label: `Pending (${devRequests.filter((r) => r.developerAccess?.status === 'pending').length})` },
                { id: 'approved', label: `Approved (${devRequests.filter((r) => r.developerAccess?.status === 'approved').length})` },
                { id: 'rejected', label: `Rejected / Revoked (${devRequests.filter((r) => ['rejected', 'revoked'].includes(r.developerAccess?.status)).length})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDevFilter(f.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    devFilter === f.id
                      ? 'bg-violet-600/30 border-violet-500 text-violet-200'
                      : 'bg-[#1E1833] border-violet-900/40 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
            {devRequests
              .filter((r) => {
                const st = r.developerAccess?.status;
                if (devFilter === 'all') return true;
                if (devFilter === 'rejected') return st === 'rejected' || st === 'revoked';
                return st === devFilter;
              })
              .map((reqUser) => {
              const dev = reqUser.developerAccess || {};
              const st = dev.status || 'none';
              return (
                <div
                  key={reqUser._id}
                  className="bg-[#1E1833] border border-violet-900/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-white font-bold text-sm">
                        {reqUser.nickname || reqUser.username}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">@{reqUser.username}</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          st === 'approved'
                            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/40'
                            : st === 'pending'
                            ? 'bg-amber-950/60 text-amber-300 border-amber-700/40'
                            : 'bg-rose-950/60 text-rose-300 border-rose-700/40'
                        }`}
                      >
                        {st}
                      </span>
                    </div>
                    {dev.organization && (
                      <div className="text-xs text-violet-300">Org: {dev.organization}</div>
                    )}
                    {dev.portfolioUrl && (
                      <a
                        href={dev.portfolioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:underline"
                      >
                        {dev.portfolioUrl} <ExternalLink size={11} />
                      </a>
                    )}
                    {dev.reason && <p className="text-xs text-slate-300">{dev.reason}</p>}
                    {dev.rejectionReason && (
                      <p className="text-xs text-rose-300">Note: {dev.rejectionReason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {st !== 'approved' && (
                      <button
                        type="button"
                        disabled={reviewingId === reqUser._id}
                        onClick={() => handleReviewDeveloper(reqUser._id, 'approve')}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck size={13} /> Approve
                      </button>
                    )}
                    {st === 'pending' && (
                      <button
                        type="button"
                        disabled={reviewingId === reqUser._id}
                        onClick={() => handleReviewDeveloper(reqUser._id, 'reject')}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-700/40 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle size={13} /> Reject
                      </button>
                    )}
                    {st === 'approved' && (
                      <button
                        type="button"
                        disabled={reviewingId === reqUser._id}
                        onClick={() => handleReviewDeveloper(reqUser._id, 'revoke')}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-700/40 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle size={13} /> Revoke
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={reviewingId === reqUser._id}
                      onClick={() => handleDeleteDeveloperRequest(reqUser._id)}
                      className="p-1.5 rounded-lg hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border border-violet-900/40 cursor-pointer disabled:opacity-50"
                      title="Delete / clear developer record from database"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3">
          {/* Search & Status Filters */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search by app name, category, or @developer..."
                className="w-full pl-8 pr-3 py-2 bg-[#120e24] border border-violet-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: 'All' },
                { id: 'pending', label: `Pending (${pendingAppsCount})` },
                { id: 'rejected', label: 'Rejected' },
                { id: 'enabled', label: 'Enabled' },
                { id: 'disabled', label: 'Disabled' },
                { id: 'featured', label: 'Featured' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAppFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                    appFilter === f.id
                      ? 'bg-violet-600/30 border-violet-500 text-violet-200'
                      : 'bg-[#1E1833] border-violet-900/40 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredApps.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Grid3x3 size={36} className="text-slate-700 mb-3" />
              <div className="text-slate-500 text-sm">No matching applications.</div>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredApps.map((app) => (
                <div
                  key={app._id}
                  className="bg-[#1E1833] border border-violet-900/40 rounded-2xl p-3.5 flex items-center gap-3 flex-wrap sm:flex-nowrap"
                >
                  {app.iconUrl ? (
                    <img
                      src={app.iconUrl}
                      alt=""
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-10 h-10 rounded-xl object-cover border border-violet-900/30 shrink-0 bg-[#120e24]"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-violet-900/40 flex items-center justify-center shrink-0 text-violet-300 font-bold">
                      {app.name[0]?.toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-white text-sm font-semibold truncate">{app.name}</span>
                      {app.category && (
                        <span className="text-[11px] bg-violet-900/40 text-violet-300 px-2 py-0.5 rounded-full border border-violet-700/30">
                          {app.category}
                        </span>
                      )}
                      {app.isFeatured && (
                        <span className="text-xs bg-amber-900/40 text-amber-300 px-1.5 py-0.5 rounded-full border border-amber-700/30 flex items-center gap-0.5">
                          <Star size={9} className="fill-amber-300" /> Featured
                        </span>
                      )}
                      {!app.isEnabled && (
                        <span className="text-xs bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded-full">Disabled</span>
                      )}
                      {app.approvalStatus === 'pending' && (
                        <span className="text-[11px] bg-amber-900/40 text-amber-300 px-2 py-0.5 rounded-full border border-amber-700/40 flex items-center gap-1">
                          <Clock size={10} /> Pending Approval
                        </span>
                      )}
                      {app.approvalStatus === 'rejected' && (
                        <span className="text-[11px] bg-rose-900/40 text-rose-300 px-2 py-0.5 rounded-full border border-rose-700/40 flex items-center gap-1">
                          <XCircle size={10} /> Rejected
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {app.applicationUrl}
                      {app.createdBy?.username && ` · by @${app.createdBy.username}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {app.approvalStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleReviewApp(app, 'approve')}
                        className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                        title="Approve & publish app to all users"
                      >
                        <ShieldCheck size={12} /> Approve
                      </button>
                    )}
                    {app.approvalStatus === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleReviewApp(app, 'reject')}
                        className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600/30 font-semibold cursor-pointer"
                        title="Reject app"
                      >
                        <XCircle size={12} /> Reject
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggle(app, 'isFeatured')}
                      className={`p-1.5 rounded-lg border cursor-pointer transition ${
                        app.isFeatured
                          ? 'border-amber-600/50 bg-amber-950/40 text-amber-300'
                          : 'border-violet-900/40 text-slate-400 hover:text-amber-300'
                      }`}
                      title={app.isFeatured ? 'Unfeature' : 'Mark as Featured'}
                    >
                      <Star size={13} className={app.isFeatured ? 'fill-amber-300' : ''} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentsModalApp(app)}
                      className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-violet-900/40 text-violet-300 hover:bg-violet-900/30 cursor-pointer"
                      title="Manage comments"
                    >
                      <MessageCircle size={12} />
                      <span>{(app.comments || []).length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBugModalApp(app)}
                      className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-amber-700/40 text-amber-300 hover:bg-amber-900/20 cursor-pointer"
                      title="Manage bug reports"
                    >
                      <Bug size={12} />
                      <span>{(app.bugReports || []).filter((b) => b.status !== 'resolved').length}</span>
                    </button>
                    <button
                      onClick={() => handleToggle(app, 'isEnabled')}
                      className={`text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        app.isEnabled
                          ? 'border-emerald-700/50 text-emerald-400 hover:bg-emerald-900/20'
                          : 'border-slate-700 text-slate-500 hover:bg-slate-800'
                      }`}
                      title={app.isEnabled ? 'Disable' : 'Enable'}
                    >
                      {app.isEnabled ? 'On' : 'Off'}
                    </button>
                    <button
                      onClick={() => setModalApp(app)}
                      className="p-1.5 rounded-lg hover:bg-violet-900/30 text-violet-400 cursor-pointer"
                      title="Edit app"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(app._id)}
                      disabled={deleting === app._id}
                      className="p-1.5 rounded-lg hover:bg-red-900/30 text-red-400 cursor-pointer"
                      title="Delete app"
                    >
                      {deleting === app._id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
