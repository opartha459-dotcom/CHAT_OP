import React, { useId } from 'react';
import { Plus } from 'lucide-react';
import { useStoryRing } from '../../context/StoryRingContext';

const SIZES = {
  xs: { outer: 30, inner: 26, avatar: 'xs', stroke: 2 },
  sm: { outer: 38, inner: 34, avatar: 'sm', stroke: 2.25 },
  md: { outer: 48, inner: 43, avatar: 'md', stroke: 2.5 },
  lg: { outer: 58, inner: 52, avatar: 'lg', stroke: 2.75 },
  xl: { outer: 76, inner: 70, avatar: 'xl', stroke: 3 }
};

export const StoryRing = ({
  children,
  size = 'md',
  hasStatus = false,
  hasUnviewed = true,
  isPartiallyViewed = false,
  segmentCount = 1,
  segments = null,
  isOfficial = false,
  isBusiness = false,
  isGroup = false,
  isContact = false,
  isOwn = false,
  showAddBadge = false,
  onAddClick,
  onClick,
  className = '',
  title = '',
  customConfig = null
}) => {
  const { getRingBackground, storyRingConfig } = useStoryRing();
  const gradId = useId().replace(/:/g, '');

  const sizeSpec = typeof size === 'number'
    ? { outer: size + 8, inner: size + 2, stroke: 2.5 }
    : SIZES[size] || SIZES.md;

  const outerPx = sizeSpec.outer;
  const innerPx = sizeSpec.inner;
  const strokeWidth = sizeSpec.stroke || 2.5;

  // Normalize segment list: explicit segments array wins, else segmentCount defaults to !hasUnviewed.
  const normalizedSegments = Array.isArray(segments) && segments.length > 0
    ? segments.map(Boolean)
    : Array.from({ length: Math.max(1, Number(segmentCount) || 1) }, () => !hasUnviewed);
  const count = normalizedSegments.length;
  const useSegmentedSvg = hasStatus && count > 1;

  // Determine gradient stops for the unseen SVG arcs.
  const getUnseenGradientStops = () => {
    if (customConfig?.gradientColors?.length >= 2) {
      return customConfig.gradientColors;
    }
    if (customConfig?.type === 'solid' && customConfig.solidColor) {
      return [customConfig.solidColor, customConfig.solidColor];
    }
    if (isBusiness) {
      if (storyRingConfig?.business?.gradientColors?.length >= 2 && storyRingConfig?.business?.type !== 'solid') return storyRingConfig.business.gradientColors;
      return [storyRingConfig?.business?.solidColor || '#f97316', '#f59e0b'];
    }
    if (isOfficial) {
      if (storyRingConfig?.official?.gradientColors?.length >= 2 && storyRingConfig?.official?.type !== 'solid') return storyRingConfig.official.gradientColors;
      return [storyRingConfig?.official?.solidColor || '#8b5cf6', '#a855f7'];
    }
    if (isGroup) {
      if (storyRingConfig?.group?.gradientColors?.length >= 2 && storyRingConfig?.group?.type !== 'solid') return storyRingConfig.group.gradientColors;
      return [storyRingConfig?.group?.solidColor || '#06b6d4', '#3b82f6'];
    }
    if (isContact) {
      if (storyRingConfig?.contact?.gradientColors?.length >= 2 && storyRingConfig?.contact?.type !== 'solid') return storyRingConfig.contact.gradientColors;
      return [storyRingConfig?.contact?.solidColor || '#10b981', '#14b8a6'];
    }
    const bgStr = getRingBackground(isOfficial, true, isBusiness, isGroup, isContact) || '';
    // bgStr may be a linear-gradient(...) or a hex. Parse the color list if present.
    const match = bgStr.match(/linear-gradient\([^)]*\)/);
    if (match) {
      const colors = match[0].match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/g);
      if (colors && colors.length >= 2) return colors;
    }
    if (bgStr) return [bgStr, bgStr];
    return ['var(--primary, #6366f1)', '#8b5cf6'];
  };

  const gradientStops = getUnseenGradientStops();
  const viewedStroke = storyRingConfig?.viewedColor || '#94a3b8';
  const hasAnyUnseen = hasStatus && (useSegmentedSvg ? normalizedSegments.some((v) => !v) : hasUnviewed);
  const ringAnimEnabled = Boolean(hasAnyUnseen && storyRingConfig?.animationEnabled);
  const ringAnimStyle = storyRingConfig?.animationStyle || 'spin';
  const customSpeed = Math.max(1, Math.min(20, Number(storyRingConfig?.animationSpeedSeconds) || 6));
  const customDir = storyRingConfig?.animationDirection || 'normal';
  const customEase = storyRingConfig?.animationEasing || 'linear';
  const ringAnimClass = '';
  const ringAnimInline = !ringAnimEnabled
    ? { animation: 'none' }
    : ringAnimStyle === 'pulse'
      ? { animation: 'pulse 1.8s cubic-bezier(0.4, 0, 0.6, 1) infinite', transformOrigin: 'center center' }
      : ringAnimStyle === 'bounce'
        ? { animation: 'bounce 1.2s infinite', transformOrigin: 'center center' }
        : ringAnimStyle === 'ping'
          ? { animation: 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite', transformOrigin: 'center center' }
          : ringAnimStyle === 'glow'
            ? { animation: 'pulse 2.6s ease-in-out infinite', filter: 'brightness(1.2)', transformOrigin: 'center center' }
            : ringAnimStyle === 'custom'
              ? { animation: `spin ${customSpeed}s ${customEase} infinite ${customDir}`, transformOrigin: 'center center' }
              : { animation: 'spin 6s linear infinite', transformOrigin: 'center center' };

  // Compute ring styling (single circle or dashed own state)
  const getComputedStyle = () => {
    if (!hasStatus) {
      if (isOwn) {
        return {
          border: '2px dashed var(--tw-border-opacity, #94a3b8)',
          backgroundColor: 'transparent'
        };
      }
      return {};
    }

    if (useSegmentedSvg) {
      return { backgroundColor: 'transparent' };
    }

    if (!hasUnviewed) {
      // Fully viewed: muted clean border ring
      return {
        border: '2px solid',
        borderColor: viewedStroke,
        backgroundColor: 'transparent',
        opacity: 0.65
      };
    }

    // Unseen / active story ring:
    let bg = '';
    if (customConfig) {
      if (customConfig.type === 'solid' || !customConfig.gradientColors || customConfig.gradientColors.length < 2) {
        bg = customConfig.solidColor || '#6366f1';
      } else {
        const angle = customConfig.gradientAngle || 45;
        bg = `linear-gradient(${angle}deg, ${customConfig.gradientColors.join(', ')})`;
      }
    } else {
      bg = getRingBackground(isOfficial, true, isBusiness, isGroup, isContact);
    }

    return {
      background: bg,
      boxShadow: isBusiness
        ? '0 0 10px rgba(249, 115, 22, 0.35)'
        : isOfficial
          ? '0 0 12px rgba(139, 92, 246, 0.35)'
          : isGroup
            ? '0 0 10px rgba(6, 182, 212, 0.35)'
            : isContact
              ? '0 0 10px rgba(16, 185, 129, 0.35)'
              : '0 0 8px rgba(99, 102, 241, 0.25)'
    };
  };

  const ringStyle = getComputedStyle();

  // If no status and not own add-state, just render children cleanly
  if (!hasStatus && !isOwn) {
    return (
      <div className={`relative inline-flex items-center justify-center shrink-0 flex-shrink-0 ${className}`}>
        {children}
      </div>
    );
  }

  // Geometry for equal segmented SVG ring using exact polar arc paths (works for unlimited stories!)
  const center = outerPx / 2;
  const radius = center - strokeWidth / 2;

  // For extremely high counts (> 30), bucket proportionally into 24 crisp visible segments
  // so individual cuts never collapse into a solid sub-pixel line.
  const displaySegments = count <= 30
    ? normalizedSegments
    : Array.from({ length: 24 }, (_, i) => {
        const start = Math.floor((i * count) / 24);
        const end = Math.max(start + 1, Math.floor(((i + 1) * count) / 24));
        return normalizedSegments.slice(start, end).every(Boolean);
      });
  const segCount = displaySegments.length;
  const slotDeg = 360 / segCount;
  const gapDeg = Math.min(10, Math.max(2.5, slotDeg * 0.22));
  const arcDeg = Math.max(1.5, slotDeg - gapDeg);

  const polarToCartesian = (deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: center + radius * Math.cos(rad),
      y: center + radius * Math.sin(rad)
    };
  };

  const describeArc = (startDeg, endDeg) => {
    const start = polarToCartesian(startDeg);
    const end = polarToCartesian(endDeg);
    // Sweep flag 1 = clockwise (positive angle direction in SVG's y-down space).
    const sweep = 1;
    const largeArc = (endDeg - startDeg) > 180 ? 1 : 0;
    return `M ${start.x.toFixed(3)} ${start.y.toFixed(3)} A ${radius.toFixed(3)} ${radius.toFixed(3)} 0 ${largeArc} ${sweep} ${end.x.toFixed(3)} ${end.y.toFixed(3)}`;
  };

  return (
    <div
      onClick={onClick}
      title={title}
      className={`relative inline-flex items-center justify-center shrink-0 flex-shrink-0 select-none group transition-transform ${
        onClick ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.97]' : ''
      } ${className}`}
      style={{
        width: `${outerPx}px`,
        height: `${outerPx}px`,
        minWidth: `${outerPx}px`,
        minHeight: `${outerPx}px`,
        maxWidth: `${outerPx}px`,
        maxHeight: `${outerPx}px`,
        boxSizing: 'border-box'
      }}
    >
      {/* Equal Segmented SVG Ring when user has 2+ stories */}
      {useSegmentedSvg && (
        <svg
          width={outerPx}
          height={outerPx}
          viewBox={`0 0 ${outerPx} ${outerPx}`}
          className={`absolute inset-0 z-10 pointer-events-none ${ringAnimClass}`}
          style={ringAnimInline}
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={`ring-grad-${gradId}`}
              gradientUnits="userSpaceOnUse"
              x1={0}
              y1={0}
              x2={outerPx}
              y2={outerPx}
            >
              {gradientStops.map((stop, i) => (
                <stop
                  key={`${stop}-${i}`}
                  offset={`${gradientStops.length === 1 ? 0 : (i / (gradientStops.length - 1)) * 100}%`}
                  stopColor={stop}
                />
              ))}
            </linearGradient>
          </defs>
          {displaySegments.map((isViewed, idx) => {
            const startDeg = idx * slotDeg + gapDeg / 2;
            const endDeg = startDeg + arcDeg;
            return (
              <path
                key={idx}
                d={describeArc(startDeg, endDeg)}
                fill="none"
                stroke={isViewed ? viewedStroke : `url(#ring-grad-${gradId})`}
                strokeWidth={strokeWidth}
                strokeLinecap="butt"
                opacity={isViewed ? 0.55 : 1}
              />
            );
          })}
        </svg>
      )}

      {/* Outer Ring Circle: Guaranteed 1:1 Aspect Ratio */}
      <div
        className={`relative w-full h-full rounded-full flex items-center justify-center shrink-0 flex-shrink-0 aspect-square overflow-hidden transition-all duration-300 ${
          !useSegmentedSvg && isPartiallyViewed ? 'ring-2 ring-accent/50 ring-offset-1 ring-offset-slate-950' : ''
        }`}
        style={{
          width: `${outerPx}px`,
          height: `${outerPx}px`,
          minWidth: `${outerPx}px`,
          minHeight: `${outerPx}px`,
          ...(useSegmentedSvg ? {} : ringStyle),
          ...(ringAnimEnabled && !useSegmentedSvg ? { background: undefined, backgroundColor: 'transparent', border: 'none' } : {})
        }}
      >
        {/* Spinning / pulsing backdrop layer for single unseen ring (keeps avatar stationary) */}
        {!useSegmentedSvg && ringAnimEnabled && (
          <div
            className={`absolute inset-0 rounded-full pointer-events-none ${ringAnimClass}`}
            style={{ ...ringStyle, ...ringAnimInline }}
            aria-hidden="true"
          />
        )}
        {/* Inner Padding Gap: Matches theme background to create clean floating ring gap */}
        <div
          className="relative z-10 rounded-full bg-white dark:bg-slate-950 flex items-center justify-center shrink-0 flex-shrink-0 aspect-square overflow-hidden shadow-inner"
          style={{
            width: `${innerPx}px`,
            height: `${innerPx}px`,
            minWidth: `${innerPx}px`,
            minHeight: `${innerPx}px`,
            maxWidth: `${innerPx}px`,
            maxHeight: `${innerPx}px`,
            boxSizing: 'border-box'
          }}
        >
          {children}
        </div>
      </div>

      {/* Add Story (+) Badge for My Story */}
      {showAddBadge && (
        <button
          type="button"
          onClick={(e) => {
            if (onAddClick) {
              e.stopPropagation();
              onAddClick(e);
            }
          }}
          className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-accent bg-accent-hover text-white flex items-center justify-center border-2 border-white dark:border-slate-950 shadow-md cursor-pointer transition-transform active:scale-90 z-20"
          title="Add a Pulse Story"
        >
          <Plus className="w-3 h-3 stroke-[3]" />
        </button>
      )}
    </div>
  );
};
