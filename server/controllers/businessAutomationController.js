const Business = require('../models/Business');
const BusinessCustomer = require('../models/BusinessCustomer');
const BusinessInvoice = require('../models/BusinessInvoice');
const BusinessRecurringRule = require('../models/BusinessRecurringRule');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { calculateInvoiceTotals, round2 } = require('../utils/gstCalculator');
const { generateUniqueInvoiceNumber } = require('../utils/invoiceNumberHelper');
const { logBusinessAction } = require('./businessController');

const computeNextRunAt = (fromDate, frequency, intervalDays = 30) => {
  const d = new Date(fromDate || Date.now());
  if (frequency === 'daily') d.setDate(d.getDate() + 1);
  else if (frequency === 'weekly') d.setDate(d.getDate() + 7);
  else if (frequency === 'monthly') d.setMonth(d.getMonth() + 1);
  else if (frequency === 'quarterly') d.setMonth(d.getMonth() + 3);
  else if (frequency === 'yearly') d.setFullYear(d.getFullYear() + 1);
  else d.setDate(d.getDate() + Math.max(1, Number(intervalDays) || 30));
  return d;
};

const sendInvoiceToCustomerChat = async ({ business, invoice, customer, actorUserId, io = null, ruleTitle = '', isReminder = false }) => {
  if (!customer?.linkedUser && (customer?.email || customer?.mobile)) {
    const orConds = [];
    if (customer.email) orConds.push({ email: String(customer.email).trim().toLowerCase() });
    if (customer.mobile) {
      const cleanMobile = String(customer.mobile).trim();
      orConds.push({ phone: cleanMobile }, { phoneNumber: cleanMobile });
    }
    if (orConds.length > 0) {
      const matchedUser = await User.findOne({ $or: orConds }).select('_id').lean();
      if (matchedUser?._id) {
        customer.linkedUser = matchedUser._id;
        await BusinessCustomer.findByIdAndUpdate(customer._id, { linkedUser: matchedUser._id }).catch(() => { });
      }
    }
  }

  if (!customer?.linkedUser) {
    invoice.chatDeliveryStatus = 'not_linked';
    invoice.chatDeliveryError = 'Customer is not linked to a PulseChat user.';
    await invoice.save();
    return { status: 'not_linked' };
  }

  try {
    const senderId = actorUserId || business.owner;
    const recipientId = customer.linkedUser;
    const senderStr = senderId.toString();
    const recStr = recipientId.toString();

    let conversation = await Conversation.findOne({
      type: 'private',
      participants: senderStr === recStr ? [senderId] : { $all: [senderId, recipientId], $size: 2 }
    });
    const isNewConversation = !conversation;
    if (!conversation) {
      conversation = await Conversation.create({
        type: 'private',
        participants: senderStr === recStr ? [senderId] : [senderId, recipientId],
        isEncrypted: false,
        unreadCounts: { [senderStr]: 0, [recStr]: 0 }
      });
    }

    const link = `/chat?businessId=${business._id}&invoiceId=${invoice._id}`;
    const headerLine = isReminder
      ? `🔔 *Payment Reminder: ${invoice.invoiceNumber}* (${business.name})`
      : `📄 *${invoice.invoiceNumber}* (${business.name})`;
    const dueLine = isReminder && Number(invoice.balanceDue) > 0
      ? `\nBalance Due: ₹${round2(invoice.balanceDue).toFixed(2)}`
      : '';
    const summary = `${headerLine}\nCustomer: ${customer.name}\nTotal: ₹${round2(invoice.grandTotal).toFixed(2)}${dueLine}\nStatus: ${String(invoice.status).toUpperCase()}${ruleTitle ? `\n${isReminder ? 'Reminder' : 'Auto-Bill'}: ${ruleTitle}` : ''}\n\nView Invoice: ${link}`;

    const newMsg = await Message.create({
      conversation: conversation._id,
      sender: senderId,
      content: summary,
      messageType: 'text',
      isEncrypted: false
    });
    const populatedMsg = await Message.findById(newMsg._id)
      .populate('sender', 'username nickname avatar email')
      .lean();

    conversation.lastMessage = newMsg._id;
    conversation.unreadCounts = conversation.unreadCounts || {};
    if (senderStr !== recStr) {
      conversation.unreadCounts[recStr] = (conversation.unreadCounts[recStr] || 0) + 1;
    }
    conversation.markModified('unreadCounts');
    await conversation.save();

    invoice.chatDeliveryStatus = 'sent';
    invoice.chatDeliveryError = '';
    invoice.chatConversationId = conversation._id;
    await invoice.save();

    if (io) {
      const convIdStr = conversation._id.toString();
      io.to(convIdStr).emit('message:received', populatedMsg);
      io.to(convIdStr).emit('message:new', populatedMsg);

      const targetUsers = senderStr === recStr ? [recStr] : [senderStr, recStr];
      targetUsers.forEach((uid) => {
        if (isNewConversation) {
          io.to(`user:${uid}`).emit('conversation:new', conversation);
        }
        io.to(`user:${uid}`).emit('message:received', populatedMsg);
        io.to(`user:${uid}`).emit('message:new', populatedMsg);
        io.to(`user:${uid}`).emit('conversation:updated', {
          conversationId: convIdStr,
          lastMessage: populatedMsg
        });
      });

      io.to(`user:${recStr}`).emit('business:customer_updated', {
        businessId: business._id.toString(),
        invoiceId: invoice._id.toString()
      });
    }
    return { status: 'sent', conversationId: conversation._id };
  } catch (err) {
    invoice.chatDeliveryStatus = 'failed';
    invoice.chatDeliveryError = err.message || 'Chat delivery failed';
    await invoice.save().catch(() => { });
    return { status: 'failed', error: invoice.chatDeliveryError };
  }
};

