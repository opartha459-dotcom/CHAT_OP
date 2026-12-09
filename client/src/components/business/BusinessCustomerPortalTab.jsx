import React, { useState, useEffect, useCallback } from 'react';
import { IndianRupee, FileText, AlertTriangle, Printer, Loader2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { BusinessInvoicePreviewModal } from './BusinessInvoicePreviewModal';

const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const BusinessCustomerPortalTab = ({ business }) => {
  const { token } = useAuth();
  const { socket } = useSocket();
  const [data, setData] = useState({ customer: null, invoices: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [previewInvoice, setPreviewInvoice] = useState(null);

  const loadMyAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/business/${business._id}/my-account`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const d = await res.json();
      if (d.success) {
        setData({ customer: d.customer, invoices: d.invoices || [], payments: d.payments || [] });
      }
    } catch {}
    setLoading(false);
  }, [business._id, token]);

  useEffect(() => {
    loadMyAccount();
  }, [loadMyAccount]);

  useEffect(() => {
    if (!socket) return;
    const handler = (payload) => {
      if (!payload?.businessId || payload.businessId.toString() === business._id.toString()) {
        loadMyAccount();
      }
    };
    socket.on('business:customer_updated', handler);
    return () => socket.off('business:customer_updated', handler);
  }, [socket, business._id, loadMyAccount]);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
      </div>
    );
  }

  const cust = data.customer;

  return (
    <div className="space-y-5 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="flex items-center justify-between text-slate-400">
            <span>Total Purchases</span>
            <IndianRupee className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-lg font-bold text-white mt-1.5">{fmtINR(cust?.totalPurchases || 0)}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="flex items-center justify-between text-slate-400">
            <span>Total Paid</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-lg font-bold text-emerald-400 mt-1.5">{fmtINR(cust?.totalPaid || 0)}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="flex items-center justify-between text-slate-400">
            <span>Outstanding Balance</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-lg font-bold text-amber-400 mt-1.5">{fmtINR(cust?.outstandingBalance || 0)}</div>
        </div>
      </div>

      <div className="space-y-2.5">
        <h3 className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
          <FileText className="w-4 h-4 text-indigo-400" />
          <span>My Invoices ({data.invoices.length})</span>
        </h3>
        {data.invoices.length === 0 ? (
          <div className="py-12 text-center text-slate-400 bg-slate-900/50 border border-slate-800 rounded-2xl">
            No invoices have been issued to your account in this Business Room yet.
          </div>
        ) : (
          <div className="space-y-2">
            {data.invoices.map((inv) => (
              <div key={inv._id} className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-white flex items-center gap-2">
                    <span>{inv.invoiceNumber}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 uppercase">
                      {inv.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-slate-400 mt-0.5">
                    {new Date(inv.invoiceDate).toLocaleDateString()} · {inv.items?.length || 0} item(s)
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="font-bold text-white">{fmtINR(inv.grandTotal)}</div>
                    {inv.balanceDue > 0 && inv.status !== 'cancelled' && (
                      <div className="text-[10px] text-amber-400">Due: {fmtINR(inv.balanceDue)}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(inv)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>View / PDF</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {previewInvoice && (
        <BusinessInvoicePreviewModal
          invoice={previewInvoice}
          business={business}
          onClose={() => setPreviewInvoice(null)}
        />
      )}
    </div>
  );
};
