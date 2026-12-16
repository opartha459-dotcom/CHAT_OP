import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase, Search, RefreshCw, Loader2, CheckCircle2, Ban, Trash2,
  Building2, FileText, Users, Package, ShieldAlert, Eye, Sliders, UserCheck, X, Palette
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

const BUSINESS_FEATURE_TOGGLES = [
  { key: 'businessManagementEnabled', label: 'Business Management Module (Master)', desc: 'Enable or disable the entire Business Management module globally.' },
  { key: 'businessCreationEnabled', label: 'Business Room Creation', desc: 'Allow users to create new Business Rooms.' },
  { key: 'businessVerificationRequired', label: 'Require User Verification to Create', desc: 'Users must apply and get Admin approval before creating Business Rooms.' },
  { key: 'businessApprovalRequired', label: 'Require Admin Approval Per Business', desc: 'Newly created Business Rooms stay pending until approved by Admin.' },
  { key: 'businessCustomersEnabled', label: 'Customer Management (CRM)', desc: 'Enable customer management inside Business Rooms.' },
  { key: 'businessProductsEnabled', label: 'Product Catalog', desc: 'Enable product catalog creation and management.' },
  { key: 'businessInventoryEnabled', label: 'Inventory & Stock Tracking', desc: 'Enable stock adjustments and inventory history.' },
  { key: 'businessBillingEnabled', label: 'Billing & Invoices', desc: 'Enable POS billing and invoice management.' },
  { key: 'businessGstEnabled', label: 'Indian GST Billing', desc: 'Enable GSTIN, HSN/SAC, CGST/SGST/IGST calculations.' },
  { key: 'businessUpiQrEnabled', label: 'Business UPI QR on Invoices', desc: 'Allow owners to upload a UPI QR image and show it on invoices.' },
  { key: 'businessPdfEnabled', label: 'Invoice PDF & Print', desc: 'Enable PDF/print invoice generation and sharing.' },
  { key: 'businessExcelExportEnabled', label: 'Excel & CSV Exports', desc: 'Enable Excel and CSV business data exports.' },
  { key: 'businessAnnouncementsEnabled', label: 'Business Announcements', desc: 'Enable business announcements for customers.' },
  { key: 'businessStoriesEnabled', label: 'Business Stories', desc: 'Enable separate Business Stories.' },
  { key: 'businessStaffEnabled', label: 'Staff & Permissions', desc: 'Enable inviting staff and assigning permissions.' },
  { key: 'businessAnalyticsEnabled', label: 'Business Analytics & Reports', desc: 'Enable business dashboard metrics and reports.' }
];

const COLOR_PRESETS = ['#f97316', '#ea580c', '#f59e0b', '#10b981', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];

