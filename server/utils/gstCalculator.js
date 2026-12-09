// Centralized Indian GST & Financial Calculation Engine (paise-safe rounding)

const INDIAN_STATES = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' }
];

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const toPaise = (n) => Math.round((Number(n) || 0) * 100);
const fromPaise = (p) => Math.round(p) / 100;

function resolveStateCode(stateInput = '', gstin = '') {
  if (gstin && /^\d{2}/.test(gstin.trim())) {
    return gstin.trim().slice(0, 2);
  }
  const clean = String(stateInput || '').trim().toLowerCase();
  if (!clean) return '';
  const byCode = INDIAN_STATES.find((s) => s.code === clean);
  if (byCode) return byCode.code;
  const byName = INDIAN_STATES.find((s) => s.name.toLowerCase() === clean);
  return byName ? byName.code : '';
}

function determineSupplyType({ business, customer, placeOfSupply, invoiceType }) {
  if (
    !business?.gstRegistered ||
    business?.gstRegistrationType === 'unregistered' ||
    business?.gstRegistrationType === 'composition' ||
    invoiceType === 'bill_of_supply' ||
    invoiceType === 'non_gst_invoice'
  ) {
    return 'exempt';
  }

  const bizCode = resolveStateCode(business.stateCode || business.state, business.gstin);
  const posCode = resolveStateCode(placeOfSupply || customer?.stateCode || customer?.state, customer?.gstin);

  if (!bizCode || !posCode) {
    return 'intra_state';
  }
  return bizCode === posCode ? 'intra_state' : 'inter_state';
}

function calculateInvoiceTotals({
  business,
  customer,
  items = [],
  invoiceType = 'gst_tax_invoice',
  pricingMode = 'exclusive',
  placeOfSupply = '',
  invoiceDiscountType = 'amount',
  invoiceDiscountValue = 0,
  additionalCharges = 0,
  enableRoundOff = true
}) {
  const supplyType = determineSupplyType({ business, customer, placeOfSupply, invoiceType });
  const isTaxableInvoice = supplyType !== 'exempt';

  let subtotalPaise = 0;
  let itemDiscountTotalPaise = 0;
  let rawTaxableTotalPaise = 0;

  // First pass: compute line base & item discount
  const preLines = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const gstRate = isTaxableInvoice && (item.taxCategory || 'taxable') === 'taxable'
      ? Math.max(0, Number(item.gstRate) || 0)
      : 0;

    const grossPaise = toPaise(qty * unitPrice);
    let discPaise = 0;
    const dVal = Math.max(0, Number(item.discountValue) || 0);
    if (item.discountType === 'percent') {
      discPaise = Math.round((grossPaise * Math.min(100, dVal)) / 100);
    } else {
      discPaise = Math.min(grossPaise, toPaise(dVal));
    }

    const netAfterItemDiscPaise = Math.max(0, grossPaise - discPaise);
    let lineTaxablePaise = netAfterItemDiscPaise;
    if (pricingMode === 'inclusive' && gstRate > 0) {
      lineTaxablePaise = Math.round((netAfterItemDiscPaise * 100) / (100 + gstRate));
    }

    subtotalPaise += lineTaxablePaise + discPaise;
    itemDiscountTotalPaise += discPaise;
    rawTaxableTotalPaise += lineTaxablePaise;

    return {
      product: item.product || null,
      name: String(item.name || 'Item').trim(),
      description: String(item.description || '').trim(),
      sku: String(item.sku || '').trim(),
      hsnSac: String(item.hsnSac || '').trim(),
      unit: String(item.unit || 'PCS').trim().toUpperCase(),
      quantity: qty,
      unitPrice: round2(unitPrice),
      discountType: item.discountType === 'percent' ? 'percent' : 'amount',
      discountValue: round2(dVal),
      discountAmount: fromPaise(discPaise),
      gstRate: round2(gstRate),
      taxCategory: item.taxCategory || 'taxable',
      _lineTaxablePaise: lineTaxablePaise
    };
  });

  // Invoice-level discount distributed proportionally across taxable lines
  let invDiscPaise = 0;
  const invDiscVal = Math.max(0, Number(invoiceDiscountValue) || 0);
  if (invoiceDiscountType === 'percent') {
    invDiscPaise = Math.round((rawTaxableTotalPaise * Math.min(100, invDiscVal)) / 100);
  } else {
    invDiscPaise = Math.min(rawTaxableTotalPaise, toPaise(invDiscVal));
  }

  let taxableAmountPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;

  const computedItems = preLines.map((line) => {
    const share = rawTaxableTotalPaise > 0
      ? Math.round((invDiscPaise * line._lineTaxablePaise) / rawTaxableTotalPaise)
      : 0;
    const finalTaxablePaise = Math.max(0, line._lineTaxablePaise - share);

    let cgstRate = 0;
    let sgstRate = 0;
    let igstRate = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    if (isTaxableInvoice && line.gstRate > 0) {
      if (supplyType === 'inter_state') {
        igstRate = line.gstRate;
        igstPaise = Math.round((finalTaxablePaise * igstRate) / 100);
      } else {
        cgstRate = round2(line.gstRate / 2);
        sgstRate = round2(line.gstRate / 2);
        const totalLineTaxPaise = Math.round((finalTaxablePaise * line.gstRate) / 100);
        cgstPaise = Math.floor(totalLineTaxPaise / 2);
        sgstPaise = totalLineTaxPaise - cgstPaise;
      }
    }

    const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
    const lineTotalPaise = finalTaxablePaise + totalTaxPaise;

    taxableAmountPaise += finalTaxablePaise;
    cgstTotalPaise += cgstPaise;
    sgstTotalPaise += sgstPaise;
    igstTotalPaise += igstPaise;

    const { _lineTaxablePaise, ...cleanLine } = line;
    return {
      ...cleanLine,
      taxableValue: fromPaise(finalTaxablePaise),
      cgstRate,
      cgstAmount: fromPaise(cgstPaise),
      sgstRate,
      sgstAmount: fromPaise(sgstPaise),
      igstRate,
      igstAmount: fromPaise(igstPaise),
      totalTax: fromPaise(totalTaxPaise),
      lineTotal: fromPaise(lineTotalPaise)
    };
  });

  const taxTotalPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;
  const addChargesPaise = Math.max(0, toPaise(additionalCharges));
  const rawGrandPaise = taxableAmountPaise + taxTotalPaise + addChargesPaise;
  const roundedGrandPaise = enableRoundOff ? Math.round(rawGrandPaise / 100) * 100 : rawGrandPaise;
  const roundOffPaise = roundedGrandPaise - rawGrandPaise;

  return {
    supplyType,
    placeOfSupplyCode: resolveStateCode(placeOfSupply || customer?.stateCode || customer?.state, customer?.gstin),
    items: computedItems,
    subtotal: fromPaise(subtotalPaise),
    itemDiscountTotal: fromPaise(itemDiscountTotalPaise),
    invoiceDiscountAmount: fromPaise(invDiscPaise),
    taxableAmount: fromPaise(taxableAmountPaise),
    cgstTotal: fromPaise(cgstTotalPaise),
    sgstTotal: fromPaise(sgstTotalPaise),
    igstTotal: fromPaise(igstTotalPaise),
    taxTotal: fromPaise(taxTotalPaise),
    additionalCharges: fromPaise(addChargesPaise),
    roundOff: fromPaise(roundOffPaise),
    grandTotal: fromPaise(roundedGrandPaise)
  };
}

module.exports = {
  INDIAN_STATES,
  round2,
  resolveStateCode,
  determineSupplyType,
  calculateInvoiceTotals
};
