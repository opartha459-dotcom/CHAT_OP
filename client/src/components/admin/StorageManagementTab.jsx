import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  HardDrive,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  Users,
  MessageSquare,
  KeyRound,
  FileText,
  Bell,
  Clock,
  Layers,
  HelpCircle,
  Wrench,
  LayoutGrid,
  List as ListIcon,
  Image as ImageIcon,
  Video
} from 'lucide-react';
import { getStoredImageHistory } from './LandingCmsTab';
import { parseCssImageUrl } from '../common/ImageCropModal';

export const StorageManagementTab = ({ authHeaders, showFeedback }) => {
  const [metrics, setMetrics] = useState(null);
  const [storageCfg, setStorageCfg] = useState(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [secretInputs, setSecretInputs] = useState({ cloudinaryApiKey: '', cloudinaryApiSecret: '', pinataJwt: '', pinataApiKey: '', pinataSecretKey: '' });
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    target: '',
    title: '',
    description: '',
    count: 0
  });
  const [purgeResult, setPurgeResult] = useState(null);
  const [platformMedia, setPlatformMedia] = useState({
    logos: [],
    heroImages: [],
    featureImages: [],
    landingOtherImages: [],
    appIcons: [],
    appBanners: [],
    storyImages: [],
    videos: []
  });
  const [mediaViewMode, setMediaViewMode] = useState('grid');
  const [mediaCategoryFilter, setMediaCategoryFilter] = useState('all');
  const [mediaError, setMediaError] = useState('');

  const fetchMetrics = useCallback(async () => {
    setLoading(true);
    setMediaError('');
    try {
      const [res, cfgRes, mediaRes] = await Promise.all([
        fetch('/api/admin/storage/metrics', { headers: authHeaders(), credentials: 'include' }),
        fetch('/api/admin/storage/config', { headers: authHeaders(), credentials: 'include' }),
        fetch('/api/admin/media', { headers: authHeaders(), credentials: 'include' })
      ]);
      if (res.ok) {
        const data = await res.json();
        if (data.success) setMetrics(data.storage);
      }
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        if (cfgData.success) setStorageCfg(cfgData.storageConfig);
      }
      const localCmsHistory = (getStoredImageHistory() || []).map((url, idx) => ({
        label: `CMS Uploaded Image #${idx + 1}`,
        owner: 'Landing CMS History',
        url
      }));
      if (mediaRes.ok) {
        const mediaData = await mediaRes.json();
        if (mediaData.success) {
          const cats = mediaData.categories || {};
          const existingUrls = new Set([
            ...(cats.logos || []).map((x) => x.url),
            ...(cats.heroImages || []).map((x) => x.url),
            ...(cats.featureImages || []).map((x) => x.url),
            ...(cats.landingOtherImages || []).map((x) => x.url)
          ]);
          const mergedOther = [
            ...(cats.landingOtherImages || []),
            ...localCmsHistory.filter((x) => x?.url && !existingUrls.has(x.url))
          ];
          setPlatformMedia({
            logos: cats.logos || [],
            heroImages: cats.heroImages || [],
            featureImages: cats.featureImages || [],
            landingOtherImages: mergedOther,
            appIcons: cats.appIcons || [],
            appBanners: cats.appBanners || [],
            storyImages: cats.storyImages || [],
            videos: cats.videos || mediaData.videos || []
          });
        } else {
          setMediaError(mediaData.message || 'Failed to load platform media.');
          setPlatformMedia((prev) => ({ ...prev, landingOtherImages: localCmsHistory }));
        }
      } else {
        const errData = await mediaRes.json().catch(() => ({}));
        setMediaError(errData.message || `Platform media request failed (HTTP ${mediaRes.status}).`);
        setPlatformMedia((prev) => ({ ...prev, landingOtherImages: localCmsHistory }));
      }
    } catch (err) {
      console.warn('Failed to fetch storage metrics', err);
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const switchProvider = async (provider) => {
    if (!storageCfg || savingCfg || storageCfg.activeProvider === provider) return;
    const prev = storageCfg.activeProvider;
    setStorageCfg((c) => ({ ...c, activeProvider: provider }));
    setSavingCfg(true);
    try {
      const res = await fetch('/api/admin/storage/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ activeProvider: provider, uploadsEnabled: storageCfg.uploadsEnabled })
      });
      const data = await res.json();
      if (data.success) {
        showFeedback?.(`Active storage switched to ${provider === 'pinata' ? 'Pinata' : 'Cloudinary'}.`);
      } else {
        setStorageCfg((c) => ({ ...c, activeProvider: prev }));
        showFeedback?.(data.message || 'Failed to switch storage provider.', 'error');
      }
    } catch {
      setStorageCfg((c) => ({ ...c, activeProvider: prev }));
      showFeedback?.('Network error switching storage provider.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const saveStorageConfig = async () => {
    if (!storageCfg) return;
    setSavingCfg(true);
    setTestResult(null);
    try {
      const payload = {
        activeProvider: storageCfg.activeProvider,
        uploadsEnabled: storageCfg.uploadsEnabled,
        cloudinaryCloudName: storageCfg.cloudinaryCloudName,
        pinataGatewayUrl: storageCfg.pinataGatewayUrl,
        ...Object.fromEntries(Object.entries(secretInputs).filter(([, v]) => v && v.trim()))
      };
      const res = await fetch('/api/admin/storage/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showFeedback?.('Storage & File Upload settings saved.');
        setSecretInputs({ cloudinaryApiKey: '', cloudinaryApiSecret: '', pinataJwt: '', pinataApiKey: '', pinataSecretKey: '' });
        fetchMetrics();
      } else {
        showFeedback?.(data.message || 'Failed to save storage config.', 'error');
      }
    } catch {
      showFeedback?.('Network error saving storage config.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const testProvider = async (provider) => {
    setTestResult({ provider, loading: true, message: 'Testing connection...' });
    try {
      const res = await fetch('/api/admin/storage/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ provider })
      });
      const data = await res.json();
      setTestResult({ provider, ok: data.success, message: data.message });
    } catch {
      setTestResult({ provider, ok: false, message: 'Network error testing provider.' });
    }
  };

  const handlePromptCleanup = (target, title, description, count) => {
    setConfirmModal({
      isOpen: true,
      target,
      title,
      description,
      count
    });
  };

  const handleExecuteCleanup = async () => {
    if (!confirmModal.target) return;
    setCleaning(true);
    setPurgeResult(null);

    try {
      const res = await fetch('/api/admin/storage/cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders()
        },
        credentials: 'include',
        body: JSON.stringify({ target: confirmModal.target })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setPurgeResult(data);
        if (showFeedback) {
          showFeedback(data.message);
        }
        setConfirmModal({ isOpen: false, target: '', title: '', description: '', count: 0 });
        await fetchMetrics();
      } else {
        alert(data.message || 'Storage cleanup failed.');
      }
    } catch {
      alert('Network communication failed during cleanup.');
    } finally {
      setCleaning(false);
    }
  };

  const breakdown = metrics?.breakdown || {};
  const usagePercent = metrics?.usagePercent || 0;
  const isHighUsage = usagePercent > 70;

  return (
    <div className="space-y-6 w-full animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center space-x-2">
            <Database className="w-5 h-5 text-violet-400" />
            <span>MongoDB Storage Optimization & Data Management</span>
          </h2>
          <p className="text-xs text-violet-300/70 mt-0.5">
            Free-tier MongoDB (512MB) storage analytics, collection telemetry, and administrator data purge options.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchMetrics}
            disabled={loading}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-[#19142B] hover:bg-violet-900/40 text-violet-200 border border-violet-900/40 rounded-xl transition cursor-pointer font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-violet-400' : ''}`} />
            <span>Refresh Metrics</span>
          </button>

          <button
            onClick={() =>
              handlePromptCleanup(
                'all',
                'Bulk Database Optimization (Safe Purge)',
                'This will purge all expired user sessions, expired/used verification codes, 30+ day audit logs, read notifications, and past maintenance history.',
                (breakdown.sessions?.cleanable || 0) +
                  (breakdown.verificationCodes?.cleanable || 0) +
                  (breakdown.auditLogs?.cleanable || 0) +
                  (breakdown.notifications?.cleanable || 0) +
                  (breakdown.maintenance?.cleanable || 0)
              )
            }
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white rounded-xl shadow-md transition cursor-pointer font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Optimize All Storage</span>
          </button>
        </div>
      </div>

      {purgeResult && (
        <div className="p-4 bg-emerald-950/40 border border-emerald-800/60 rounded-2xl flex items-center justify-between animate-fadeIn">
          <div className="flex items-center space-x-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <div className="text-xs font-bold text-emerald-200">
                Cleanup Executed Successfully
              </div>
              <div className="text-[11px] text-emerald-300">
                {purgeResult.message}
              </div>
            </div>
          </div>
          <button
            onClick={() => setPurgeResult(null)}
            className="text-xs text-emerald-400 font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Storage & File Upload Provider Settings (Cloudinary & Pinata) */}
      {storageCfg && (
        <div className="p-5 rounded-2xl bg-[#1E1833] border border-violet-900/40 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-900/30 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">Storage &amp; File Upload Settings (Cloudinary &amp; Pinata)</h3>
              <p className="text-slate-400 text-[11px]">
                Select active upload provider, configure credentials securely, and toggle user file uploads ON/OFF. Existing file URLs remain accessible.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStorageCfg((c) => ({ ...c, uploadsEnabled: !c.uploadsEnabled }))}
              className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
                storageCfg.uploadsEnabled ? 'bg-emerald-600 text-white' : 'bg-rose-600/30 text-rose-300 border border-rose-500/40'
              }`}
            >
              Uploads: {storageCfg.uploadsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <span className="block font-semibold text-violet-200 mb-1.5">Active Storage Provider</span>
              <div className="inline-flex p-1 rounded-xl bg-slate-950 border border-violet-900/40 gap-1" role="group" aria-label="Storage Provider Toggle">
                <button
                  type="button"
                  disabled={savingCfg}
                  onClick={() => switchProvider('cloudinary')}
                  className={`px-4 py-2 rounded-lg font-bold transition cursor-pointer ${
                    storageCfg.activeProvider === 'cloudinary' || storageCfg.activeProvider === 'auto'
                      ? 'bg-violet-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cloudinary
                </button>
                <button
                  type="button"
                  disabled={savingCfg}
                  onClick={() => switchProvider('pinata')}
                  className={`px-4 py-2 rounded-lg font-bold transition cursor-pointer ${
                    storageCfg.activeProvider === 'pinata'
                      ? 'bg-violet-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Pinata
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="pinata-gateway-input" className="block font-semibold text-violet-200 mb-1">Pinata Gateway URL</label>
              <input
                id="pinata-gateway-input"
                value={storageCfg.pinataGatewayUrl || ''}
                onChange={(e) => setStorageCfg((c) => ({ ...c, pinataGatewayUrl: e.target.value }))}
                placeholder="https://gateway.pinata.cloud"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-violet-900/40 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Cloudinary */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Cloudinary ({storageCfg.cloudinaryApiKeyConfigured ? 'Configured' : 'Not Set'})</span>
                <button type="button" onClick={() => testProvider('cloudinary')} className="px-2.5 py-1 rounded-lg bg-violet-600/30 hover:bg-violet-600/50 text-violet-200 font-semibold cursor-pointer">
                  Test Connection
                </button>
              </div>
              <div className="space-y-1">
                <label htmlFor="cld-cloud-name" className="block text-[11px] font-semibold text-slate-300">Cloud Name <span className="text-slate-500 font-normal">(optional override)</span></label>
                <input
                  id="cld-cloud-name"
                  placeholder="e.g. my-cloud-name"
                  value={storageCfg.cloudinaryCloudName || ''}
                  onChange={(e) => setStorageCfg((c) => ({ ...c, cloudinaryCloudName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="cld-api-key" className="block text-[11px] font-semibold text-slate-300">API Key</label>
                <input
                  id="cld-api-key"
                  type="password"
                  placeholder={storageCfg.cloudinaryApiKeyConfigured ? 'Configured — leave blank to keep' : 'Enter Cloudinary API Key'}
                  value={secretInputs.cloudinaryApiKey}
                  onChange={(e) => setSecretInputs((s) => ({ ...s, cloudinaryApiKey: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="cld-api-secret" className="block text-[11px] font-semibold text-slate-300">API Secret</label>
                <input
                  id="cld-api-secret"
                  type="password"
                  placeholder={storageCfg.cloudinarySecretConfigured ? 'Configured — leave blank to keep' : 'Enter Cloudinary API Secret'}
                  value={secretInputs.cloudinaryApiSecret}
                  onChange={(e) => setSecretInputs((s) => ({ ...s, cloudinaryApiSecret: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
            </div>

            {/* Pinata */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Pinata / IPFS ({storageCfg.pinataConfigured ? 'Configured' : 'Not Set'})</span>
                <button type="button" onClick={() => testProvider('pinata')} className="px-2.5 py-1 rounded-lg bg-violet-600/30 hover:bg-violet-600/50 text-violet-200 font-semibold cursor-pointer">
                  Test Connection
                </button>
              </div>
              <div className="space-y-1">
                <label htmlFor="pinata-jwt" className="block text-[11px] font-semibold text-slate-300">Pinata JWT Token</label>
                <input
                  id="pinata-jwt"
                  type="password"
                  placeholder={storageCfg.pinataConfigured ? 'Configured — leave blank to keep' : 'eyJhbGciOi...'}
                  value={secretInputs.pinataJwt}
                  onChange={(e) => setSecretInputs((s) => ({ ...s, pinataJwt: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pinata-api-key" className="block text-[11px] font-semibold text-slate-300">API Key <span className="text-slate-500 font-normal">(alternative to JWT)</span></label>
                <input
                  id="pinata-api-key"
                  type="password"
                  placeholder="Enter Pinata API Key"
                  value={secretInputs.pinataApiKey}
                  onChange={(e) => setSecretInputs((s) => ({ ...s, pinataApiKey: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pinata-secret-key" className="block text-[11px] font-semibold text-slate-300">Secret API Key</label>
                <input
                  id="pinata-secret-key"
                  type="password"
                  placeholder="Enter Pinata Secret API Key"
                  value={secretInputs.pinataSecretKey}
                  onChange={(e) => setSecretInputs((s) => ({ ...s, pinataSecretKey: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
            </div>
          </div>

          {testResult && (
            <div className={`px-3 py-2 rounded-xl border ${testResult.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'}`}>
              <strong>{testResult.provider.toUpperCase()}:</strong> {testResult.message}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingCfg}
              onClick={saveStorageConfig}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {savingCfg ? 'Saving...' : 'Save Storage Settings'}
            </button>
          </div>
        </div>
      )}

      {/* Super Admin Platform Media Overview (Separated by Category) */}
      <div className="p-5 rounded-2xl bg-[#1E1833] border border-violet-900/40 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-900/30 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-violet-400" />
              <span>PulseChat Platform Media (Super Admin Only)</span>
            </h3>
            <p className="text-slate-400 text-[11px]">
              All platform images and videos separated by category: Logos, Hero, Features, App Icons, Banners, Stories &amp; Videos.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-950 border border-violet-900/40">
            <button
              type="button"
              onClick={() => setMediaViewMode('grid')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold cursor-pointer ${
                mediaViewMode === 'grid' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Grid
            </button>
            <button
              type="button"
              onClick={() => setMediaViewMode('list')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold cursor-pointer ${
                mediaViewMode === 'list' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" /> List
            </button>
          </div>
        </div>

        {mediaError && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px]">
            {mediaError}
          </div>
        )}

        {(() => {
          const mediaSections = [
            { id: 'logos', title: 'Logos & Branding', color: 'text-amber-300', items: platformMedia.logos },
            { id: 'heroImages', title: 'Landing Page · Hero Images', color: 'text-emerald-300', items: platformMedia.heroImages },
            { id: 'featureImages', title: 'Landing Page · Feature Images', color: 'text-teal-300', items: platformMedia.featureImages },
            { id: 'landingOtherImages', title: 'Landing Page · CMS Uploaded & Other', color: 'text-sky-300', items: platformMedia.landingOtherImages },
            { id: 'appIcons', title: 'Explore Apps · App Icons', color: 'text-violet-300', items: platformMedia.appIcons },
            { id: 'appBanners', title: 'Explore Apps · App Banners', color: 'text-indigo-300', items: platformMedia.appBanners },
            { id: 'storyImages', title: 'Official Stories · Images', color: 'text-pink-300', items: platformMedia.storyImages },
            { id: 'videos', title: 'Videos (Apps & Stories)', color: 'text-cyan-300', items: platformMedia.videos, isVideo: true }
          ];
          const visibleSections = mediaCategoryFilter === 'all'
            ? mediaSections
            : mediaSections.filter((s) => s.id === mediaCategoryFilter);

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setMediaCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    mediaCategoryFilter === 'all' ? 'bg-violet-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  All Categories
                </button>
                {mediaSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setMediaCategoryFilter(sec.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      mediaCategoryFilter === sec.id ? 'bg-violet-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {sec.title} ({sec.items.length})
                  </button>
                ))}
              </div>

              {visibleSections.map((sec) => (
                <div key={sec.id} className="space-y-2.5 pt-2 border-t border-violet-900/30">
                  <div className={`font-semibold ${sec.color} flex items-center gap-1.5`}>
                    {sec.isVideo ? <Video className="w-3.5 h-3.5" /> : <ImageIcon className="w-3.5 h-3.5" />}
                    <span>{sec.title} ({sec.items.length})</span>
                  </div>
                  {sec.items.length === 0 ? (
                    <div className="text-slate-500 text-[11px]">No items in this category.</div>
                  ) : mediaViewMode === 'grid' ? (
                    <div className={`grid gap-2.5 ${sec.isVideo ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6'}`}>
                      {sec.items.map((item, i) => (
                        <div key={`${sec.id}-${i}`} className="p-2 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                          {sec.isVideo ? (
                            <video src={item.url} controls className="w-full h-32 rounded-lg bg-black" />
                          ) : (
                            <img src={item.url} alt={item.label} className="w-full h-20 object-cover rounded-lg bg-slate-900" style={parseCssImageUrl(item.url).style} />
                          )}
                          <div className="font-semibold text-white truncate" title={item.label}>{item.label}</div>
                          {item.owner && <div className="text-[10px] text-slate-400 truncate">{item.owner}</div>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
                      {sec.items.map((item, i) => (
                        <div key={`${sec.id}-l-${i}`} className="flex items-center justify-between gap-3 p-2.5 bg-slate-950/50">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {sec.isVideo ? (
                              <Video className="w-5 h-5 text-cyan-400 shrink-0" />
                            ) : (
                              <img src={item.url} alt={item.label} className="w-9 h-9 object-cover rounded bg-slate-900 shrink-0" style={parseCssImageUrl(item.url).style} />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{item.label}</div>
                              <div className="text-[10px] text-slate-400 truncate">{item.owner ? `${item.owner} · ` : ''}{item.url}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Free Tier Storage Gauge Card */}
      <div className="bg-[#231C38] border border-violet-900/30 rounded-2xl p-6 shadow-lg shadow-black/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-300">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                MongoDB Free Tier Utilization (512 MB Cluster)
              </h3>
              <p className="text-xs text-violet-300/70">
                Estimated memory footprint: {metrics?.estimatedSizeMB || '0.00'} MB used of 512 MB
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className={`text-xl font-mono font-black ${isHighUsage ? 'text-rose-400' : 'text-violet-300'}`}>
              {usagePercent}%
            </div>
            <div className="text-[10px] text-violet-300/50 uppercase font-semibold">Allocated Storage</div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[#19142B] rounded-full h-3 overflow-hidden border border-violet-900/30">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              isHighUsage
                ? 'bg-rose-500'
                : usagePercent > 40
                ? 'bg-amber-500'
                : 'bg-gradient-to-r from-violet-600 to-purple-500'
            }`}
            style={{ width: `${Math.max(2, usagePercent)}%` }}
          />
        </div>

        {metrics?.warning && (
          <div className="p-3 bg-amber-950/40 border border-amber-800/60 text-amber-300 rounded-xl text-xs flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{metrics.warning}</span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="p-3 bg-[#19142B] rounded-xl border border-violet-900/30">
            <span className="text-[10px] uppercase font-bold text-violet-300/60 block">Total Records</span>
            <span className="text-base font-bold font-mono text-white">
              {metrics?.totalDocuments?.toLocaleString() || 0}
            </span>
          </div>
          <div className="p-3 bg-[#19142B] rounded-xl border border-violet-900/30">
            <span className="text-[10px] uppercase font-bold text-violet-300/60 block">Cleanable Records</span>
            <span className="text-base font-bold font-mono text-amber-400">
              {(
                (breakdown.sessions?.cleanable || 0) +
                (breakdown.verificationCodes?.cleanable || 0) +
                (breakdown.auditLogs?.cleanable || 0) +
                (breakdown.notifications?.cleanable || 0)
              ).toLocaleString()}
            </span>
          </div>
          <div className="p-3 bg-[#19142B] rounded-xl border border-violet-900/30">
            <span className="text-[10px] uppercase font-bold text-violet-300/60 block">Messages with Media</span>
            <span className="text-base font-bold font-mono text-violet-300">
              {breakdown.messages?.mediaCount?.toLocaleString() || 0}
            </span>
          </div>
          <div className="p-3 bg-[#19142B] rounded-xl border border-violet-900/30">
            <span className="text-[10px] uppercase font-bold text-violet-300/60 block">Retention Window</span>
            <span className="text-base font-bold font-mono text-emerald-400">
              14 Days Default
            </span>
          </div>
        </div>
      </div>

      {/* Collections Breakdown Grid */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center space-x-2">
          <Layers className="w-4 h-4 text-violet-400" />
          <span>Collection Inventory & Targeted Cleanup</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Sessions Card */}
          <div className="p-4 bg-[#231C38] border border-violet-900/30 rounded-2xl shadow-sm flex flex-col justify-between space-y-3 hover:border-violet-500/40 transition">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-violet-600/20 text-violet-300 border border-violet-500/30 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Active & Expired Sessions</h4>
                  <p className="text-[11px] text-violet-300/70">
                    Total: {breakdown.sessions?.count || 0} • Expired: {breakdown.sessions?.expiredCount || 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-violet-900/30 flex items-center justify-between">
              <span className="text-[11px] text-violet-300/50">
                {breakdown.sessions?.cleanable || 0} safe to purge
              </span>
              <button
                type="button"
                disabled={!breakdown.sessions?.cleanable}
                onClick={() =>
                  handlePromptCleanup(
                    'sessions',
                    'Purge Expired Sessions',
                    'Permanently remove all user sessions that have passed their expiration deadline.',
                    breakdown.sessions?.cleanable || 0
                  )
                }
                className="px-3 py-1.5 text-xs font-semibold bg-rose-950/50 hover:bg-rose-900/50 text-rose-300 border border-rose-800/40 rounded-xl transition cursor-pointer disabled:opacity-40"
              >
                Purge Expired ({breakdown.sessions?.cleanable || 0})
              </button>
            </div>
          </div>

          {/* Verification Codes Card */}
          <div className="p-4 bg-[#231C38] border border-violet-900/30 rounded-2xl shadow-sm flex flex-col justify-between space-y-3 hover:border-violet-500/40 transition">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-600/20 text-amber-300 border border-amber-500/30 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Verification Codes</h4>
                  <p className="text-[11px] text-violet-300/70">
                    Total: {breakdown.verificationCodes?.count || 0} • Pending: {breakdown.verificationCodes?.pendingCount || 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-violet-900/30 flex items-center justify-between">
              <span className="text-[11px] text-violet-300/50">
                {breakdown.verificationCodes?.cleanable || 0} expired / used
              </span>
              <button
                type="button"
                disabled={!breakdown.verificationCodes?.cleanable}
                onClick={() =>
                  handlePromptCleanup(
                    'codes',
                    'Purge Expired & Used Codes',
                    'Delete all verification code entries that have expired or have already been consumed.',
                    breakdown.verificationCodes?.cleanable || 0
                  )
                }
                className="px-3 py-1.5 text-xs font-semibold bg-rose-950/50 hover:bg-rose-900/50 text-rose-300 border border-rose-800/40 rounded-xl transition cursor-pointer disabled:opacity-40"
              >
                Purge Inactive ({breakdown.verificationCodes?.cleanable || 0})
              </button>
            </div>
          </div>

          {/* Audit Logs Card */}
          <div className="p-4 bg-[#231C38] border border-violet-900/30 rounded-2xl shadow-sm flex flex-col justify-between space-y-3 hover:border-violet-500/40 transition">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-cyan-600/20 text-cyan-300 border border-cyan-500/30 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Audit & Activity Logs</h4>
                  <p className="text-[11px] text-violet-300/70">
                    Total: {breakdown.auditLogs?.count || 0} • 30+ Days: {breakdown.auditLogs?.olderThan30Days || 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-violet-900/30 flex items-center justify-between">
              <span className="text-[11px] text-violet-300/50">
                Keep recent 30 days of security logs
              </span>
              <button
                type="button"
                disabled={!breakdown.auditLogs?.cleanable}
                onClick={() =>
                  handlePromptCleanup(
                    'audit_logs',
                    'Purge 30+ Day Audit Logs',
                    'Delete old security audit records older than 30 days while preserving recent administrative events.',
                    breakdown.auditLogs?.cleanable || 0
                  )
                }
                className="px-3 py-1.5 text-xs font-semibold bg-rose-950/50 hover:bg-rose-900/50 text-rose-300 border border-rose-800/40 rounded-xl transition cursor-pointer disabled:opacity-40"
              >
                Purge 30+ Days ({breakdown.auditLogs?.cleanable || 0})
              </button>
            </div>
          </div>

          {/* Notifications Card */}
          <div className="p-4 bg-[#231C38] border border-violet-900/30 rounded-2xl shadow-sm flex flex-col justify-between space-y-3 hover:border-violet-500/40 transition">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Read Notifications</h4>
                  <p className="text-[11px] text-violet-300/70">
                    Total: {breakdown.notifications?.count || 0} • Old Read: {breakdown.notifications?.readOldCount || 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-violet-900/30 flex items-center justify-between">
              <span className="text-[11px] text-violet-300/50">
                Purge read notifications older than 30 days
              </span>
              <button
                type="button"
                disabled={!breakdown.notifications?.cleanable}
                onClick={() =>
                  handlePromptCleanup(
                    'notifications',
                    'Purge Old Notifications',
                    'Delete read user notification entries older than 30 days.',
                    breakdown.notifications?.cleanable || 0
                  )
                }
                className="px-3 py-1.5 text-xs font-semibold bg-rose-950/50 hover:bg-rose-900/50 text-rose-300 border border-rose-800/40 rounded-xl transition cursor-pointer disabled:opacity-40"
              >
                Purge Old Read ({breakdown.notifications?.cleanable || 0})
              </button>
            </div>
          </div>

          {/* Past Maintenance History Card */}
          <div className="p-4 bg-[#231C38] border border-violet-900/30 rounded-2xl shadow-sm flex flex-col justify-between space-y-3 hover:border-violet-500/40 transition">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-fuchsia-600/20 text-fuchsia-300 border border-fuchsia-500/30 flex items-center justify-center">
                  <Wrench className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Past Maintenance History</h4>
                  <p className="text-[11px] text-violet-300/70">
                    Total: {breakdown.maintenance?.count || 0} • Completed / Cancelled: {breakdown.maintenance?.pastCount || 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-violet-900/30 flex items-center justify-between">
              <span className="text-[11px] text-violet-300/50">
                Purge past completed and cancelled downtime records
              </span>
              <button
                type="button"
                disabled={!breakdown.maintenance?.cleanable}
                onClick={() =>
                  handlePromptCleanup(
                    'maintenance',
                    'Purge Maintenance History',
                    'Permanently remove all completed and cancelled maintenance schedule history records.',
                    breakdown.maintenance?.cleanable || 0
                  )
                }
                className="px-3 py-1.5 text-xs font-semibold bg-rose-950/50 hover:bg-rose-900/50 text-rose-300 border border-rose-800/40 rounded-xl transition cursor-pointer disabled:opacity-40"
              >
                Purge History ({breakdown.maintenance?.cleanable || 0})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md bg-[#1E1833] border border-violet-900/40 rounded-3xl p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-center space-x-3 text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Confirm Data Purge
                </h3>
                <p className="text-xs text-rose-400 font-semibold">{confirmModal.title}</p>
              </div>
            </div>

            <p className="text-xs text-violet-300/80 leading-relaxed">
              {confirmModal.description}
            </p>

            <div className="p-3 bg-[#19142B] rounded-xl border border-violet-900/30 text-xs">
              <span className="font-semibold text-violet-200">
                Records eligible for immediate permanent removal:
              </span>
              <span className="font-mono font-bold text-rose-400 ml-2">
                {confirmModal.count} document(s)
              </span>
            </div>

            <div className="pt-2 flex items-center justify-end space-x-2">
              <button
                type="button"
                disabled={cleaning}
                onClick={() => setConfirmModal({ isOpen: false, target: '', title: '', description: '', count: 0 })}
                className="px-4 py-2 text-xs font-semibold text-violet-300 hover:text-white hover:bg-violet-900/30 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleaning}
                onClick={handleExecuteCleanup}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-md transition cursor-pointer flex items-center space-x-1.5"
              >
                {cleaning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Confirm & Purge Data</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
