import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BadgeCheck,
  Save,
  Loader2,
  Upload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Mail,
  Phone,
  Sparkles,
  MessageSquare,
  Sliders
} from 'lucide-react';
import { OfficialContactSettingsCard } from './OfficialContactSettingsCard';
import { ImageCropModal, parseCssImageUrl } from '../common/ImageCropModal';
import { getTabCache, setTabCache } from '../../utils/tabCache';

export const OfficialDataTab = ({ authHeaders, showMsg, token }) => {
  const cachedOfficial = getTabCache('admin:official-data');
  const [form, setForm] = useState(
    cachedOfficial || {
      username: 'pulsechat_official',
      nickname: 'PulseChat',
      avatar: '/icons/icon-192.png',
      bio: '',
      email: '',
      phone: ''
    }
  );
  const [savedForm, setSavedForm] = useState(cachedOfficial || null);
  const [syncStories, setSyncStories] = useState(true);
  const [loading, setLoading] = useState(!cachedOfficial);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarAdjustOpen, setAvatarAdjustOpen] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileRef = useRef(null);

  const hasChanges = useMemo(
    () => savedForm && JSON.stringify(form) !== JSON.stringify(savedForm),
    [form, savedForm]
  );

  const loadOfficialData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/official-data', {
        headers: authHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      if (res.ok && data.success && data.profile) {
        const next = {
          username: data.profile.username || 'pulsechat_official',
          nickname: data.profile.nickname || 'PulseChat',
          avatar: data.profile.avatar || '/icons/icon-192.png',
          bio: data.profile.bio || '',
          email: data.profile.email || '',
          phone: data.profile.phone || ''
        };
        setForm(next);
        setSavedForm(next);
        setTabCache('admin:official-data', next);
      } else {
        setError(data.message || 'Could not load official account profile.');
      }
    } catch {
      setError('Network error while loading official data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOfficialData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAvatarUpload = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/users/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: fd
      });
      const data = await res.json();
      const url = data?.file?.url || data?.fileUrl || data?.url;
      if (!res.ok || !url) throw new Error(data.message || 'Upload failed.');
      setForm((prev) => ({ ...prev, avatar: url }));
    } catch (err) {
      setError(err.message || 'Failed to upload official avatar.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.nickname.trim()) {
      setError('Official display name is required.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/admin/official-data', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders()
        },
        credentials: 'include',
        body: JSON.stringify({
          nickname: form.nickname.trim(),
          avatar: form.avatar.trim(),
          bio: form.bio.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          syncStories
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const updated = {
          ...form,
          ...(data.profile || {})
        };
        setForm(updated);
        setSavedForm(updated);
        setTabCache('admin:official-data', updated);
        setSuccess('Official PulseChat profile saved & synced across the platform.');
        showMsg?.('Official PulseChat profile updated!');
      } else {
        setError(data.message || 'Failed to save official profile.');
      }
    } catch {
      setError('Network error while saving official data.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 w-full animate-card-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111827] border border-slate-800 rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
            <BadgeCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>Official Data Center</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                OFFICIAL
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Update PulseChat&apos;s official identity, avatar, bio, and verified support contact details in one place.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadOfficialData}
          disabled={loading}
          className="h-9 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Reload</span>
        </button>
      </div>

      {/* Main Grid: Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSave}
          className="lg:col-span-8 bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white">Official Account Profile</h3>
            {hasChanges && (
              <span className="text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 rounded-full">
                Unsaved changes
              </span>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Loading official identity...</span>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="official-nickname" className="block text-slate-300 font-semibold mb-1.5">
                    Official Display Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    id="official-nickname"
                    type="text"
                    required
                    value={form.nickname}
                    onChange={(e) => setForm((p) => ({ ...p, nickname: e.target.value }))}
                    placeholder="PulseChat"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label htmlFor="official-username" className="block text-slate-300 font-semibold mb-1.5">
                    System Username (Locked)
                  </label>
                  <input
                    id="official-username"
                    type="text"
                    disabled
                    value={`@${form.username}`}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/50 border border-slate-800 text-slate-400 font-mono cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="official-avatar" className="block text-slate-300 font-semibold mb-1.5">
                  Official Avatar / Logo URL
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="official-avatar"
                    type="text"
                    value={form.avatar}
                    onChange={(e) => setForm((p) => ({ ...p, avatar: e.target.value }))}
                    placeholder="/icons/icon-192.png or https://..."
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.gif,image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => fileRef.current?.click()}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {uploadingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-indigo-400" />}
                    <span>{uploadingAvatar ? 'Uploading...' : 'Upload Logo'}</span>
                  </button>
                  {form.avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatarAdjustOpen(true)}
                      className="px-3.5 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      title="Adjust zoom, position & rotation with CSS (no re-upload)"
                    >
                      <Sliders className="w-4 h-4" />
                      <span>Adjust</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="official-bio" className="block text-slate-300 font-semibold mb-1.5">
                  Official Bio / Description
                </label>
                <textarea
                  id="official-bio"
                  rows={3}
                  maxLength={300}
                  value={form.bio}
                  onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                  placeholder="Official PulseChat System & Updates Channel"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                />
                <p className="text-[10px] text-slate-500 mt-1 text-right">{form.bio.length}/300</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="official-email" className="block text-slate-300 font-semibold mb-1.5">
                    Official Account Email
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="official-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="official@pulsechat.io"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="official-phone" className="block text-slate-300 font-semibold mb-1.5">
                    Official Account Phone
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="official-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98765 43210"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncStories}
                  onChange={(e) => setSyncStories(e.target.checked)}
                  className="rounded border-slate-600 text-indigo-500 focus:ring-indigo-500"
                />
                <span className="text-slate-300 text-xs">
                  Also sync this display name &amp; avatar onto all existing <strong>Official Stories</strong>
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                {hasChanges && (
                  <button
                    type="button"
                    onClick={() => savedForm && setForm(savedForm)}
                    className="h-9 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{saving ? 'Saving...' : 'Save Official Data'}</span>
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Live Preview Card */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Live User Preview</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl overflow-hidden ring-2 ring-indigo-500/40 bg-slate-800 shrink-0">
                  <img
                    src={parseCssImageUrl(form.avatar).cleanUrl || '/icons/icon-192.png'}
                    alt="Official preview"
                    onError={(e) => {
                      e.currentTarget.src = '/icons/icon-192.png';
                    }}
                    className="w-full h-full object-cover"
                    style={parseCssImageUrl(form.avatar).style}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-white truncate">{form.nickname || 'PulseChat'}</span>
                    <BadgeCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">@{form.username}</div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {form.bio || 'Official PulseChat System & Updates Channel'}
              </p>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-800 text-[11px] text-indigo-300">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Verified Official Channel</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reused Official Contact & Support Line Card */}
      <OfficialContactSettingsCard authHeaders={authHeaders} showFeedback={showMsg} />

      <ImageCropModal
        isOpen={avatarAdjustOpen}
        onClose={() => setAvatarAdjustOpen(false)}
        imageSrc={form.avatar}
        initialAspectRatio="1:1"
        token={token}
        title="Adjust Official Avatar / Logo"
        onCropComplete={(adjustedUrl) => {
          if (adjustedUrl) setForm((p) => ({ ...p, avatar: adjustedUrl }));
        }}
      />
    </div>
  );
};
