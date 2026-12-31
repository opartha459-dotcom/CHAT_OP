import React, { useRef, useState } from 'react';

/**
 * Free, zero-dependency spotlight surface card inspired by Magic UI / React Bits.
 * Tracks subtle pointer highlight tinted with the active theme accent (--primary)
 * without excessive glow. Works cleanly in both light and dark themes.
 */
export const SpotlightCard = ({
  children,
  className = '',
  spotlightColor = 'rgba(99, 102, 241, 0.12)',
  ...props
}) => {
  const ref = useRef(null);
  const [spot, setSpot] = useState({ x: 0, y: 0, opacity: 0 });

  const handleMouseMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, opacity: 1 });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setSpot((s) => ({ ...s, opacity: 0 }))}
      className={`relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl transition-colors ${className}`}
      {...props}
    >
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity: spot.opacity,
          background: `radial-gradient(360px circle at ${spot.x}px ${spot.y}px, ${spotlightColor}, transparent 45%)`
        }}
        aria-hidden="true"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
};
