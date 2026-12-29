const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { enforceMaintenance } = require('../middlewares/maintenanceGuard');
const { requireBusinessFeature, requireBusinessAccess } = require('../middlewares/businessGuard');
const { requireCompletedOnboarding } = require('../middlewares/onboardingGuard');
const {
  getBusinessPresets,
  getBusinessAccessStatus,
  requestBusinessAccess,
  getMyBusinesses,
  createBusiness,
  joinBusinessByCode,
  getBusinessDetails,
  updateBusinessProfile,
  getBusinessDashboard,
  getCustomers,
  createCustomer,
  updateCustomer,
  removeCustomer,
  getCustomerHistory,
  getProducts,
  createProduct,
  updateProduct,
  adjustProductStock,
  getInventoryHistory,
  getBusinessStaff,
  addBusinessStaff,
  updateBusinessStaff,
  removeBusinessStaff,
  cleanBusinessHistory,
  softDeleteBusiness,
  requestBusinessOldData,
  getBusinessOldDataRequests,
  downloadBusinessOldData
} = require('../controllers/businessController');
const {
  getBillingSuggestions,
  previewInvoiceCalculation,
  createInvoice,
  getInvoices,
  recordInvoicePayment,
  revokeInvoicePayment,
  cancelInvoice,
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getStories,
  getStoryHistory,
  getMyBusinessStoriesFeed,
  createStory,
  viewStory,
  replyToStory,
  deleteStory,
  exportBusinessReport,
  getCustomerPortalSummary,
  getSharedInvoiceById
} = require('../controllers/businessBillingController');
const {
  getAutomationRules,
  createAutomationRule,
  updateAutomationRule,
  runAutomationRuleNow,
  deleteAutomationRule,
  getMonthlyPaymentTracker,
  retryInvoiceChatDelivery,
  sendManualInvoiceReminder,
  getEligibleInvoicesForDate
} = require('../controllers/businessAutomationController');

router.use(protect, enforceMaintenance(), requireBusinessFeature());

// Global Business Room discovery & creation
router.get('/meta/presets', getBusinessPresets);
router.get('/access/status', getBusinessAccessStatus);
router.post('/access/request', requestBusinessAccess);
router.get('/my', getMyBusinesses);
router.get('/stories/feed', requireBusinessFeature('businessStoriesEnabled', 'Business Stories'), getMyBusinessStoriesFeed);
router.get('/invoices/:invoiceId/view', getSharedInvoiceById);
router.post('/', requireCompletedOnboarding, createBusiness);
router.post('/join/:inviteCode', joinBusinessByCode);

// Business Profile & Dashboard
router.get('/:businessId', requireBusinessAccess(null, { allowCustomerRead: true }), getBusinessDetails);
router.get('/:businessId/my-account', requireBusinessAccess(null, { allowCustomerRead: true }), getCustomerPortalSummary);
router.put('/:businessId', requireBusinessAccess('settings'), updateBusinessProfile);
router.get(
  '/:businessId/dashboard',
  requireBusinessFeature('businessAnalyticsEnabled', 'Business Analytics'),
  requireBusinessAccess('dashboard'),
  getBusinessDashboard
);

// Customer CRM
router.get(
  '/:businessId/customers',
  requireBusinessFeature('businessCustomersEnabled', 'Customer Management'),
  requireBusinessAccess('customers'),
  getCustomers
);
router.post(
  '/:businessId/customers',
  requireBusinessFeature('businessCustomersEnabled', 'Customer Management'),
  requireBusinessAccess('customers'),
  createCustomer
);
router.put(
  '/:businessId/customers/:customerId',
  requireBusinessFeature('businessCustomersEnabled', 'Customer Management'),
  requireBusinessAccess('customers'),
  updateCustomer
);
router.delete(
  '/:businessId/customers/:customerId',
  requireBusinessFeature('businessCustomersEnabled', 'Customer Management'),
  requireBusinessAccess('customers'),
  removeCustomer
);
router.get(
  '/:businessId/customers/:customerId/history',
  requireBusinessFeature('businessCustomersEnabled', 'Customer Management'),
  requireBusinessAccess('customers'),
  getCustomerHistory
);

