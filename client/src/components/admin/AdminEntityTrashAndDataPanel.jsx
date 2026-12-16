import React, { useState, useEffect, useCallback } from 'react';
import { Briefcase, Users, RotateCcw, Trash2, History, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';

const DURATION_OPTIONS = [
  { value: '1_month', label: 'Last 1 Month' },
  { value: '3_months', label: 'Last 3 Months' },
  { value: '6_months', label: 'Last 6 Months' },
  { value: '1_year', label: 'Last 1 Year' },
  { value: '2_years', label: 'Last 2 Years' },
  { value: 'all', label: 'All Data (Full History)' },
  { value: 'custom', label: 'Custom Date Range' }
];

export const AdminTrashEntitiesSection = ({ authHeaders, showMsg }) => {
  const [businesses, setBusinesses] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const loadTrashEntities = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/trash/entities', {
        headers: authHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) {
        setBusinesses(data.businesses || []);
        setGroups(data.groups || []);
      }
    } catch {}
    setLoading(false);
  }, [authHeaders]);

  useEffect(() => {
    loadTrashEntities();
  }, [loadTrashEntities]);

  const handleRestore = async (entityType, id, label) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/trash/entities/${entityType}/${id}/restore`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      showMsg?.(data.message || `${label} restored.`);
      loadTrashEntities();
    } catch {
      showMsg?.('Failed to restore.');
    } finally {
      setBusyId('');
    }
  };

  const handlePurge = async (entityType, id, label) => {
    if (!window.confirm(`Permanently delete ${entityType} "${label}" and all its records? This cannot be undone.`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/trash/entities/${entityType}/${id}/purge`, {
        method: 'DELETE',
        headers: authHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      showMsg?.(data.message || `${label} permanently deleted.`);
      loadTrashEntities();
    } catch {
      showMsg?.('Failed to permanently delete.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-[#1E1833] border border-violet-900/40 space-y-4 text-xs mt-4">
      <div className="flex items-center justify-between gap-3 border-b border-violet-900/30 pb-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span>Trashed Businesses &amp; Groups ({businesses.length + groups.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Deleted by owners/admins. Only Super Admin can restore or permanently wipe from database.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTrashEntities}
          className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {businesses.length === 0 && groups.length === 0 ? (
        <div className="text-slate-500 py-4 text-center">No trashed businesses or groups.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Businesses */}
          <div className="space-y-2">
            <div className="font-bold text-orange-300 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" /> Trashed Businesses ({businesses.length})
            </div>
            {businesses.map((b) => (
              <div key={b._id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{b.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    Owner: @{b.owner?.username || 'unknown'} · Code: {b.businessCode}
                  </div>
                  {b.deletedAt && (
                    <div className="text-[10px] text-slate-500">Trashed: {new Date(b.deletedAt).toLocaleString()}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === b._id}
                    onClick={() => handleRestore('business', b._id, b.name)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" /> Restore
                  </button>
                  <button
                    type="button"
                    disabled={busyId === b._id}
                    onClick={() => handlePurge('business', b._id, b.name)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Groups */}
          <div className="space-y-2">
            <div className="font-bold text-sky-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Trashed Groups ({groups.length})
            </div>
            {groups.map((g) => {
              const gName = g.groupDetails?.name || 'Unnamed Group';
              return (
                <div key={g._id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{gName}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Owner: @{g.groupDetails?.owner?.username || 'unknown'} · {(g.participants || []).length} members
                    </div>
                    {g.deletedAt && (
                      <div className="text-[10px] text-slate-500">Trashed: {new Date(g.deletedAt).toLocaleString()}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === g._id}
                      onClick={() => handleRestore('group', g._id, gName)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                    <button
                      type="button"
                      disabled={busyId === g._id}
                      onClick={() => handlePurge('group', g._id, gName)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminEntityDataRequestsSection = ({ authHeaders, showMsg }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [overrides, setOverrides] = useState({});
  const [busyId, setBusyId] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/entity-data-requests', {
        headers: authHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) setRequests(data.requests || []);
    } catch {}
    setLoading(false);
  }, [authHeaders]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const getOverride = (req) =>
    overrides[req._id] || {
      durationPreset: req.durationPreset || '1_year',
      dateFrom: req.dateFrom ? String(req.dateFrom).slice(0, 10) : '',
      dateTo: req.dateTo ? String(req.dateTo).slice(0, 10) : '',
      adminNote: req.adminNote || ''
    };

  const setOverrideField = (id, req, field, value) => {
    setOverrides((prev) => ({
      ...prev,
      [id]: { ...getOverride(req), [field]: value }
    }));
  };

  const handleResolve = async (req, action) => {
    setBusyId(req._id);
    const ov = getOverride(req);
    try {
      const res = await fetch(`/api/admin/entity-data-requests/${req._id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({
          action,
          durationPreset: ov.durationPreset,
          dateFrom: ov.durationPreset === 'custom' ? ov.dateFrom : null,
          dateTo: ov.durationPreset === 'custom' ? ov.dateTo : null,
          adminNote: ov.adminNote
        })
      });
      const data = await res.json();
      if (data.success) {
        showMsg?.(`Data request ${action === 'approve' ? 'approved & sent' : 'rejected'}.`);
        loadRequests();
      } else {
        showMsg?.(data.message || 'Failed to update request.');
      }
    } catch {
      showMsg?.('Network error updating request.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-[#1E1833] border border-violet-900/40 space-y-4 text-xs mt-6">
      <div className="flex items-center justify-between gap-3 border-b border-violet-900/30 pb-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-400" />
            <span>Business &amp; Group Old Data Requests ({requests.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Select data duration (All Data, 1 Year, 6 Months, Custom Range) and approve/send or reject.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {requests.length === 0 ? (
        <div className="text-slate-500 py-4 text-center">No business or group old data requests yet.</div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => {
            const ov = getOverride(r);
            return (
              <div key={r._id} className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] uppercase font-bold ${
                        r.entityType === 'business' ? 'bg-orange-500/20 text-orange-300' : 'bg-sky-500/20 text-sky-300'
                      }`}>
                        {r.entityType}
                      </span>
                      <span>{r.entityName}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Requested by @{r.requestedBy?.username || 'user'} · Categories: {(r.requestedCategories || []).join(', ')}
                    </div>
                    {r.reason && <div className="text-[11px] text-slate-300 mt-0.5">Note: "{r.reason}"</div>}
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                    r.status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : r.status === 'rejected'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {r.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Send Duration</label>
                    <select
                      value={ov.durationPreset}
                      onChange={(e) => setOverrideField(r._id, r, 'durationPreset', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  {ov.durationPreset === 'custom' && (
                    <>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">From Date</label>
                        <input
                          type="date"
                          value={ov.dateFrom}
                          onChange={(e) => setOverrideField(r._id, r, 'dateFrom', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">To Date</label>
                        <input
                          type="date"
                          value={ov.dateTo}
                          onChange={(e) => setOverrideField(r._id, r, 'dateTo', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                        />
                      </div>
                    </>
                  )}
                  <div className={ov.durationPreset === 'custom' ? 'sm:col-span-3' : 'sm:col-span-2'}>
                    <label className="block text-[10px] text-slate-400 mb-1">Admin Note / Reason</label>
                    <input
                      value={ov.adminNote}
                      onChange={(e) => setOverrideField(r._id, r, 'adminNote', e.target.value)}
                      placeholder="Optional note or rejection reason"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === r._id}
                    onClick={() => handleResolve(r, 'reject')}
                    className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 border border-rose-500/40 text-rose-300 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r._id}
                    onClick={() => handleResolve(r, 'approve')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Send Data
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
