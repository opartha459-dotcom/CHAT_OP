import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText, Printer, CreditCard, XCircle, Megaphone, CircleDashed,
  Users, Download, Settings, Plus, Trash2, Pin, Eye, Loader2, Search, CheckCircle2,
  Upload, QrCode, Crop, RotateCcw, Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { BusinessInvoicePreviewModal } from './BusinessInvoicePreviewModal';
import { CreateStatusModal } from '../status/CreateStatusModal';
import { StoryHistorySection } from '../status/StoryHistorySection';
import { useSocket } from '../../context/SocketContext';
import { ImageCropModal } from '../common/ImageCropModal';
import { FreeAvatarPresetGrid } from '../common/GroupAvatarPicker';
import { OldDataRequestBox } from '../common/OldDataRequestBox';
import { fmtINR } from '../../utils/formatters';

// ───────────── 4. INVOICES TAB ─────────────
export const BusinessInvoicesTab = ({ business }) => {
  const { token } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [payInvoice, setPayInvoice] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'upi', referenceNumber: '' });

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await fetch(`/api/business/${business._id}/invoices?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setInvoices(data.invoices || []);
    } catch {}
    setLoading(false);
  }, [business._id, search, statusFilter, token]);

  useEffect(() => {
    const t = setTimeout(loadInvoices, 200);
    return () => clearTimeout(t);
  }, [loadInvoices]);

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    const res = await fetch(`/api/business/${business._id}/invoices/${payInvoice._id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payForm)
    });
    const data = await res.json();
    if (data.success) {
      setPayInvoice(null);
      loadInvoices();
    } else {
      alert(data.message || 'Payment failed');
    }
  };

  const handleSendReminder = async (inv) => {
    const res = await fetch(`/api/business/${business._id}/invoices/${inv._id}/send-reminder`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    const d = await res.json();
    alert(d.message || (d.success ? 'Reminder sent.' : 'Failed to send reminder.'));
  };

  const handleRevokePayment = async (inv) => {
    if (!window.confirm(`Revoke recorded payment (₹${inv.amountPaid}) on ${inv.invoiceNumber}?`)) return;
    const res = await fetch(`/api/business/${business._id}/invoices/${inv._id}/revoke-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode: 'last', reason: 'Revoked via invoice list' })
    });
    const d = await res.json();
    if (d.success) loadInvoices();
    else alert(d.message || 'Failed to revoke payment');
  };

  const handleCancel = async (inv) => {
    const reason = window.prompt(`Cancel invoice ${inv.invoiceNumber}? Reason:`);
    if (reason === null) return;
    const res = await fetch(`/api/business/${business._id}/invoices/${inv._id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason })
    });
    const data = await res.json();
    if (data.success) loadInvoices();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice # or customer..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
          />
        </div>
        {['all', 'paid', 'partially_paid', 'unpaid', 'draft', 'cancelled'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer border ${
              statusFilter === st ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-900 text-slate-400 border-slate-800'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
      ) : invoices.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
          No invoices found.
        </div>
      ) : (
        <div className="space-y-2">
          {invoices.map((inv) => (
            <div key={inv._id} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-white flex items-center gap-2">
                  <span>{inv.invoiceNumber}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 uppercase">{inv.status.replace('_', ' ')}</span>
                </div>
                <div className="text-slate-400 mt-0.5">
                  {inv.customerSnapshot?.name} · {new Date(inv.invoiceDate).toLocaleDateString()} · {inv.supplyType.replace('_', ' ')}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right mr-2">
                  <div className="font-bold text-white">{fmtINR(inv.grandTotal)}</div>
                  {inv.balanceDue > 0 && inv.status !== 'cancelled' && (
                    <div className="text-[10px] text-amber-400">Due: {fmtINR(inv.balanceDue)}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(inv)}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>View / PDF</span>
                </button>
                {inv.balanceDue > 0 && inv.status !== 'cancelled' && inv.status !== 'draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSendReminder(inv)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-indigo-300 hover:text-white font-semibold flex items-center gap-1 cursor-pointer"
                      title="Send payment reminder for this invoice without creating a new one"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>Notify</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setPayInvoice(inv); setPayForm({ amount: inv.balanceDue, method: 'upi', referenceNumber: '' }); }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Pay</span>
                    </button>
                  </>
                )}
                {Number(inv.amountPaid) > 0 && inv.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleRevokePayment(inv)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                    title="Undo / revoke mistaken payment"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Revoke Pay</span>
                  </button>
                )}
                {inv.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleCancel(inv)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Cancel Invoice"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {previewInvoice && (
        <BusinessInvoicePreviewModal
          invoice={previewInvoice}
          business={business}
          onClose={() => setPreviewInvoice(null)}
        />
      )}

      {payInvoice && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
            <h4 className="font-bold text-white text-sm">Record Payment — {payInvoice.invoiceNumber}</h4>
            <input type="number" step="0.01" required value={payForm.amount} onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <select value={payForm.method} onChange={(e) => setPayForm((p) => ({ ...p, method: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card</option>
              <option value="cheque">Cheque</option>
            </select>
            <input placeholder="Transaction / Ref ID" value={payForm.referenceNumber} onChange={(e) => setPayForm((p) => ({ ...p, referenceNumber: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayInvoice(null)} className="px-3 py-1.5 text-slate-400">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">Save Payment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ───────────── 5. BUSINESS ANNOUNCEMENTS & STORIES TAB ─────────────
export const BusinessCommsTab = ({ business }) => {
  const { token } = useAuth();
  const { socket } = useSocket();
  const [announcements, setAnnouncements] = useState([]);
  const [stories, setStories] = useState([]);
  const [annForm, setAnnForm] = useState({ title: '', content: '', category: 'notice', isPinned: false, notifyCustomers: true });
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [reuseStoryData, setReuseStoryData] = useState(null);

  const canPost = business.myRole === 'owner' || business.myPermissions?.announcements;
  const canStory = business.myRole === 'owner' || business.myPermissions?.stories;

  const loadAll = useCallback(async () => {
    try {
      const [aRes, sRes] = await Promise.all([
        fetch(`/api/business/${business._id}/announcements`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/business/${business._id}/stories`, { headers: { Authorization: `Bearer ${token}` } })
      ]);
      const [aData, sData] = await Promise.all([aRes.json(), sRes.json()]);
      if (aData.success) setAnnouncements(aData.announcements || []);
      if (sData.success) setStories(sData.stories || []);
    } catch {}
  }, [business._id, token]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!socket) return;
    const onBizDeleted = (payload) => {
      const delId = String(payload?.storyId || payload?.statusId || '');
      if (delId) {
        setStories((prev) => prev.filter((s) => String(s._id) !== delId));
      } else {
        loadAll();
      }
    };
    const onBizCreated = () => loadAll();
    socket.on('business:story_deleted', onBizDeleted);
    socket.on('business:story_created', onBizCreated);
    return () => {
      socket.off('business:story_deleted', onBizDeleted);
      socket.off('business:story_created', onBizCreated);
    };
  }, [socket, loadAll]);

  const handleCreateAnnouncement = async (e) => {
    e.preventDefault();
    const res = await fetch(`/api/business/${business._id}/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(annForm)
    });
    const d = await res.json();
    if (d.success) {
      setAnnForm({ title: '', content: '', category: 'notice', isPinned: false, notifyCustomers: true });
      loadAll();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
      {/* Announcements */}
      <div className="space-y-3">
        <h3 className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-indigo-400" />
          <span>Business Announcements</span>
        </h3>
        {canPost && (
          <form onSubmit={handleCreateAnnouncement} className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <input required placeholder="Announcement Title" value={annForm.title} onChange={(e) => setAnnForm((f) => ({ ...f, title: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <textarea required rows={2} placeholder="Write notice, offer, or update..." value={annForm.content} onChange={(e) => setAnnForm((f) => ({ ...f, content: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-slate-300">
                <input type="checkbox" checked={annForm.isPinned} onChange={(e) => setAnnForm((f) => ({ ...f, isPinned: e.target.checked }))} />
                <span>Pin</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-300">
                <input type="checkbox" checked={annForm.notifyCustomers} onChange={(e) => setAnnForm((f) => ({ ...f, notifyCustomers: e.target.checked }))} />
                <span>Notify Customers</span>
              </label>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Publish</button>
            </div>
          </form>
        )}
        <div className="space-y-2">
          {announcements.map((a) => (
            <div key={a._id} className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-1">
              <div className="flex items-center justify-between">
                <div className="font-bold text-white flex items-center gap-1.5">
                  {a.isPinned && <Pin className="w-3 h-3 text-amber-400" />}
                  <span>{a.title}</span>
                </div>
                {canPost && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/business/${business._id}/announcements/${a._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
                      loadAll();
                    }}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-slate-300">{a.content}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Business Stories */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <CircleDashed className="w-4 h-4 text-orange-400" />
            <span>Business Stories</span>
          </h3>
          {canStory && (
            <button
              type="button"
              onClick={() => setStoryModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Business Story</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {stories.map((st) => (
            <div
              key={st._id}
              onClick={async () => {
                await fetch(`/api/business/${business._id}/stories/${st._id}/view`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
                loadAll();
              }}
              style={{ background: st.style?.background || st.backgroundColor || '#1e1b4b' }}
              className="p-4 rounded-2xl border border-slate-700/60 space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                {st.offerBadge ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px]">{st.offerBadge}</span>
                ) : <span />}
                <span className="px-2 py-0.5 rounded-full bg-black/40 text-slate-200 text-[10px] capitalize">
                  {(st.visibility || 'only_customers').replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-white font-medium">{st.text}</p>
              <div className="flex items-center justify-between text-[10px] text-slate-200/80">
                <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {st.views?.length || 0} views</span>
                {canStory && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await fetch(`/api/business/${business._id}/stories/${st._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
                      loadAll();
                    }}
                    className="text-rose-200 hover:text-white cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <StoryHistorySection
          mode="business"
          businessId={business._id}
          title="Business Story History"
          onReuse={(st) => {
            setReuseStoryData(st);
            setStoryModalOpen(true);
          }}
        />
      </div>

      <CreateStatusModal
        isOpen={storyModalOpen}
        onClose={() => {
          setStoryModalOpen(false);
          setReuseStoryData(null);
        }}
        businessId={business._id}
        businessName={business.name}
        initialData={reuseStoryData}
        onStatusCreated={() => loadAll()}
      />
    </div>
  );
};

// ───────────── 6. STAFF TAB ─────────────
const DEFAULT_STAFF_PERMS = {
  dashboard: true,
  customers: true,
  billing: true,
  invoices: true,
  products: false,
  inventory: false,
  payments: true,
  announcements: false,
  stories: false,
  reports: false,
  settings: false,
  staff: false
};

const EMPTY_STAFF_PERMS = Object.keys(DEFAULT_STAFF_PERMS).reduce((acc, k) => {
  acc[k] = false;
  return acc;
}, {});

export const BusinessStaffTab = ({ business }) => {
  const { token } = useAuth();
  const [members, setMembers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [matches, setMatches] = useState([]);
  const [title, setTitle] = useState('Billing Staff');
  const [perms, setPerms] = useState(DEFAULT_STAFF_PERMS);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editPerms, setEditPerms] = useState(EMPTY_STAFF_PERMS);
  const [savingEdit, setSavingEdit] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadStaff = useCallback(async () => {
    const res = await fetch(`/api/business/${business._id}/staff`, { headers: { Authorization: `Bearer ${token}` } });
    const d = await res.json();
    if (d.success) {
      setMembers(d.members || []);
      setLogs(d.logs || []);
    }
  }, [business._id, token]);

  useEffect(() => { loadStaff(); }, [loadStaff]);

  useEffect(() => {
    if (userSearch.trim().length < 2) { setMatches([]); return; }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/users/search?query=${encodeURIComponent(userSearch.trim())}&businessId=${encodeURIComponent(business._id)}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = await res.json();
      if (d.success) setMatches(d.users || []);
    }, 250);
    return () => clearTimeout(t);
  }, [userSearch, token]);

  const addStaff = async (userId) => {
    setFeedback(null);
    const res = await fetch(`/api/business/${business._id}/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ userId, title, permissions: perms })
    });
    const d = await res.json();
    if (d.success) {
      setUserSearch('');
      setMatches([]);
      setFeedback({ type: 'success', text: 'Staff member added.' });
      loadStaff();
    } else {
      setFeedback({ type: 'error', text: d.message || 'Failed to add staff member.' });
    }
  };

  const startEdit = (member) => {
    setFeedback(null);
    setEditingMemberId(member._id);
    setEditTitle(member.title || 'Staff Member');
    setEditStatus(member.status || 'active');
    setEditPerms({ ...EMPTY_STAFF_PERMS, ...(member.permissions || {}) });
  };

  const cancelEdit = () => {
    setEditingMemberId(null);
    setSavingEdit(false);
  };

  const saveEdit = async (memberId) => {
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/business/${business._id}/staff/${memberId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: editTitle, status: editStatus, permissions: editPerms })
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        setFeedback({ type: 'error', text: d.message || 'Failed to update staff member.' });
      } else {
        setEditingMemberId(null);
        setFeedback({ type: 'success', text: 'Staff member updated.' });
        loadStaff();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while updating staff member.' });
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {feedback && (
        <div className={`px-3 py-2 rounded-xl border ${feedback.type === 'error' ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'}`}>
          {feedback.text}
        </div>
      )}

      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
        <h4 className="font-bold text-white">Invite PulseChat User as Staff</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input placeholder="Search user by username..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
          <input placeholder="Staff Role Title" value={title} onChange={(e) => setTitle(e.target.value)} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] text-slate-300">
          {Object.keys(perms).map((k) => (
            <label key={k} className="flex items-center gap-1.5 capitalize cursor-pointer">
              <input type="checkbox" checked={perms[k]} onChange={(e) => setPerms((p) => ({ ...p, [k]: e.target.checked }))} />
              <span>{k}</span>
            </label>
          ))}
        </div>
        {matches.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {matches.map((u) => (
              <button key={u._id} type="button" onClick={() => addStaff(u._id)} className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer">
                <span>+ Add @{u.username}</span>
                <span className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] uppercase">
                  {u.businessRole || u.role || 'user'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {members.map((m) => {
          const isEditing = editingMemberId === m._id;
          const activePerms = Object.entries(m.permissions || {}).filter(([, val]) => Boolean(val)).map(([k]) => k);
          return (
            <div key={m._id} className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-white flex flex-wrap items-center gap-1.5">
                    <span>{m.user?.nickname || m.user?.username}</span>
                    <span className="text-indigo-400">({m.role})</span>
                    {m.role !== 'owner' && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] capitalize ${m.status === 'suspended' ? 'bg-rose-500/15 text-rose-300' : m.status === 'invited' ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {m.status || 'active'}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-400">{m.title}</div>
                  {m.role !== 'owner' && !isEditing && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {activePerms.length > 0 ? activePerms.map((p) => (
                        <span key={p} className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] capitalize">
                          {p}
                        </span>
                      )) : (
                        <span className="text-[10px] text-slate-500">No permissions assigned</span>
                      )}
                    </div>
                  )}
                </div>
                {m.role !== 'owner' && (
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => (isEditing ? cancelEdit() : startEdit(m))}
                      className="text-indigo-400 hover:underline cursor-pointer"
                    >
                      {isEditing ? 'Cancel' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/business/${business._id}/staff/${m._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
                        if (isEditing) cancelEdit();
                        loadStaff();
                      }}
                      className="text-rose-400 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {isEditing && (
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      placeholder="Staff Role Title"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="active">Active</option>
                      <option value="invited">Invited</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] text-slate-300">
                    {Object.keys(DEFAULT_STAFF_PERMS).map((k) => (
                      <label key={k} className="flex items-center gap-1.5 capitalize cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(editPerms[k])}
                          onChange={(e) => setEditPerms((p) => ({ ...p, [k]: e.target.checked }))}
                        />
                        <span>{k}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => saveEdit(m._id)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                    >
                      {savingEdit ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ───────────── 7. REPORTS & EXPORTS TAB ─────────────
export const BusinessReportsTab = ({ business }) => {
  const { token } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const downloadExport = async (dataset, format) => {
    const params = new URLSearchParams({ dataset, format });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const res = await fetch(`/api/business/${business._id}/export?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.message || 'Export failed');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${business.name.replace(/[^a-z0-9]/gi, '_')}_${dataset}.${format === 'excel' ? 'xls' : 'csv'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center gap-3">
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">From Date</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        </div>
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">To Date</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          { key: 'invoices', title: 'Invoices & Sales Report', desc: 'All invoices, payment status, taxable, and balance due' },
          { key: 'gst_summary', title: 'Indian GST Summary', desc: 'CGST, SGST, IGST, supply type, and customer GSTIN' },
          { key: 'customers', title: 'Customer List & Balances', desc: 'CRM contacts, total purchases, and outstanding dues' },
          { key: 'products', title: 'Products & Inventory', desc: 'SKU, HSN/SAC, prices, GST rates, and current stock' }
        ].map((r) => (
          <div key={r.key} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between gap-3">
            <div>
              <div className="font-bold text-white text-sm">{r.title}</div>
              <div className="text-slate-400 mt-0.5">{r.desc}</div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadExport(r.key, 'excel')} className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Excel (.xls)
              </button>
              <button type="button" onClick={() => downloadExport(r.key, 'csv')} className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ───────────── 8. BUSINESS SETTINGS TAB ─────────────
export const BusinessSettingsTab = ({ business, onUpdated, presets }) => {
  const { token } = useAuth();
  const { isFeatureEnabled, refreshFeatureFlags } = useFeatureFlags();
  const upiQrEnabled = isFeatureEnabled('businessUpiQrEnabled');
  const [form, setForm] = useState({
    name: business.name || '',
    legalName: business.legalName || '',
    logo: business.logo || '',
    phone: business.phone || '',
    email: business.email || '',
    address: business.address || '',
    state: business.state || '',
    pinCode: business.pinCode || '',
    gstRegistered: Boolean(business.gstRegistered),
    gstin: business.gstin || '',
    joinMode: business.joinMode || 'invite_only',
    invoiceSettings: {
      prefix: business.invoiceSettings?.prefix || 'INV',
      accentColor: business.invoiceSettings?.accentColor || '#4f46e5',
      termsAndConditions: business.invoiceSettings?.termsAndConditions || '',
      footerText: business.invoiceSettings?.footerText || '',
      paymentInstructions: business.invoiceSettings?.paymentInstructions || '',
      upiQrUrl: business.invoiceSettings?.upiQrUrl || '',
      upiQrHistory: Array.from(new Set([
        ...(business.invoiceSettings?.upiQrUrl ? [business.invoiceSettings.upiQrUrl] : []),
        ...(Array.isArray(business.invoiceSettings?.upiQrHistory) ? business.invoiceSettings.upiQrHistory : [])
      ].filter(Boolean))),
      upiQrTransform: {
        scale: Number(business.invoiceSettings?.upiQrTransform?.scale) || 1,
        rotation: Number(business.invoiceSettings?.upiQrTransform?.rotation) || 0,
        offsetX: Number(business.invoiceSettings?.upiQrTransform?.offsetX) || 0,
        offsetY: Number(business.invoiceSettings?.upiQrTransform?.offsetY) || 0
      },
      upiId: business.invoiceSettings?.upiId || ''
    }
  });
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [upiError, setUpiError] = useState('');
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState('');
  const [logoCropOpen, setLogoCropOpen] = useState(false);
  const [logoCropSrc, setLogoCropSrc] = useState('');
  const [cleanTargets, setCleanTargets] = useState(['invoices', 'payments', 'inventory', 'announcements', 'stories', 'audit_logs']);
  const [cleaning, setCleaning] = useState(false);
  const [cleanMsg, setCleanMsg] = useState('');
  const [deletingBiz, setDeletingBiz] = useState(false);

  const handleCleanBusiness = async () => {
    if (cleanTargets.length === 0) return;
    if (!window.confirm('Clean selected business history records?')) return;
    setCleaning(true);
    setCleanMsg('');
    try {
      const res = await fetch(`/api/business/${business._id}/clean`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ targets: cleanTargets })
      });
      const d = await res.json();
      setCleanMsg(d.message || (d.success ? 'History cleaned.' : 'Failed to clean history.'));
    } catch {
      setCleanMsg('Failed to clean history.');
    } finally {
      setCleaning(false);
    }
  };

  const handleMoveBusinessToTrash = async () => {
    if (!window.confirm(`Move "${business.name}" to Trash DB? Only PulseChat Super Admin can permanently delete or restore it.`)) return;
    setDeletingBiz(true);
    try {
      const res = await fetch(`/api/business/${business._id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: 'Moved to Trash by owner' })
      });
      const d = await res.json();
      if (d.success) {
        window.location.reload();
      } else {
        setSaveError(d.message || 'Failed to move business to Trash.');
      }
    } catch {
      setSaveError('Failed to move business to Trash.');
    } finally {
      setDeletingBiz(false);
    }
  };
  const [cssAdjustOpen, setCssAdjustOpen] = useState(false);
  const [draftTransform, setDraftTransform] = useState({ scale: 1, rotation: 0, offsetX: 0, offsetY: 0 });

  useEffect(() => {
    refreshFeatureFlags?.();
  }, [refreshFeatureFlags]);

  const handleUpiQrFileSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUpiError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSrc(reader.result);
        setCropModalOpen(true);
      }
    };
    reader.onerror = () => setUpiError('Failed to read selected image file.');
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    const res = await fetch(`/api/business/${business._id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(form)
    });
    const d = await res.json();
    if (d.success) {
      setSaved(true);
      onUpdated?.(d.business);
      setTimeout(() => setSaved(false), 2500);
    } else {
      if (res.status === 403) refreshFeatureFlags?.();
      setSaveError(d.message || 'Failed to save settings');
    }
  };

  return (
    <form onSubmit={handleSave} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <h4 className="font-bold text-white text-sm">Business Profile & Invoice Customization</h4>
        {saved && <span className="text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Saved</span>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input required placeholder="Business Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <input placeholder="Legal Name" value={form.legalName} onChange={(e) => setForm((f) => ({ ...f, legalName: e.target.value }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <input placeholder="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <input placeholder="Email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <select value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
          <option value="">Select State</option>
          {(presets?.indianStates || []).map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
        </select>
        <input placeholder="PIN Code" value={form.pinCode} onChange={(e) => setForm((f) => ({ ...f, pinCode: e.target.value }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <input placeholder="Address" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <label className="flex items-center gap-2 text-slate-300">
          <input type="checkbox" checked={form.gstRegistered} onChange={(e) => setForm((f) => ({ ...f, gstRegistered: e.target.checked }))} />
          <span>GST Registered</span>
        </label>
        {form.gstRegistered && (
          <input placeholder="GSTIN" value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        )}
        <input placeholder="Invoice Prefix (e.g. INV)" value={form.invoiceSettings.prefix} onChange={(e) => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, prefix: e.target.value.toUpperCase() } }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <input placeholder="Payment Instructions (UPI / Bank)" value={form.invoiceSettings.paymentInstructions} onChange={(e) => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, paymentInstructions: e.target.value } }))} className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
        <input placeholder="Terms & Conditions" value={form.invoiceSettings.termsAndConditions} onChange={(e) => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, termsAndConditions: e.target.value } }))} className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
      </div>

      {/* Business Logo Picker (Free Avatars + Load More + Upload) */}
      <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            {form.logo ? (
              <img src={form.logo} alt="Business Logo" className="w-10 h-10 rounded-xl object-cover bg-slate-900 border border-slate-700" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-300 flex items-center justify-center font-bold">
                {form.name?.[0] || 'B'}
              </div>
            )}
            <div>
              <div className="font-semibold text-white">Business Logo</div>
              <div className="text-[11px] text-slate-400">Pick a free logo below or upload your own</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="biz-settings-logo-file"
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Logo
            </label>
            <input
              id="biz-settings-logo-file"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    setLogoCropSrc(reader.result);
                    setLogoCropOpen(true);
                  }
                };
                reader.readAsDataURL(file);
              }}
            />
            {form.logo && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, logo: '' }))}
                className="text-rose-400 hover:text-rose-300 text-[11px] cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        <FreeAvatarPresetGrid
          value={form.logo}
          onSelect={(url) => setForm((f) => ({ ...f, logo: url }))}
          title="Free Business Logos (Click to select)"
          preferredStyle="shapes"
          columnsClass="grid-cols-4 sm:grid-cols-8"
          maxHeightClass="max-h-36"
        />
      </div>

      {upiQrEnabled ? (
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-orange-400" />
              UPI Payment QR on Invoices
            </span>
            {form.invoiceSettings.upiQrUrl && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDraftTransform({
                      scale: Number(form.invoiceSettings.upiQrTransform?.scale) || 1,
                      rotation: Number(form.invoiceSettings.upiQrTransform?.rotation) || 0,
                      offsetX: Number(form.invoiceSettings.upiQrTransform?.offsetX) || 0,
                      offsetY: Number(form.invoiceSettings.upiQrTransform?.offsetY) || 0
                    });
                    setCssAdjustOpen(true);
                  }}
                  className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                  title="Adjust zoom, rotation & position with CSS without re-uploading"
                >
                  <Crop className="w-3.5 h-3.5" /> Crop / Adjust (CSS)
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, upiQrUrl: '' } }))}
                  className="text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove QR
                </button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div className="space-y-2">
              <div>
                <label htmlFor="biz-upi-id" className="block text-[11px] text-slate-400 mb-1">UPI ID (Optional, shown under QR)</label>
                <input
                  id="biz-upi-id"
                  placeholder="e.g. myshop@okicici"
                  value={form.invoiceSettings.upiId}
                  onChange={(e) => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, upiId: e.target.value } }))}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label htmlFor="biz-upi-qr-file" className="block text-[11px] text-slate-400 mb-1">Upload UPI QR Image (with Crop &amp; Rotate)</label>
                <label
                  htmlFor="biz-upi-qr-file"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose &amp; Crop QR Image</span>
                </label>
                <input id="biz-upi-qr-file" type="file" accept="image/*" onChange={handleUpiQrFileSelect} className="hidden" />
              </div>
              <div>
                <label htmlFor="biz-upi-qr-url" className="block text-[11px] text-slate-400 mb-1">Or Paste QR Image URL</label>
                <input
                  id="biz-upi-qr-url"
                  placeholder="https://..."
                  value={form.invoiceSettings.upiQrUrl}
                  onChange={(e) => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, upiQrUrl: e.target.value } }))}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                />
              </div>
              {upiError && <div className="text-rose-400 text-[11px]">{upiError}</div>}
            </div>
            <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-slate-900 border border-slate-800 min-h-[130px]">
              {form.invoiceSettings.upiQrUrl ? (
                <div className="w-28 h-28 rounded bg-white p-1 overflow-hidden flex items-center justify-center">
                  <img
                    src={form.invoiceSettings.upiQrUrl}
                    alt="Business UPI QR"
                    className="w-full h-full object-contain transition-transform"
                    style={{
                      transform: `translate(${form.invoiceSettings.upiQrTransform?.offsetX || 0}%, ${form.invoiceSettings.upiQrTransform?.offsetY || 0}%) scale(${form.invoiceSettings.upiQrTransform?.scale || 1}) rotate(${form.invoiceSettings.upiQrTransform?.rotation || 0}deg)`
                    }}
                  />
                </div>
              ) : (
                <div className="text-center text-slate-500 space-y-1">
                  <QrCode className="w-8 h-8 mx-auto opacity-40" />
                  <div>No UPI QR uploaded</div>
                </div>
              )}
            </div>
          </div>
          {form.invoiceSettings.upiQrHistory?.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-300">
                Recent Uploaded UPI QR Images (Click to reuse)
              </div>
              <div className="flex flex-wrap gap-2">
                {form.invoiceSettings.upiQrHistory.map((qrUrl) => {
                  const isActive = form.invoiceSettings.upiQrUrl === qrUrl;
                  return (
                    <div
                      key={qrUrl}
                      className={`relative group rounded-lg border p-1 bg-white transition ${
                        isActive ? 'border-orange-500 ring-2 ring-orange-500/40' : 'border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, invoiceSettings: { ...f.invoiceSettings, upiQrUrl: qrUrl } }))}
                        className="block cursor-pointer"
                        title={isActive ? 'Currently selected' : 'Use this UPI QR image'}
                      >
                        <img src={qrUrl} alt="Saved UPI QR" className="w-14 h-14 object-contain rounded" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            invoiceSettings: {
                              ...f.invoiceSettings,
                              upiQrHistory: f.invoiceSettings.upiQrHistory.filter((u) => u !== qrUrl),
                              upiQrUrl: f.invoiceSettings.upiQrUrl === qrUrl ? '' : f.invoiceSettings.upiQrUrl
                            }
                          }))
                        }
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        title="Remove from history"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800 text-slate-400 text-[11px]">
          UPI QR upload and display on invoices is currently disabled by PulseChat Admin.
        </div>
      )}

      {saveError && <div className="text-rose-400 text-xs">{saveError}</div>}
      <div className="flex justify-end">
        <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer">Save Business Settings</button>
      </div>

      {/* Old Business Data Request (with Duration) */}
      <OldDataRequestBox
        title="Request Old Business Data"
        subtitle="Request historical invoices, customers, products, or payments from PulseChat Admin for a specific duration."
        baseEndpoint={`/api/business/${business._id}/old-data-requests`}
        categories={[
          { id: 'invoices', label: 'Invoices' },
          { id: 'customers', label: 'Customers' },
          { id: 'products', label: 'Products' },
          { id: 'payments', label: 'Payments' },
          { id: 'inventory', label: 'Inventory Logs' },
          { id: 'audit_logs', label: 'Audit Logs' }
        ]}
      />

      {/* Clean & Delete Business (Automatically moves to Trash DB) */}
      <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-900/40 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-bold text-rose-300 flex items-center gap-1.5">
            <Trash2 className="w-4 h-4" />
            <span>Clean &amp; Delete Business</span>
          </div>
          <p className="text-[11px] text-rose-200/75 mt-0.5">
            Automatically moves this business and its history to Trash DB. Only PulseChat Super Admin can restore or permanently delete it.
          </p>
        </div>
        <button
          type="button"
          disabled={deletingBiz}
          onClick={handleMoveBusinessToTrash}
          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50 shrink-0"
        >
          {deletingBiz ? 'Moving to Trash...' : 'Clean & Delete Business'}
        </button>
      </div>
      <ImageCropModal
        isOpen={logoCropOpen}
        onClose={() => {
          setLogoCropOpen(false);
          setLogoCropSrc('');
        }}
        imageSrc={logoCropSrc}
        initialAspectRatio="1:1"
        token={token}
        uploadEndpoint="/api/users/upload"
        title="Crop Business Logo"
        onCropComplete={(finalUrl) => setForm((f) => ({ ...f, logo: finalUrl }))}
      />
      <ImageCropModal
        isOpen={cropModalOpen}
        onClose={() => {
          setCropModalOpen(false);
          setCropSrc('');
          refreshFeatureFlags?.();
        }}
        imageSrc={cropSrc}
        initialAspectRatio="1:1"
        token={token}
        uploadEndpoint="/api/users/upload?purpose=upi_qr"
        title="Crop & Edit UPI QR"
        onCropComplete={(finalUrl) => {
          setForm((f) => ({
            ...f,
            invoiceSettings: {
              ...f.invoiceSettings,
              upiQrUrl: finalUrl,
              upiQrTransform: { scale: 1, rotation: 0, offsetX: 0, offsetY: 0 },
              upiQrHistory: [finalUrl, ...(f.invoiceSettings.upiQrHistory || [])]
                .filter((u, idx, arr) => u && arr.indexOf(u) === idx)
                .slice(0, 20)
            }
          }));
        }}
      />
      {cssAdjustOpen && form.invoiceSettings.upiQrUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setCssAdjustOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 text-xs text-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Adjust UPI QR Display (No Re-upload)</h4>
              <button type="button" onClick={() => setCssAdjustOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="flex justify-center">
              <div className="w-48 h-48 rounded-xl bg-white p-2 overflow-hidden flex items-center justify-center border border-slate-700">
                <img
                  src={form.invoiceSettings.upiQrUrl}
                  alt="UPI QR Adjust Preview"
                  className="w-full h-full object-contain"
                  style={{
                    transform: `translate(${draftTransform.offsetX}%, ${draftTransform.offsetY}%) scale(${draftTransform.scale}) rotate(${draftTransform.rotation}deg)`
                  }}
                />
              </div>
            </div>
            <div className="space-y-2.5">
              <div>
                <label htmlFor="qr-css-scale" className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Zoom</span>
                  <span>{Number(draftTransform.scale).toFixed(2)}x</span>
                </label>
                <input
                  id="qr-css-scale"
                  type="range"
                  min="0.6"
                  max="2.5"
                  step="0.05"
                  value={draftTransform.scale}
                  onChange={(e) => setDraftTransform((t) => ({ ...t, scale: Number(e.target.value) }))}
                  className="w-full accent-orange-500"
                />
              </div>
              <div>
                <label htmlFor="qr-css-rotate" className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Rotation</span>
                  <span>{draftTransform.rotation}°</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftTransform((t) => ({ ...t, rotation: (t.rotation - 90) % 360 }))}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
                  >
                    -90°
                  </button>
                  <input
                    id="qr-css-rotate"
                    type="range"
                    min="-180"
                    max="180"
                    step="1"
                    value={draftTransform.rotation}
                    onChange={(e) => setDraftTransform((t) => ({ ...t, rotation: Number(e.target.value) }))}
                    className="flex-1 accent-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftTransform((t) => ({ ...t, rotation: (t.rotation + 90) % 360 }))}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
                  >
                    +90°
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="qr-css-x" className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Horizontal</span>
                    <span>{draftTransform.offsetX}%</span>
                  </label>
                  <input
                    id="qr-css-x"
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    value={draftTransform.offsetX}
                    onChange={(e) => setDraftTransform((t) => ({ ...t, offsetX: Number(e.target.value) }))}
                    className="w-full accent-orange-500"
                  />
                </div>
                <div>
                  <label htmlFor="qr-css-y" className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Vertical</span>
                    <span>{draftTransform.offsetY}%</span>
                  </label>
                  <input
                    id="qr-css-y"
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    value={draftTransform.offsetY}
                    onChange={(e) => setDraftTransform((t) => ({ ...t, offsetY: Number(e.target.value) }))}
                    className="w-full accent-orange-500"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDraftTransform({ scale: 1, rotation: 0, offsetX: 0, offsetY: 0 })}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                Reset
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCssAdjustOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      invoiceSettings: { ...f.invoiceSettings, upiQrTransform: draftTransform }
                    }));
                    setCssAdjustOpen(false);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
