import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  X,
  Sliders,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  CheckCircle2,
  RefreshCw,
  Crop,
  Layers,
  Sparkles,
  Maximize2,
  Pen
} from 'lucide-react';
import { ImageDrawModal } from './ImageDrawModal';

export const parseCssImageUrl = (url) => {
  if (!url || typeof url !== 'string') {
    return { cleanUrl: url || '', hasTransform: false, scale: 1, rotation: 0, offsetX: 0, offsetY: 0, style: undefined };
  }
  const idx = url.indexOf('#css=');
  if (idx === -1) {
    return { cleanUrl: url, hasTransform: false, scale: 1, rotation: 0, offsetX: 0, offsetY: 0, style: undefined };
  }
  const cleanUrl = url.slice(0, idx);
  const parts = url.slice(idx + 5).split(',').map((n) => Number(n));
  const scale = Number.isFinite(parts[0]) && parts[0] > 0 ? parts[0] : 1;
  const rotation = Number.isFinite(parts[1]) ? parts[1] : 0;
  const offsetX = Number.isFinite(parts[2]) ? parts[2] : 0;
  const offsetY = Number.isFinite(parts[3]) ? parts[3] : 0;
  const hasTransform = scale !== 1 || rotation !== 0 || offsetX !== 0 || offsetY !== 0;
  return {
    cleanUrl,
    hasTransform,
    scale,
    rotation,
    offsetX,
    offsetY,
    style: hasTransform
      ? { transform: `translate(${offsetX}%, ${offsetY}%) scale(${scale}) rotate(${rotation}deg)` }
      : undefined
  };
};

export const buildCssImageUrl = (url, { scale = 1, rotation = 0, offsetX = 0, offsetY = 0 }) => {
  const { cleanUrl } = parseCssImageUrl(url);
  if (!cleanUrl) return '';
  const s = Number(scale) || 1;
  const r = Number(rotation) || 0;
  const x = Number(offsetX) || 0;
  const y = Number(offsetY) || 0;
  if (s === 1 && r === 0 && x === 0 && y === 0) return cleanUrl;
  return `${cleanUrl}#css=${s.toFixed(2)},${Math.round(r)},${x.toFixed(2)},${y.toFixed(2)}`;
};

