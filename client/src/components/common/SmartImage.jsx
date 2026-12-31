import React, { useState, useEffect, useRef } from 'react';
import { ImageOff } from 'lucide-react';
import { getImageFallbackUrl } from '../../utils/imageSpritePacker';

/**
 * Reusable image component with:
 * - Instant animated shimmer skeleton (never shows a blank empty box while loading)
 * - Smooth fade-in once loaded
 * - Automatic IPFS/Pinata fallback URL retry on error
 * - Graceful unavailable fallback if all retries fail
 */
export const SmartImage = ({
  src,
  alt = '',
  className = '',
  wrapperClassName = '',
  style,
  loading = 'eager',
  decoding = 'async',
  fallback = null,
  onClick,
  onTouchStart,
  onTouchMove,
  onError,
  onLoad,
  draggable = false
}) => {
  const [activeSrc, setActiveSrc] = useState(src || '');
  const [status, setStatus] = useState(src ? 'loading' : 'error'); // 'loading' | 'loaded' | 'error'
  const retriedRef = useRef(false);
  const imgRef = useRef(null);

  useEffect(() => {
    retriedRef.current = false;
    setActiveSrc(src || '');
    if (!src) {
      setStatus('error');
      return;
    }
    // Check if image is already cached by browser for instant paint
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setStatus('loaded');
    } else {
      setStatus('loading');
    }
  }, [src]);

  const handleLoad = (e) => {
    setStatus('loaded');
    onLoad?.(e);
  };

  const handleError = (e) => {
    if (!retriedRef.current) {
      const fb = getImageFallbackUrl(activeSrc);
      if (fb && fb !== activeSrc) {
        retriedRef.current = true;
        setActiveSrc(fb);
        setStatus('loading');
        return;
      }
    }
    setStatus('error');
    onError?.(e);
  };

  if (status === 'error') {
    if (fallback !== null) return fallback;
    return (
      <div
        className={`flex items-center justify-center bg-slate-800/70 text-slate-400 rounded-xl ${wrapperClassName || className}`}
        style={style}
      >
        <ImageOff className="w-5 h-5 opacity-70" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${wrapperClassName}`}>
      {status === 'loading' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-800/80 via-slate-700/70 to-slate-800/80 animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={activeSrc}
        alt={alt}
        loading={loading}
        decoding={decoding}
        draggable={draggable}
        style={style}
        onClick={onClick}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onLoad={handleLoad}
        onError={handleError}
        className={`${className} transition-opacity duration-200 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};
