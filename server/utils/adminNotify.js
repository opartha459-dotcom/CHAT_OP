/**
 * Broadcast a lightweight notification event to all connected admin panel
 * sessions (desktop & mobile) so badge counts and tabs stay in sync in real time.
 */
const notifyAdminPanels = (io, payload = {}) => {
  if (!io) return;
  try {
    io.to('admin:room').emit('admin:notifications_updated', {
      area: payload.area || 'general',
      message: payload.message || '',
      timestamp: Date.now()
    });
  } catch (err) {
    console.warn('[adminNotify] failed to emit admin:notifications_updated:', err.message);
  }
};

module.exports = { notifyAdminPanels };
