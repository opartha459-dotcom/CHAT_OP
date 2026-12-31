import React from 'react';

/**
 * Free, zero-dependency rotating border beam inspired by Magic UI.
 * Pure CSS conic-gradient mask so it stays GPU-composited and silky smooth.
 */
export const BorderBeam = ({
  size = 180,
  duration = 8,
  colorFrom = '#a78bfa',
  colorTo = '#38bdf8',
  className = ''
}) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden ${className}`}
    style={{
      padding: '1px',
      WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
      WebkitMaskComposite: 'xor',
      maskComposite: 'exclude'
    }}
  >
    <div
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square animate-border-beam"
      style={{
        width: `max(180%, ${size * 3}px)`,
        background: `conic-gradient(from 0deg, transparent 0deg, transparent 275deg, ${colorFrom} 315deg, ${colorTo} 345deg, transparent 360deg)`,
        animationDuration: `${duration}s`
      }}
    />
  </div>
);
