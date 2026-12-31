import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../utils/gsapAnimations';

/**
 * Free, zero-dependency animated number ticker inspired by Magic UI / React Bits.
 * Preserves prefixes/suffixes (e.g. "< 50ms", "99.99%", "10K+") and renders
 * non-numeric labels (e.g. "AES-256") directly without distortion.
 */
export const NumberTicker = ({ value, className = '', duration = 1200 }) => {
  const str = String(value ?? '');
  const match = str.match(/^([^0-9]*)(\d+(?:\.\d+)?)(.*)$/);
  const isPureAnimatable =
    Boolean(match) && !/[a-zA-Z]-/.test(str) && !(match[1] && /[a-zA-Z]$/.test(match[1]));

  const ref = useRef(null);
  const [display, setDisplay] = useState(str);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (!isPureAnimatable || prefersReducedMotion()) {
      setDisplay(str);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const prefix = match[1];
    const targetNum = parseFloat(match[2]);
    const suffix = match[3];
    const decimals = (match[2].split('.')[1] || '').length;

    const runCount = () => {
      if (hasAnimated.current) return;
      hasAnimated.current = true;
      const start = performance.now();

      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        // Smooth easeOutExpo curve
        const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        const current = (targetNum * eased).toFixed(decimals);
        setDisplay(`${prefix}${current}${suffix}`);
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          runCount();
          observer.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [str, duration, isPureAnimatable]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
};