export const BusinessAdminTab = ({ authHeaders, showMsg }) => {
  const { token } = useAuth();
  const { socket } = useSocket();
  const [subTab, setSubTab] = useState(() => {
    try {
      return sessionStorage.getItem('pulse_admin_biz_subtab') || 'businesses';
    } catch {
      return 'businesses';
    }
  });
  const [businesses, setBusinesses] = useState([]);
  const [stats, setStats] = useState(null);
  const [requests, setRequests] = useState([]);
  const [flags, setFlags] = useState({});
  const [savedFlags, setSavedFlags] = useState({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [maxLimit, setMaxLimit] = useState(5);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Full Business Inspector State
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorData, setInspectorData] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('overview');

  const getHeaders = useCallback(
    () => (authHeaders ? authHeaders() : { Authorization: `Bearer ${token}` }),
    [authHeaders, token]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const [bRes, rRes, sRes] = await Promise.all([
        fetch(`/api/admin/businesses?${params.toString()}`, { headers: getHeaders(), credentials: 'include' }),
        fetch('/api/admin/business-access/requests', { headers: getHeaders(), credentials: 'include' }),
        fetch('/api/admin/settings', { headers: getHeaders(), credentials: 'include' })
      ]);
      const [bData, rData, sData] = await Promise.all([bRes.json(), rRes.json(), sRes.json()]);
      if (bData.success) {
        setBusinesses(bData.businesses || []);
        setStats(bData.stats || null);
      }
      if (rData.success) setRequests(rData.requests || []);
      if (sData.success && sData.settings?.featureFlags) {
        setFlags(sData.settings.featureFlags);
        setSavedFlags(sData.settings.featureFlags);
        setMaxLimit(Number(sData.settings.featureFlags.maxBusinessesPerUser) || 5);
      }
    } catch {}
    setLoading(false);
  }, [statusFilter, search, getHeaders]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) return;
    const onAdminBizUpdate = () => loadAll();
    socket.on('admin:business_access_updated', onAdminBizUpdate);
    socket.on('business:status_updated', onAdminBizUpdate);
    return () => {
      socket.off('admin:business_access_updated', onAdminBizUpdate);
      socket.off('business:status_updated', onAdminBizUpdate);
    };
  }, [socket, loadAll]);

  const openInspector = async (bizId) => {
    setInspectorOpen(true);
    setInspectorLoading(true);
    setInspectorTab('overview');
    setInspectorData(null);
    try {
      const res = await fetch(`/api/admin/businesses/${bizId}/full-details`, {
        headers: getHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) {
        setInspectorData(data);
      } else {
        showMsg?.(data.message || 'Failed to load full business details.');
      }
    } catch {
      showMsg?.('Network error loading business details.');
    } finally {
      setInspectorLoading(false);
    }
  };

  const updateStatus = async (id, status) => {
    let reason = '';
    if (['suspended', 'banned', 'rejected'].includes(status)) {
      reason = window.prompt(`Reason for setting status to "${status}":`) || '';
    }
    if (status === 'deleted' && !window.confirm('Permanently remove this Business Room?')) return;

    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/businesses/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify({ status, reason })
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.(`Business status updated to ${status}.`);
        loadAll();
      } else {
        showMsg?.(data.message || 'Failed to update business.');
      }
    } catch {
      showMsg?.('Network error updating business.');
    }
    setBusyId(null);
  };

  const reviewUserRequest = async (userId, action) => {
    let rejectionReason = '';
    if (action === 'reject' || action === 'revoke') {
      rejectionReason = window.prompt(`Reason to ${action}:`) || '';
    }
    setBusyId(userId);
    try {
      const res = await fetch(`/api/admin/business-access/${userId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify({ action, rejectionReason })
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.(data.message || `Request ${action}d.`);
        loadAll();
      } else {
        showMsg?.(data.message || 'Action failed.');
      }
    } catch {
      showMsg?.('Network error.');
    }
    setBusyId(null);
  };

  useEffect(() => {
    try {
      sessionStorage.setItem('pulse_admin_biz_subtab', subTab);
    } catch {}
  }, [subTab]);

  const draftFlags = { ...flags, maxBusinessesPerUser: maxLimit };
  const hasUnsavedChanges = JSON.stringify(draftFlags) !== JSON.stringify({
    ...savedFlags,
    maxBusinessesPerUser: Number(savedFlags.maxBusinessesPerUser) || 5
  });

  const stageFeatureChange = (patch) => {
    setFlags((prev) => ({ ...prev, ...patch }));
  };

  const discardFeatureChanges = () => {
    setFlags(savedFlags);
    setMaxLimit(Number(savedFlags.maxBusinessesPerUser) || 5);
  };

  const commitFeatureChanges = async () => {
    setSavingSettings(true);
    try {
      const payload = { ...flags, maxBusinessesPerUser: Number(maxLimit) || 5 };
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getHeaders() },
        credentials: 'include',
        body: JSON.stringify({ featureFlags: payload })
      });
      const data = await res.json();
      if (data.success) {
        const persisted = data.settings?.featureFlags || payload;
        setFlags(persisted);
        setSavedFlags(persisted);
        setMaxLimit(Number(persisted.maxBusinessesPerUser) || 5);
        showMsg?.('Business settings saved and applied live.');
      } else {
        showMsg?.(data.message || 'Failed to save settings.');
      }
    } catch {
      showMsg?.('Network error saving settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const pendingReqCount = requests.filter((r) => r.businessAccess?.status === 'pending').length;
  const bizAccent = flags.businessAccentColor || '#f97316';
  const staffAccent = flags.staffAccentColor || '#3b82f6';
  const custAccent = flags.customerAccentColor || '#10b981';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5" style={{ color: bizAccent }} />
            <span>Business Management Control</span>
          </h2>
          <p className="text-xs text-slate-400">
            Super Admin oversight for Business Rooms, full seller data inspection, creator verification, bans, and live theme colors.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Total Businesses', val: stats.totalBusinesses, icon: Building2, color: 'text-orange-400' },
            { label: 'Banned / Suspended', val: (stats.bannedCount || 0) + (stats.suspendedCount || 0), icon: ShieldAlert, color: 'text-rose-400' },
            { label: 'Total Customers', val: stats.totalCustomers, icon: Users, color: 'text-emerald-400' },
            { label: 'Total Products', val: stats.totalProducts, icon: Package, color: 'text-amber-400' },
            { label: 'Total Invoices', val: stats.totalInvoices, icon: FileText, color: 'text-cyan-400' }
          ].map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.label} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{c.label}</span>
                  <Icon className={`w-4 h-4 ${c.color}`} />
                </div>
                <div className="text-xl font-bold text-white mt-1">{c.val}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('businesses')}
          style={subTab === 'businesses' ? { backgroundColor: bizAccent } : undefined}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'businesses' ? 'text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Businesses ({businesses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('verification')}
          style={subTab === 'verification' ? { backgroundColor: bizAccent } : undefined}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'verification' ? 'text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Creator Verification</span>
          {pendingReqCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">{pendingReqCount}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('features')}
          style={subTab === 'features' ? { backgroundColor: bizAccent } : undefined}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'features' ? 'text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Feature Controls & Colors</span>
        </button>
      </div>

      {/* SUBTAB 1: BUSINESSES */}
      {subTab === 'businesses' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by business name, code, category, GSTIN..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-orange-500"
              />
            </div>
            {['all', 'active', 'pending_approval', 'suspended', 'banned', 'rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={statusFilter === st ? { backgroundColor: bizAccent, borderColor: bizAccent } : undefined}
                className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize cursor-pointer border ${
                  statusFilter === st
                    ? 'text-white'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-orange-400" />
            </div>
          ) : businesses.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
              No Business Rooms found matching the current filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {businesses.map((b) => (
                <div
                  key={b._id}
                  className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-white">{b.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300">
                        {b.businessCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        b.status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : b.status === 'pending_approval'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}>
                        {b.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Owner: @{b.owner?.username || 'unknown'} ({b.owner?.email || 'no email'}) · {b.category} {b.gstRegistered && b.gstin ? `· GSTIN: ${b.gstin}` : '· Non-GST'}
                    </div>
                    {b.statusReason && (
                      <div className="text-[11px] text-rose-300">Reason: {b.statusReason}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openInspector(b._id)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect All</span>
                    </button>
                    {b.status !== 'active' && (
                      <button
                        type="button"
                        disabled={busyId === b._id}
                        onClick={() => updateStatus(b._id, 'active')}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{b.status === 'pending_approval' ? 'Approve' : 'Reactivate'}</span>
                      </button>
                    )}
                    {b.status === 'pending_approval' && (
                      <button
                        type="button"
                        disabled={busyId === b._id}
                        onClick={() => updateStatus(b._id, 'rejected')}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                    {b.status !== 'suspended' && (
                      <button
                        type="button"
                        disabled={busyId === b._id}
                        onClick={() => updateStatus(b._id, 'suspended')}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Suspend</span>
                      </button>
                    )}
                    {b.status !== 'banned' && (
                      <button
                        type="button"
                        disabled={busyId === b._id}
                        onClick={() => updateStatus(b._id, 'banned')}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Ban</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === b._id}
                      onClick={() => updateStatus(b._id, 'deleted')}
                      className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      title="Remove Business"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: CREATOR VERIFICATION REQUESTS */}
      {subTab === 'verification' && (
        <div className="space-y-2.5">
          {requests.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
              No business creator verification requests yet.
            </div>
          ) : (
            requests.map((u) => {
              const acc = u.businessAccess || {};
              return (
                <div key={u._id} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-white">{u.nickname || u.username}</span>
                      <span className="text-xs text-slate-400">@{u.username} · {u.email}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        acc.status === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : acc.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}>
                        {acc.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300">
                      Intended Business: <strong>{acc.businessName || 'N/A'}</strong> ({acc.businessCategory || 'General'})
                    </div>
                    {acc.reason && <div className="text-[11px] text-slate-400">Note: {acc.reason}</div>}
                    {acc.rejectionReason && <div className="text-[11px] text-rose-300">Rejection/Revoke Reason: {acc.rejectionReason}</div>}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {acc.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === u._id}
                        onClick={() => reviewUserRequest(u._id, 'approve')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {acc.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === u._id}
                        onClick={() => reviewUserRequest(u._id, 'reject')}
                        className="px-3 py-1.5 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                    {acc.status === 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === u._id}
                        onClick={() => reviewUserRequest(u._id, 'revoke')}
                        className="px-3 py-1.5 rounded-xl bg-amber-600/20 border border-amber-500/40 text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        Revoke Access
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUBTAB 3: FEATURE CONTROLS, LIMITS & LIVE COLORS */}
      {subTab === 'features' && (
        <div className="space-y-4">
          {/* Live Color Controls */}
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Palette className="w-4 h-4 text-orange-400" />
              <span>Live Theme Colors (Updates Immediately Without Reload)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Business Color */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Business Color (Owner)</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono text-white" style={{ backgroundColor: bizAccent }}>
                    {bizAccent}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={bizAccent}
                    onChange={(e) => stageFeatureChange({ businessAccentColor: e.target.value })}
                    className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                  />
                  <input
                    value={bizAccent}
                    onChange={(e) => stageFeatureChange({ businessAccentColor: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => stageFeatureChange({ businessAccentColor: '#f97316' })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={`biz-${hex}`}
                      type="button"
                      onClick={() => stageFeatureChange({ businessAccentColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-full cursor-pointer border-2 ${bizAccent === hex ? 'border-white scale-110' : 'border-transparent'}`}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              {/* Staff Color */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Staff Color (Staff Members)</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono text-white" style={{ backgroundColor: staffAccent }}>
                    {staffAccent}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={staffAccent}
                    onChange={(e) => stageFeatureChange({ staffAccentColor: e.target.value })}
                    className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                  />
                  <input
                    value={staffAccent}
                    onChange={(e) => stageFeatureChange({ staffAccentColor: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => stageFeatureChange({ staffAccentColor: '#3b82f6' })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={`staff-${hex}`}
                      type="button"
                      onClick={() => stageFeatureChange({ staffAccentColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-full cursor-pointer border-2 ${staffAccent === hex ? 'border-white scale-110' : 'border-transparent'}`}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              {/* Customer Color */}
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Customer Color (Customer Portal)</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono text-white" style={{ backgroundColor: custAccent }}>
                    {custAccent}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={custAccent}
                    onChange={(e) => stageFeatureChange({ customerAccentColor: e.target.value })}
                    className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                  />
                  <input
                    value={custAccent}
                    onChange={(e) => stageFeatureChange({ customerAccentColor: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => stageFeatureChange({ customerAccentColor: '#10b981' })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={`cust-${hex}`}
                      type="button"
                      onClick={() => stageFeatureChange({ customerAccentColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-full cursor-pointer border-2 ${custAccent === hex ? 'border-white scale-110' : 'border-transparent'}`}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-sm text-white">Max Businesses Per User</div>
              <div className="text-xs text-slate-400">Maximum number of Business Rooms a non-admin user can own.</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={100}
                value={maxLimit}
                onChange={(e) => setMaxLimit(Number(e.target.value) || 1)}
                className="w-20 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl divide-y divide-slate-800 overflow-hidden">
            {BUSINESS_FEATURE_TOGGLES.map((f) => {
              const isOn = flags[f.key] !== false;
              return (
                <div key={f.key} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-xs text-white flex items-center gap-2">
                      <span>{f.label}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                        isOn ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                      }`}>
                        {isOn ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{f.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => stageFeatureChange({ [f.key]: !isOn })}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                      isOn ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {isOn ? 'Turn OFF' : 'Turn ON'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Unsaved Changes Save Modal */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 backdrop-blur-xl border border-orange-500/40 shadow-2xl rounded-2xl px-4 py-2.5 flex items-center gap-3 text-xs text-white">
          <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="font-semibold text-orange-200">Unsaved Changes</span>
          </div>
          <button
            type="button"
            disabled={savingSettings}
            onClick={discardFeatureChanges}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
          >
            Discard
          </button>
          <button
            type="button"
            disabled={savingSettings}
            onClick={commitFeatureChanges}
            style={{ backgroundColor: bizAccent }}
            className="px-4 py-1.5 rounded-xl text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{savingSettings ? 'Saving...' : 'Save & Publish'}</span>
          </button>
        </div>
      )}

      {/* Full Seller/Owner Business Inspector Modal */}
      {inspectorOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl flex flex-col max-h-[90vh] overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">
                  {inspectorData?.business ? `${inspectorData.business.name} — Full Business Inspector` : 'Loading Business Details...'}
                </h3>
                {inspectorData?.business && (
                  <p className="text-[11px] text-slate-400">
                    {inspectorData.business.businessCode} · Owner: @{inspectorData.business.owner?.username || 'unknown'} · {inspectorData.business.category}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setInspectorOpen(false)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectorLoading || !inspectorData ? (
              <div className="py-20 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
              </div>
            ) : (
              <>
                <div className="px-5 py-2.5 border-b border-slate-800 flex flex-wrap gap-1.5 bg-slate-950/60">
                  {[
                    { id: 'overview', label: 'Overview & Profile' },
                    { id: 'invoices', label: `Invoices (${inspectorData.invoices?.length || 0})` },
                    { id: 'customers', label: `Customers (${inspectorData.customers?.length || 0})` },
                    { id: 'products', label: `Products (${inspectorData.products?.length || 0})` },
                    { id: 'staff', label: `Staff (${inspectorData.staff?.length || 0})` },
                    { id: 'comms', label: `Announcements & Stories` },
                    { id: 'logs', label: `Activity Logs (${inspectorData.logs?.length || 0})` }
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      style={inspectorTab === t.id ? { backgroundColor: bizAccent } : undefined}
                      className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
                        inspectorTab === t.id ? 'text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {inspectorTab === 'overview' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { label: 'Total Sales', val: `₹${Number(inspectorData.summary?.totalSales || 0).toFixed(2)}` },
                          { label: "Today's Sales", val: `₹${Number(inspectorData.summary?.todaySales || 0).toFixed(2)}` },
                          { label: 'Monthly Sales', val: `₹${Number(inspectorData.summary?.monthlySales || 0).toFixed(2)}` },
                          { label: 'Outstanding', val: `₹${Number(inspectorData.summary?.outstanding || 0).toFixed(2)}` },
                          { label: 'Paid / Total Invoices', val: `${inspectorData.summary?.paidInvoices || 0} / ${inspectorData.summary?.totalInvoices || 0}` },
                          { label: 'Customers', val: inspectorData.summary?.totalCustomers || 0 },
                          { label: 'Products', val: inspectorData.summary?.totalProducts || 0 },
                          { label: 'Low-Stock Items', val: inspectorData.summary?.lowStockCount || 0 }
                        ].map((k) => (
                          <div key={k.label} className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                            <div className="text-slate-400 text-[11px]">{k.label}</div>
                            <div className="text-base font-bold text-white mt-0.5">{k.val}</div>
                          </div>
                        ))}
                      </div>

                      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-300">
                        <div><span className="text-slate-500">Legal Name:</span> {inspectorData.business.legalName || inspectorData.business.name}</div>
                        <div><span className="text-slate-500">Status:</span> <span className="uppercase font-bold">{inspectorData.business.status}</span></div>
                        <div><span className="text-slate-500">Owner:</span> @{inspectorData.business.owner?.username} ({inspectorData.business.owner?.email || 'N/A'})</div>
                        <div><span className="text-slate-500">Phone / Email:</span> {inspectorData.business.phone || 'N/A'} / {inspectorData.business.email || 'N/A'}</div>
                        <div><span className="text-slate-500">GST Registered:</span> {inspectorData.business.gstRegistered ? 'Yes' : 'No'} ({inspectorData.business.gstin || 'N/A'})</div>
                        <div><span className="text-slate-500">Join Mode / Invite Code:</span> {inspectorData.business.joinMode || 'invite'} / <span className="font-mono">{inspectorData.business.inviteCode || 'N/A'}</span></div>
                        <div><span className="text-slate-500">Invoice Prefix:</span> {inspectorData.business.invoicePrefix || 'INV'}</div>
                        <div><span className="text-slate-500">Website:</span> {inspectorData.business.website || 'N/A'}</div>
                        <div className="sm:col-span-2"><span className="text-slate-500">Address:</span> {[inspectorData.business.address, inspectorData.business.city, inspectorData.business.state, inspectorData.business.pinCode].filter(Boolean).join(', ') || 'N/A'}</div>
                        {inspectorData.business.description && <div className="sm:col-span-2"><span className="text-slate-500">Description:</span> {inspectorData.business.description}</div>}
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'invoices' && (
                    <div className="space-y-2">
                      {(inspectorData.invoices || []).length === 0 ? (
                        <div className="text-slate-400">No invoices yet.</div>
                      ) : inspectorData.invoices.map((inv) => (
                        <div key={inv._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-white">{inv.invoiceNumber} · {inv.customerSnapshot?.name || 'Walk-in'}</div>
                            <div className="text-slate-400">{new Date(inv.invoiceDate || inv.createdAt).toLocaleDateString()} · {inv.invoiceType}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-emerald-400">₹{Number(inv.grandTotal || 0).toFixed(2)}</div>
                            <div className="text-[11px] text-slate-400">Paid: ₹{Number(inv.amountPaid || 0).toFixed(2)} · Bal: ₹{Number(inv.balanceDue || 0).toFixed(2)} · <span className="uppercase">{inv.status}</span></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'customers' && (
                    <div className="space-y-2">
                      {(inspectorData.customers || []).length === 0 ? (
                        <div className="text-slate-400">No customers yet.</div>
                      ) : inspectorData.customers.map((c) => (
                        <div key={c._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-white">{c.name} <span className="text-slate-400">({c.customerType || 'regular'})</span></div>
                            <div className="text-slate-400">{c.phone || 'No phone'} · {c.email || 'No email'} {c.gstin ? `· GSTIN: ${c.gstin}` : ''}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-emerald-400 font-bold">Purchases: ₹{Number(c.totalPurchases || 0).toFixed(2)}</div>
                            <div className="text-amber-300">Outstanding: ₹{Number(c.outstandingBalance || 0).toFixed(2)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'products' && (
                    <div className="space-y-2">
                      {(inspectorData.products || []).length === 0 ? (
                        <div className="text-slate-400">No products yet.</div>
                      ) : inspectorData.products.map((p) => (
                        <div key={p._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-white">{p.name} {p.sku ? `(${p.sku})` : ''}</div>
                            <div className="text-slate-400">{p.category} · HSN: {p.hsnSacCode || 'N/A'} · GST: {p.gstRate || 0}%</div>
                          </div>
                          <div className="text-right">
                            <div className="text-white font-bold">₹{Number(p.sellingPrice || 0).toFixed(2)} / {p.unit || 'PCS'}</div>
                            <div className={Number(p.stock || 0) <= Number(p.minStockLevel || 0) ? 'text-rose-400' : 'text-emerald-400'}>
                              Stock: {p.stock} (Min: {p.minStockLevel || 0})
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'staff' && (
                    <div className="space-y-2">
                      {(inspectorData.staff || []).length === 0 ? (
                        <div className="text-slate-400">No staff members yet.</div>
                      ) : inspectorData.staff.map((m) => (
                        <div key={m._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-white">{m.user?.nickname || m.user?.username} ({m.role})</div>
                            <div className="text-slate-400">{m.title} · Status: {m.status}</div>
                          </div>
                          <div className="flex flex-wrap gap-1 justify-end max-w-md">
                            {m.role === 'owner' ? (
                              <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300">All Permissions</span>
                            ) : Object.entries(m.permissions || {}).filter(([, v]) => v).map(([k]) => (
                              <span key={k} className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 capitalize">{k}</span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'comms' && (
                    <div className="space-y-4">
                      <div>
                        <div className="font-bold text-white mb-2">Announcements ({inspectorData.announcements?.length || 0})</div>
                        <div className="space-y-2">
                          {(inspectorData.announcements || []).map((a) => (
                            <div key={a._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                              <div className="font-bold text-white">{a.title}</div>
                              <div className="text-slate-300 mt-0.5">{a.content}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="font-bold text-white mb-2">Stories ({inspectorData.stories?.length || 0})</div>
                        <div className="space-y-2">
                          {(inspectorData.stories || []).map((s) => (
                            <div key={s._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                              <div className="text-white">{s.caption || s.mediaType}</div>
                              <div className="text-slate-400">Views: {s.views?.length || 0}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'logs' && (
                    <div className="space-y-1.5">
                      {(inspectorData.logs || []).length === 0 ? (
                        <div className="text-slate-400">No activity logs recorded yet.</div>
                      ) : inspectorData.logs.map((l) => (
                        <div key={l._id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                          <div className="text-slate-200">
                            <span className="font-bold text-orange-300">@{l.actor?.username || 'system'}</span> — {l.details || l.action}
                          </div>
                          <div className="text-slate-500 shrink-0">{new Date(l.createdAt).toLocaleString()}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
