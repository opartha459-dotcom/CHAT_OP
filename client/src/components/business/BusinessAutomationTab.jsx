import React, { useState, useEffect, useCallback } from 'react';
import {
  Clock, Play, Plus, Trash2, CheckCircle2, AlertCircle, Search,
  ToggleLeft, ToggleRight, Users, Calendar, CreditCard, Loader2, RefreshCw, Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const fmtINR = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const getCurrentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const BusinessAutomationTab = ({ business }) => {
  const { token } = useAuth();
  const [subTab, setSubTab] = useState('tracker'); // 'tracker' | 'rules'

  // Payment Tracker State
  const [month, setMonth] = useState(getCurrentMonthStr);
  const [trackerFilter, setTrackerFilter] = useState('all'); // 'all' | 'paid' | 'partial' | 'unpaid'
  const [trackerSearch, setTrackerSearch] = useState('');
  const [trackerSummary, setTrackerSummary] = useState(null);
  const [trackerRows, setTrackerRows] = useState([]);
  const [loadingTracker, setLoadingTracker] = useState(true);
  const [payModalRow, setPayModalRow] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('upi');

  // Automation Rules State
  const [rules, setRules] = useState([]);
  const [ruleFilter, setRuleFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [loadingRules, setLoadingRules] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [custSearch, setCustSearch] = useState('');
  const [creatingRule, setCreatingRule] = useState(false);
  const [busyRuleId, setBusyRuleId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [ruleForm, setRuleForm] = useState({
    title: '',
    actionMode: 'create_invoice',
    targetInvoiceDate: new Date().toISOString().slice(0, 10),
    customerInvoices: [],
    frequency: 'monthly',
    intervalDays: 30,
    nextRunAt: '',
    autoNotifyCustomer: true,
    isActive: true,
    notes: '',
    customers: [],
    items: [{ name: 'Monthly Electricity Share', quantity: 1, unit: 'MONTH', unitPrice: '', gstRate: 0 }]
  });
  const [eligibleGroups, setEligibleGroups] = useState([]);
  const [loadingEligible, setLoadingEligible] = useState(false);

  const showNotice = (text, type = 'success') => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadTracker = useCallback(async () => {
    setLoadingTracker(true);
    try {
      const res = await fetch(`/api/business/${business._id}/payment-tracker?month=${encodeURIComponent(month)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setTrackerSummary(data.summary || null);
        setTrackerRows(data.rows || []);
      }
    } catch {}
    setLoadingTracker(false);
  }, [business._id, month, token]);

  const loadRules = useCallback(async () => {
    setLoadingRules(true);
    try {
      const res = await fetch(`/api/business/${business._id}/automation`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setRules(data.rules || []);
    } catch {}
    setLoadingRules(false);
  }, [business._id, token]);

  const loadCustomers = useCallback(async (q = '') => {
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (q.trim()) params.set('search', q.trim());
      const res = await fetch(`/api/business/${business._id}/customers?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setCustomers(data.customers || []);
    } catch {}
  }, [business._id, token]);

  useEffect(() => {
    loadTracker();
  }, [loadTracker]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  useEffect(() => {
    const t = setTimeout(() => loadCustomers(custSearch), 200);
    return () => clearTimeout(t);
  }, [custSearch, loadCustomers]);

  const loadEligibleInvoices = useCallback(async (dateStr) => {
    setLoadingEligible(true);
    try {
      const qs = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
      const res = await fetch(`/api/business/${business._id}/automation/eligible-invoices${qs}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setEligibleGroups(data.groups || []);
      } else {
        setEligibleGroups([]);
      }
    } catch {
      setEligibleGroups([]);
    } finally {
      setLoadingEligible(false);
    }
  }, [business._id, token]);

  useEffect(() => {
    if (ruleForm.actionMode === 'notify_only') {
      loadEligibleInvoices(ruleForm.targetInvoiceDate);
    }
  }, [ruleForm.actionMode, ruleForm.targetInvoiceDate, loadEligibleInvoices]);

  const toggleEligibleInvoice = (customerId, invoiceId, checked) => {
    setRuleForm((f) => {
      const prevMappings = Array.isArray(f.customerInvoices) ? f.customerInvoices : [];
      const nextMappings = checked
        ? [...prevMappings.filter((m) => !(m.customer === customerId && m.invoice === invoiceId)), { customer: customerId, invoice: invoiceId }]
        : prevMappings.filter((m) => !(m.customer === customerId && m.invoice === invoiceId));
      const nextCustomers = Array.from(new Set(nextMappings.map((m) => m.customer)));
      return { ...f, customerInvoices: nextMappings, customers: nextCustomers };
    });
  };

  const selectAllEligible = () => {
    const allMappings = [];
    const allCustomerIds = [];
    for (const grp of eligibleGroups) {
      const cid = grp.customer?._id;
      if (!cid) continue;
      allCustomerIds.push(cid);
      for (const inv of grp.invoices || []) {
        allMappings.push({ customer: cid, invoice: inv._id });
      }
    }
    setRuleForm((f) => ({
      ...f,
      customers: Array.from(new Set(allCustomerIds)),
      customerInvoices: allMappings
    }));
  };

  const handleRecordQuickPayment = async (e) => {
    e.preventDefault();
    if (!payModalRow?.latestInvoice?._id) return;
    try {
      const res = await fetch(`/api/business/${business._id}/invoices/${payModalRow.latestInvoice._id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount: Number(payAmount), method: payMethod })
      });
      const data = await res.json();
      if (data.success) {
        setPayModalRow(null);
        setPayAmount('');
        showNotice('Payment recorded successfully.');
        loadTracker();
      } else {
        showNotice(data.message || 'Failed to record payment.', 'error');
      }
    } catch {
      showNotice('Network error recording payment.', 'error');
    }
  };

  const handleCreateRule = async (e) => {
    e.preventDefault();
    if (ruleForm.customers.length === 0) {
      showNotice('Please select at least one customer.', 'error');
      return;
    }
    setCreatingRule(true);
    try {
      const payload = {
        ...ruleForm,
        items: ruleForm.items.map((it) => ({
          ...it,
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          gstRate: Number(it.gstRate) || 0
        }))
      };
      const res = await fetch(`/api/business/${business._id}/automation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showNotice(
          ruleForm.actionMode === 'notify_only'
            ? 'Reminder automation created.'
            : 'Recurring invoice automation created.'
        );
        setRuleForm({
          title: '',
          actionMode: 'create_invoice',
          targetInvoiceDate: new Date().toISOString().slice(0, 10),
          customerInvoices: [],
          frequency: 'monthly',
          intervalDays: 30,
          nextRunAt: '',
          autoNotifyCustomer: true,
          isActive: true,
          notes: '',
          customers: [],
          items: [{ name: 'Monthly Bill', quantity: 1, unit: 'MONTH', unitPrice: '', gstRate: 0 }]
        });
        loadRules();
      } else {
        showNotice(data.message || 'Failed to create rule.', 'error');
      }
    } catch {
      showNotice('Network error.', 'error');
    } finally {
      setCreatingRule(false);
    }
  };

  const toggleRuleActive = async (rule) => {
    setBusyRuleId(rule._id);
    try {
      const res = await fetch(`/api/business/${business._id}/automation/${rule._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isActive: !rule.isActive })
      });
      const data = await res.json();
      if (data.success) {
        showNotice(`Rule "${rule.title}" ${!rule.isActive ? 'enabled' : 'disabled'}.`);
        loadRules();
      }
    } catch {}
    setBusyRuleId(null);
  };

  const runRuleNow = async (rule) => {
    setBusyRuleId(rule._id);
    try {
      const res = await fetch(`/api/business/${business._id}/automation/${rule._id}/run-now`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        showNotice(data.message || 'Invoices generated and sent!');
        loadRules();
        loadTracker();
      } else {
        showNotice(data.message || 'Failed to run rule.', 'error');
      }
    } catch {
      showNotice('Network error.', 'error');
    }
    setBusyRuleId(null);
  };

  const deleteRule = async (ruleId) => {
    if (!window.confirm('Delete this automation rule?')) return;
    setBusyRuleId(ruleId);
    try {
      const res = await fetch(`/api/business/${business._id}/automation/${ruleId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        showNotice('Rule deleted.');
        loadRules();
      }
    } catch {}
    setBusyRuleId(null);
  };

  const filteredRows = trackerRows.filter((r) => {
    if (trackerFilter !== 'all' && r.monthStatus !== trackerFilter) return false;
    if (trackerSearch.trim()) {
      const q = trackerSearch.toLowerCase();
      return (
        r.name?.toLowerCase().includes(q) ||
        r.mobile?.includes(q) ||
        r.email?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredRules = rules.filter((r) => {
    if (ruleFilter === 'active') return r.isActive;
    if (ruleFilter === 'inactive') return !r.isActive;
    return true;
  });

  const activeCount = rules.filter((r) => r.isActive).length;
  const inactiveCount = rules.length - activeCount;

  return (
    <div className="space-y-4 text-xs">
      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {feedback.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('tracker')}
            className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'tracker'
                ? 'bg-orange-600 text-white'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Monthly Paid / Due Tracker</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'rules'
                ? 'bg-orange-600 text-white'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Auto-Send Invoices ({activeCount} Active / {inactiveCount} Off)</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => (subTab === 'tracker' ? loadTracker() : loadRules())}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* ══════════ SUBTAB 1: MONTHLY PAYMENT TRACKER ══════════ */}
      {subTab === 'tracker' && (
        <div className="space-y-4">
          {trackerSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
                <div className="text-slate-400 text-[11px]">Collected ({month})</div>
                <div className="text-lg font-bold text-emerald-400 mt-1">{fmtINR(trackerSummary.totalCollectedThisMonth)}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
                <div className="text-slate-400 text-[11px]">Due ({month})</div>
                <div className="text-lg font-bold text-rose-400 mt-1">{fmtINR(trackerSummary.totalDueThisMonth)}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
                <div className="text-slate-400 text-[11px]">Paid Customers</div>
                <div className="text-lg font-bold text-emerald-300 mt-1">{trackerSummary.paidCustomersCount}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
                <div className="text-slate-400 text-[11px]">Unpaid / Due Customers</div>
                <div className="text-lg font-bold text-amber-300 mt-1">{trackerSummary.unpaidCustomersCount}</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
            />
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={trackerSearch}
                onChange={(e) => setTrackerSearch(e.target.value)}
                placeholder="Search customer or family member..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
              />
            </div>
            {[
              { id: 'all', label: 'All' },
              { id: 'paid', label: 'Paid' },
              { id: 'partial', label: 'Partial' },
              { id: 'unpaid', label: 'Not Paid (Due)' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTrackerFilter(f.id)}
                className={`px-3 py-2 rounded-xl font-semibold border cursor-pointer ${
                  trackerFilter === f.id
                    ? 'bg-orange-600 text-white border-orange-500'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loadingTracker ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-orange-400" />
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-10 text-center text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
              No matching records for this filter.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredRows.map((r) => (
                <div key={r._id} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-white">{r.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          r.monthStatus === 'paid'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : r.monthStatus === 'partial'
                              ? 'bg-amber-500/15 text-amber-300'
                              : r.monthStatus === 'unpaid'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {r.monthStatus === 'paid'
                          ? 'Paid'
                          : r.monthStatus === 'partial'
                            ? 'Partial Paid'
                            : r.monthStatus === 'unpaid'
                              ? 'Not Paid (Due)'
                              : 'No Bill This Month'}
                      </span>
                    </div>
                    <div className="text-slate-400">
                      {r.mobile || r.email || 'No contact'} · {r.invoicesCount} bill(s) in {month}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-right">
                      <div className="text-slate-400 text-[10px]">Month Billed / Paid</div>
                      <div className="font-semibold text-white">
                        {fmtINR(r.monthBilled)} / <span className="text-emerald-400">{fmtINR(r.monthPaid)}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-400 text-[10px]">Month Due (All-Time Due)</div>
                      <div className={`font-bold ${r.monthDue > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {fmtINR(r.monthDue)} <span className="text-slate-400 font-normal">({fmtINR(r.overallOutstanding)})</span>
                      </div>
                    </div>
                    {r.latestInvoice && r.monthDue > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/business/${business._id}/invoices/${r.latestInvoice._id}/send-reminder`, {
                                method: 'POST',
                                headers: { Authorization: `Bearer ${token}` }
                              });
                              const d = await res.json();
                              showNotice(d.message || 'Reminder sent.', d.success ? 'success' : 'error');
                            } catch {
                              showNotice('Failed to send reminder.', 'error');
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                          title="Send reminder for existing invoice without creating a new invoice"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span>Notify</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPayModalRow(r);
                            setPayAmount(String(r.latestInvoice.balanceDue || r.monthDue));
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Mark Paid</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══════════ SUBTAB 2: RECURRING AUTOMATION RULES ══════════ */}
      {subTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Create Automation Form */}
          <form onSubmit={handleCreateRule} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
            <h4 className="font-bold text-white text-sm flex items-center gap-2">
              <Plus className="w-4 h-4 text-orange-400" />
              <span>Create Automatic Recurring Invoice</span>
            </h4>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Automation Action *</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRuleForm((f) => ({ ...f, actionMode: 'create_invoice' }))}
                  className={`py-2 px-3 rounded-xl font-semibold border text-left transition cursor-pointer ${
                    ruleForm.actionMode === 'create_invoice'
                      ? 'bg-orange-600/20 border-orange-500 text-orange-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div>Create Invoice</div>
                  <div className="text-[10px] font-normal opacity-80">Generate new invoice each interval</div>
                </button>
                <button
                  type="button"
                  onClick={() => setRuleForm((f) => ({ ...f, actionMode: 'notify_only' }))}
                  className={`py-2 px-3 rounded-xl font-semibold border text-left transition cursor-pointer ${
                    ruleForm.actionMode === 'notify_only'
                      ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div>Notify (Reminder Only)</div>
                  <div className="text-[10px] font-normal opacity-80">Remind on existing due invoice</div>
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="auto-rule-title" className="block text-slate-300 font-semibold mb-1">Rule Title *</label>
              <input
                id="auto-rule-title"
                required
                placeholder="e.g. Monthly Electricity Bill Split"
                value={ruleForm.title}
                onChange={(e) => setRuleForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="auto-rule-freq" className="block text-slate-300 font-semibold mb-1">Billing Frequency *</label>
                <select
                  id="auto-rule-freq"
                  value={ruleForm.frequency}
                  onChange={(e) => setRuleForm((f) => ({ ...f, frequency: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly (3 Months)</option>
                  <option value="yearly">Yearly</option>
                  <option value="custom_days">Every N Days</option>
                </select>
              </div>
              {ruleForm.frequency === 'custom_days' ? (
                <div>
                  <label htmlFor="auto-rule-days" className="block text-slate-300 font-semibold mb-1">Repeat Every (Days) *</label>
                  <input
                    id="auto-rule-days"
                    type="number"
                    min={1}
                    max={365}
                    placeholder="30"
                    value={ruleForm.intervalDays}
                    onChange={(e) => setRuleForm((f) => ({ ...f, intervalDays: Number(e.target.value) || 1 }))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="auto-rule-next" className="block text-slate-300 font-semibold mb-1">First / Next Run Date <span className="text-slate-500 font-normal">(optional)</span></label>
                  <input
                    id="auto-rule-next"
                    type="datetime-local"
                    value={ruleForm.nextRunAt}
                    onChange={(e) => setRuleForm((f) => ({ ...f, nextRunAt: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              )}
            </div>

            {/* Bill Items (only when Create Invoice mode is selected) */}
            {ruleForm.actionMode === 'create_invoice' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span>Bill Item(s) per Customer</span>
                <button
                  type="button"
                  onClick={() =>
                    setRuleForm((f) => ({
                      ...f,
                      items: [...f.items, { name: '', quantity: 1, unit: 'PCS', unitPrice: '', gstRate: 0 }]
                    }))
                  }
                  className="text-orange-400 hover:underline cursor-pointer"
                >
                  + Add Item
                </button>
              </div>
              {ruleForm.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5">
                  <input
                    required
                    placeholder="Item / Bill Name"
                    value={it.name}
                    onChange={(e) => {
                      const next = [...ruleForm.items];
                      next[idx].name = e.target.value;
                      setRuleForm((f) => ({ ...f, items: next }));
                    }}
                    className="col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    type="number"
                    min={0.01}
                    step="any"
                    placeholder="Qty"
                    value={it.quantity}
                    onChange={(e) => {
                      const next = [...ruleForm.items];
                      next[idx].quantity = e.target.value;
                      setRuleForm((f) => ({ ...f, items: next }));
                    }}
                    className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    required
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Amount ₹"
                    value={it.unitPrice}
                    onChange={(e) => {
                      const next = [...ruleForm.items];
                      next[idx].unitPrice = e.target.value;
                      setRuleForm((f) => ({ ...f, items: next }));
                    }}
                    className="col-span-3 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    max={28}
                    placeholder="GST%"
                    value={it.gstRate}
                    onChange={(e) => {
                      const next = [...ruleForm.items];
                      next[idx].gstRate = e.target.value;
                      setRuleForm((f) => ({ ...f, items: next }));
                    }}
                    className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              ))}
            </div>
            )}

            {/* Target Individuals / Date-Matched Invoices */}
            {ruleForm.actionMode === 'notify_only' ? (
              <div className="space-y-2 p-3 rounded-xl bg-indigo-950/20 border border-indigo-500/30">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div className="flex-1 min-w-[160px]">
                    <label htmlFor="auto-target-date" className="block text-indigo-200 font-semibold mb-1">
                      Invoice Creation Date (Only matching customers)
                    </label>
                    <input
                      id="auto-target-date"
                      type="date"
                      value={ruleForm.targetInvoiceDate}
                      onChange={(e) => {
                        setRuleForm((f) => ({
                          ...f,
                          targetInvoiceDate: e.target.value,
                          customers: [],
                          customerInvoices: []
                        }));
                      }}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-indigo-500/40 text-white"
                    />
                  </div>
                  <div className="flex gap-2 pb-1">
                    <button
                      type="button"
                      onClick={selectAllEligible}
                      className="text-indigo-300 hover:underline cursor-pointer text-[11px] font-semibold"
                    >
                      Select All Matched
                    </button>
                    <button
                      type="button"
                      onClick={() => setRuleForm((f) => ({ ...f, customers: [], customerInvoices: [] }))}
                      className="text-slate-400 hover:underline cursor-pointer text-[11px]"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400">
                  Selected: <strong className="text-white">{ruleForm.customers.length}</strong> customer(s) ·{' '}
                  <strong className="text-white">{ruleForm.customerInvoices.length}</strong> invoice(s). Each customer receives only their own matching invoice(s).
                </div>
                <div className="max-h-56 overflow-y-auto border border-slate-800 rounded-xl p-2 space-y-2 bg-slate-950/70">
                  {loadingEligible ? (
                    <div className="py-4 flex items-center justify-center gap-2 text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                      <span>Matching invoices for {ruleForm.targetInvoiceDate}...</span>
                    </div>
                  ) : eligibleGroups.length === 0 ? (
                    <div className="py-4 text-center text-slate-500">
                      No unpaid/issued invoices found for {ruleForm.targetInvoiceDate || 'this date'}.
                    </div>
                  ) : (
                    eligibleGroups.map((grp) => {
                      const cust = grp.customer;
                      if (!cust?._id) return null;
                      return (
                        <div key={cust._id} className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white truncate">{cust.name}</span>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {cust.mobile || cust.email || ''} · {grp.invoices.length} invoice(s)
                            </span>
                          </div>
                          <div className="space-y-1">
                            {grp.invoices.map((inv) => {
                              const checked = ruleForm.customerInvoices.some(
                                (m) => m.customer === cust._id && m.invoice === inv._id
                              );
                              return (
                                <label
                                  key={inv._id}
                                  className={`flex items-start justify-between gap-2 px-2 py-1.5 rounded-lg border cursor-pointer transition ${
                                    checked
                                      ? 'bg-indigo-600/20 border-indigo-500/50 text-white'
                                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                                  }`}
                                >
                                  <span className="flex items-start gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      className="mt-0.5"
                                      checked={checked}
                                      onChange={(e) => toggleEligibleInvoice(cust._id, inv._id, e.target.checked)}
                                    />
                                    <span className="min-w-0">
                                      <span className="font-mono font-bold text-[11px] block">{inv.invoiceNumber}</span>
                                      {inv.itemsSummary && (
                                        <span className="text-[10px] text-slate-400 block truncate max-w-[230px]">
                                          {inv.itemsSummary}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  <span className="text-right shrink-0 text-[10px]">
                                    <span className="font-bold text-emerald-400 block">{fmtINR(inv.balanceDue ?? inv.grandTotal)} due</span>
                                    <span className="text-slate-500 uppercase">{String(inv.status).replace('_', ' ')}</span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">
                  Target Individuals ({ruleForm.customers.length} selected)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRuleForm((f) => ({ ...f, customers: customers.map((c) => c._id) }))}
                    className="text-orange-400 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setRuleForm((f) => ({ ...f, customers: [] }))}
                    className="text-slate-400 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <input
                placeholder="Search customer..."
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
              <div className="max-h-36 overflow-y-auto border border-slate-800 rounded-xl p-2 space-y-1 bg-slate-950/60">
                {customers.map((c) => {
                  const checked = ruleForm.customers.includes(c._id);
                  return (
                    <label key={c._id} className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-slate-800/50 cursor-pointer">
                      <span className="flex items-center gap-2 text-slate-200 truncate">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setRuleForm((f) => ({
                              ...f,
                              customers: e.target.checked
                                ? [...f.customers, c._id]
                                : f.customers.filter((id) => id !== c._id)
                            }))
                          }
                        />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="text-slate-500 text-[10px] shrink-0">{c.mobile || ''}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            )}

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={ruleForm.autoNotifyCustomer}
                onChange={(e) => setRuleForm((f) => ({ ...f, autoNotifyCustomer: e.target.checked }))}
              />
              <span>Auto-notify linked PulseChat users with invoice link</span>
            </label>

            <button
              type="submit"
              disabled={creatingRule}
              className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {creatingRule ? 'Saving...' : 'Create Automation Rule'}
            </button>
          </form>

          {/* Active / Inactive Rules List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-white text-sm">Scheduled Rules</h4>
              <div className="flex gap-1.5">
                {[
                  { id: 'all', label: `All (${rules.length})` },
                  { id: 'active', label: `Active (${activeCount})` },
                  { id: 'inactive', label: `Disabled (${inactiveCount})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRuleFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      ruleFilter === f.id
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-900 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingRules ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-orange-400" /></div>
            ) : filteredRules.length === 0 ? (
              <div className="py-10 text-center text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
                No automation rules in this view.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRules.map((r) => (
                  <div key={r._id} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-white">{r.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              r.isActive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {r.isActive ? 'Active' : 'Disabled'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-orange-500/15 text-orange-300 capitalize">
                            {r.frequency.replace('_', ' ')}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            r.actionMode === 'notify_only' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-amber-500/15 text-amber-300'
                          }`}>
                            {r.actionMode === 'notify_only' ? 'Notify Only' : 'Create Invoice'}
                          </span>
                        </div>
                        <div className="text-slate-400 mt-1 flex flex-wrap gap-3">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> Next: {new Date(r.nextRunAt).toLocaleString()}
                          </span>
                          <span>Targets: {r.customers?.length || 0} customer(s)</span>
                          {r.actionMode === 'notify_only' && r.targetInvoiceDate && (
                            <span className="text-indigo-300 font-semibold">Invoice Date: {r.targetInvoiceDate}</span>
                          )}
                          <span>Runs: {r.totalRuns || 0}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyRuleId === r._id}
                        onClick={() => toggleRuleActive(r)}
                        className={`px-2.5 py-1.5 rounded-xl font-semibold flex items-center gap-1 cursor-pointer ${
                          r.isActive
                            ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                        title={r.isActive ? 'Click to Disable' : 'Click to Enable'}
                      >
                        {r.isActive ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                        <span>{r.isActive ? 'Enabled' : 'Disabled'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                      <div className="text-slate-300">
                        {r.actionMode === 'notify_only'
                          ? 'Sends reminder for existing unpaid invoice (no new invoice created)'
                          : (r.items || []).map((it) => `${it.name} (${fmtINR(it.unitPrice)} × ${it.quantity})`).join(', ')}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyRuleId === r._id}
                          onClick={() => runRuleNow(r)}
                          className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Send Now</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyRuleId === r._id}
                          onClick={() => deleteRule(r._id)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Record Payment Modal */}
      {payModalRow && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleRecordQuickPayment} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h4 className="font-bold text-white text-sm">Record Payment — {payModalRow.name}</h4>
            <div className="text-slate-400">
              Latest Invoice: {payModalRow.latestInvoice?.invoiceNumber} (Due: {fmtINR(payModalRow.latestInvoice?.balanceDue)})
            </div>
            <div>
              <label htmlFor="quick-pay-amount" className="block text-slate-300 font-semibold mb-1">Payment Amount (₹) *</label>
              <input
                id="quick-pay-amount"
                required
                type="number"
                step="0.01"
                min="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="e.g. 500.00"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label htmlFor="quick-pay-method" className="block text-slate-300 font-semibold mb-1">Payment Method *</label>
              <select
                id="quick-pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPayModalRow(null)} className="px-3 py-1.5 text-slate-400 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer">
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
