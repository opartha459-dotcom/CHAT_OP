/**
 * Shared client constants and storage keys for consistent naming across PulseChat.
 */
export const STORAGE_KEYS = {
  TOKEN: 'pulsechat_token',
  ADMIN_THEME: 'pulse_admin_panel_theme',
  ADMIN_ACTIVE_TAB: 'pulse_admin_active_tab',
  SIDEBAR_HIDDEN_MENU_ITEMS: 'pulse_sidebar_hidden_menu_items',
  PENDING_EMAIL_VERIFICATION: 'pulse_pending_email_verification',
  CMS_IMAGE_HISTORY: 'pulsechat_cms_image_history'
};

export const DURATION_PRESETS = [
  { value: '1_month', label: 'Last 1 Month' },
  { value: '3_months', label: 'Last 3 Months' },
  { value: '6_months', label: 'Last 6 Months' },
  { value: '1_year', label: 'Last 1 Year' },
  { value: '2_years', label: 'Last 2 Years' },
  { value: 'all', label: 'All Data (Full History)' },
  { value: 'custom', label: 'Custom Date Range' }
];

export const PAGINATION_DEFAULTS = {
  PAGE_SIZE: 30,
  MAX_PAGE_SIZE: 100
};
