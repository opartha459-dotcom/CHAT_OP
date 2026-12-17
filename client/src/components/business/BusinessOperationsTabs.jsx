import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Package, IndianRupee, FileText, AlertTriangle, TrendingUp,
  Search, Plus, Edit3, Trash2, Loader2, Eye, X, ArrowUpDown, History
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ───────────── 1. BUSINESS DASHBOARD TAB ─────────────
export const BusinessDashboardTab = ({ business }) => {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/business/${business._id}/dashboard`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.success) setData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [business._id, token]);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
      </div>
    );
  }

  const s = data?.stats || {};
  const cards = [
    { label: 'Total Sales', val: fmtINR(s.totalSales), icon: IndianRupee, color: 'text-emerald-400' },
    { label: "Today's Sales", val: fmtINR(s.todaysSales), icon: TrendingUp, color: 'text-cyan-400' },
    { label: 'Monthly Sales', val: fmtINR(s.monthlySales), icon: TrendingUp, color: 'text-indigo-400' },
    { label: 'Outstanding', val: fmtINR(s.outstandingPayments), icon: AlertTriangle, color: 'text-amber-400' },
    { label: 'Total Customers', val: s.totalCustomers || 0, icon: Users, color: 'text-sky-400' },
    { label: 'Total Products', val: s.totalProducts || 0, icon: Package, color: 'text-violet-400' },
    { label: 'Paid / Total Invoices', val: `${s.paidInvoices || 0} / ${s.totalInvoices || 0}`, icon: FileText, color: 'text-emerald-400' },
    { label: 'Low-Stock Items', val: s.lowStockCount || 0, icon: AlertTriangle, color: 'text-rose-400' }
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>{c.label}</span>
                <Icon className={`w-4 h-4 ${c.color}`} />
              </div>
              <div className="text-lg font-bold text-white mt-1.5">{c.val}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Low-Stock Alerts</h3>
          {(data?.lowStockProducts || []).length === 0 ? (
            <p className="text-xs text-slate-400">All tracked products are well stocked.</p>
          ) : (
            <div className="space-y-2">
              {data.lowStockProducts.map((p) => (
                <div key={p._id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <div>
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[10px] text-slate-400">Min: {p.minStockLevel} {p.unit}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-bold text-[11px]">
                    {p.stock} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Recent Invoices</h3>
          {(data?.recentInvoices || []).length === 0 ? (
            <p className="text-xs text-slate-400">No invoices generated yet.</p>
          ) : (
            <div className="space-y-2">
              {data.recentInvoices.map((inv) => (
                <div key={inv._id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <div>
                    <div className="font-semibold text-white">{inv.invoiceNumber} · {inv.customerSnapshot?.name}</div>
                    <div className="text-[10px] text-slate-400">{new Date(inv.invoiceDate).toLocaleDateString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-400">{fmtINR(inv.grandTotal)}</div>
                    <div className="text-[10px] uppercase text-slate-400">{inv.status.replace('_', ' ')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ───────────── 2. CUSTOMERS CRM TAB ─────────────
export const BusinessCustomersTab = ({ business }) => {
  const { token } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', mobile: '', email: '', billingAddress: '', state: '', pinCode: '', gstin: '', customerType: 'retail', linkedUserId: '' });
  const [userSearch, setUserSearch] = useState('');
  const [userMatches, setUserMatches] = useState([]);
  const [historyData, setHistoryData] = useState(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/business/${business._id}/customers?search=${encodeURIComponent(search)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setCustomers(data.customers || []);
    } catch {}
    setLoading(false);
  }, [business._id, search, token]);

  useEffect(() => {
    const t = setTimeout(loadCustomers, 200);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  useEffect(() => {
    if (!userSearch.trim() || userSearch.trim().length < 1) {
      setUserMatches([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?query=${encodeURIComponent(userSearch.trim())}&businessId=${encodeURIComponent(business._id)}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) setUserMatches(data.users || []);
      } catch {}
    }, 250);
    return () => clearTimeout(t);
  }, [userSearch, token]);

  const handleSave = async (e) => {
    e.preventDefault();
    const url = editing
      ? `/api/business/${business._id}/customers/${editing._id}`
      : `/api/business/${business._id}/customers`;
    const res = await fetch(url, {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (data.success) {
      setFormOpen(false);
      setEditing(null);
      setForm({ name: '', mobile: '', email: '', billingAddress: '', state: '', pinCode: '', gstin: '', customerType: 'retail', linkedUserId: '' });
      loadCustomers();
    } else {
      alert(data.message || 'Failed to save customer');
    }
  };

  const viewHistory = async (custId) => {
    const res = await fetch(`/api/business/${business._id}/customers/${custId}/history`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success) setHistoryData(data);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by name, mobile, GSTIN..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ name: '', mobile: '', email: '', billingAddress: '', state: '', pinCode: '', gstin: '', customerType: 'retail', linkedUserId: '' });
            setFormOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Customer</span>
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleSave} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-white">{editing ? 'Edit Customer' : 'Add Customer'}</h4>
            <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
          {!editing && (
            <div className="space-y-1.5">
              <label htmlFor="cust-link-user" className="block text-slate-300 font-semibold">Link PulseChat User <span className="text-slate-500 font-normal">(optional)</span></label>
              <input
                id="cust-link-user"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by PulseChat username..."
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
              {userMatches.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {userMatches.slice(0, 5).map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          linkedUserId: u._id,
                          name: f.name || u.nickname || u.username,
                          email: f.email || u.email || '',
                          mobile: f.mobile || u.phone || ''
                        }));
                        setUserMatches([]);
                        setUserSearch(`Linked: @${u.username}`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 text-[11px] cursor-pointer hover:bg-indigo-600/35"
                    >
                      + @{u.username} {u.nickname ? `(${u.nickname})` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="cust-name" className="block text-slate-300 font-semibold mb-1">Customer Name *</label>
              <input id="cust-name" required placeholder="e.g. Rahul Verma" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="cust-mobile" className="block text-slate-300 font-semibold mb-1">Mobile <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="cust-mobile" type="tel" placeholder="+91 9876543210" value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="cust-email" className="block text-slate-300 font-semibold mb-1">Email <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="cust-email" type="email" placeholder="customer@example.com" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="cust-state" className="block text-slate-300 font-semibold mb-1">State <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="cust-state" placeholder="e.g. Maharashtra" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="cust-pin" className="block text-slate-300 font-semibold mb-1">PIN Code <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="cust-pin" placeholder="e.g. 400001" value={form.pinCode} onChange={(e) => setForm((f) => ({ ...f, pinCode: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="cust-gstin" className="block text-slate-300 font-semibold mb-1">GSTIN <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="cust-gstin" placeholder="e.g. 27ABCDE1234F1Z5" value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cust-addr" className="block text-slate-300 font-semibold mb-1">Billing Address <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="cust-addr" placeholder="Street, Area, City" value={form.billingAddress} onChange={(e) => setForm((f) => ({ ...f, billingAddress: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="cust-type" className="block text-slate-300 font-semibold mb-1">Customer Type</label>
              <select id="cust-type" value={form.customerType} onChange={(e) => setForm((f) => ({ ...f, customerType: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
                <option value="retail">Retail</option>
                <option value="wholesale">Wholesale</option>
                <option value="corporate">Corporate</option>
                <option value="registered_gst">Registered GST</option>
                <option value="vip">VIP</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-3 py-1.5 text-slate-400">Cancel</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save Customer</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
      ) : customers.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
          No customers yet. Click "Add Customer" to create your first customer record.
        </div>
      ) : (
        <div className="space-y-2">
          {customers.map((c) => (
            <div key={c._id} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-white flex items-center gap-2">
                  <span>{c.name}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 uppercase">{c.customerType}</span>
                  {c.linkedUser && <span className="text-[10px] text-indigo-400">@{c.linkedUser.username}</span>}
                </div>
                <div className="text-slate-400 mt-0.5">
                  {[c.mobile, c.email, c.gstin && `GSTIN: ${c.gstin}`].filter(Boolean).join(' · ') || 'No contact info'}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-slate-400">Purchased: <strong className="text-white">{fmtINR(c.totalPurchases)}</strong></div>
                  <div className="text-slate-400">Balance: <strong className="text-amber-400">{fmtINR(c.outstandingBalance)}</strong></div>
                </div>
                <button type="button" onClick={() => viewHistory(c._id)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer" title="View History">
                  <Eye className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => { setEditing(c); setForm({ ...c, linkedUserId: '' }); setFormOpen(true); }} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-indigo-400 cursor-pointer" title="Edit">
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {historyData && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 max-h-[80vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-white text-sm">{historyData.customer?.name} — Purchase History</h4>
              <button type="button" onClick={() => setHistoryData(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            {(historyData.invoices || []).length === 0 ? (
              <p className="text-slate-400">No invoices for this customer yet.</p>
            ) : (
              historyData.invoices.map((i) => (
                <div key={i._id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex justify-between">
                  <div>
                    <div className="font-semibold text-white">{i.invoiceNumber}</div>
                    <div className="text-slate-400">{new Date(i.invoiceDate).toLocaleDateString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-400">{fmtINR(i.grandTotal)}</div>
                    <div className="text-slate-400 uppercase">{i.status}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ───────────── 3. PRODUCTS & INVENTORY TAB ─────────────
export const BusinessProductsTab = ({ business, presets }) => {
  const { token } = useAuth();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '', sku: '', barcode: '', category: 'General', hsnSac: '',
    purchasePrice: 0, sellingPrice: 0, gstRate: 18, unit: 'PCS', stock: 0, minStockLevel: 5
  });
  const [stockModal, setStockModal] = useState(null);
  const [stockForm, setStockForm] = useState({ type: 'stock_in', quantity: 1, note: '' });
  const [historyList, setHistoryList] = useState(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/business/${business._id}/products?search=${encodeURIComponent(search)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) setProducts(data.products || []);
    } catch {}
    setLoading(false);
  }, [business._id, search, token]);

  useEffect(() => {
    const t = setTimeout(loadProducts, 200);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const handleSave = async (e) => {
    e.preventDefault();
    const url = editing
      ? `/api/business/${business._id}/products/${editing._id}`
      : `/api/business/${business._id}/products`;
    const res = await fetch(url, {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (data.success) {
      setFormOpen(false);
      setEditing(null);
      loadProducts();
    } else {
      alert(data.message || 'Failed to save product');
    }
  };

  const handleStockAdjust = async (e) => {
    e.preventDefault();
    const res = await fetch(`/api/business/${business._id}/products/${stockModal._id}/stock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(stockForm)
    });
    const data = await res.json();
    if (data.success) {
      setStockModal(null);
      loadProducts();
    } else {
      alert(data.message || 'Failed to adjust stock');
    }
  };

  const openHistory = async () => {
    const res = await fetch(`/api/business/${business._id}/inventory/history`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.success) setHistoryList(data.transactions || []);
  };

  const units = business.invoiceSettings?.customUnits?.length
    ? business.invoiceSettings.customUnits
    : (presets?.units || ['PCS', 'KG', 'GM', 'LTR', 'ML', 'MTR', 'BOX', 'DOZEN', 'SET', 'PACK']);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, SKU, barcode..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
          />
        </div>
        <button type="button" onClick={openHistory} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
          <History className="w-3.5 h-3.5" />
          <span>Stock Audit</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ name: '', sku: '', barcode: '', category: 'General', hsnSac: '', purchasePrice: 0, sellingPrice: 0, gstRate: 18, unit: 'PCS', stock: 0, minStockLevel: 5 });
            setFormOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Product</span>
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleSave} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 text-xs">
          <div className="flex justify-between">
            <h4 className="font-bold text-white">{editing ? 'Edit Product' : 'Add Product'}</h4>
            <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="col-span-2">
              <label htmlFor="prod-name" className="block text-slate-300 font-semibold mb-1">Product / Service Name *</label>
              <input id="prod-name" required placeholder="e.g. USB-C Fast Charger" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="prod-sku" className="block text-slate-300 font-semibold mb-1">SKU <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="prod-sku" placeholder="e.g. SKU-101" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="prod-hsn" className="block text-slate-300 font-semibold mb-1">HSN / SAC <span className="text-slate-500 font-normal">(optional)</span></label>
              <input id="prod-hsn" placeholder="e.g. 8504" value={form.hsnSac} onChange={(e) => setForm((f) => ({ ...f, hsnSac: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="prod-cat" className="block text-slate-300 font-semibold mb-1">Category</label>
              <input id="prod-cat" placeholder="e.g. Electronics" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="prod-unit" className="block text-slate-300 font-semibold mb-1">Unit</label>
              <select id="prod-unit" value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
                {units.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="prod-price" className="block text-slate-300 font-semibold mb-1">Selling Price (₹) *</label>
              <input id="prod-price" type="number" step="0.01" required placeholder="0.00" value={form.sellingPrice} onChange={(e) => setForm((f) => ({ ...f, sellingPrice: Number(e.target.value) }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
            <div>
              <label htmlFor="prod-gst" className="block text-slate-300 font-semibold mb-1">GST Rate</label>
              <select id="prod-gst" value={form.gstRate} onChange={(e) => setForm((f) => ({ ...f, gstRate: Number(e.target.value) }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white">
                {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>GST {r}%</option>)}
              </select>
            </div>
            {!editing && (
              <div>
                <label htmlFor="prod-stock" className="block text-slate-300 font-semibold mb-1">Opening Stock</label>
                <input id="prod-stock" type="number" placeholder="0" value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: Number(e.target.value) }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
              </div>
            )}
            <div>
              <label htmlFor="prod-min-stock" className="block text-slate-300 font-semibold mb-1">Min Stock Alert</label>
              <input id="prod-min-stock" type="number" placeholder="5" value={form.minStockLevel} onChange={(e) => setForm((f) => ({ ...f, minStockLevel: Number(e.target.value) }))} className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-3 py-1.5 text-slate-400">Cancel</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save Product</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-400" /></div>
      ) : products.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
          No products added yet.
        </div>
      ) : (
        <div className="space-y-2">
          {products.map((p) => {
            const isLow = p.trackInventory && p.stock <= p.minStockLevel;
            return (
              <div key={p._id} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-white flex items-center gap-2">
                    <span>{p.name}</span>
                    {p.sku && <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">{p.sku}</span>}
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 text-[10px]">{p.category}</span>
                  </div>
                  <div className="text-slate-400 mt-0.5">
                    Price: <strong className="text-emerald-400">{fmtINR(p.sellingPrice)}</strong> · GST {p.gstRate}% · HSN: {p.hsnSac || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${isLow ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-800 text-slate-200'}`}>
                    Stock: {p.stock} {p.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setStockModal(p); setStockForm({ type: 'stock_in', quantity: 1, note: '' }); }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 inline mr-1" />Stock
                  </button>
                  <button type="button" onClick={() => { setEditing(p); setForm(p); setFormOpen(true); }} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-indigo-400 cursor-pointer">
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {stockModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleStockAdjust} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
            <h4 className="font-bold text-white text-sm">Adjust Stock: {stockModal.name}</h4>
            <select value={stockForm.type} onChange={(e) => setStockForm((s) => ({ ...s, type: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white">
              <option value="stock_in">Stock In (+ Add)</option>
              <option value="stock_out">Stock Out (- Remove)</option>
              <option value="adjustment">Set Exact Stock</option>
            </select>
            <input type="number" required value={stockForm.quantity} onChange={(e) => setStockForm((s) => ({ ...s, quantity: Number(e.target.value) }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <input placeholder="Reason / note" value={stockForm.note} onChange={(e) => setStockForm((s) => ({ ...s, note: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStockModal(null)} className="px-3 py-1.5 text-slate-400">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Update Stock</button>
            </div>
          </form>
        </div>
      )}

      {historyList && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 max-h-[80vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-white text-sm">Inventory Audit Trail</h4>
              <button type="button" onClick={() => setHistoryList(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            {historyList.map((tx) => (
              <div key={tx._id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex justify-between">
                <div>
                  <div className="font-semibold text-white">{tx.product?.name || 'Product'} · {tx.type.replace('_', ' ')}</div>
                  <div className="text-slate-400">{tx.note || tx.referenceType} · {new Date(tx.createdAt).toLocaleString()}</div>
                </div>
                <div className="text-right font-mono">
                  <div className={tx.quantityChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {tx.quantityChange >= 0 ? `+${tx.quantityChange}` : tx.quantityChange}
                  </div>
                  <div className="text-slate-400">{tx.previousStock} → {tx.newStock}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
