import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LayoutGrid,
  List,
  Image as ImageIcon,
  Video,
  User,
  Briefcase,
  Code2,
  QrCode,
  CheckCircle2,
  Crop,
  Upload,
  Trash2,
  Copy,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeatureFlags } from '../context/FeatureFlagsContext';
import { ImageCropModal, parseCssImageUrl } from '../components/common/ImageCropModal';
import { FreeAvatarPresetGrid } from '../components/common/GroupAvatarPicker';

export const MyMediaPage = () => {
  const navigate = useNavigate();
  const { token, user, updateUser } = useAuth();
  const { isFeatureEnabled } = useFeatureFlags();
  const upiQrEnabled = isFeatureEnabled('businessUpiQrEnabled');

  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [sectionFilter, setSectionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    profile: { currentAvatar: '', uploadedAvatars: [] },
    businesses: [],
    developer: { isDeveloper: false, images: [], videos: [] }
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Crop modal state
  const [cropState, setCropState] = useState({
    isOpen: false,
    src: '',
    aspect: '1:1',
    title: 'Crop & Adjust Image',
    uploadEndpoint: '/api/users/upload',
    onDone: null
  });

  const flash = (msg, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(''), 3500);
    } else {
      setStatusMsg(msg);
      setTimeout(() => setStatusMsg(''), 3000);
    }
  };

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/users/my-media', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const json = await res.json();
      if (json.success) {
        setData({
          profile: json.profile || { currentAvatar: '', uploadedAvatars: [] },
          businesses: json.businesses || [],
          developer: json.developer || { isDeveloper: false, images: [], videos: [] }
        });
      } else {
        flash(json.message || 'Failed to load media.', true);
      }
    } catch {
      flash('Network error loading media.', true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  const setAsProfileAvatar = async (url, extraAvatars = null) => {
    try {
      const body = { avatar: url };
      if (extraAvatars) body.uploadedAvatars = extraAvatars;
      const res = await fetch('/api/users/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify(body)
      });
      const json = await res.json();
      if (json.success) {
        updateUser?.({ ...(user || {}), avatar: url, ...(extraAvatars ? { uploadedAvatars: extraAvatars } : {}) });
        flash('Profile picture updated!');
        loadMedia();
      } else {
        flash(json.message || 'Failed to update profile picture.', true);
      }
    } catch {
      flash('Failed to update profile picture.', true);
    }
  };

  const removeSavedAvatar = async (url) => {
    const nextList = (data.profile.uploadedAvatars || []).filter((u) => u !== url);
    const nextCurrent = data.profile.currentAvatar === url ? '' : data.profile.currentAvatar;
    try {
      const res = await fetch('/api/users/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({ avatar: nextCurrent, uploadedAvatars: nextList })
      });
      const json = await res.json();
      if (json.success) {
        updateUser?.({ ...(user || {}), avatar: nextCurrent, uploadedAvatars: nextList });
        flash('Removed from saved profile images.');
        loadMedia();
      }
    } catch {
      flash('Failed to remove image.', true);
    }
  };

  const setBusinessUpiQr = async (businessId, qrUrl) => {
    try {
      const res = await fetch(`/api/business/${businessId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({ invoiceSettings: { upiQrUrl: qrUrl } })
      });
      const json = await res.json();
      if (json.success) {
        flash('Business UPI QR updated!');
        loadMedia();
      } else {
        flash(json.message || 'Failed to update UPI QR.', true);
      }
    } catch {
      flash('Failed to update UPI QR.', true);
    }
  };

  const updateBusinessLogo = async (businessId, logoUrl) => {
    try {
      const res = await fetch(`/api/business/${businessId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({ logo: logoUrl })
      });
      const json = await res.json();
      if (json.success) {
        flash('Business logo updated!');
        loadMedia();
      } else {
        flash(json.message || 'Failed to update business logo.', true);
      }
    } catch {
      flash('Failed to update business logo.', true);
    }
  };

  const updateDeveloperAppMedia = async (appId, field, url) => {
    try {
      const res = await fetch(`/api/explore-apps/developer/my-apps/${appId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({ [field]: url })
      });
      const json = await res.json();
      if (json.success) {
        flash('Developer app media updated!');
        loadMedia();
      } else {
        flash(json.message || 'Failed to update developer app media.', true);
      }
    } catch {
      flash('Failed to update developer app media.', true);
    }
  };

  const openFileForCrop = (file, { aspect = '1:1', title, uploadEndpoint, onDone }) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropState({
          isOpen: true,
          src: reader.result,
          aspect,
          title,
          uploadEndpoint,
          onDone
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const copyUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      flash('URL copied to clipboard!');
    } catch {
      flash('Could not copy URL.', true);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredAvatars = (data.profile.uploadedAvatars || []).filter(
    (u) => !q || u.toLowerCase().includes(q)
  );
  const filteredBusinesses = (data.businesses || []).filter(
    (b) => !q || b.name?.toLowerCase().includes(q) || b.upiId?.toLowerCase().includes(q)
  );
  const filteredDevImages = (data.developer.images || []).filter(
    (img) => !q || img.appName?.toLowerCase().includes(q) || img.label?.toLowerCase().includes(q)
  );
  const filteredDevVideos = (data.developer.videos || []).filter(
    (vid) => !q || vid.appName?.toLowerCase().includes(q) || vid.label?.toLowerCase().includes(q)
  );

  const showProfile = sectionFilter === 'all' || sectionFilter === 'profile';
  const showBusiness = (sectionFilter === 'all' || sectionFilter === 'business') && data.businesses.length > 0;
  const showDevImages = (sectionFilter === 'all' || sectionFilter === 'dev_images') && data.developer.isDeveloper;
  const showDevVideos = (sectionFilter === 'all' || sectionFilter === 'dev_videos') && data.developer.isDeveloper;

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080C14]/95 backdrop-blur px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/chat')}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
              title="Back to Chat"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-violet-400" />
                <span>My Media &amp; Images</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Manage your profile pictures, business UPI QR &amp; logos, and developer app media.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadMedia}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              title="Refresh media"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-violet-400' : ''}`} />
            </button>
            <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800" role="group" aria-label="View Mode">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  viewMode === 'grid' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  viewMode === 'list' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Notifications */}
        {statusMsg && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
            {errorMsg}
          </div>
        )}

        {/* Filters & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSectionFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                sectionFilter === 'all' ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              All Sections
            </button>
            <button
              type="button"
              onClick={() => setSectionFilter('profile')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                sectionFilter === 'profile' ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Profile ({data.profile.uploadedAvatars.length})
            </button>
            {data.businesses.length > 0 && (
              <button
                type="button"
                onClick={() => setSectionFilter('business')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  sectionFilter === 'business' ? 'bg-orange-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" /> Business UPI ({data.businesses.length})
              </button>
            )}
            {data.developer.isDeveloper && (
              <>
                <button
                  type="button"
                  onClick={() => setSectionFilter('dev_images')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    sectionFilter === 'dev_images' ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" /> Developer Images ({data.developer.images.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSectionFilter('dev_videos')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    sectionFilter === 'dev_videos' ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" /> Developer Videos ({data.developer.videos.length})
                </button>
              </>
            )}
          </div>

          <div className="w-full sm:w-64">
            <label htmlFor="my-media-search" className="sr-only">Search media</label>
            <input
              id="my-media-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, app, or URL..."
              className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-violet-400" />
            <span>Loading your media library...</span>
          </div>
        ) : (
          <div className="space-y-8">
            {/* 1. PROFILE IMAGES */}
            {showProfile && (
              <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <User className="w-4 h-4 text-violet-400" />
                      <span>Profile Images (Current &amp; Previously Used)</span>
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Switch back to any previous profile picture, adjust with CSS, or upload a new one.
                    </p>
                  </div>
                  <label
                    htmlFor="media-upload-avatar"
                    className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload New Avatar</span>
                  </label>
                  <input
                    id="media-upload-avatar"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      openFileForCrop(file, {
                        aspect: '1:1',
                        title: 'Crop New Profile Picture',
                        uploadEndpoint: '/api/users/upload',
                        onDone: (finalUrl) => setAsProfileAvatar(finalUrl)
                      });
                    }}
                  />
                </div>

                {filteredAvatars.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2 text-center">No profile images uploaded yet.</p>
                ) : viewMode === 'grid' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {filteredAvatars.map((url) => {
                      const isCurrent = data.profile.currentAvatar === url;
                      const parsed = parseCssImageUrl(url);
                      return (
                        <div
                          key={url}
                          className={`rounded-2xl border p-2.5 bg-slate-950/70 space-y-2.5 ${
                            isCurrent ? 'border-violet-500 ring-2 ring-violet-500/30' : 'border-slate-800'
                          }`}
                        >
                          <div className="relative aspect-square rounded-xl overflow-hidden bg-slate-900">
                            <img src={url} alt="Profile avatar" className="w-full h-full object-cover" style={parsed.style} />
                            {isCurrent && (
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-bold">
                                Current
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => setAsProfileAvatar(url)}
                                className="flex-1 px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer"
                              >
                                Set Active
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setCropState({
                                  isOpen: true,
                                  src: url,
                                  aspect: '1:1',
                                  title: 'Adjust Profile Picture (CSS)',
                                  uploadEndpoint: '/api/users/upload',
                                  onDone: (finalUrl) => setAsProfileAvatar(finalUrl)
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
                              title="Crop / Adjust with CSS"
                            >
                              <Crop className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSavedAvatar(url)}
                              className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
                    {filteredAvatars.map((url) => {
                      const isCurrent = data.profile.currentAvatar === url;
                      const parsed = parseCssImageUrl(url);
                      return (
                        <div key={url} className="flex items-center justify-between gap-3 p-3 bg-slate-950/50 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-900 shrink-0">
                              <img src={url} alt="Avatar" className="w-full h-full object-cover" style={parsed.style} />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-white flex items-center gap-2">
                                <span>Profile Image</span>
                                {isCurrent && <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px]">Current</span>}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate max-w-md">{url}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => setAsProfileAvatar(url)}
                                className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer"
                              >
                                Set Active
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setCropState({
                                  isOpen: true,
                                  src: url,
                                  aspect: '1:1',
                                  title: 'Adjust Profile Picture (CSS)',
                                  uploadEndpoint: '/api/users/upload',
                                  onDone: (finalUrl) => setAsProfileAvatar(finalUrl)
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            >
                              Crop/CSS
                            </button>
                            <button
                              type="button"
                              onClick={() => copyUrl(url)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              title="Copy URL"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSavedAvatar(url)}
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="pt-3 border-t border-slate-800/80">
                  <FreeAvatarPresetGrid
                    value={data.profile.currentAvatar}
                    onSelect={(url) => setAsProfileAvatar(url)}
                    title="Choose a Free Profile Avatar (Load More)"
                    columnsClass="grid-cols-4 sm:grid-cols-8"
                    maxHeightClass="max-h-36"
                  />
                </div>
              </section>
            )}

            {/* 2. BUSINESS UPI QR & LOGOS */}
            {showBusiness && (
              <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-orange-400" />
                    <span>Business UPI QR &amp; Logos</span>
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Change your business UPI QR code or logo directly from here.
                  </p>
                </div>

                <div className="space-y-4">
                  {filteredBusinesses.map((biz) => {
                    const qrTransform = biz.upiQrTransform || {};
                    const qrStyle = {
                      transform: `translate(${Number(qrTransform.offsetX) || 0}%, ${Number(qrTransform.offsetY) || 0}%) scale(${Number(qrTransform.scale) || 1}) rotate(${Number(qrTransform.rotation) || 0}deg)`
                    };
                    return (
                      <div key={biz._id} className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            {biz.logo ? (
                              <img src={biz.logo} alt={biz.name} className="w-9 h-9 rounded-lg object-cover bg-slate-900 border border-slate-700" />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-orange-500/20 text-orange-300 flex items-center justify-center font-bold text-xs">
                                {biz.name?.[0] || 'B'}
                              </div>
                            )}
                            <div>
                              <div className="text-xs font-bold text-white">{biz.name}</div>
                              {biz.upiId && <div className="text-[11px] text-slate-400">UPI ID: {biz.upiId}</div>}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`biz-logo-${biz._id}`}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Change Logo
                            </label>
                            <input
                              id={`biz-logo-${biz._id}`}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                openFileForCrop(file, {
                                  aspect: '1:1',
                                  title: `Crop Logo (${biz.name})`,
                                  uploadEndpoint: '/api/users/upload',
                                  onDone: (finalUrl) => updateBusinessLogo(biz._id, finalUrl)
                                });
                              }}
                            />
                            {upiQrEnabled && (
                              <>
                                <label
                                  htmlFor={`biz-upi-${biz._id}`}
                                  className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>Upload New UPI QR</span>
                                </label>
                                <input
                                  id={`biz-upi-${biz._id}`}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    openFileForCrop(file, {
                                      aspect: '1:1',
                                      title: `Crop UPI QR (${biz.name})`,
                                      uploadEndpoint: '/api/users/upload?purpose=upi_qr',
                                      onDone: (finalUrl) => setBusinessUpiQr(biz._id, finalUrl)
                                    });
                                  }}
                                />
                              </>
                            )}
                          </div>
                        </div>

                        {!upiQrEnabled ? (
                          <div className="text-[11px] text-amber-400">
                            UPI QR upload/changes are currently disabled by PulseChat Admin.
                          </div>
                        ) : biz.upiQrHistory.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No UPI QR images uploaded for this business yet.</div>
                        ) : viewMode === 'grid' ? (
                          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                            {biz.upiQrHistory.map((qrUrl) => {
                              const isActive = biz.upiQrUrl === qrUrl;
                              return (
                                <div
                                  key={qrUrl}
                                  className={`rounded-xl border p-2 bg-slate-900 space-y-2 ${
                                    isActive ? 'border-orange-500 ring-2 ring-orange-500/30' : 'border-slate-800'
                                  }`}
                                >
                                  <div className="aspect-square rounded-lg bg-white p-1 overflow-hidden flex items-center justify-center">
                                    <img
                                      src={qrUrl}
                                      alt="UPI QR"
                                      className="w-full h-full object-contain"
                                      style={isActive ? qrStyle : undefined}
                                    />
                                  </div>
                                  {isActive ? (
                                    <div className="text-center text-[10px] font-bold text-orange-400">Active QR</div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setBusinessUpiQr(biz._id, qrUrl)}
                                      className="w-full py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Use QR
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
                            {biz.upiQrHistory.map((qrUrl) => {
                              const isActive = biz.upiQrUrl === qrUrl;
                              return (
                                <div key={qrUrl} className="flex items-center justify-between gap-3 p-2.5 bg-slate-900/60 text-xs">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-lg bg-white p-0.5 overflow-hidden shrink-0">
                                      <img src={qrUrl} alt="UPI QR" className="w-full h-full object-contain" style={isActive ? qrStyle : undefined} />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-semibold text-white flex items-center gap-2">
                                        <span>UPI QR Image</span>
                                        {isActive && <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px]">Active</span>}
                                      </div>
                                      <div className="text-[11px] text-slate-400 truncate max-w-md">{qrUrl}</div>
                                    </div>
                                  </div>
                                  {!isActive && (
                                    <button
                                      type="button"
                                      onClick={() => setBusinessUpiQr(biz._id, qrUrl)}
                                      className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Set Active
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div className="pt-2 border-t border-slate-800/70">
                          <FreeAvatarPresetGrid
                            value={biz.logo}
                            onSelect={(url) => updateBusinessLogo(biz._id, url)}
                            title="Choose a Free Business Logo (Load More)"
                            preferredStyle="shapes"
                            columnsClass="grid-cols-4 sm:grid-cols-8"
                            maxHeightClass="max-h-32"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. DEVELOPER APP IMAGES */}
            {showDevImages && (
              <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-indigo-400" />
                    <span>Developer App Images</span>
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Icons and banners uploaded for your developer apps.
                  </p>
                </div>

                {filteredDevImages.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No developer app images uploaded yet.</p>
                ) : viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                    {filteredDevImages.map((img, i) => {
                      const parsed = parseCssImageUrl(img.url);
                      return (
                        <div key={`${img.appId}-${img.field}-${i}`} className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 space-y-2">
                          <div className="h-32 rounded-lg overflow-hidden bg-slate-900">
                            <img src={img.url} alt={img.appName} className="w-full h-full object-cover" style={parsed.style} />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-white truncate">{img.appName}</div>
                            <div className="text-[11px] text-slate-400">{img.label}</div>
                          </div>
                          <div className="flex gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                setCropState({
                                  isOpen: true,
                                  src: img.url,
                                  aspect: img.field === 'iconUrl' ? '1:1' : '16:9',
                                  title: `Adjust ${img.appName} (${img.label})`,
                                  uploadEndpoint: '/api/explore-apps/developer/upload',
                                  onDone: (finalUrl) => updateDeveloperAppMedia(img.appId, img.field, finalUrl)
                                })
                              }
                              className="flex-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Crop className="w-3 h-3" /> Crop / CSS
                            </button>
                            <button
                              type="button"
                              onClick={() => copyUrl(img.url)}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              title="Copy URL"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
                    {filteredDevImages.map((img, i) => {
                      const parsed = parseCssImageUrl(img.url);
                      return (
                        <div key={`${img.appId}-${img.field}-${i}`} className="flex items-center justify-between gap-3 p-3 bg-slate-950/50 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-10 rounded-lg overflow-hidden bg-slate-900 shrink-0">
                              <img src={img.url} alt={img.appName} className="w-full h-full object-cover" style={parsed.style} />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-white">{img.appName} — {img.label}</div>
                              <div className="text-[11px] text-slate-400 truncate max-w-md">{img.url}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setCropState({
                                  isOpen: true,
                                  src: img.url,
                                  aspect: img.field === 'iconUrl' ? '1:1' : '16:9',
                                  title: `Adjust ${img.appName} (${img.label})`,
                                  uploadEndpoint: '/api/explore-apps/developer/upload',
                                  onDone: (finalUrl) => updateDeveloperAppMedia(img.appId, img.field, finalUrl)
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            >
                              Crop / CSS
                            </button>
                            <button
                              type="button"
                              onClick={() => copyUrl(img.url)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="pt-3 border-t border-slate-800/80">
                  <FreeAvatarPresetGrid
                    value={data.profile.currentAvatar}
                    onSelect={(url) => setAsProfileAvatar(url)}
                    title="Choose a Free Profile Avatar (Load More)"
                    columnsClass="grid-cols-4 sm:grid-cols-8"
                    maxHeightClass="max-h-36"
                  />
                </div>
              </section>
            )}

            {/* 4. DEVELOPER APP VIDEOS (SEPARATE) */}
            {showDevVideos && (
              <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Video className="w-4 h-4 text-cyan-400" />
                    <span>Developer App Videos (Separate)</span>
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Preview videos uploaded for your developer apps.
                  </p>
                </div>

                {filteredDevVideos.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No developer app videos uploaded yet.</p>
                ) : viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredDevVideos.map((vid, i) => (
                      <div key={`${vid.appId}-vid-${i}`} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2">
                        <video src={vid.url} controls className="w-full h-44 rounded-lg bg-black" />
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">{vid.appName}</div>
                            <div className="text-[11px] text-slate-400">{vid.label}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyUrl(vid.url)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Copy URL
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
                    {filteredDevVideos.map((vid, i) => (
                      <div key={`${vid.appId}-vid-${i}`} className="flex items-center justify-between gap-3 p-3 bg-slate-950/50 text-xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <Video className="w-5 h-5 text-cyan-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-white">{vid.appName} — {vid.label}</div>
                            <div className="text-[11px] text-slate-400 truncate max-w-md">{vid.url}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyUrl(vid.url)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                        >
                          Copy URL
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="pt-3 border-t border-slate-800/80">
                  <FreeAvatarPresetGrid
                    value={data.profile.currentAvatar}
                    onSelect={(url) => setAsProfileAvatar(url)}
                    title="Choose a Free Profile Avatar (Load More)"
                    columnsClass="grid-cols-4 sm:grid-cols-8"
                    maxHeightClass="max-h-36"
                  />
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <ImageCropModal
        isOpen={cropState.isOpen}
        onClose={() => setCropState((s) => ({ ...s, isOpen: false }))}
        imageSrc={cropState.src}
        initialAspectRatio={cropState.aspect}
        token={token}
        uploadEndpoint={cropState.uploadEndpoint}
        title={cropState.title}
        onCropComplete={(finalUrl) => {
          cropState.onDone?.(finalUrl);
        }}
      />
    </div>
  );
};

export default MyMediaPage;
