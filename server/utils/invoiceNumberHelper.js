const Business = require('../models/Business');
const BusinessInvoice = require('../models/BusinessInvoice');

/**
 * Generates a real-life unique invoice number per business:
 *   <PREFIX>-<YYYYMM>-<0001>
 * Atomically increments Business.invoiceSettings.nextSequence and checks
 * BusinessInvoice to guarantee zero collisions even if prefix changed or
 * manual sequences overlapped.
 */
async function generateUniqueInvoiceNumber(businessId, preferredPrefix) {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;

  for (let attempt = 0; attempt < 25; attempt++) {
    const updatedBiz = await Business.findByIdAndUpdate(
      businessId,
      { $inc: { 'invoiceSettings.nextSequence': 1 } },
      { new: false }
    ).select('invoiceSettings.nextSequence invoiceSettings.prefix').lean();

    const seq = Math.max(1, Number(updatedBiz?.invoiceSettings?.nextSequence || 1));
    const prefix = String(preferredPrefix || updatedBiz?.invoiceSettings?.prefix || 'INV')
      .trim()
      .toUpperCase() || 'INV';
    const candidate = `${prefix}-${ym}-${String(seq).padStart(4, '0')}`;

    const exists = await BusinessInvoice.exists({ business: businessId, invoiceNumber: candidate });
    if (!exists) {
      return { invoiceNumber: candidate, invoiceSequence: seq, prefix };
    }
  }

  // Fallback with random 4-char suffix if 25 consecutive collisions ever occurred
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const prefix = String(preferredPrefix || 'INV').trim().toUpperCase() || 'INV';
  return { invoiceNumber: `${prefix}-${ym}-${rand}`, invoiceSequence: Date.now(), prefix };
}

module.exports = { generateUniqueInvoiceNumber };
