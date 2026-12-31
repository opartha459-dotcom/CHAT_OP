import React from 'react';

/**
 * Free, zero-dependency shimmer pill badge inspired by Magic UI.
 */
export const AnimatedShinyBadge = ({ children, className = '' }) => (
  <span
    className={`relative inline-flex items-center justify-center overflow-hidden rounded-full border border-violet-500/35 bg-[#18112C]/85 px-4 py-1.5 backdrop-blur-md ${className}`}
  >
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -translate-x-full animate-shimmer-slide bg-gradient-to-r from-transparent via-white/15 to-transparent"
    />
    <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
  </span>
);
