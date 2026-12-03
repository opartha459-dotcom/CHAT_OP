// client/src/utils/shortcuts.js
// Customizable keyboard shortcuts store & matching helpers.

export const SHORTCUT_STORAGE_KEY = 'pulse_keyboard_shortcuts';

export const DEFAULT_SHORTCUTS = {
  selectAll: 'ctrl+a',
  clearSelection: 'escape',
  focusSearch: 'ctrl+k',
  openChats: 'alt+1',
  openStories: 'alt+2',
  openCalls: 'alt+3',
  openCommunities: 'alt+4',
  openFriendMatch: 'alt+m',
  openExploreApps: 'alt+e',
  toggleBasketEdit: 'alt+b',
  openSettings: 'alt+s',
  toggleTheme: 'alt+t'
};

export const SHORTCUT_META = [
  { id: 'selectAll', label: 'Select All Items', desc: 'Select all items in lists, admin tables, or call history' },
  { id: 'clearSelection', label: 'Clear Selection / Close', desc: 'Deselect items or exit selection mode' },
  { id: 'focusSearch', label: 'Focus Search', desc: 'Jump straight to the search bar' },
  { id: 'openChats', label: 'Open Chats', desc: 'Switch to the Chats tab' },
  { id: 'openStories', label: 'Open Pulse Stories', desc: 'Switch to the Pulse Stories tab' },
  { id: 'openCalls', label: 'Open Calls', desc: 'Switch to the Calls tab' },
  { id: 'openCommunities', label: 'Open Communities', desc: 'Switch to the Communities tab' },
  { id: 'openFriendMatch', label: 'Open Friend Match', desc: 'Jump to Friend Match discovery' },
  { id: 'openExploreApps', label: 'Open Explore Apps', desc: 'Jump to Explore Apps marketplace' },
  { id: 'toggleBasketEdit', label: 'Edit App Basket', desc: 'Toggle Edit / Arrange mode in My App Basket' },
  { id: 'openSettings', label: 'Open Settings', desc: 'Open the Settings panel' },
  { id: 'toggleTheme', label: 'Toggle Theme', desc: 'Switch between Dark and Light mode' }
];

export const getShortcuts = () => {
  try {
    const raw = localStorage.getItem(SHORTCUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHORTCUTS };
    return { ...DEFAULT_SHORTCUTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
};

export const saveShortcuts = (map) => {
  const merged = { ...DEFAULT_SHORTCUTS, ...map };
  try {
    localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('pulse:shortcuts-updated', { detail: merged }));
  } catch {}
  return merged;
};

export const resetShortcuts = () => saveShortcuts(DEFAULT_SHORTCUTS);

export const isTypingTarget = (target) => {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
};

export const eventToCombo = (e) => {
  const key = e.key?.toLowerCase();
  if (!key || ['control', 'alt', 'shift', 'meta'].includes(key)) return '';
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('ctrl');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey) parts.push('shift');
  parts.push(key === ' ' ? 'space' : key);
  return parts.join('+');
};

export const matchesShortcut = (e, combo) => {
  if (!combo) return false;
  return eventToCombo(e) === combo.toLowerCase();
};

export const formatCombo = (combo) => {
  if (!combo) return 'Unset';
  return combo
    .split('+')
    .map((p) => (p === 'ctrl' ? 'Ctrl' : p === 'alt' ? 'Alt' : p === 'shift' ? 'Shift' : p.toUpperCase()))
    .join(' + ');
};
