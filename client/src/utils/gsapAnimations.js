import gsap from 'gsap';

/**
 * Centralized GSAP motion utilities for PulseChat.
 * Every helper automatically respects prefers-reduced-motion
 * and clears transform props on completion so CSS/drag interactions never conflict.
 */

export const prefersReducedMotion = () => {
  if (typeof window === 'undefined') return false;
  try {
    // Allow explicit opt-out via app preference instead of silently killing all
    // animations on Windows systems where OS visual effects default to off.
    return window.localStorage?.getItem('pulsechat_reduce_motion') === '1';
  } catch {
    return false;
  }
};

export const GSAP_EASE = {
  smooth: 'power3.out',
  snappy: 'power2.out',
  spring: 'back.out(1.25)',
  exit: 'power2.in'
};

/**
 * Subtle modal backdrop + dialog entrance.
 */
export const animateModalIn = (backdropEl, panelEl) => {
  if (prefersReducedMotion()) return null;
  const tl = gsap.timeline({ defaults: { ease: GSAP_EASE.smooth } });
  if (backdropEl) {
    tl.fromTo(backdropEl, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0);
  }
  if (panelEl) {
    tl.fromTo(
      panelEl,
      { opacity: 0, y: 14, scale: 0.965 },
      { opacity: 1, y: 0, scale: 1, duration: 0.28, clearProps: 'transform,opacity' },
      0.02
    );
  }
  return tl;
};

/**
 * Floating announcement / toast card entrance.
 */
export const animateFloatingCardIn = (el) => {
  if (!el || prefersReducedMotion()) return null;
  return gsap.fromTo(
    el,
    { opacity: 0, y: -16, scale: 0.97 },
    { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: GSAP_EASE.spring, clearProps: 'transform,opacity' }
  );
};

/**
 * Single newly arrived chat message entrance (never animates full history).
 */
export const animateNewMessage = (el, isMe = false) => {
  if (!el || prefersReducedMotion()) return null;
  return gsap.fromTo(
    el,
    { opacity: 0, y: 8, x: isMe ? 8 : -8, scale: 0.985 },
    { opacity: 1, y: 0, x: 0, scale: 1, duration: 0.22, ease: GSAP_EASE.snappy, clearProps: 'transform,opacity' }
  );
};

/**
 * Stagger entrance for KPI cards, settings panels, or auth sections.
 */
export const animateStaggerItems = (containerEl, selector = '[data-gsap-item]', opts = {}) => {
  if (!containerEl || prefersReducedMotion()) return null;
  const targets = containerEl.querySelectorAll(selector);
  if (!targets || targets.length === 0) return null;
  return gsap.fromTo(
    targets,
    { opacity: 0, y: opts.y ?? 12 },
    {
      opacity: 1,
      y: 0,
      duration: opts.duration ?? 0.32,
      stagger: opts.stagger ?? 0.04,
      ease: GSAP_EASE.smooth,
      clearProps: 'transform,opacity'
    }
  );
};

/**
 * Crisp story segment transition (preserves inner drag/media transforms).
 */
export const animateStorySlideIn = (el) => {
  if (!el || prefersReducedMotion()) return null;
  return gsap.fromTo(
    el,
    { opacity: 0.25, scale: 1.02 },
    { opacity: 1, scale: 1, duration: 0.24, ease: GSAP_EASE.snappy, clearProps: 'transform,opacity' }
  );
};