// Core execution helper used by both scheduler and manual "Run Now"
const executeRecurringRule = async (ruleId, actorUserId = null, io = null) => {
  const rule = await BusinessRecurringRule.findById(ruleId);
  if (!rule) throw new Error('Automation rule not found.');

  const business = await Business.findById(rule.business);
  if (!business || business.status !== 'active') {
    throw new Error('Business is not active.');
  }

  const targetCustomers = await BusinessCustomer.find({
    _id: { $in: rule.customers || [] },
    business: business._id,
    membershipStatus: { $ne: 'removed' }
  });

  if (targetCustomers.length === 0) {
    return { generatedCount: 0, remindedCount: 0, invoices: [] };
  }

  // Notify-Only mode: send reminder strictly for each customer's own matching invoice(s) without creating a new invoice
  if (rule.actionMode === 'notify_only') {
    const reminded = [];
    let dateRangeFilter = null;
    if (rule.targetInvoiceDate && /^\d{4}-\d{2}-\d{2}$/.test(rule.targetInvoiceDate)) {
      const dayStart = new Date(`${rule.targetInvoiceDate}T00:00:00.000`);
      const dayEnd = new Date(`${rule.targetInvoiceDate}T23:59:59.999`);
      if (!Number.isNaN(dayStart.getTime()) && !Number.isNaN(dayEnd.getTime())) {
        dateRangeFilter = {
          $or: [
            { invoiceDate: { $gte: dayStart, $lte: dayEnd } },
            { createdAt: { $gte: dayStart, $lte: dayEnd } }
          ]
        };
      }
    }

    const explicitMappings = Array.isArray(rule.customerInvoices) ? rule.customerInvoices : [];

    for (const cust of targetCustomers) {
      const custIdStr = cust._id.toString();
      const mappedIds = explicitMappings
        .filter((m) => m?.customer?.toString() === custIdStr && m?.invoice)
        .map((m) => m.invoice);

      const invFilter = {
        business: business._id,
        customer: cust._id,
        status: { $in: ['unpaid', 'partially_paid', 'issued'] }
      };

      if (mappedIds.length > 0) {
        invFilter._id = { $in: mappedIds };
      } else if (rule.targetInvoice) {
        // Only allow targetInvoice if it actually belongs to this exact customer
        invFilter._id = rule.targetInvoice;
      }

      if (dateRangeFilter) {
        Object.assign(invFilter, dateRangeFilter);
      }

      const matchingInvoices = mappedIds.length > 0 || dateRangeFilter
        ? await BusinessInvoice.find(invFilter).sort({ invoiceDate: -1, createdAt: -1 })
        : await BusinessInvoice.find(invFilter).sort({ invoiceDate: -1, createdAt: -1 }).limit(1);

      if (!matchingInvoices || matchingInvoices.length === 0) continue;

      for (const existingInvoice of matchingInvoices) {
        // Double-check strict customer ownership isolation
        if (existingInvoice.customer?.toString() !== custIdStr) continue;

        if (cust.linkedUser) {
          await Notification.create({
            recipient: cust.linkedUser,
            sender: actorUserId || business.owner,
            type: 'announcement',
            title: `${business.name}: Payment Reminder ${existingInvoice.invoiceNumber}`,
            body: `Balance Due: ₹${round2(existingInvoice.balanceDue ?? existingInvoice.grandTotal).toFixed(2)} (${rule.title})`,
            link: `/chat?businessId=${business._id}&invoiceId=${existingInvoice._id}`
          }).catch(() => { });
        }

        await sendInvoiceToCustomerChat({
          business,
          invoice: existingInvoice,
          customer: cust,
          actorUserId: actorUserId || business.owner,
          io,
          ruleTitle: rule.title,
          isReminder: true
        });

        reminded.push(existingInvoice);
      }
    }

    rule.lastRunAt = new Date();
    rule.totalRuns = (rule.totalRuns || 0) + 1;
    rule.nextRunAt = computeNextRunAt(new Date(), rule.frequency, rule.intervalDays);
    await rule.save();

    await logBusinessAction(
      business._id,
      actorUserId || rule.createdBy,
      'run_automation_reminder',
      'automation',
      rule._id,
      `Automation "${rule.title}" sent ${reminded.length} reminder(s) for existing invoice(s)`
    );

    return { generatedCount: 0, remindedCount: reminded.length, invoices: reminded, rule };
  }

  if (!Array.isArray(rule.items) || rule.items.length === 0) {
    return { generatedCount: 0, remindedCount: 0, invoices: [] };
  }

  const generated = [];
  const prefix = business.invoiceSettings?.prefix || 'INV';
  const runEpoch = Math.floor(Date.now() / 60000);

  for (const cust of targetCustomers) {
    const idempKey = `rule:${rule._id}:${cust._id}:${runEpoch}`;
    const alreadyExists = await BusinessInvoice.findOne({ business: business._id, idempotencyKey: idempKey }).lean();
    if (alreadyExists) continue;

    const { invoiceNumber, invoiceSequence: seqNum } = await generateUniqueInvoiceNumber(
      business._id,
      prefix
    );

    const calc = calculateInvoiceTotals({
      items: rule.items,
      businessState: business.state,
      businessStateCode: business.stateCode,
      placeOfSupply: cust.state || business.state,
      gstRegistered: business.gstRegistered,
      invoiceType: rule.invoiceType || (business.gstRegistered ? 'gst_tax_invoice' : 'non_gst_invoice'),
      pricingMode: 'exclusive',
      amountPaid: 0
    });

    const invoice = await BusinessInvoice.create({
      business: business._id,
      invoiceNumber,
      invoiceSequence: seqNum,
      invoiceType: rule.invoiceType || (business.gstRegistered ? 'gst_tax_invoice' : 'non_gst_invoice'),
      template: business.invoiceSettings?.defaultTemplate || 'gst_tax',
      status: 'unpaid',
      invoiceDate: new Date(),
      customer: cust._id,
      customerSnapshot: {
        name: cust.name || 'Customer',
        mobile: cust.mobile || '',
        email: cust.email || '',
        billingAddress: cust.billingAddress || '',
        state: cust.state || business.state || '',
        gstin: cust.gstin || '',
        customerType: cust.customerType || 'retail'
      },
      businessSnapshot: {
        name: business.name,
        legalName: business.legalName || business.name,
        logoUrl: business.logoUrl || '',
        phone: business.phone || '',
        email: business.email || '',
        address: business.address || '',
        city: business.city || '',
        state: business.state || '',
        stateCode: business.stateCode || '',
        pinCode: business.pinCode || '',
        gstin: business.gstin || '',
        gstRegistered: business.gstRegistered
      },
      placeOfSupply: cust.state || business.state || '',
      supplyType: calc.supplyType,
      pricingMode: 'exclusive',
      items: calc.items,
      subtotal: calc.subtotal,
      discountTotal: calc.discountTotal,
      taxableAmount: calc.taxableTotal,
      cgstTotal: calc.cgstTotal,
      sgstTotal: calc.sgstTotal,
      igstTotal: calc.igstTotal,
      taxTotal: calc.totalTax,
      roundOff: calc.roundOff,
      grandTotal: calc.grandTotal,
      amountPaid: 0,
      balanceDue: calc.grandTotal,
      notes: rule.notes || `Auto-generated by "${rule.title}"`,
      idempotencyKey: idempKey,
      chatDeliveryStatus: cust.linkedUser ? 'pending' : 'not_linked',
      createdBy: actorUserId || rule.createdBy
    });

    await BusinessCustomer.findByIdAndUpdate(cust._id, {
      $inc: {
        totalPurchases: round2(calc.grandTotal),
        outstandingBalance: round2(calc.grandTotal)
      },
      $set: { lastBilledAt: new Date() }
    });

    if (rule.autoNotifyCustomer) {
      if (cust.linkedUser) {
        await Notification.create({
          recipient: cust.linkedUser,
          sender: actorUserId || business.owner,
          type: 'announcement',
          title: `${business.name}: New Bill ${invoiceNumber}`,
          body: `Amount Due: ₹${round2(calc.grandTotal).toFixed(2)} (${rule.title})`,
          link: `/chat?businessId=${business._id}&invoiceId=${invoice._id}`
        }).catch(() => { });
      }
      await sendInvoiceToCustomerChat({
        business,
        invoice,
        customer: cust,
        actorUserId: actorUserId || business.owner,
        io,
        ruleTitle: rule.title
      });
    }

    generated.push(invoice);
  }

  rule.lastRunAt = new Date();
  rule.totalRuns = (rule.totalRuns || 0) + 1;
  rule.nextRunAt = computeNextRunAt(new Date(), rule.frequency, rule.intervalDays);
  await rule.save();

  await logBusinessAction(
    business._id,
    actorUserId || rule.createdBy,
    'run_automation',
    'automation',
    rule._id,
    `Automation "${rule.title}" generated ${generated.length} invoice(s)`
  );

  return { generatedCount: generated.length, invoices: generated, rule };
};