// Products & Inventory
router.get(
  '/:businessId/products',
  requireBusinessFeature('businessProductsEnabled', 'Product Management'),
  requireBusinessAccess('products'),
  getProducts
);
router.post(
  '/:businessId/products',
  requireBusinessFeature('businessProductsEnabled', 'Product Management'),
  requireBusinessAccess('products'),
  createProduct
);
router.put(
  '/:businessId/products/:productId',
  requireBusinessFeature('businessProductsEnabled', 'Product Management'),
  requireBusinessAccess('products'),
  updateProduct
);
router.post(
  '/:businessId/products/:productId/stock',
  requireBusinessFeature('businessInventoryEnabled', 'Inventory Management'),
  requireBusinessAccess('inventory'),
  adjustProductStock
);
router.get(
  '/:businessId/inventory/history',
  requireBusinessFeature('businessInventoryEnabled', 'Inventory Management'),
  requireBusinessAccess('inventory'),
  getInventoryHistory
);

// Smart Billing & Invoices
router.get(
  '/:businessId/billing/suggestions',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('billing'),
  getBillingSuggestions
);
router.post(
  '/:businessId/billing/preview',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('billing'),
  previewInvoiceCalculation
);
router.post(
  '/:businessId/invoices',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('billing'),
  createInvoice
);
router.get(
  '/:businessId/invoices',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('invoices'),
  getInvoices
);
router.post(
  '/:businessId/invoices/:invoiceId/payments',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('payments'),
  recordInvoicePayment
);
router.post(
  '/:businessId/invoices/:invoiceId/revoke-payment',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('payments'),
  revokeInvoicePayment
);
router.post(
  '/:businessId/invoices/:invoiceId/cancel',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('invoices'),
  cancelInvoice
);

// Business Announcements (isolated)
router.get(
  '/:businessId/announcements',
  requireBusinessFeature('businessAnnouncementsEnabled', 'Business Announcements'),
  requireBusinessAccess(null, { allowCustomerRead: true }),
  getAnnouncements
);
router.post(
  '/:businessId/announcements',
  requireBusinessFeature('businessAnnouncementsEnabled', 'Business Announcements'),
  requireBusinessAccess('announcements'),
  createAnnouncement
);
router.put(
  '/:businessId/announcements/:announcementId',
  requireBusinessFeature('businessAnnouncementsEnabled', 'Business Announcements'),
  requireBusinessAccess('announcements'),
  updateAnnouncement
);
router.delete(
  '/:businessId/announcements/:announcementId',
  requireBusinessFeature('businessAnnouncementsEnabled', 'Business Announcements'),
  requireBusinessAccess('announcements'),
  deleteAnnouncement
);

// Business Stories (isolated)
router.get(
  '/:businessId/stories',
  requireBusinessFeature('businessStoriesEnabled', 'Business Stories'),
  requireBusinessAccess(null, { allowCustomerRead: true }),
  getStories
);
router.get(
  '/:businessId/stories/history',
  requireBusinessFeature('businessStoriesEnabled', 'Business Stories'),
  requireBusinessAccess('stories'),
  getStoryHistory
);
router.post(
  '/:businessId/stories',
  requireBusinessFeature('businessStoriesEnabled', 'Business Stories'),
  requireBusinessAccess('stories'),
  createStory
);
router.post(
  '/:businessId/stories/:storyId/view',
  requireBusinessFeature('businessStoriesEnabled', 'Business Stories'),
  requireBusinessAccess(null, { allowCustomerRead: true }),
  viewStory
);
router.post(
  '/:businessId/stories/:storyId/reply',
  requireBusinessFeature('businessStoriesEnabled', 'Business Stories'),
  requireBusinessAccess(null, { allowCustomerRead: true }),
  replyToStory
);
router.delete(
  '/:businessId/stories/:storyId',
  requireBusinessFeature('businessStoriesEnabled', 'Business Stories'),
  requireBusinessAccess('stories'),
  deleteStory
);

