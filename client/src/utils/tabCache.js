/**
 * Lightweight in-memory stale-while-revalidate cache for tabs and panels.
 * Prevents tabs from flashing loading spinners or losing data when switching
 * between views and returning to a previously visited tab.
 */

const cacheStore = new Map();

export const getTabCache = (key, maxAgeMs = 5 * 60 * 1000) => {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (maxAgeMs > 0 && Date.now() - entry.timestamp > maxAgeMs) {
    cacheStore.delete(key);
    return null;
  }
  return entry.data;
};

export const setTabCache = (key, data) => {
  cacheStore.set(key, { data, timestamp: Date.now() });
  return data;
};

export const invalidateTabCache = (keyOrPrefix) => {
  if (!keyOrPrefix) {
    cacheStore.clear();
    return;
  }
  for (const key of cacheStore.keys()) {
    if (key === keyOrPrefix || key.startsWith(`${keyOrPrefix}:`)) {
      cacheStore.delete(key);
    }
  }
};