// GET /api/business/:businessId/automation
const getAutomationRules = async (req, res) => {
  try {
    const rules = await BusinessRecurringRule.find({ business: req.business._id })
      .populate('customers', 'name mobile email customerType')
      .sort({ isActive: -1, nextRunAt: 1 })
      .lean();
    return res.json({ success: true, rules });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load automation rules.' });
  }
};

// POST /api/business/:businessId/automation
const createAutomationRule = async (req, res) => {
  try {
    const {
      title,
      description = '',
      frequency = 'monthly',
      intervalDays = 30,
      nextRunAt,
      actionMode = 'create_invoice',
      targetInvoice = null,
      targetInvoiceDate = '',
      customerInvoices = [],
      customers = [],
      items = [],
      invoiceType,
      autoNotifyCustomer = true,
      notes = '',
      isActive = true
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Rule title is required.' });
    }
    if (!Array.isArray(customers) || customers.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one customer.' });
    }
    const resolvedMode = actionMode === 'notify_only' ? 'notify_only' : 'create_invoice';
    if (resolvedMode === 'create_invoice' && (!Array.isArray(items) || items.length === 0)) {
      return res.status(400).json({ success: false, message: 'Add at least one bill item.' });
    }

    const cleanItems = (Array.isArray(items) ? items : [])
      .filter((it) => it && it.name && Number(it.unitPrice) >= 0)
      .map((it) => ({
        product: it.product || null,
        name: String(it.name).trim(),
        hsnSac: String(it.hsnSac || '').trim(),
        quantity: Math.max(0.001, Number(it.quantity) || 1),
        unit: String(it.unit || 'PCS').trim(),
        unitPrice: Number(it.unitPrice) || 0,
        gstRate: Number(it.gstRate) || 0
      }));

    if (resolvedMode === 'create_invoice' && cleanItems.length === 0) {
      return res.status(400).json({ success: false, message: 'Valid bill item is required.' });
    }

    const parsedNext = nextRunAt ? new Date(nextRunAt) : computeNextRunAt(new Date(), frequency, intervalDays);

    const rule = await BusinessRecurringRule.create({
      business: req.business._id,
      title: title.trim(),
      description: String(description || '').trim(),
      isActive: Boolean(isActive),
      actionMode: resolvedMode,
      targetInvoice: targetInvoice || null,
      targetInvoiceDate: typeof targetInvoiceDate === 'string' ? targetInvoiceDate.trim() : '',
      customerInvoices: Array.isArray(customerInvoices)
        ? customerInvoices.filter((m) => m?.customer && m?.invoice)
        : [],
      frequency,
      intervalDays: Math.max(1, Number(intervalDays) || 30),
      nextRunAt: Number.isNaN(parsedNext.getTime()) ? new Date() : parsedNext,
      customers,
      items: cleanItems,
      invoiceType: invoiceType || (req.business.gstRegistered ? 'gst_tax_invoice' : 'non_gst_invoice'),
      autoNotifyCustomer: autoNotifyCustomer !== false,
      notes: String(notes || '').trim(),
      createdBy: req.user._id
    });

    const populated = await BusinessRecurringRule.findById(rule._id)
      .populate('customers', 'name mobile email customerType')
      .lean();

    await logBusinessAction(req.business._id, req.user._id, 'create_automation', 'automation', rule._id, `Created recurring bill "${rule.title}"`);
    return res.status(201).json({ success: true, rule: populated });
  } catch (err) {
    console.error('[business] createAutomationRule:', err);
    return res.status(500).json({ success: false, message: 'Failed to create automation rule.' });
  }
};

