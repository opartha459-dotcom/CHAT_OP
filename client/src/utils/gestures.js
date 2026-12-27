/**
 * Centralized Gesture Management & Haptic Feedback System for PulseChat.
 *
 * Provides axis-locked swipe detection, swipe-down-to-dismiss, double-tap,
 * and safe haptic feedback with zero external dependencies.
 * Respects `prefers-reduced-motion` and ignores interactive controls.
 */

export const GESTURE_THRESHOLDS = {
  SWIPE_MIN_DISTANCE: 55,
  SWIPE_DISMISS_DISTANCE: 95,
  AXIS_LOCK_RATIO: 1.35,
  LONG_PRESS_MS: 450,
  DOUBLE_TAP_MS: 280
};

export const prefersReducedMotion = () => {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
  } catch {
    return false;
  }
};

/**
 * Trigger subtle haptic feedback on supported mobile devices.
 * @param {'light'|'medium'|'success'|'warning'} type
 */
export const triggerHaptic = (type = 'light') => {
  if (prefersReducedMotion()) return;
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (type === 'medium') navigator.vibrate(18);
    else if (type === 'success') navigator.vibrate([10, 35, 10]);
    else if (type === 'warning') navigator.vibrate(28);
    else navigator.vibrate(10);
  } catch {
    // Vibration API unavailable or blocked by user gesture policy
  }
};

/**
 * Returns true if the event target is an interactive element that should handle its own gestures.
 */
export const isGestureExcludedTarget = (target) => {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest('input, textarea, select, option, [contenteditable="true"], [data-no-gesture="true"]')
  );
};

/**
 * Axis-locked swipe direction detection.
 * Prevents horizontal swipes from triggering during vertical scroll and vice versa.
 */
export const detectSwipeDirection = (dx, dy, minDistance = GESTURE_THRESHOLDS.SWIPE_MIN_DISTANCE) => {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < minDistance && absY < minDistance) return null;

  if (absX > absY * GESTURE_THRESHOLDS.AXIS_LOCK_RATIO) {
    return dx > 0 ? 'right' : 'left';
  }
  if (absY > absX * GESTURE_THRESHOLDS.AXIS_LOCK_RATIO) {
    return dy > 0 ? 'down' : 'up';
  }
  return null;
};

/**
 * Check whether two sequential taps qualify as a double-tap.
 */
export const isDoubleTap = (lastTapTime, now = Date.now()) => {
  return Boolean(lastTapTime && now - lastTapTime <= GESTURE_THRESHOLDS.DOUBLE_TAP_MS);
};
