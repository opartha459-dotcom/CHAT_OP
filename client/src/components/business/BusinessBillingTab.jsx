import React, { useState, useEffect, useCallback } from 'react';
import {
  Search, Plus, Trash2, UserPlus, PackagePlus, Calculator, CheckCircle2,
  Loader2, Sparkles, AlertCircle, UserCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const BusinessBillingTab = ({ business, onInvoiceCreated, presets }) => {
  const { token } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [custDropdownOpen, setCustDropdownOpen] = useState(false);
  const [custActiveIdx, setCustActiveIdx] = useState(0);
  const [customerOverride, setCustomerOverride] = useState({
    name: 'Walk-in Customer',
    mobile: '',
    email: '',
    billingAddress: '',
    state: business.state || '',
    gstin: '',
    customerType: 'retail'
  });

  // Quick Add Customer inline
  const [showQuickCust, setShowQuickCust] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', mobile: '', email: '', billingAddress: '', state: '', gstin: '', linkedUserId: '' });
  const [quickUserSearch, setQuickUserSearch] = useState('');
  const [quickUserMatches, setQuickUserMatches] = useState([]);

  // Smart Item Suggestions
  const [itemQuery, setItemQuery] = useState('');
  const [suggestions, setSuggestions] = useState({
    matches: [],
    recentProducts: [],
    topProducts: [],
    customerRecommended: [],
    recentCustomers: []
  });
  const [showQuickProd, setShowQuickProd] = useState(false);
  const [quickProd, setQuickProd] = useState({ name: '', sellingPrice: '', gstRate: 18, unit: 'PCS', hsnSac: '', stock: 10 });

  // Invoice fields
  const [invoiceType, setInvoiceType] = useState(business.gstRegistered ? 'gst_tax_invoice' : 'non_gst_invoice');
  const [template, setTemplate] = useState(business.invoiceSettings?.defaultTemplate || 'gst_tax');
  const [pricingMode, setPricingMode] = useState('exclusive');
  const [placeOfSupply, setPlaceOfSupply] = useState(business.state || '');
  const [reverseCharge, setReverseCharge] = useState(false);
  const [invoiceDiscountType, setInvoiceDiscountType] = useState('amount');
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');

  const [items, setItems] = useState([]);
  const [calc, setCalc] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });

  const [customerLoading, setCustomerLoading] = useState(false);
  const custAbortRef = React.useRef(null);
  const prodAbortRef = React.useRef(null);

  const loadCustomers = useCallback(async (query = '') => {
    if (custAbortRef.current) custAbortRef.current.abort();
    const controller = new AbortController();
    custAbortRef.current = controller;
    setCustomerLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (query.trim()) params.set('search', query.trim());
      const res = await fetch(`/api/business/${business._id}/customers?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal
      });
      const data = await res.json();
      if (data.success) setCustomers(data.customers || []);
    } catch (err) {
      if (err?.name !== 'AbortError') setCustomerLoading(false);
      return;
    }
    setCustomerLoading(false);
  }, [business._id, token]);

  const loadSuggestions = useCallback(async () => {
    if (prodAbortRef.current) prodAbortRef.current.abort();
    const controller = new AbortController();
    prodAbortRef.current = controller;
    try {
      const params = new URLSearchParams();
      if (itemQuery.trim()) params.set('q', itemQuery.trim());
      if (selectedCustomerId) params.set('customerId', selectedCustomerId);
      const res = await fetch(`/api/business/${business._id}/billing/suggestions?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal
      });
      const data = await res.json();
      if (data.success) setSuggestions(data);
    } catch {}
  }, [business._id, itemQuery, selectedCustomerId, token]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadCustomers(customerSearch);
    }, 300);
    return () => clearTimeout(t);
  }, [customerSearch, loadCustomers]);

  useEffect(() => {
    const t = setTimeout(loadSuggestions, 300);
    return () => clearTimeout(t);
  }, [loadSuggestions]);

  // Automatic Customer Info Population
  const handleSelectCustomer = (cust) => {
    if (!cust) {
      setSelectedCustomerId('');
      setCustomerOverride({
        name: 'Walk-in Customer',
        mobile: '',
        email: '',
        billingAddress: '',
        state: business.state || '',
        gstin: '',
        customerType: 'retail'
      });
      return;
    }
    setSelectedCustomerId(cust._id);
    setCustomerOverride({
      name: cust.name || '',
      mobile: cust.mobile || '',
      email: cust.email || '',
      billingAddress: cust.billingAddress || '',
      state: cust.state || business.state || '',
      gstin: cust.gstin || '',
      customerType: cust.customerType || 'retail'
    });
    if (cust.state) setPlaceOfSupply(cust.state);
  };

  // Live server-backed GST calculation preview
  useEffect(() => {
    if (items.length === 0) {
      setCalc(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/business/${business._id}/billing/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            customerId: selectedCustomerId || null,
            customerOverride,
            items,
            invoiceType,
            pricingMode,
            placeOfSupply,
            invoiceDiscountType,
            invoiceDiscountValue,
            additionalCharges
          })
        });
        const data = await res.json();
        if (data.success) setCalc(data.calculation);
      } catch {}
    }, 180);
    return () => clearTimeout(timer);
  }, [
    business._id, token, selectedCustomerId, customerOverride, items,
    invoiceType, pricingMode, placeOfSupply, invoiceDiscountType,
    invoiceDiscountValue, additionalCharges
  ]);

  const addProductToBill = (p) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product && i.product === p._id);
      if (idx >= 0) {
        return prev.map((it, i) => (i === idx ? { ...it, quantity: Number(it.quantity) + 1 } : it));
      }
      return [
        ...prev,
        {
          product: p._id,
          name: p.name,
          description: p.description || '',
          sku: p.sku || '',
          hsnSac: p.hsnSac || '',
          unit: p.unit || 'PCS',
          quantity: 1,
          unitPrice: p.sellingPrice || 0,
          discountType: 'amount',
          discountValue: 0,
          gstRate: p.gstRate || 0,
          taxCategory: p.taxCategory || 'taxable',
          availableStock: p.trackInventory ? p.stock : null
        }
      ];
    });
    setItemQuery('');
  };

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/business/${business._id}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(quickCust)
      });
      const data = await res.json();
      if (data.success) {
        await loadCustomers();
        handleSelectCustomer(data.customer);
        setShowQuickCust(false);
        setQuickCust({ name: '', mobile: '', email: '', billingAddress: '', state: '', gstin: '', linkedUserId: '' });
        setQuickUserSearch('');
        setQuickUserMatches([]);
      }
    } catch {}
  };

  const handleQuickCreateProduct = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/business/${business._id}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ...quickProd,
          sellingPrice: Number(quickProd.sellingPrice) || 0,
          gstRate: Number(quickProd.gstRate) || 0,
          stock: Number(quickProd.stock) || 0
        })
      });
      const data = await res.json();
      if (data.success) {
        addProductToBill(data.product);
        setShowQuickProd(false);
        setQuickProd({ name: '', sellingPrice: '', gstRate: 18, unit: 'PCS', hsnSac: '', stock: 10 });
      }
    } catch {}
  };

  const handleFinalizeInvoice = async (asDraft = false) => {
    if (items.length === 0) {
      setMsg({ text: 'Please add at least one product or item.', type: 'error' });
      return;
    }
    setSaving(true);
    setMsg({ text: '', type: '' });
    try {
      const res = await fetch(`/api/business/${business._id}/invoices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          customerId: selectedCustomerId || null,
          customerSnapshot: customerOverride,
          items,
          invoiceType,
          template,
          pricingMode,
          placeOfSupply,
          reverseCharge,
          invoiceDiscountType,
          invoiceDiscountValue,
          additionalCharges,
          amountPaid: amountPaid === '' ? 0 : Number(amountPaid),
          paymentMethod,
          status: asDraft ? 'draft' : undefined,
          notes
        })
      });
      const data = await res.json();
      if (data.success) {
        setMsg({ text: `Invoice ${data.invoice.invoiceNumber} created!`, type: 'success' });
        setItems([]);
        setAmountPaid('');
        setNotes('');
        onInvoiceCreated?.(data.invoice);
      } else {
        setMsg({ text: data.message || 'Failed to create invoice.', type: 'error' });
      }
    } catch {
      setMsg({ text: 'Network error creating invoice.', type: 'error' });
    }
    setSaving(false);
  };

  const filteredCustomers = customers.filter((c) => {
    if (!customerSearch.trim()) return true;
    const q = customerSearch.toLowerCase();
    return c.name?.toLowerCase().includes(q) || c.mobile?.includes(q) || c.gstin?.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      {msg.text && (
        <div className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
          msg.type === 'success'
            ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300'
            : 'bg-rose-950/60 border-rose-700/50 text-rose-300'
        }`}>
          {msg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Top Grid: Customer Auto-Fill + Invoice Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Customer Selection & Auto-Population */}
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-indigo-400" />
              <span>Customer Information</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowQuickCust((v) => !v)}
              className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Quick Add</span>
            </button>
          </div>

          {showQuickCust && (
            <form onSubmit={handleQuickCreateCustomer} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="space-y-1">
                <label htmlFor="quick-link-pulse-user" className="block text-[11px] font-semibold text-slate-400">
                  Link Existing PulseChat User <span className="text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  id="quick-link-pulse-user"
                  placeholder="Search PulseChat username, name, email..."
                  value={quickUserSearch}
                  onChange={async (e) => {
                    const val = e.target.value;
                    setQuickUserSearch(val);
                    if (!val.trim()) { setQuickUserMatches([]); return; }
                    try {
                      const r = await fetch(`/api/users/search?query=${encodeURIComponent(val.trim())}&businessId=${encodeURIComponent(business._id)}`, { headers: { Authorization: `Bearer ${token}` } });
                      const d = await r.json();
                      if (d.success) setQuickUserMatches(d.users || []);
                    } catch {}
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
                {quickUserMatches.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {quickUserMatches.slice(0, 6).map((u) => (
                      <button
                        key={u._id}
                        type="button"
                        onClick={() => {
                          setQuickCust((c) => ({
                            ...c,
                            linkedUserId: u._id,
                            name: c.name || u.nickname || u.username,
                            email: c.email || u.email || '',
                            mobile: c.mobile || u.phone || ''
                          }));
                          setQuickUserSearch(`Linked: @${u.username}`);
                          setQuickUserMatches([]);
                        }}
                        className="px-2 py-1 rounded-lg bg-orange-600/20 border border-orange-500/40 text-orange-300 text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>+ @{u.username} {u.nickname ? `(${u.nickname})` : ''}</span>
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/25 text-orange-200 text-[9px] font-bold uppercase">
                          {u.businessRole || u.role || 'user'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Customer Name *"
                  value={quickCust.name}
                  onChange={(e) => setQuickCust((c) => ({ ...c, name: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
                <input
                  placeholder="Mobile Number"
                  value={quickCust.mobile}
                  onChange={(e) => setQuickCust((c) => ({ ...c, mobile: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
                <input
                  placeholder="State"
                  value={quickCust.state}
                  onChange={(e) => setQuickCust((c) => ({ ...c, state: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
                <input
                  placeholder="GSTIN (optional)"
                  value={quickCust.gstin}
                  onChange={(e) => setQuickCust((c) => ({ ...c, gstin: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowQuickCust(false)} className="text-xs text-slate-400 px-2">Cancel</button>
                <button type="submit" className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer">Save & Select</button>
              </div>
            </form>
          )}

          <div className="flex gap-2 relative">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                aria-label="Search customer"
                value={customerSearch}
                onFocus={() => setCustDropdownOpen(true)}
                onBlur={() => setTimeout(() => setCustDropdownOpen(false), 180)}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setCustDropdownOpen(true);
                  setCustActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (!custDropdownOpen) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCustActiveIdx((i) => Math.min(filteredCustomers.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCustActiveIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && filteredCustomers[custActiveIdx]) {
                    e.preventDefault();
                    handleSelectCustomer(filteredCustomers[custActiveIdx]);
                    setCustomerSearch(filteredCustomers[custActiveIdx].name || '');
                    setCustDropdownOpen(false);
                  } else if (e.key === 'Escape') {
                    setCustDropdownOpen(false);
                  }
                }}
                placeholder="Search customer by name, mobile, email, GSTIN..."
                className="w-full pl-8 pr-8 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              {customerLoading && (
                <Loader2 className="w-3.5 h-3.5 text-orange-400 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
              )}

              {custDropdownOpen && (customerSearch.trim().length > 0 || filteredCustomers.length > 0) && (
                <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-56 overflow-y-auto rounded-xl bg-slate-950 border border-slate-700 shadow-2xl divide-y divide-slate-800/80">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400 flex items-center justify-between gap-2">
                      <span>{customerLoading ? 'Searching customers...' : `No customer matching "${customerSearch}"`}</span>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setQuickCust((q) => ({ ...q, name: customerSearch.trim() }));
                          setShowQuickCust(true);
                          setCustDropdownOpen(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        + Create Customer
                      </button>
                    </div>
                  ) : (
                    filteredCustomers.slice(0, 20).map((c, idx) => (
                      <button
                        key={c._id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectCustomer(c);
                          setCustomerSearch(c.name || '');
                          setCustDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                          idx === custActiveIdx || selectedCustomerId === c._id
                            ? 'bg-orange-600/25 text-white'
                            : 'text-slate-200 hover:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{c.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {[c.mobile, c.email, c.gstin].filter(Boolean).join(' · ') || 'No contact info'}
                          </div>
                        </div>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                          {c.customerType || 'retail'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <select
              aria-label="Select customer"
              value={selectedCustomerId}
              onChange={(e) => {
                const c = customers.find((x) => x._id === e.target.value);
                handleSelectCustomer(c || null);
                setCustomerSearch(c?.name || '');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white max-w-[180px]"
            >
              <option value="">Walk-in Customer</option>
              {filteredCustomers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} {c.mobile ? `(${c.mobile})` : ''}
                </option>
              ))}
            </select>
          </div>

          {suggestions.recentCustomers?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[10px] text-slate-500 py-0.5">Recent:</span>
              {suggestions.recentCustomers.slice(0, 4).map((c) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => handleSelectCustomer(c)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium border cursor-pointer ${
                    selectedCustomerId === c._id
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {/* Auto-populated + Temporary Invoice Override Fields */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label htmlFor="bill-cust-name" className="block text-[11px] font-semibold text-slate-400 mb-0.5">Customer Name *</label>
              <input
                id="bill-cust-name"
                placeholder="e.g. Walk-in Customer"
                value={customerOverride.name}
                onChange={(e) => setCustomerOverride((o) => ({ ...o, name: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="bill-cust-mobile" className="block text-[11px] font-semibold text-slate-400 mb-0.5">Mobile <span className="text-slate-500 font-normal">(optional)</span></label>
              <input
                id="bill-cust-mobile"
                placeholder="+91 9876543210"
                value={customerOverride.mobile}
                onChange={(e) => setCustomerOverride((o) => ({ ...o, mobile: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="bill-cust-email" className="block text-[11px] font-semibold text-slate-400 mb-0.5">Email <span className="text-slate-500 font-normal">(optional)</span></label>
              <input
                id="bill-cust-email"
                placeholder="customer@example.com"
                value={customerOverride.email}
                onChange={(e) => setCustomerOverride((o) => ({ ...o, email: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="bill-cust-gstin" className="block text-[11px] font-semibold text-slate-400 mb-0.5">Customer GSTIN <span className="text-slate-500 font-normal">(optional)</span></label>
              <input
                id="bill-cust-gstin"
                placeholder="27ABCDE1234F1Z5"
                value={customerOverride.gstin}
                onChange={(e) => setCustomerOverride((o) => ({ ...o, gstin: e.target.value.toUpperCase() }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="bill-cust-addr" className="block text-[11px] font-semibold text-slate-400 mb-0.5">Billing Address <span className="text-slate-500 font-normal">(optional)</span></label>
              <input
                id="bill-cust-addr"
                placeholder="Street, Area, City, State"
                value={customerOverride.billingAddress}
                onChange={(e) => setCustomerOverride((o) => ({ ...o, billingAddress: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* Invoice Type, GST & Template Settings */}
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Calculator className="w-4 h-4 text-emerald-400" />
            <span>Invoice & GST Settings</span>
          </h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Document Type</label>
              <select
                value={invoiceType}
                onChange={(e) => setInvoiceType(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                <option value="gst_tax_invoice">GST Tax Invoice</option>
                <option value="bill_of_supply">Bill of Supply</option>
                <option value="non_gst_invoice">Non-GST Invoice</option>
                <option value="quotation">Quotation / Estimate</option>
                <option value="proforma">Proforma Invoice</option>
                <option value="credit_note">Credit Note</option>
                <option value="debit_note">Debit Note</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Template</label>
              <select
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                <option value="gst_tax">GST Tax Invoice</option>
                <option value="corporate">Corporate Invoice</option>
                <option value="retail">Retail Shop Invoice</option>
                <option value="wholesale">Wholesale Invoice</option>
                <option value="service">Service Invoice</option>
                <option value="bill_of_supply">Bill of Supply</option>
                <option value="quotation">Quotation</option>
                <option value="proforma">Proforma</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Place of Supply (State)</label>
              <select
                value={placeOfSupply}
                onChange={(e) => setPlaceOfSupply(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                <option value="">Same as Business ({business.state || 'Default'})</option>
                {(presets?.indianStates || []).map((st) => (
                  <option key={st.code} value={st.name}>{st.code} - {st.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Tax Pricing</label>
              <select
                value={pricingMode}
                onChange={(e) => setPricingMode(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                <option value="exclusive">Tax Exclusive (+ GST)</option>
                <option value="inclusive">Tax Inclusive (MRP)</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={reverseCharge}
              onChange={(e) => setReverseCharge(e.target.checked)}
              className="rounded accent-indigo-500"
            />
            <span>Reverse Charge Applicable</span>
          </label>
        </div>
      </div>

      {/* Smart Item Suggestion Bar */}
      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Smart Product Search & Suggestions</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowQuickProd((v) => !v)}
            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>Quick Add Product</span>
          </button>
        </div>

        {showQuickProd && (
          <form onSubmit={handleQuickCreateProduct} className="p-3 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input
              required
              placeholder="Product Name *"
              value={quickProd.name}
              onChange={(e) => setQuickProd((p) => ({ ...p, name: e.target.value }))}
              className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
            />
            <input
              required
              type="number"
              step="0.01"
              placeholder="Price *"
              value={quickProd.sellingPrice}
              onChange={(e) => setQuickProd((p) => ({ ...p, sellingPrice: e.target.value }))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
            />
            <select
              value={quickProd.gstRate}
              onChange={(e) => setQuickProd((p) => ({ ...p, gstRate: Number(e.target.value) }))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
            >
              {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>GST {r}%</option>)}
            </select>
            <input
              type="number"
              placeholder="Stock"
              value={quickProd.stock}
              onChange={(e) => setQuickProd((p) => ({ ...p, stock: e.target.value }))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer">
              Add Item
            </button>
          </form>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={itemQuery}
            onChange={(e) => setItemQuery(e.target.value)}
            placeholder="Type product name, SKU, barcode, or category..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Instant Typeahead / Popular / Customer-Specific Suggestions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
          {(itemQuery.trim()
            ? suggestions.matches
            : [
                ...(suggestions.customerRecommended || []),
                ...(suggestions.recentProducts || []),
                ...(suggestions.topProducts || [])
              ].filter((p, idx, arr) => arr.findIndex((x) => x._id === p._id) === idx).slice(0, 9)
          ).map((p) => (
            <button
              key={p._id}
              type="button"
              onClick={() => addProductToBill(p)}
              className="p-2.5 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 flex items-center justify-between gap-2 text-left cursor-pointer transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                {p.imageUrl && <img src={p.imageUrl} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{p.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {p.category} · GST {p.gstRate}% · Stock: {p.trackInventory ? `${p.stock} ${p.unit}` : 'Unlimited'}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-400 shrink-0">{fmtINR(p.sellingPrice)}</span>
            </button>
          ))}
        </div>

        {/* Selected Line Items */}
        {items.length > 0 && (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800">
                  <th className="py-2">Item</th>
                  <th className="py-2 w-20">Qty</th>
                  <th className="py-2 w-24">Rate</th>
                  <th className="py-2 w-24">Disc (₹)</th>
                  <th className="py-2 w-20">GST %</th>
                  <th className="py-2 text-right">Line Total</th>
                  <th className="py-2 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {items.map((it, idx) => {
                  const computedLine = calc?.items?.[idx];
                  return (
                    <tr key={idx}>
                      <td className="py-2 pr-2">
                        <div className="font-semibold text-white">{it.name}</div>
                        <div className="text-[10px] text-slate-400">{it.unit} {it.hsnSac ? `· HSN ${it.hsnSac}` : ''}</div>
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={it.quantity}
                          onChange={(e) =>
                            setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) } : row)))
                          }
                          className="w-16 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={it.unitPrice}
                          onChange={(e) =>
                            setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, unitPrice: Number(e.target.value) } : row)))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={it.discountValue}
                          onChange={(e) =>
                            setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, discountValue: Number(e.target.value) } : row)))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <select
                          value={it.gstRate}
                          onChange={(e) =>
                            setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, gstRate: Number(e.target.value) } : row)))
                          }
                          className="px-1.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        >
                          {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                        </select>
                      </td>
                      <td className="py-2 text-right font-semibold text-white">
                        {fmtINR(computedLine?.lineTotal ?? it.quantity * it.unitPrice)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Summary & Payment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Invoice Discount (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={invoiceDiscountValue}
                onChange={(e) => setInvoiceDiscountValue(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Additional Charges (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={additionalCharges}
                onChange={(e) => setAdditionalCharges(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Amount Paid (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
          </div>
          <input
            placeholder="Invoice notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
          />
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col justify-between space-y-3 text-xs">
          <div className="space-y-1">
            <div className="flex justify-between text-slate-400"><span>Supply Type:</span><span className="uppercase text-slate-200">{calc?.supplyType?.replace('_', ' ') || '—'}</span></div>
            <div className="flex justify-between text-slate-400"><span>Taxable Amount:</span><span className="text-white">{fmtINR(calc?.taxableAmount || 0)}</span></div>
            {calc?.cgstTotal > 0 && <div className="flex justify-between text-slate-400"><span>CGST:</span><span className="text-white">{fmtINR(calc.cgstTotal)}</span></div>}
            {calc?.sgstTotal > 0 && <div className="flex justify-between text-slate-400"><span>SGST:</span><span className="text-white">{fmtINR(calc.sgstTotal)}</span></div>}
            {calc?.igstTotal > 0 && <div className="flex justify-between text-slate-400"><span>IGST:</span><span className="text-white">{fmtINR(calc.igstTotal)}</span></div>}
            <div className="flex justify-between text-base font-extrabold text-white border-t border-slate-800 pt-2 mt-1">
              <span>Grand Total:</span>
              <span className="text-emerald-400">{fmtINR(calc?.grandTotal || 0)}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving || items.length === 0}
              onClick={() => handleFinalizeInvoice(true)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold disabled:opacity-40 cursor-pointer"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving || items.length === 0}
              onClick={() => handleFinalizeInvoice(false)}
              className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>Generate & Finalize Invoice</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
