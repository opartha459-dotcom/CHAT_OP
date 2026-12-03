// client/src/utils/appBasket.js
// Per-user App Basket persistence (saved apps, pin state, custom tags, order, and layout).

const keyFor = (userId) => `pulse_app_basket_${userId || 'guest'}`;
const layoutKeyFor = (userId) => `pulse_app_basket_layout_${userId || 'guest'}`;

const emitUpdate = (userId, basket) => {
  window.dispatchEvent(new CustomEvent('pulse:app-basket-updated', { detail: { userId, basket } }));
};

export const getBasket = (userId) => {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveBasket = (userId, basket) => {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(basket));
    emitUpdate(userId, basket);
  } catch {}
  return basket;
};

export const isInBasket = (userId, appId) => {
  return getBasket(userId).some((item) => item.appId === appId);
};

export const addToBasket = (userId, appId) => {
  const current = getBasket(userId);
  if (current.some((item) => item.appId === appId)) return current;
  const maxOrder = current.reduce((m, i) => Math.max(m, i.order || 0), 0);
  const next = [
    ...current,
    { appId, pinned: false, customTag: '', order: maxOrder + 1, addedAt: Date.now() }
  ];
  return saveBasket(userId, next);
};

export const removeFromBasket = (userId, appId) => {
  const next = getBasket(userId).filter((item) => item.appId !== appId);
  return saveBasket(userId, next);
};

export const togglePinInBasket = (userId, appId) => {
  const next = getBasket(userId).map((item) =>
    item.appId === appId ? { ...item, pinned: !item.pinned } : item
  );
  return saveBasket(userId, next);
};

export const setBasketItemTag = (userId, appId, customTag) => {
  const clean = String(customTag || '').trim().slice(0, 24);
  const next = getBasket(userId).map((item) =>
    item.appId === appId ? { ...item, customTag: clean } : item
  );
  return saveBasket(userId, next);
};

export const moveBasketItem = (userId, appId, direction) => {
  const list = [...getBasket(userId)].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (a.order || 0) - (b.order || 0);
  });
  const idx = list.findIndex((i) => i.appId === appId);
  if (idx < 0) return list;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= list.length) return list;
  // Only swap within same pin group
  if (list[idx].pinned !== list[targetIdx].pinned) return list;
  const temp = list[idx];
  list[idx] = list[targetIdx];
  list[targetIdx] = temp;
  const reindexed = list.map((item, i) => ({ ...item, order: i + 1 }));
  return saveBasket(userId, reindexed);
};

export const reorderBasketItems = (userId, sourceAppId, targetAppId) => {
  if (!sourceAppId || !targetAppId || sourceAppId === targetAppId) return getBasket(userId);
  const list = [...getBasket(userId)].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (a.order || 0) - (b.order || 0);
  });
  const fromIdx = list.findIndex((i) => i.appId === sourceAppId);
  const toIdx = list.findIndex((i) => i.appId === targetAppId);
  if (fromIdx < 0 || toIdx < 0) return list;
  // Keep pinned & unpinned groups separated cleanly
  if (list[fromIdx].pinned !== list[toIdx].pinned) return list;
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  const reindexed = list.map((item, i) => ({ ...item, order: i + 1 }));
  return saveBasket(userId, reindexed);
};

export const getBasketLayout = (userId) => {
  try {
    return localStorage.getItem(layoutKeyFor(userId)) === 'compact' ? 'compact' : 'detailed';
  } catch {
    return 'detailed';
  }
};

export const setBasketLayout = (userId, layout) => {
  try {
    localStorage.setItem(layoutKeyFor(userId), layout);
  } catch {}
  return layout;
};