// PUT /api/business/:businessId/automation/:ruleId
const updateAutomationRule = async (req, res) => {
  try {
    const rule = await BusinessRecurringRule.findOne({ _id: req.params.ruleId, business: req.business._id });
    if (!rule) return res.status(404).json({ success: false, message: 'Automation rule not found.' });

    const { title, description, isActive, actionMode, targetInvoice, targetInvoiceDate, customerInvoices, frequency, intervalDays, nextRunAt, customers, items, autoNotifyCustomer, notes } = req.body;
    if (title !== undefined) rule.title = String(title).trim();
    if (description !== undefined) rule.description = String(description).trim();
    if (typeof isActive === 'boolean') rule.isActive = isActive;
    if (actionMode !== undefined) rule.actionMode = actionMode === 'notify_only' ? 'notify_only' : 'create_invoice';
    if (targetInvoice !== undefined) rule.targetInvoice = targetInvoice || null;
    if (targetInvoiceDate !== undefined) rule.targetInvoiceDate = String(targetInvoiceDate || '').trim();
    if (Array.isArray(customerInvoices)) {
      rule.customerInvoices = customerInvoices.filter((m) => m?.customer && m?.invoice);
    }
    if (frequency !== undefined) rule.frequency = frequency;
    if (intervalDays !== undefined) rule.intervalDays = Math.max(1, Number(intervalDays) || 30);
    if (nextRunAt !== undefined) {
      const d = new Date(nextRunAt);
      if (!Number.isNaN(d.getTime())) rule.nextRunAt = d;
    }
    if (Array.isArray(customers)) rule.customers = customers;
    if (Array.isArray(items) && items.length > 0) rule.items = items;
    if (typeof autoNotifyCustomer === 'boolean') rule.autoNotifyCustomer = autoNotifyCustomer;
    if (notes !== undefined) rule.notes = String(notes).trim();

    await rule.save();
    const populated = await BusinessRecurringRule.findById(rule._id)
      .populate('customers', 'name mobile email customerType')
      .lean();

    return res.json({ success: true, rule: populated });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update automation rule.' });
  }
};