export const ImageCropModal = ({
  isOpen,
  onClose,
  imageSrc,
  initialAspectRatio = '16:9',
  token,
  title = 'Crop & Adjust Image',
  onCropComplete,
  uploadEndpoint
}) => {
  const [aspectRatio, setAspectRatio] = useState(initialAspectRatio);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 800, height: 600 });
  const [uploading, setUploading] = useState(false);
  const [drawOpen, setDrawOpen] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  const imgRef = useRef(null);
  const boxRef = useRef(null);
  const dragStartRef = useRef(null);
  const pinchStartDistRef = useRef(null);
  const pinchStartScaleRef = useRef(1);

  const isRemoteUrl = typeof imageSrc === 'string' && !imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:');

  // Sync aspect ratio and reset state whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setAspectRatio(initialAspectRatio);
      if (isRemoteUrl) {
        const parsed = parseCssImageUrl(imageSrc);
        const dims =
          initialAspectRatio === '1:1'
            ? { width: 300, height: 300 }
            : initialAspectRatio === '4:3'
            ? { width: 360, height: 270 }
            : { width: 380, height: 214 };
        setScale(parsed.scale);
        setRotation(parsed.rotation);
        setOffset({
          x: (parsed.offsetX / 100) * dims.width,
          y: (parsed.offsetY / 100) * dims.height
        });
      } else {
        setScale(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
      }
      setDragging(false);
      setErrorNotice('');
    }
  }, [isOpen, initialAspectRatio, imageSrc, isRemoteUrl]);

  // Cleanly resolve image source as blob object URL when possible to avoid canvas CORS tainting
  useEffect(() => {
    if (!imageSrc) {
      setResolvedSrc('');
      return;
    }

    let active = true;
    let localBlobUrl = null;

    if (imageSrc.startsWith('blob:') || imageSrc.startsWith('data:')) {
      setResolvedSrc(imageSrc);
    } else {
      // For remote or local /uploads/ URLs, try fetching as blob so canvas is always origin-clean
      fetch(imageSrc, { mode: 'cors' })
        .then((res) => {
          if (!res.ok) throw new Error('Fetch status ' + res.status);
          return res.blob();
        })
        .then((blob) => {
          if (!active) return;
          localBlobUrl = URL.createObjectURL(blob);
          setResolvedSrc(localBlobUrl);
        })
        .catch(() => {
          if (!active) return;
          // Fallback to direct URL with crossOrigin
          setResolvedSrc(imageSrc);
        });
    }

    return () => {
      active = false;
      if (localBlobUrl) {
        URL.revokeObjectURL(localBlobUrl);
      }
    };
  }, [imageSrc]);

  // Probe natural image dimensions
  useEffect(() => {
    if (!resolvedSrc) return;
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => {
      setNaturalSize({
        width: probe.naturalWidth || 800,
        height: probe.naturalHeight || 600
      });
    };
    probe.onerror = () => {
      setNaturalSize({ width: 800, height: 600 });
    };
    probe.src = resolvedSrc;
  }, [resolvedSrc]);

  // Determine viewport box dimensions based on chosen aspect ratio
  const getBoxDimensions = () => {
    if (aspectRatio === '1:1') {
      return { width: 300, height: 300, outputW: 600, outputH: 600, rounded: 'rounded-2xl' };
    }
    if (aspectRatio === '4:3') {
      return { width: 360, height: 270, outputW: 960, outputH: 720, rounded: 'rounded-2xl' };
    }
    // Default 16:9 banner / screenshot
    return { width: 380, height: 214, outputW: 1280, outputH: 720, rounded: 'rounded-2xl' };
  };

  const { width: boxWidth, height: boxHeight, outputW, outputH, rounded } = getBoxDimensions();

  // Natural cover calculation
  const scaleCover = Math.max(
    boxWidth / (naturalSize.width || 1),
    boxHeight / (naturalSize.height || 1)
  );
  const baseWidth = (naturalSize.width || 800) * scaleCover;
  const baseHeight = (naturalSize.height || 600) * scaleCover;

  // Pointer drag handlers
  const handleMouseDown = (e) => {
    e.preventDefault();
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      offsetX: offset.x,
      offsetY: offset.y
    };
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStartDistRef.current = dist;
      pinchStartScaleRef.current = scale;
      setDragging(true);
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      setDragging(true);
      dragStartRef.current = {
        clientX: touch.clientX,
        clientY: touch.clientY,
        offsetX: offset.x,
        offsetY: offset.y
      };
    }
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.0015;
    setScale((s) => Math.min(4, Math.max(1, +(s + delta).toFixed(2))));
  };

  useEffect(() => {
    if (!dragging) return;

    const handlePointerMove = (e) => {
      if (e.touches && e.touches.length === 2) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (pinchStartDistRef.current) {
          const ratio = dist / pinchStartDistRef.current;
          setScale(Math.min(4, Math.max(1, +(pinchStartScaleRef.current * ratio).toFixed(2))));
        }
        return;
      }

      const clientX = e.clientX ?? e.touches?.[0]?.clientX;
      const clientY = e.clientY ?? e.touches?.[0]?.clientY;
      if (clientX == null || clientY == null || !dragStartRef.current) return;

      const dx = clientX - dragStartRef.current.clientX;
      const dy = clientY - dragStartRef.current.clientY;

      const currentW = baseWidth * scale;
      const currentH = baseHeight * scale;
      const maxDragX = Math.max(60, (currentW - boxWidth) / 2 + 100);
      const maxDragY = Math.max(60, (currentH - boxHeight) / 2 + 100);

      const nextX = Math.max(-maxDragX, Math.min(maxDragX, dragStartRef.current.offsetX + dx));
      const nextY = Math.max(-maxDragY, Math.min(maxDragY, dragStartRef.current.offsetY + dy));

      setOffset({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      setDragging(false);
      dragStartRef.current = null;
      pinchStartDistRef.current = null;
    };

    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);
    window.addEventListener('touchmove', handlePointerMove, { passive: false });
    window.addEventListener('touchend', handlePointerUp);

    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerUp);
      window.removeEventListener('touchmove', handlePointerMove);
      window.removeEventListener('touchend', handlePointerUp);
    };
  }, [dragging, baseWidth, baseHeight, boxWidth, boxHeight, scale]);

  // Helper to extract canvas blob reliably
  const extractCanvasBlob = (canvas) => {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              // Fallback via dataURL
              try {
                const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
                const parts = dataUrl.split(',');
                const byteString = atob(parts[1]);
                const mimeString = parts[0].split(':')[1].split(';')[0];
                const ab = new ArrayBuffer(byteString.length);
                const ia = new Uint8Array(ab);
                for (let i = 0; i < byteString.length; i++) {
                  ia[i] = byteString.charCodeAt(i);
                }
                resolve(new Blob([ab], { type: mimeString }));
              } catch (e) {
                reject(e);
              }
            }
          },
          'image/jpeg',
          0.92
        );
      } catch (err) {
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          const parts = dataUrl.split(',');
          const byteString = atob(parts[1]);
          const ab = new ArrayBuffer(byteString.length);
          const ia = new Uint8Array(ab);
          for (let i = 0; i < byteString.length; i++) {
            ia[i] = byteString.charCodeAt(i);
          }
          resolve(new Blob([ab], { type: 'image/jpeg' }));
        } catch (fallbackErr) {
          reject(fallbackErr);
        }
      }
    });
  };

  // Apply crop & upload (or CSS-only update for already-uploaded URLs)
  const handleApply = async () => {
    if (isRemoteUrl) {
      const offsetXPercent = boxWidth ? (offset.x / boxWidth) * 100 : 0;
      const offsetYPercent = boxHeight ? (offset.y / boxHeight) * 100 : 0;
      const cssUrl = buildCssImageUrl(imageSrc, {
        scale,
        rotation,
        offsetX: offsetXPercent,
        offsetY: offsetYPercent
      });
      onCropComplete(cssUrl);
      onClose();
      return;
    }

    const imgEl = imgRef.current;
    if (!imgEl) return;

    setErrorNotice('');
    setUploading(true);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = outputW;
      canvas.height = outputH;
      const ctx = canvas.getContext('2d');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const displayToCanvasRatio = outputW / boxWidth;
      const imgCenterX = outputW / 2 + offset.x * displayToCanvasRatio;
      const imgCenterY = outputH / 2 + offset.y * displayToCanvasRatio;

      const drawW = baseWidth * scale * displayToCanvasRatio;
      const drawH = baseHeight * scale * displayToCanvasRatio;

      ctx.save();
      ctx.translate(imgCenterX, imgCenterY);
      if (rotation) {
        ctx.rotate((rotation * Math.PI) / 180);
      }
      ctx.drawImage(imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const blob = await extractCanvasBlob(canvas);
      if (!blob) {
        throw new Error('Could not generate cropped image blob.');
      }

      const timestamp = Date.now();
      const uniqueFilename = `cropped-${timestamp}.jpg`;
      const formData = new FormData();
      formData.append('file', blob, uniqueFilename);

      const storedToken =
        token ||
        localStorage.getItem('pulsechat_token') ||
        sessionStorage.getItem('pulsechat_token');
      const headers = {};
      if (storedToken) {
        headers['Authorization'] = `Bearer ${storedToken}`;
      }

      const primaryEndpoint = uploadEndpoint || '/api/admin/upload';
      let res = await fetch(primaryEndpoint, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: formData
      });

      let data = await res.json().catch(() => ({}));

      // Only fall back from default /api/admin/upload to /api/users/upload when caller didn't specify an explicit endpoint and it wasn't blocked by a feature flag
      if (!uploadEndpoint && !res.ok && res.status !== 400 && !data.featureDisabled) {
        res = await fetch('/api/users/upload', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: formData
        });
        data = await res.json().catch(() => ({}));
      }
      const rawUrl = data.url || data.fileUrl || data.file?.url;

      if (data.success && rawUrl) {
        // Append cache-buster timestamp query so browser immediately renders the cropped version
        const finalUrl = rawUrl.includes('?') ? `${rawUrl}&t=${timestamp}` : `${rawUrl}?t=${timestamp}`;
        onCropComplete(finalUrl);
        onClose();
      } else {
        setErrorNotice(data.message || 'Failed to upload cropped image.');
      }
    } catch (err) {
      console.error('Crop upload error:', err);
      setErrorNotice('Crop failed: ' + (err.message || 'Network error'));
    } finally {
      setUploading(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

  const currentDisplaySrc = resolvedSrc || imageSrc;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md select-none animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-3xl border border-violet-900/40 bg-[#1E1833] p-5 sm:p-6 space-y-4 shadow-2xl text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-violet-900/30">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-400">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-white uppercase tracking-wider block">{title}</span>
              <span className="text-[11px] text-violet-300/60 font-mono">Precision Zoom, Pan &amp; Crop</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-violet-300/60 hover:text-white rounded-xl hover:bg-violet-900/30 transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorNotice && (
          <div className="p-3 bg-rose-950/60 border border-rose-800/50 rounded-xl text-rose-300 text-xs">
            {errorNotice}
          </div>
        )}

        {/* Aspect Ratio Switcher Pills */}
        <div className="flex items-center justify-between gap-2 p-1.5 bg-[#161226] rounded-xl border border-violet-900/30">
          <span className="text-[11px] font-semibold text-violet-300/80 pl-1.5 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-violet-400" /> Ratio
          </span>
          <div className="flex items-center gap-1">
            {[
              { id: '16:9', label: '16:9 Banner' },
              { id: '4:3', label: '4:3 Box' },
              { id: '1:1', label: '1:1 Square' }
            ].map((ratio) => (
              <button
                key={ratio.id}
                type="button"
                onClick={() => {
                  setAspectRatio(ratio.id);
                  setOffset({ x: 0, y: 0 });
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  aspectRatio === ratio.id
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'text-violet-300/70 hover:text-white hover:bg-violet-900/30'
                }`}
              >
                {ratio.label}
              </button>
            ))}
          </div>
        </div>

        {/* Crop Viewport Box */}
        <div className="flex flex-col items-center justify-center py-1">
          <div
            ref={boxRef}
            className={`relative overflow-hidden border-2 border-violet-500/70 bg-[#161226] cursor-grab active:cursor-grabbing shadow-2xl touch-none ${rounded}`}
            style={{ width: boxWidth, height: boxHeight }}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            onWheel={handleWheel}
          >
            <img
              ref={imgRef}
              src={currentDisplaySrc}
              alt="Crop preview"
              crossOrigin="anonymous"
              draggable={false}
              style={{
                position: 'absolute',
                width: `${Math.round(baseWidth * scale)}px`,
                height: `${Math.round(baseHeight * scale)}px`,
                maxWidth: 'none',
                maxHeight: 'none',
                left: '50%',
                top: '50%',
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation}deg)`,
                userSelect: 'none',
                pointerEvents: 'none',
                transition: dragging ? 'none' : 'transform 0.05s ease-out'
              }}
            />

            {/* Rule-of-thirds grid */}
            <div className="absolute inset-0 pointer-events-none opacity-20">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white" />
            </div>

            {/* Center crosshair */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-30">
              <div className="w-5 h-px bg-white" />
              <div className="h-5 w-px bg-white absolute" />
            </div>
          </div>

          <p className="mt-2 text-[11px] text-violet-300/60 flex items-center gap-1.5">
            <Sliders className="w-3 h-3 text-violet-400" />
            <span>Drag image to position &bull; use slider below to zoom &amp; rotate</span>
          </p>
        </div>

        {/* Zoom Slider */}
        <div className="space-y-1.5 bg-[#19142B] p-3 rounded-xl border border-violet-900/30">
          <div className="flex items-center justify-between text-xs text-violet-200">
            <span className="font-medium flex items-center gap-1.5">
              <ZoomIn className="w-3.5 h-3.5 text-violet-400" /> Zoom Scale
            </span>
            <span className="font-mono text-violet-300 font-semibold">{scale.toFixed(2)}&times;</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(1, +(s - 0.2).toFixed(2)))}
              className="p-1.5 rounded-lg bg-[#231C38] hover:bg-[#2A2242] text-violet-300 transition"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min="1"
              max="4"
              step="0.05"
              value={scale}
              onChange={(e) => setScale(parseFloat(e.target.value))}
              className="flex-1 accent-violet-500 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(4, +(s + 0.2).toFixed(2)))}
              className="p-1.5 rounded-lg bg-[#231C38] hover:bg-[#2A2242] text-violet-300 transition"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Rotation & Reset Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-200 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 rounded-xl transition cursor-pointer"
              title="Draw, highlight, hide info, or erase"
            >
              <Pen className="w-3.5 h-3.5 text-indigo-300" />
              <span>Draw / Hide</span>
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-200 bg-[#231C38] hover:bg-[#2A2242] border border-violet-900/30 rounded-xl transition cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-violet-400" />
              <span>Rotate 90&deg;</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOffset({ x: 0, y: 0 });
                setScale(1);
                setRotation(0);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-300/70 hover:text-white bg-[#231C38]/60 hover:bg-[#2A2242] rounded-xl transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
          {rotation !== 0 && (
            <span className="text-[11px] text-violet-400 font-mono">{rotation}&deg;</span>
          )}
        </div>

        {/* Modal Action Buttons */}
        <div className="flex gap-2.5 pt-2 border-t border-violet-900/30">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2.5 text-xs font-semibold text-violet-300 bg-[#231C38] hover:bg-[#2A2242] border border-violet-900/30 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={uploading}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 rounded-xl transition shadow-lg shadow-violet-900/40 cursor-pointer disabled:opacity-50"
          >
            {uploading ? (
              <>
                <RefreshCw className="animate-spin w-4 h-4 text-white" />
                <span>Cropping &amp; Uploading...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{isRemoteUrl ? 'Apply (CSS · No Re-upload)' : 'Apply Crop & Save'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      <ImageDrawModal
        isOpen={drawOpen}
        imageSrc={resolvedSrc || imageSrc}
        fileName="annotated-image.jpg"
        title="Draw, Highlight & Hide Info"
        onClose={() => setDrawOpen(false)}
        onSave={(_, previewUrl) => {
          setResolvedSrc(previewUrl);
        }}
      />
    </div>
  );
};
