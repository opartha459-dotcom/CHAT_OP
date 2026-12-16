import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase, Plus, ArrowLeft, LayoutDashboard, Receipt, FileText,
  Users, Package, Megaphone, UserCheck, BarChart2, Settings, Loader2, Link2, Clock
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import {
  BusinessDashboardTab,
  BusinessCustomersTab,
  BusinessProductsTab
} from './BusinessOperationsTabs';
import { BusinessBillingTab } from './BusinessBillingTab';
import {
  BusinessInvoicesTab,
  BusinessCommsTab,
  BusinessStaffTab,
  BusinessReportsTab,
  BusinessSettingsTab
} from './BusinessManagementTabs';
import { BusinessCustomerPortalTab } from './BusinessCustomerPortalTab';
import { BusinessAutomationTab } from './BusinessAutomationTab';
import { BusinessInvoicePreviewModal } from './BusinessInvoicePreviewModal';
import { useSocket } from '../../context/SocketContext';
import { useChat } from '../../context/ChatContext';

export const BusinessWorkspace = ({ onBack }) => {
  const { token } = useAuth();
  const { socket } = useSocket();
  const {
    selectedBusinessId,
    setSelectedBusinessId,
    businessSubTab: activeSubTab,
    setBusinessSubTab: setActiveSubTab
  } = useChat();
  const { isFeatureEnabled, featureFlags } = useFeatureFlags();
  const businessOn = isFeatureEnabled('businessManagementEnabled');
  const bizColor = featureFlags?.businessAccentColor || '#f97316';
  const staffColor = featureFlags?.staffAccentColor || '#3b82f6';
  const custColor = featureFlags?.customerAccentColor || '#10b981';

  const [businesses, setBusinesses] = useState([]);
  const [activeBusiness, setActiveBusiness] = useState(null);
  const [presets, setPresets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [accessInfo, setAccessInfo] = useState({
    verificationRequired: true,
    isAdmin: false,
    businessAccess: { status: 'none' }
  });
  const [verifyForm, setVerifyForm] = useState({ businessName: '', businessCategory: 'Retail Shop', reason: '' });
  const [verifySubmitting, setVerifySubmitting] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [createdInvoicePreview, setCreatedInvoicePreview] = useState(null);
  const [createForm, setCreateForm] = useState({
    name: '',
    category: 'Retail Shop',
    phone: '',
    email: '',
    address: '',
    state: '',
    pinCode: '',
    gstRegistered: false,
    gstin: '',
    description: ''
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, pRes, aRes] = await Promise.all([
        fetch('/api/business/my', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/business/meta/presets', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/business/access/status', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      const [bData, pData, aData] = await Promise.all([bRes.json(), pRes.json(), aRes.json()]);
      if (pData.success) setPresets(pData);
      if (aData.success) {
        setAccessInfo({
          verificationRequired: aData.verificationRequired !== false,
          isAdmin: Boolean(aData.isAdmin),
          businessAccess: aData.businessAccess || { status: 'none' }
        });
      }
      if (bData.success) {
        const list = bData.businesses || [];
        setBusinesses(list);
        const urlParams = new URLSearchParams(window.location.search);
        const paramBizId = urlParams.get('businessId') || selectedBusinessId;
        const chosen = (paramBizId && list.find((x) => x._id === paramBizId)) || list[0] || null;
        setActiveBusiness(chosen);
        if (chosen?._id && chosen._id !== selectedBusinessId) {
          setSelectedBusinessId(chosen._id);
        }
      }
    } catch {}
    setLoading(false);
  }, [token]);

  useEffect(() => {
    if (businessOn && token) loadData();
    else setLoading(false);
  }, [businessOn, token, loadData]);

  // Open shared invoice link (?businessId=...&invoiceId=...) and live refresh on customer updates
  useEffect(() => {
    if (!token) return;
    const urlParams = new URLSearchParams(window.location.search);
    const paramInvoiceId = urlParams.get('invoiceId');
    if (paramInvoiceId) {
      fetch(`/api/business/invoices/${encodeURIComponent(paramInvoiceId)}/view`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.success && d.invoice) {
            setCreatedInvoicePreview(d.invoice);
          }
        })
        .catch(() => {})
        .finally(() => {
          window.history.replaceState({}, document.title, window.location.pathname);
        });
    }
  }, [token]);

  useEffect(() => {
    if (selectedBusinessId && businesses.length > 0) {
      const match = businesses.find((b) => b._id === selectedBusinessId);
      if (match && match._id !== activeBusiness?._id) {
        setActiveBusiness(match);
      }
    }
  }, [selectedBusinessId, businesses, activeBusiness?._id]);

  const canCreateBusiness =
    !accessInfo.verificationRequired ||
    accessInfo.isAdmin ||
    accessInfo.businessAccess?.status === 'approved';

  const handleOpenCreate = useCallback(() => {
    if (canCreateBusiness) setCreateOpen(true);
    else setVerifyOpen(true);
  }, [canCreateBusiness]);

  useEffect(() => {
    window.addEventListener('pulse:open-create-business', handleOpenCreate);
    return () => window.removeEventListener('pulse:open-create-business', handleOpenCreate);
  }, [handleOpenCreate]);

  useEffect(() => {
    if (!socket) return;
    const handleCustomerUpdated = () => {
      loadData();
    };
    const handleAccessUpdated = (payload) => {
      if (payload?.businessAccess) {
        setAccessInfo((prev) => ({ ...prev, businessAccess: payload.businessAccess }));
      } else {
        loadData();
      }
    };
    const handleStatusUpdated = () => {
      loadData();
      window.dispatchEvent(new CustomEvent('pulse:businesses-updated'));
    };
    socket.on('business:customer_updated', handleCustomerUpdated);
    socket.on('business:access_updated', handleAccessUpdated);
    socket.on('business:status_updated', handleStatusUpdated);
    return () => {
      socket.off('business:customer_updated', handleCustomerUpdated);
      socket.off('business:access_updated', handleAccessUpdated);
      socket.off('business:status_updated', handleStatusUpdated);
    };
  }, [socket, loadData]);

  const handleRequestVerification = async (e) => {
    e.preventDefault();
    setVerifySubmitting(true);
    try {
      const res = await fetch('/api/business/access/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(verifyForm)
      });
      const d = await res.json();
      if (d.success) {
        setAccessInfo((prev) => ({ ...prev, businessAccess: d.businessAccess }));
        setVerifyForm({ businessName: '', businessCategory: 'Retail Shop', reason: '' });
      } else {
        alert(d.message || 'Failed to submit verification request.');
      }
    } catch {
      alert('Network error submitting verification request.');
    } finally {
      setVerifySubmitting(false);
    }
  };

  const handleCreateBusiness = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/business', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(createForm)
    });
    const d = await res.json();
    if (d.success) {
      setCreateOpen(false);
      setCreateForm({ name: '', category: 'Retail Shop', phone: '', email: '', address: '', state: '', pinCode: '', gstRegistered: false, gstin: '', description: '' });
      await loadData();
      if (d.business) {
        setActiveBusiness(d.business);
        setSelectedBusinessId(d.business._id);
      }
      window.dispatchEvent(new CustomEvent('pulse:businesses-updated'));
    } else {
      alert(d.message || 'Failed to create Business Room');
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    const res = await fetch(`/api/business/join/${encodeURIComponent(joinCode.trim())}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    const d = await res.json();
    if (d.success) {
      setJoinCode('');
      loadData();
    } else {
      alert(d.message || 'Could not join business');
    }
  };

  if (!businessOn) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 space-y-3">
        <Briefcase className="w-12 h-12 text-slate-500" />
        <div className="text-white font-bold text-lg">Business Management is Disabled</div>
        <div className="text-slate-400 text-sm">This module has been disabled by the administrator.</div>
      </div>
    );
  }

  const isOwner = activeBusiness?.myRole === 'owner';
  const isStaffOnly = activeBusiness?.myRole === 'staff';
  const isCustomerOnly = activeBusiness?.myRole === 'customer';
  const activeRoleColor = isCustomerOnly ? custColor : isStaffOnly ? staffColor : bizColor;
  const perms = activeBusiness?.myPermissions || {};
  const canTab = (key) => {
    if (!activeBusiness) return false;
    if (isOwner) return true;
    if (isCustomerOnly) return key === 'customer-portal' || key === 'comms';
    return Boolean(perms[key]);
  };

  useEffect(() => {
    if (activeBusiness?.myRole === 'customer' && activeSubTab === 'dashboard') {
      setActiveSubTab('customer-portal');
    }
  }, [activeBusiness, activeSubTab]);

  const tabs = [
    { id: 'customer-portal', label: 'My Dashboard & Invoices', icon: LayoutDashboard, show: isCustomerOnly },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, show: !isCustomerOnly && canTab('dashboard') },
    { id: 'billing', label: 'Billing', icon: Receipt, show: canTab('billing') && isFeatureEnabled('businessBillingEnabled') },
    { id: 'invoices', label: 'Invoices', icon: FileText, show: canTab('invoices') && isFeatureEnabled('businessBillingEnabled') },
    { id: 'automation', label: 'Automation & Tracker', icon: Clock, show: (canTab('billing') || canTab('invoices')) && isFeatureEnabled('businessBillingEnabled') },
    { id: 'customers', label: 'Customers', icon: Users, show: canTab('customers') && isFeatureEnabled('businessCustomersEnabled') },
    { id: 'products', label: 'Products & Stock', icon: Package, show: canTab('products') && isFeatureEnabled('businessProductsEnabled') },
    { id: 'comms', label: 'Announcements & Stories', icon: Megaphone, show: canTab('announcements') || canTab('stories') || isCustomerOnly },
    { id: 'staff', label: 'Staff', icon: UserCheck, show: canTab('staff') && isFeatureEnabled('businessStaffEnabled') },
    { id: 'reports', label: 'Reports & Export', icon: BarChart2, show: canTab('reports') },
    { id: 'settings', label: 'Settings', icon: Settings, show: canTab('settings') }
  ].filter((t) => t.show);

  return (
    <div className="flex flex-col h-full bg-[#0B0F19] text-slate-100">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-[#0B0F19] shrink-0">
        <div className="flex items-center gap-3">
          {onBack && (
            <button type="button" onClick={onBack} className="md:hidden p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div
            style={{
              backgroundColor: `${activeRoleColor}24`,
              borderColor: `${activeRoleColor}4d`,
              color: activeRoleColor
            }}
            className="w-9 h-9 rounded-xl border flex items-center justify-center"
          >
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-white text-base">
              {activeBusiness ? activeBusiness.name : 'PulseChat Business'}
            </h2>
            <p className="text-xs text-slate-400">
              {activeBusiness
                ? `${activeBusiness.businessCode} · ${activeBusiness.category}${activeBusiness.gstRegistered ? ' · GST' : ''}`
                : 'Create or manage your Business Rooms, Billing & CRM'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {businesses.length > 0 && (
            <select
              value={activeBusiness?._id || ''}
              onChange={(e) => {
                const found = businesses.find((b) => b._id === e.target.value);
                setActiveBusiness(found || null);
                setActiveSubTab(found?.myRole === 'customer' ? 'comms' : 'dashboard');
              }}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            >
              {businesses.map((b) => (
                <option key={b._id} value={b._id}>{b.name} ({b.myRole})</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleOpenCreate}
            style={canCreateBusiness ? { backgroundColor: bizColor } : undefined}
            className={`px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-90 ${
              canCreateBusiness ? '' : 'bg-amber-600 hover:bg-amber-500'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>
              {canCreateBusiness
                ? 'New Business'
                : accessInfo.businessAccess?.status === 'pending'
                  ? 'Verification Pending'
                  : 'Apply to Create'}
            </span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs (mobile only — desktop uses Left Sidebar navigation) */}
      {activeBusiness && tabs.length > 0 && (
        <div className="md:hidden px-5 py-2 border-b border-slate-800/80 bg-slate-950/60 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const activeAccent = activeRoleColor;
            const isTabActive = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id)}
                style={isTabActive ? { backgroundColor: activeAccent } : undefined}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                  isTabActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-orange-400" /></div>
        ) : !activeBusiness ? (
          <div className="max-w-md mx-auto py-12 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
              <Briefcase className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Welcome to PulseChat Business</h3>
              <p className="text-xs text-slate-400 mt-1">
                Create a Business Room to manage customers, products, inventory, GST billing, staff, and announcements.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold cursor-pointer"
            >
              {canCreateBusiness ? 'Create Your First Business Room' : 'Apply for Business Verification'}
            </button>
            <form onSubmit={handleJoinByCode} className="pt-4 border-t border-slate-800 flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Have a business invite code? Enter here..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              />
              <button type="submit" className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer">
                <Link2 className="w-3.5 h-3.5" /> Join
              </button>
            </form>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto">
            {activeSubTab === 'customer-portal' && <BusinessCustomerPortalTab business={activeBusiness} />}
            {activeSubTab === 'dashboard' && <BusinessDashboardTab business={activeBusiness} />}
            {activeSubTab === 'billing' && (
              <BusinessBillingTab
                business={activeBusiness}
                presets={presets}
                onInvoiceCreated={(inv) => setCreatedInvoicePreview(inv)}
              />
            )}
            {activeSubTab === 'invoices' && <BusinessInvoicesTab business={activeBusiness} />}
            {activeSubTab === 'automation' && <BusinessAutomationTab business={activeBusiness} />}
            {activeSubTab === 'customers' && <BusinessCustomersTab business={activeBusiness} />}
            {activeSubTab === 'products' && <BusinessProductsTab business={activeBusiness} presets={presets} />}
            {activeSubTab === 'comms' && <BusinessCommsTab business={activeBusiness} />}
            {activeSubTab === 'staff' && <BusinessStaffTab business={activeBusiness} />}
            {activeSubTab === 'reports' && <BusinessReportsTab business={activeBusiness} />}
            {activeSubTab === 'settings' && (
              <BusinessSettingsTab
                business={activeBusiness}
                presets={presets}
                onUpdated={(updated) => setActiveBusiness((prev) => ({ ...prev, ...updated }))}
              />
            )}
          </div>
        )}
      </div>

      {/* Create Business Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateBusiness} className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3 text-xs max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-white">Create Business Room</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="biz-create-name" className="block text-slate-300 font-semibold mb-1">Business Name *</label>
                <input id="biz-create-name" required placeholder="e.g. Sharma Electronics" value={createForm.name} onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label htmlFor="biz-create-cat" className="block text-slate-300 font-semibold mb-1">Industry / Category *</label>
                <select id="biz-create-cat" value={createForm.category} onChange={(e) => setCreateForm((f) => ({ ...f, category: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                  {Object.keys(presets?.industries || { 'Retail Shop': {} }).map((ind) => (
                    <option key={ind} value={ind}>{ind}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="biz-create-phone" className="block text-slate-300 font-semibold mb-1">Contact Number <span className="text-slate-500 font-normal">(optional)</span></label>
                <input id="biz-create-phone" type="tel" placeholder="+91 9876543210" value={createForm.phone} onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label htmlFor="biz-create-email" className="block text-slate-300 font-semibold mb-1">Business Email <span className="text-slate-500 font-normal">(optional)</span></label>
                <input id="biz-create-email" type="email" placeholder="billing@business.com" value={createForm.email} onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div>
                <label htmlFor="biz-create-state" className="block text-slate-300 font-semibold mb-1">State <span className="text-slate-500 font-normal">(optional)</span></label>
                <select id="biz-create-state" value={createForm.state} onChange={(e) => setCreateForm((f) => ({ ...f, state: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
                  <option value="">Select State</option>
                  {(presets?.indianStates || []).map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="biz-create-pin" className="block text-slate-300 font-semibold mb-1">PIN Code <span className="text-slate-500 font-normal">(optional)</span></label>
                <input id="biz-create-pin" placeholder="e.g. 400001" value={createForm.pinCode} onChange={(e) => setCreateForm((f) => ({ ...f, pinCode: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="biz-create-addr" className="block text-slate-300 font-semibold mb-1">Street Address <span className="text-slate-500 font-normal">(optional)</span></label>
                <input id="biz-create-addr" placeholder="Shop No. 12, Main Market" value={createForm.address} onChange={(e) => setCreateForm((f) => ({ ...f, address: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
              <label className="flex items-center gap-2 text-slate-300 sm:col-span-2 cursor-pointer">
                <input type="checkbox" checked={createForm.gstRegistered} onChange={(e) => setCreateForm((f) => ({ ...f, gstRegistered: e.target.checked }))} />
                <span>GST Registered Business</span>
              </label>
              {createForm.gstRegistered && (
                <div className="sm:col-span-2">
                  <label htmlFor="biz-create-gstin" className="block text-slate-300 font-semibold mb-1">GSTIN</label>
                  <input id="biz-create-gstin" placeholder="e.g. 27ABCDE1234F1Z5" value={createForm.gstin} onChange={(e) => setCreateForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor="biz-create-desc" className="block text-slate-300 font-semibold mb-1">Business Description <span className="text-slate-500 font-normal">(optional)</span></label>
                <textarea id="biz-create-desc" rows={2} placeholder="Brief overview of your products or services..." value={createForm.description} onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-slate-400">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer">Create Business Room</button>
            </div>
          </form>
        </div>
      )}

      {/* Business Creator Verification Modal */}
      {verifyOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Business Creator Verification</h3>
              <button type="button" onClick={() => setVerifyOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">Close</button>
            </div>

            {accessInfo.businessAccess?.status === 'pending' ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-1.5">
                <div className="font-bold">Verification Request Pending</div>
                <p className="text-amber-300/80">
                  Your request for <strong>{accessInfo.businessAccess.businessName || 'your business'}</strong> is awaiting Super Admin approval. Once approved, you will be able to create Business Rooms.
                </p>
              </div>
            ) : (
              <form onSubmit={handleRequestVerification} className="space-y-3">
                {(accessInfo.businessAccess?.status === 'rejected' || accessInfo.businessAccess?.status === 'revoked') && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300">
                    <div className="font-bold capitalize">Previous Request {accessInfo.businessAccess.status}</div>
                    {accessInfo.businessAccess.rejectionReason && (
                      <div className="mt-0.5">Reason: {accessInfo.businessAccess.rejectionReason}</div>
                    )}
                  </div>
                )}
                <p className="text-slate-400">
                  Admin approval is required before creating Business Rooms. Submit your business details below for verification.
                </p>
                <div>
                  <label htmlFor="verify-biz-name" className="block text-slate-300 font-semibold mb-1">Intended Business Name *</label>
                  <input
                    id="verify-biz-name"
                    required
                    placeholder="e.g. Sharma General Store"
                    value={verifyForm.businessName}
                    onChange={(e) => setVerifyForm((f) => ({ ...f, businessName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="verify-biz-cat" className="block text-slate-300 font-semibold mb-1">Business Category *</label>
                  <select
                    id="verify-biz-cat"
                    value={verifyForm.businessCategory}
                    onChange={(e) => setVerifyForm((f) => ({ ...f, businessCategory: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  >
                    {Object.keys(presets?.industries || { 'Retail Shop': {} }).map((ind) => (
                      <option key={ind} value={ind}>{ind}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="verify-biz-reason" className="block text-slate-300 font-semibold mb-1">Business Details / Reason <span className="text-slate-500 font-normal">(optional)</span></label>
                  <textarea
                    id="verify-biz-reason"
                    rows={3}
                    placeholder="Describe what your business sells or does..."
                    value={verifyForm.reason}
                    onChange={(e) => setVerifyForm((f) => ({ ...f, reason: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setVerifyOpen(false)} className="px-4 py-2 text-slate-400 cursor-pointer">Cancel</button>
                  <button
                    type="submit"
                    disabled={verifySubmitting}
                    className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {verifySubmitting ? 'Submitting...' : 'Submit for Approval'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {createdInvoicePreview && (
        <BusinessInvoicePreviewModal
          invoice={createdInvoicePreview}
          business={activeBusiness}
          onClose={() => setCreatedInvoicePreview(null)}
        />
      )}
    </div>
  );
};
