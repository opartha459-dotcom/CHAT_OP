import React from 'react';
import { X, Printer, Share2, CheckCircle2, Link2 } from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { encryptMessage, getConversationCryptoKey } from '../../utils/crypto';

const DOC_TITLES = {
  gst_tax_invoice: 'TAX INVOICE',
  bill_of_supply: 'BILL OF SUPPLY',
  non_gst_invoice: 'INVOICE',
  quotation: 'QUOTATION / ESTIMATE',
  proforma: 'PROFORMA INVOICE',
  credit_note: 'CREDIT NOTE',
  debit_note: 'DEBIT NOTE'
};

const fmtINR = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const BusinessInvoicePreviewModal = ({ invoice, business, onClose }) => {
  const { conversations, authHeaders } = useChat();
  const { isFeatureEnabled } = useFeatureFlags();
  const [shareOpen, setShareOpen] = React.useState(false);
  const [sharedMsg, setSharedMsg] = React.useState('');

  if (!invoice) return null;

  const biz = invoice.businessSnapshot || business || {};
  const businessId = (invoice.business?._id || invoice.business || business?._id || '').toString();
  const invoiceLink = `${window.location.origin}/chat?businessId=${encodeURIComponent(businessId)}&invoiceId=${encodeURIComponent(invoice._id)}`;
  const cust = invoice.customerSnapshot || {};
  const settings = business?.invoiceSettings || {};
  const showUpiQr = isFeatureEnabled('businessUpiQrEnabled') && Boolean(settings.upiQrUrl);
  const qrTransform = settings.upiQrTransform || {};
  const qrTransformCss = `translate(${Number(qrTransform.offsetX) || 0}%, ${Number(qrTransform.offsetY) || 0}%) scale(${Number(qrTransform.scale) || 1}) rotate(${Number(qrTransform.rotation) || 0}deg)`;
  const accent = settings.accentColor || '#4f46e5';
  const docTitle = DOC_TITLES[invoice.invoiceType] || 'INVOICE';
  const isInterState = invoice.supplyType === 'inter_state';

  const handlePrintPdf = () => {
    const printEl = document.getElementById('pulse-invoice-print-sheet');
    if (!printEl) {
      window.print();
      return;
    }
    const win = window.open('', '_blank', 'width=900,height=750');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${invoice.invoiceNumber} - ${biz.name || 'Invoice'}</title>
          <style>
            * { box-sizing: border-box; font-family: Inter, system-ui, -apple-system, sans-serif; }
            body { margin: 0; padding: 24px; color: #0f172a; background: #fff; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
            th { background: ${accent}; color: #fff; font-size: 11px; }
            .right { text-align: right; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid ${accent}; padding-bottom: 12px; margin-bottom: 14px; }
            .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 12px; }
            .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; }
            .totals { width: 300px; margin-left: auto; margin-top: 14px; }
            .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
            .grand { font-weight: 700; font-size: 14px; border-top: 2px solid ${accent}; padding-top: 6px; margin-top: 4px; color: ${accent}; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>${printEl.dataset.printHtml ? '' : printEl.innerHTML}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handleThermalPrint = (paperWidth = '80mm') => {
    const win = window.open('', '_blank', 'width=420,height=720');
    if (!win) {
      window.print();
      return;
    }
    const itemsHtml = (invoice.items || [])
      .map(
        (it) => `
        <div class="item">
          <div class="item-name">${it.name}${it.hsnSac ? ` <span class="muted">(${it.hsnSac})</span>` : ''}</div>
          <div class="row">
            <span>${it.quantity} ${it.unit || 'PCS'} x ${Number(it.unitPrice || 0).toFixed(2)}</span>
            <span>${Number(it.lineTotal || 0).toFixed(2)}</span>
          </div>
          ${Number(it.taxAmount || 0) > 0 ? `<div class="muted small">GST ${it.gstRate}%: ₹${Number(it.taxAmount || 0).toFixed(2)}</div>` : ''}
        </div>`
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Thermal Receipt - ${invoice.invoiceNumber}</title>
          <style>
            @page { size: ${paperWidth} auto; margin: 3mm; }
            * { box-sizing: border-box; font-family: 'Courier New', Consolas, monospace; }
            body { width: ${paperWidth}; margin: 0 auto; padding: 6px; color: #000; background: #fff; font-size: 11px; line-height: 1.35; }
            .center { text-align: center; }
            .bold { font-weight: 700; }
            .small { font-size: 10px; }
            .muted { color: #333; }
            .hr { border-top: 1px dashed #000; margin: 6px 0; }
            .row { display: flex; justify-content: space-between; gap: 6px; }
            .item { margin-bottom: 5px; }
            .item-name { font-weight: 700; word-break: break-word; }
            .grand { font-size: 13px; font-weight: 700; }
            @media print { body { width: 100%; padding: 0; } }
          </style>
        </head>
        <body>
          <div class="center bold" style="font-size:14px;">${biz.name || 'Business'}</div>
          ${biz.address ? `<div class="center small">${[biz.address, biz.city, biz.state, biz.pinCode].filter(Boolean).join(', ')}</div>` : ''}
          ${biz.phone ? `<div class="center small">Ph: ${biz.phone}</div>` : ''}
          ${biz.gstin ? `<div class="center small bold">GSTIN: ${biz.gstin}</div>` : ''}
          <div class="hr"></div>
          <div class="center bold">${docTitle}</div>
          <div class="row small"><span>No: ${invoice.invoiceNumber}</span><span>${new Date(invoice.invoiceDate).toLocaleDateString()}</span></div>
          <div class="small">Customer: ${cust.name || 'Walk-in'}</div>
          ${cust.mobile ? `<div class="small">Mobile: ${cust.mobile}</div>` : ''}
          ${cust.gstin ? `<div class="small">Cust GSTIN: ${cust.gstin}</div>` : ''}
          <div class="hr"></div>
          <div class="row bold small"><span>ITEM / QTY x RATE</span><span>AMT</span></div>
          <div class="hr"></div>
          ${itemsHtml}
          <div class="hr"></div>
          <div class="row small"><span>Subtotal</span><span>${Number(invoice.subtotal || 0).toFixed(2)}</span></div>
          ${Number(invoice.discountTotal || 0) > 0 ? `<div class="row small"><span>Discount</span><span>-${Number(invoice.discountTotal || 0).toFixed(2)}</span></div>` : ''}
          ${isInterState ? `<div class="row small"><span>IGST</span><span>${Number(invoice.igstTotal || 0).toFixed(2)}</span></div>` : `<div class="row small"><span>CGST</span><span>${Number(invoice.cgstTotal || 0).toFixed(2)}</span></div><div class="row small"><span>SGST</span><span>${Number(invoice.sgstTotal || 0).toFixed(2)}</span></div>`}
          <div class="hr"></div>
          <div class="row grand"><span>GRAND TOTAL</span><span>₹${Number(invoice.grandTotal || 0).toFixed(2)}</span></div>
          <div class="row small"><span>Paid</span><span>₹${Number(invoice.amountPaid || 0).toFixed(2)}</span></div>
          <div class="row small bold"><span>Balance</span><span>₹${Number(invoice.balanceDue || 0).toFixed(2)}</span></div>
          <div class="hr"></div>
          ${showUpiQr ? `
          <div class="center" style="margin:8px 0;">
            <div class="bold" style="font-size:12px;margin-bottom:4px;">SCAN &amp; PAY VIA UPI</div>
            <div style="width:160px;height:160px;margin:4px auto;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#fff;padding:6px;border:1px solid #000;">
              <img src="${settings.upiQrUrl}" alt="UPI QR" style="width:100%;height:100%;object-fit:contain;display:block;transform:${qrTransformCss};" />
            </div>
            ${settings.upiId ? `<div class="small bold" style="margin-top:4px;">UPI ID: ${settings.upiId}</div>` : ''}
          </div>
          <div class="hr"></div>` : ''}
          <div class="center small">${settings.footerText || 'Thank you for your business!'}</div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(invoiceLink);
      setSharedMsg('Invoice link copied!');
      setTimeout(() => setSharedMsg(''), 3000);
    } catch {}
  };

  const handleShareToChat = async (conv) => {
    const summary = `📄 *${docTitle} ${invoice.invoiceNumber}*\nBusiness: ${biz.name}\nCustomer: ${cust.name}\nDate: ${new Date(invoice.invoiceDate).toLocaleDateString()}\nTotal: ${fmtINR(invoice.grandTotal)}\nStatus: ${String(invoice.status).toUpperCase()}\n\nView Invoice: ${invoiceLink}`;
    try {
      let payloadContent = summary;
      let isEncrypted = false;
      let encryptionMetadata = {};
      const convKey = await getConversationCryptoKey(conv._id);
      if (convKey) {
        const encrypted = await encryptMessage(summary, convKey);
        payloadContent = encrypted.ciphertext;
        isEncrypted = true;
        encryptionMetadata = { iv: encrypted.iv, algorithm: encrypted.algorithm };
      }
      const res = await fetch(`/api/messages/${conv._id}`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          content: payloadContent,
          messageType: 'text',
          isEncrypted,
          encryptionMetadata
        })
      });
      const d = await res.json();
      if (d.success) {
        setSharedMsg(`Shared to ${conv.type === 'group' ? conv.groupDetails?.name : conv.otherUser?.username || 'chat'}`);
      } else {
        setSharedMsg(d.message || 'Failed to share invoice');
      }
    } catch {
      setSharedMsg('Failed to share invoice');
    }
    setShareOpen(false);
    setTimeout(() => setSharedMsg(''), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-1.5 sm:p-6">
      <div className="w-full max-w-4xl max-h-[96dvh] sm:max-h-[92vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Toolbar (Mobile-Friendly) */}
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/70">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-xs sm:text-sm text-white truncate">{invoice.invoiceNumber}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-500/20 text-indigo-300 shrink-0">
                {invoice.template || 'gst_tax'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Close invoice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {sharedMsg && (
            <span className="text-xs text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {sharedMsg}
            </span>
          )}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer"
              title="Copy invoice link"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShareOpen((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
              {shareOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-1 w-56 sm:w-60 max-h-56 overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-xl p-1.5 z-20">
                  {conversations.slice(0, 12).map((c) => (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => handleShareToChat(c)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-xs text-slate-200 truncate cursor-pointer"
                    >
                      {c.type === 'group' ? c.groupDetails?.name : c.otherUser?.nickname || c.otherUser?.username || 'Chat'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleThermalPrint('80mm')}
              className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer"
              title="80mm Thermal Receipt Print"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Thermal</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Accounting Sheet */}
        <div className="flex-1 overflow-y-auto p-2 sm:p-6 bg-slate-800/40">
          <div
            id="pulse-invoice-print-sheet"
            className="bg-white text-slate-900 rounded-xl shadow-lg p-3 sm:p-8 max-w-3xl mx-auto space-y-5 text-xs overflow-x-auto"
          >
            {/* Header */}
            <div className="header flex flex-wrap justify-between items-start gap-4 border-b-2 pb-4" style={{ borderColor: accent }}>
              <div className="flex items-start gap-3">
                {biz.logoUrl && (
                  <img src={biz.logoUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
                )}
                <div>
                  <h1 className="text-lg font-extrabold text-slate-900">{biz.legalName || biz.name}</h1>
                  {biz.address && <p className="text-slate-600 max-w-xs">{biz.address}</p>}
                  {(biz.state || biz.pinCode) && (
                    <p className="text-slate-600">{[biz.state, biz.pinCode].filter(Boolean).join(' - ')}</p>
                  )}
                  <p className="text-slate-600">
                    {[biz.phone && `Ph: ${biz.phone}`, biz.email].filter(Boolean).join(' | ')}
                  </p>
                  {biz.gstRegistered && biz.gstin && (
                    <p className="font-bold text-slate-800 mt-0.5">GSTIN: {biz.gstin}</p>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-base font-extrabold tracking-wide" style={{ color: accent }}>
                  {docTitle}
                </div>
                <div className="font-mono font-bold text-slate-900 mt-1">#{invoice.invoiceNumber}</div>
                <div className="text-slate-600 mt-0.5">
                  Date: {new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}
                </div>
                {invoice.dueDate && (
                  <div className="text-slate-600">Due: {new Date(invoice.dueDate).toLocaleDateString('en-IN')}</div>
                )}
                {invoice.placeOfSupply && (
                  <div className="text-slate-600">Place of Supply: {invoice.placeOfSupply}</div>
                )}
                {invoice.reverseCharge && (
                  <div className="text-[10px] font-bold text-amber-700 mt-0.5">Reverse Charge: Applicable</div>
                )}
              </div>
            </div>

            {/* Bill To */}
            <div className="grid2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="box border border-slate-200 rounded-lg p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">Billed To</div>
                <div className="font-bold text-slate-900 text-sm">{cust.name}</div>
                {cust.billingAddress && <div className="text-slate-600">{cust.billingAddress}</div>}
                {(cust.state || cust.pinCode) && (
                  <div className="text-slate-600">{[cust.state, cust.pinCode].filter(Boolean).join(' - ')}</div>
                )}
                {cust.mobile && <div className="text-slate-600">Mobile: {cust.mobile}</div>}
                {cust.email && <div className="text-slate-600">Email: {cust.email}</div>}
                {cust.gstin && <div className="font-semibold text-slate-800 mt-0.5">GSTIN: {cust.gstin}</div>}
              </div>
              <div className="box border border-slate-200 rounded-lg p-3 flex flex-col justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">Payment Summary</div>
                  <div className="flex justify-between"><span>Status:</span><strong className="uppercase">{String(invoice.status).replace('_', ' ')}</strong></div>
                  <div className="flex justify-between"><span>Amount Paid:</span><span>{fmtINR(invoice.amountPaid)}</span></div>
                  <div className="flex justify-between"><span>Balance Due:</span><strong className="text-rose-600">{fmtINR(invoice.balanceDue)}</strong></div>
                </div>
                {settings.paymentInstructions && (
                  <div className="text-[11px] text-slate-600 border-t border-slate-100 pt-1.5 mt-2">
                    {settings.paymentInstructions}
                  </div>
                )}
              </div>
            </div>

            {/* Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr style={{ backgroundColor: accent, color: '#fff' }}>
                    <th className="p-2 text-left">#</th>
                    <th className="p-2 text-left">Item & Description</th>
                    <th className="p-2 text-left">HSN/SAC</th>
                    <th className="p-2 right text-right">Qty</th>
                    <th className="p-2 right text-right">Rate</th>
                    <th className="p-2 right text-right">Disc</th>
                    <th className="p-2 right text-right">Taxable</th>
                    {invoice.supplyType !== 'exempt' && (
                      isInterState ? (
                        <th className="p-2 right text-right">IGST</th>
                      ) : (
                        <>
                          <th className="p-2 right text-right">CGST</th>
                          <th className="p-2 right text-right">SGST</th>
                        </>
                      )
                    )}
                    <th className="p-2 right text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(invoice.items || []).map((item, idx) => (
                    <tr key={item._id || idx} className="border-b border-slate-200">
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        {item.description && <div className="text-[10px] text-slate-500">{item.description}</div>}
                      </td>
                      <td className="p-2">{item.hsnSac || '—'}</td>
                      <td className="p-2 right text-right">{item.quantity} {item.unit}</td>
                      <td className="p-2 right text-right">{fmtINR(item.unitPrice)}</td>
                      <td className="p-2 right text-right">{fmtINR(item.discountAmount)}</td>
                      <td className="p-2 right text-right">{fmtINR(item.taxableValue)}</td>
                      {invoice.supplyType !== 'exempt' && (
                        isInterState ? (
                          <td className="p-2 right text-right">
                            {fmtINR(item.igstAmount)} ({item.igstRate}%)
                          </td>
                        ) : (
                          <>
                            <td className="p-2 right text-right">
                              {fmtINR(item.cgstAmount)} ({item.cgstRate}%)
                            </td>
                            <td className="p-2 right text-right">
                              {fmtINR(item.sgstAmount)} ({item.sgstRate}%)
                            </td>
                          </>
                        )
                      )}
                      <td className="p-2 right text-right font-semibold">{fmtINR(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals & Signature */}
            <div className="flex flex-wrap justify-between items-end gap-6 pt-2">
              <div className="max-w-sm space-y-2 text-[11px] text-slate-600">
                {invoice.notes && (
                  <div>
                    <strong className="text-slate-800">Notes:</strong> {invoice.notes}
                  </div>
                )}
                {(invoice.termsAndConditions || settings.termsAndConditions) && (
                  <div>
                    <strong className="text-slate-800">Terms & Conditions:</strong>{' '}
                    {invoice.termsAndConditions || settings.termsAndConditions}
                  </div>
                )}
              </div>

              <div className="totals w-full sm:w-72 space-y-1 ml-auto">
                <div className="flex justify-between"><span>Taxable Amount:</span><span>{fmtINR(invoice.taxableAmount)}</span></div>
                {invoice.invoiceDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700"><span>Invoice Discount:</span><span>-{fmtINR(invoice.invoiceDiscountAmount)}</span></div>
                )}
                {invoice.cgstTotal > 0 && <div className="flex justify-between"><span>CGST:</span><span>{fmtINR(invoice.cgstTotal)}</span></div>}
                {invoice.sgstTotal > 0 && <div className="flex justify-between"><span>SGST:</span><span>{fmtINR(invoice.sgstTotal)}</span></div>}
                {invoice.igstTotal > 0 && <div className="flex justify-between"><span>IGST:</span><span>{fmtINR(invoice.igstTotal)}</span></div>}
                {invoice.additionalCharges > 0 && <div className="flex justify-between"><span>Additional Charges:</span><span>{fmtINR(invoice.additionalCharges)}</span></div>}
                {invoice.roundOff !== 0 && <div className="flex justify-between"><span>Round Off:</span><span>{fmtINR(invoice.roundOff)}</span></div>}
                <div className="grand flex justify-between font-extrabold text-sm border-t-2 pt-1.5" style={{ borderColor: accent, color: accent }}>
                  <span>Grand Total:</span>
                  <span>{fmtINR(invoice.grandTotal)}</span>
                </div>
              </div>
            </div>

            {showUpiQr && (
              <div className="my-5 flex justify-center" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                <div className="flex flex-col items-center text-center border-2 border-slate-200 rounded-2xl px-6 py-4 bg-slate-50/80 shadow-sm">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">
                    Scan &amp; Pay via UPI
                  </span>
                  <div className="w-44 h-44 bg-white rounded-xl border border-slate-300 p-2.5 overflow-hidden flex items-center justify-center shadow-inner">
                    <img
                      src={settings.upiQrUrl}
                      alt="UPI QR Code"
                      className="w-full h-full object-contain"
                      style={{ transform: qrTransformCss }}
                    />
                  </div>
                  {settings.upiId && (
                    <span className="text-xs text-slate-700 mt-2 font-semibold">
                      UPI ID: {settings.upiId}
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 mt-0.5">
                    Payable: {fmtINR(Number(invoice.balanceDue) > 0 ? invoice.balanceDue : invoice.grandTotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-between items-end pt-4 border-t border-slate-200 text-[11px] text-slate-500 gap-4">
              <span>{settings.footerText || 'Thank you for your business!'}</span>
              <div className="text-right">
                {settings.signatureUrl && <img src={settings.signatureUrl} alt="Signature" className="h-10 ml-auto mb-1" />}
                <div className="font-semibold text-slate-700">Authorized Signatory</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