// Staff & Activity Logs
router.get(
  '/:businessId/staff',
  requireBusinessFeature('businessStaffEnabled', 'Staff Management'),
  requireBusinessAccess('staff'),
  getBusinessStaff
);
router.post(
  '/:businessId/staff',
  requireBusinessFeature('businessStaffEnabled', 'Staff Management'),
  requireBusinessAccess('staff'),
  addBusinessStaff
);
router.put(
  '/:businessId/staff/:memberId',
  requireBusinessFeature('businessStaffEnabled', 'Staff Management'),
  requireBusinessAccess('staff'),
  updateBusinessStaff
);
router.delete(
  '/:businessId/staff/:memberId',
  requireBusinessFeature('businessStaffEnabled', 'Staff Management'),
  requireBusinessAccess('staff'),
  removeBusinessStaff
);

// Reports & Exports
router.get(
  '/:businessId/export',
  requireBusinessFeature('businessExcelExportEnabled', 'Business Exports'),
  requireBusinessAccess('reports'),
  exportBusinessReport
);

// Recurring Invoice Automation & Monthly Payment Tracker
router.get(
  '/:businessId/automation',
  requireBusinessFeature('businessBillingEnabled', 'Billing & Automation'),
  requireBusinessAccess('billing'),
  getAutomationRules
);
router.get(
  '/:businessId/automation/eligible-invoices',
  requireBusinessFeature('businessBillingEnabled', 'Billing & Automation'),
  requireBusinessAccess('billing'),
  getEligibleInvoicesForDate
);
router.post(
  '/:businessId/automation',
  requireBusinessFeature('businessBillingEnabled', 'Billing & Automation'),
  requireBusinessAccess('billing'),
  createAutomationRule
);
router.put(
  '/:businessId/automation/:ruleId',
  requireBusinessFeature('businessBillingEnabled', 'Billing & Automation'),
  requireBusinessAccess('billing'),
  updateAutomationRule
);
router.post(
  '/:businessId/automation/:ruleId/run-now',
  requireBusinessFeature('businessBillingEnabled', 'Billing & Automation'),
  requireBusinessAccess('billing'),
  runAutomationRuleNow
);
router.delete(
  '/:businessId/automation/:ruleId',
  requireBusinessFeature('businessBillingEnabled', 'Billing & Automation'),
  requireBusinessAccess('billing'),
  deleteAutomationRule
);
router.get(
  '/:businessId/payment-tracker',
  requireBusinessFeature('businessBillingEnabled', 'Payment Tracker'),
  requireBusinessAccess('invoices'),
  getMonthlyPaymentTracker
);
router.post(
  '/:businessId/invoices/:invoiceId/retry-chat',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('invoices'),
  retryInvoiceChatDelivery
);
router.post(
  '/:businessId/invoices/:invoiceId/send-reminder',
  requireBusinessFeature('businessBillingEnabled', 'Billing'),
  requireBusinessAccess('invoices'),
  sendManualInvoiceReminder
);
router.post('/:businessId/clean', requireBusinessAccess('owner_only'), cleanBusinessHistory);
router.delete('/:businessId', requireBusinessAccess('owner_only'), softDeleteBusiness);
router.post('/:businessId/old-data-requests', requireBusinessAccess('owner_only'), requestBusinessOldData);
router.get('/:businessId/old-data-requests', requireBusinessAccess('owner_only'), getBusinessOldDataRequests);
router.get('/:businessId/old-data-requests/:reqId/download', requireBusinessAccess('owner_only'), downloadBusinessOldData);

module.exports = router;
