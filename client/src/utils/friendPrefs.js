// client/src/utils/friendPrefs.js
// Per-user local preferences for friends/chats: custom nickname, custom tag, and custom order.

const keyFor = (userId) => `pulse_friend_prefs_${userId || 'guest'}`;

const emitUpdate = (userId, prefs) => {
  window.dispatchEvent(new CustomEvent('pulse:friend-prefs-updated', { detail: { userId, prefs } }));
};

export const getFriendPrefs = (userId) => {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const saveFriendPrefs = (userId, prefs) => {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(prefs));
    emitUpdate(userId, prefs);
  } catch {}
  return prefs;
};

export const setFriendNickname = (userId, convId, customNickname) => {
  const all = getFriendPrefs(userId);
  const existing = all[convId] || {};
  const clean = String(customNickname || '').trim().slice(0, 32);
  const next = { ...all, [convId]: { ...existing, customNickname: clean } };
  return saveFriendPrefs(userId, next);
};

export const setFriendTag = (userId, convId, customTag) => {
  const all = getFriendPrefs(userId);
  const existing = all[convId] || {};
  const clean = String(customTag || '').trim().slice(0, 24);
  const next = { ...all, [convId]: { ...existing, customTag: clean } };
  return saveFriendPrefs(userId, next);
};

export const reorderFriendList = (userId, orderedConvIds, sourceId, targetId) => {
  if (!sourceId || !targetId || sourceId === targetId) return getFriendPrefs(userId);
  const list = [...orderedConvIds];
  const fromIdx = list.indexOf(sourceId);
  const toIdx = list.indexOf(targetId);
  if (fromIdx < 0 || toIdx < 0) return getFriendPrefs(userId);
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  const all = { ...getFriendPrefs(userId) };
  list.forEach((id, idx) => {
    all[id] = { ...(all[id] || {}), order: idx + 1 };
  });
  return saveFriendPrefs(userId, all);
};

export const moveFriendItem = (userId, orderedConvIds, convId, direction) => {
  const list = [...orderedConvIds];
  const idx = list.indexOf(convId);
  if (idx < 0) return getFriendPrefs(userId);
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= list.length) return getFriendPrefs(userId);
  const temp = list[idx];
  list[idx] = list[targetIdx];
  list[targetIdx] = temp;
  const all = { ...getFriendPrefs(userId) };
  list.forEach((id, i) => {
    all[id] = { ...(all[id] || {}), order: i + 1 };
  });
  return saveFriendPrefs(userId, all);
};