// POST /api/business/:businessId/automation/:ruleId/run-now
const runAutomationRuleNow = async (req, res) => {
  try {
    const existing = await BusinessRecurringRule.findOne({ _id: req.params.ruleId, business: req.business._id });
    if (!existing) return res.status(404).json({ success: false, message: 'Automation rule not found.' });

    const io = req.app.get('io');
    const result = await executeRecurringRule(existing._id, req.user._id, io);
    const isNotifyOnly = existing.actionMode === 'notify_only';
    return res.json({
      success: true,
      generatedCount: result.generatedCount || 0,
      remindedCount: result.remindedCount || 0,
      message: isNotifyOnly
        ? `Sent ${result.remindedCount || 0} reminder(s) for existing invoice(s).`
        : `Generated and sent ${result.generatedCount || 0} invoice(s).`
    });
  } catch (err) {
    console.error('[business] runAutomationRuleNow:', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to run automation.' });
  }
};

// DELETE /api/business/:businessId/automation/:ruleId
const deleteAutomationRule = async (req, res) => {
  try {
    const rule = await BusinessRecurringRule.findOneAndDelete({ _id: req.params.ruleId, business: req.business._id });
    if (!rule) return res.status(404).json({ success: false, message: 'Automation rule not found.' });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete automation rule.' });
  }
};

// GET /api/business/:businessId/payment-tracker
const getMonthlyPaymentTracker = async (req, res) => {
  try {
    const businessId = req.business._id;
    const now = new Date();
    const monthParam = String(req.query.month || '').trim();
    let year = now.getFullYear();
    let monthIdx = now.getMonth();
    if (/^\d{4}-\d{2}$/.test(monthParam)) {
      const [y, m] = monthParam.split('-').map(Number);
      year = y;
      monthIdx = m - 1;
    }

    const startOfMonth = new Date(year, monthIdx, 1);
    const endOfMonth = new Date(year, monthIdx + 1, 1);

    const [customers, monthInvoices] = await Promise.all([
      BusinessCustomer.find({ business: businessId, membershipStatus: { $ne: 'removed' } })
        .select('name mobile email customerType totalPurchases totalPaid outstandingBalance lastBilledAt')
        .sort({ name: 1 })
        .lean(),
      BusinessInvoice.find({
        business: businessId,
        status: { $ne: 'cancelled' },
        invoiceDate: { $gte: startOfMonth, $lt: endOfMonth }
      })
        .select('customer invoiceNumber invoiceDate grandTotal amountPaid balanceDue status')
        .sort({ invoiceDate: -1 })
        .lean()
    ]);

    const invByCustomer = new Map();
    for (const inv of monthInvoices) {
      const cid = inv.customer?.toString();
      if (!cid) continue;
      if (!invByCustomer.has(cid)) invByCustomer.set(cid, []);
      invByCustomer.get(cid).push(inv);
    }

    let totalBilledThisMonth = 0;
    let totalCollectedThisMonth = 0;
    let totalDueThisMonth = 0;
    let paidCustomersCount = 0;
    let unpaidCustomersCount = 0;
    let allTimeOutstanding = 0;

    const rows = customers.map((c) => {
      const cid = c._id.toString();
      const invs = invByCustomer.get(cid) || [];
      const monthBilled = round2(invs.reduce((s, i) => s + Number(i.grandTotal || 0), 0));
      const monthPaid = round2(invs.reduce((s, i) => s + Number(i.amountPaid || 0), 0));
      const monthDue = round2(invs.reduce((s, i) => s + Number(i.balanceDue || 0), 0));

      let monthStatus = 'no_bills';
      if (invs.length > 0) {
        if (monthDue <= 0.01) {
          monthStatus = 'paid';
          paidCustomersCount += 1;
        } else if (monthPaid > 0) {
          monthStatus = 'partial';
          unpaidCustomersCount += 1;
        } else {
          monthStatus = 'unpaid';
          unpaidCustomersCount += 1;
        }
      } else if (Number(c.outstandingBalance || 0) > 0.01) {
        unpaidCustomersCount += 1;
      }

      totalBilledThisMonth = round2(totalBilledThisMonth + monthBilled);
      totalCollectedThisMonth = round2(totalCollectedThisMonth + monthPaid);
      totalDueThisMonth = round2(totalDueThisMonth + monthDue);
      allTimeOutstanding = round2(allTimeOutstanding + Number(c.outstandingBalance || 0));

      return {
        _id: c._id,
        name: c.name,
        mobile: c.mobile,
        email: c.email,
        customerType: c.customerType,
        monthBilled,
        monthPaid,
        monthDue,
        monthStatus,
        invoicesCount: invs.length,
        latestInvoice: invs[0] || null,
        overallOutstanding: round2(Number(c.outstandingBalance || 0))
      };
    });

    return res.json({
      success: true,
      month: `${year}-${String(monthIdx + 1).padStart(2, '0')}`,
      summary: {
        totalBilledThisMonth,
        totalCollectedThisMonth,
        totalDueThisMonth,
        paidCustomersCount,
        unpaidCustomersCount,
        allTimeOutstanding,
        totalCustomers: customers.length
      },
      rows
    });
  } catch (err) {
    console.error('[business] getMonthlyPaymentTracker:', err);
    return res.status(500).json({ success: false, message: 'Failed to load payment tracker.' });
  }
};

// POST /api/business/:businessId/invoices/:invoiceId/retry-chat
const retryInvoiceChatDelivery = async (req, res) => {
  try {
    const invoice = await BusinessInvoice.findOne({ _id: req.params.invoiceId, business: req.business._id });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    const customer = invoice.customer ? await BusinessCustomer.findById(invoice.customer) : null;
    if (!customer) return res.status(400).json({ success: false, message: 'Invoice has no linked customer record.' });

    const io = req.app.get('io');
    const result = await sendInvoiceToCustomerChat({
      business: req.business,
      invoice,
      customer,
      actorUserId: req.user._id,
      io
    });
    return res.json({ success: result.status === 'sent', ...result, invoice });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retry chat delivery.' });
  }
};

// POST /api/business/:businessId/invoices/:invoiceId/send-reminder
const sendManualInvoiceReminder = async (req, res) => {
  try {
    const invoice = await BusinessInvoice.findOne({ _id: req.params.invoiceId, business: req.business._id });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    const customer = invoice.customer ? await BusinessCustomer.findById(invoice.customer) : null;
    if (!customer) return res.status(400).json({ success: false, message: 'Invoice has no linked customer record.' });

    if (customer.linkedUser) {
      await Notification.create({
        recipient: customer.linkedUser,
        sender: req.user._id,
        type: 'announcement',
        title: `${req.business.name}: Payment Reminder ${invoice.invoiceNumber}`,
        body: `Balance Due: ₹${round2(invoice.balanceDue ?? invoice.grandTotal).toFixed(2)}`,
        link: `/chat?businessId=${req.business._id}&invoiceId=${invoice._id}`
      }).catch(() => { });
    }

    const io = req.app.get('io');
    const result = await sendInvoiceToCustomerChat({
      business: req.business,
      invoice,
      customer,
      actorUserId: req.user._id,
      io,
      isReminder: true
    });

    await logBusinessAction(
      req.business._id,
      req.user._id,
      'send_invoice_reminder',
      'invoice',
      invoice._id,
      `Sent payment reminder for ${invoice.invoiceNumber}`
    );

    return res.json({
      success: result.status === 'sent' || Boolean(customer.linkedUser),
      ...result,
      message: result.status === 'sent'
        ? `Reminder sent for ${invoice.invoiceNumber}.`
        : result.status === 'not_linked'
          ? 'Customer is not linked to a PulseChat user.'
          : 'Reminder failed to send.',
      invoice
    });
  } catch (err) {
    console.error('[business] sendManualInvoiceReminder:', err);
    return res.status(500).json({ success: false, message: 'Failed to send invoice reminder.' });
  }
};

// GET /api/business/:businessId/automation/eligible-invoices?date=YYYY-MM-DD
const getEligibleInvoicesForDate = async (req, res) => {
  try {
    const { date = '' } = req.query;
    const invFilter = {
      business: req.business._id,
      customer: { $ne: null },
      status: { $in: ['unpaid', 'partially_paid', 'issued'] }
    };

    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      const dayStart = new Date(`${date.trim()}T00:00:00.000`);
      const dayEnd = new Date(`${date.trim()}T23:59:59.999`);
      if (!Number.isNaN(dayStart.getTime()) && !Number.isNaN(dayEnd.getTime())) {
        invFilter.$or = [
          { invoiceDate: { $gte: dayStart, $lte: dayEnd } },
          { createdAt: { $gte: dayStart, $lte: dayEnd } }
        ];
      }
    }

    const invoices = await BusinessInvoice.find(invFilter)
      .populate('customer', 'name mobile email customerType linkedUser')
      .sort({ invoiceDate: -1, createdAt: -1 })
      .limit(200)
      .lean();

    const byCustomer = new Map();
    for (const inv of invoices) {
      const cust = inv.customer;
      if (!cust?._id) continue;
      const cid = cust._id.toString();
      if (!byCustomer.has(cid)) {
        byCustomer.set(cid, {
          customer: cust,
          invoices: []
        });
      }
      byCustomer.get(cid).invoices.push({
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        createdAt: inv.createdAt,
        grandTotal: inv.grandTotal,
        balanceDue: inv.balanceDue,
        status: inv.status,
        itemsSummary: (inv.items || []).map((it) => `${it.name} × ${it.quantity}`).join(', ')
      });
    }

    return res.json({
      success: true,
      date: date || '',
      groups: Array.from(byCustomer.values())
    });
  } catch (err) {
    console.error('[business] getEligibleInvoicesForDate:', err);
    return res.status(500).json({ success: false, message: 'Failed to load eligible invoices.' });
  }
};

module.exports = {
  executeRecurringRule,
  sendInvoiceToCustomerChat,
  retryInvoiceChatDelivery,
  sendManualInvoiceReminder,
  getEligibleInvoicesForDate,
  getAutomationRules,
  createAutomationRule,
  updateAutomationRule,
  runAutomationRuleNow,
  deleteAutomationRule,
  getMonthlyPaymentTracker
};
