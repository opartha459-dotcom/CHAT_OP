import React, { useState, useEffect, useCallback } from 'react';
import { History, Download, Loader2, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const DURATION_OPTIONS = [
  { value: '1_month', label: 'Last 1 Month' },
  { value: '3_months', label: 'Last 3 Months' },
  { value: '6_months', label: 'Last 6 Months' },
  { value: '1_year', label: 'Last 1 Year' },
  { value: '2_years', label: 'Last 2 Years' },
  { value: 'all', label: 'All Data (Full History)' },
  { value: 'custom', label: 'Custom Date Range' }
];

export const OldDataRequestBox = ({
  title = 'Request Old Data',
  subtitle = 'Request historical data from PulseChat Admin for a specific duration.',
  baseEndpoint,
  categories = []
}) => {
  const { token } = useAuth();
  const [durationPreset, setDurationPreset] = useState('1_year');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedCats, setSelectedCats] = useState(() => categories.map((c) => c.id));
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const loadRequests = useCallback(async () => {
    if (!baseEndpoint) return;
    setLoading(true);
    try {
      const res = await fetch(baseEndpoint, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) setRequests(data.requests || []);
    } catch {}
    setLoading(false);
  }, [baseEndpoint, token]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const toggleCat = (id) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    if (selectedCats.length === 0) {
      setMsg('Select at least one data category.');
      return;
    }
    setSubmitting(true);
    setMsg('');
    try {
      const res = await fetch(baseEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({
          durationPreset,
          dateFrom: durationPreset === 'custom' ? dateFrom : null,
          dateTo: durationPreset === 'custom' ? dateTo : null,
          categories: selectedCats,
          reason
        })
      });
      const data = await res.json();
      if (data.success) {
        setReason('');
        setMsg('Request sent to PulseChat Admin.');
        loadRequests();
      } else {
        setMsg(data.message || 'Failed to submit request.');
      }
    } catch {
      setMsg('Network error submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (reqId) => {
    try {
      const res = await fetch(`${baseEndpoint}/${reqId}/download`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success && data.exportPackage) {
        const blob = new Blob([JSON.stringify(data.exportPackage, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pulsechat-old-data-${reqId}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        setMsg(data.message || 'Download failed.');
      }
    } catch {
      setMsg('Network error downloading data.');
    }
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-bold text-white flex items-center gap-1.5">
            <History className="w-4 h-4 text-indigo-400" />
            <span>{title}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Data Duration</label>
          <select
            value={durationPreset}
            onChange={(e) => setDurationPreset(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
          >
            {DURATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Reason / Note (Optional)</label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Need last 1 year GST & audit records"
            className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
          />
        </div>
      </div>

      {durationPreset === 'custom' && (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white"
            />
          </div>
        </div>
      )}

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => {
            const active = selectedCats.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleCat(c.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                  active
                    ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-emerald-400">{msg}</span>
        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Send Old Data Request</span>
        </button>
      </div>

      {loading ? (
        <div className="text-[11px] text-slate-500">Loading requests...</div>
      ) : requests.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800">
          {requests.slice(0, 5).map((r) => (
            <div key={r._id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/80 border border-slate-800">
              <div className="min-w-0">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  {r.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  {r.status === 'pending' && <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  {r.status === 'rejected' && <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                  <span className="capitalize">{r.status}</span>
                  <span className="text-slate-400 font-normal">· {String(r.durationPreset || '1_year').replace('_', ' ')}</span>
                </div>
                {r.adminNote && <div className="text-[10px] text-slate-400 truncate">Admin: {r.adminNote}</div>}
              </div>
              {r.status === 'approved' && (
                <button
                  type="button"
                  onClick={() => handleDownload(r._id)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Download className="w-3 h-3" /> Download
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
