import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Pen,
  Highlighter,
  Square,
  Eraser,
  Undo2,
  Trash2,
  Check,
  X,
  Loader2
} from 'lucide-react';

const DRAW_COLORS = [
  '#000000',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899'
];

/**
 * Reusable Image Draw / Annotate / Redact Modal.
 * Works on both desktop mouse and mobile touch via Pointer Events.
 * Draws onto a transparent overlay canvas so the Eraser removes ONLY annotations
 * without damaging the underlying photo, then flattens on Save.
 */
export const ImageDrawModal = ({
  isOpen,
  imageSrc,
  fileName = 'edited-image.jpg',
  title = 'Draw & Hide on Image',
  onClose,
  onSave
}) => {
  const [tool, setTool] = useState('pen'); // 'pen' | 'highlighter' | 'box' | 'eraser'
  const [color, setColor] = useState('#ef4444');
  const [brushSize, setBrushSize] = useState(8);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canvasDims, setCanvasDims] = useState({ width: 800, height: 600 });

  const imgRef = useRef(null);
  const overlayRef = useRef(null);
  const drawingRef = useRef(false);
  const startPtRef = useRef(null);
  const historyRef = useRef([]);
  const boxSnapshotRef = useRef(null);

  const pushHistory = useCallback(() => {
    const cv = overlayRef.current;
    if (!cv) return;
    try {
      const snap = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      historyRef.current.push(snap);
      if (historyRef.current.length > 25) historyRef.current.shift();
      setCanUndo(historyRef.current.length > 0);
    } catch {}
  }, []);

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setLoaded(false);
    setSaving(false);
    historyRef.current = [];
    setCanUndo(false);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      // Scale working canvas reasonably for smooth mobile/desktop performance
      const maxSide = 1400;
      const ratio = Math.min(maxSide / img.naturalWidth, maxSide / img.naturalHeight, 1);
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      setCanvasDims({ width: w, height: h });
      setLoaded(true);
    };
    img.onerror = () => {
      setLoaded(false);
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc]);

  useEffect(() => {
    if (!loaded || !overlayRef.current) return;
    const cv = overlayRef.current;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
  }, [loaded, canvasDims.width, canvasDims.height]);

  const getPointerPos = (e) => {
    const cv = overlayRef.current;
    if (!cv) return { x: 0, y: 0 };
    const rect = cv.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * cv.width,
      y: ((e.clientY - rect.top) / rect.height) * cv.height
    };
  };

  const handlePointerDown = (e) => {
    const cv = overlayRef.current;
    if (!cv || !loaded) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
    const pt = getPointerPos(e);
    pushHistory();
    drawingRef.current = true;
    startPtRef.current = pt;

    const ctx = cv.getContext('2d');
    if (tool === 'box') {
      boxSnapshotRef.current = ctx.getImageData(0, 0, cv.width, cv.height);
      return;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = tool === 'highlighter' ? brushSize * 2.4 : tool === 'eraser' ? brushSize * 2.2 : brushSize;
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = color;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
    }
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    ctx.restore();
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current || !overlayRef.current) return;
    e.preventDefault();
    const cv = overlayRef.current;
    const ctx = cv.getContext('2d');
    const pt = getPointerPos(e);

    if (tool === 'box' && boxSnapshotRef.current && startPtRef.current) {
      ctx.putImageData(boxSnapshotRef.current, 0, 0);
      ctx.save();
      ctx.fillStyle = color;
      const x = Math.min(startPtRef.current.x, pt.x);
      const y = Math.min(startPtRef.current.y, pt.y);
      const w = Math.abs(pt.x - startPtRef.current.x);
      const h = Math.abs(pt.y - startPtRef.current.y);
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = tool === 'highlighter' ? brushSize * 2.4 : tool === 'eraser' ? brushSize * 2.2 : brushSize;
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = color;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
    }
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    startPtRef.current = null;
    boxSnapshotRef.current = null;
  };

  const handleUndo = () => {
    const cv = overlayRef.current;
    if (!cv || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    cv.getContext('2d').putImageData(prev, 0, 0);
    setCanUndo(historyRef.current.length > 0);
  };

  const handleClear = () => {
    const cv = overlayRef.current;
    if (!cv) return;
    pushHistory();
    cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  };

  const handleSave = async () => {
    if (!loaded || !imgRef.current || !overlayRef.current) return;
    setSaving(true);
    try {
      const merged = document.createElement('canvas');
      merged.width = canvasDims.width;
      merged.height = canvasDims.height;
      const ctx = merged.getContext('2d');
      ctx.drawImage(imgRef.current, 0, 0, canvasDims.width, canvasDims.height);
      ctx.drawImage(overlayRef.current, 0, 0);

      const blob = await new Promise((resolve) =>
        merged.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      );
      if (!blob) throw new Error('Export failed');
      const safeBase = String(fileName || 'image').replace(/\.[^/.]+$/, '');
      const editedFile = new File([blob], `${safeBase}-edited.jpg`, { type: 'image/jpeg' });
      const previewUrl = URL.createObjectURL(editedFile);
      await onSave?.(editedFile, previewUrl);
      onClose?.();
    } catch (err) {
      console.error('[ImageDrawModal] save failed:', err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-black/95 backdrop-blur-xl flex flex-col p-3 sm:p-5 text-white select-none animate-fadeIn">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
            <Pen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate">{title}</h3>
            <p className="text-[10px] text-slate-400 truncate">Draw, highlight, hide sensitive info, or erase strokes</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/40 text-rose-300 cursor-pointer"
            title="Clear all drawings"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 cursor-pointer"
            title="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center py-3 overflow-hidden">
        {!loaded ? (
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
            <span>Loading image editor...</span>
          </div>
        ) : (
          <div
            className="relative max-w-full max-h-full rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/15 bg-black"
            style={{ aspectRatio: `${canvasDims.width} / ${canvasDims.height}` }}
          >
            <img
              src={imageSrc}
              alt="Base"
              draggable={false}
              className="block w-full h-full object-contain pointer-events-none select-none"
            />
            <canvas
              ref={overlayRef}
              width={canvasDims.width}
              height={canvasDims.height}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`absolute inset-0 w-full h-full touch-none ${
                tool === 'eraser' ? 'cursor-cell' : tool === 'box' ? 'cursor-crosshair' : 'cursor-crosshair'
              }`}
            />
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="pt-3 border-t border-white/10 space-y-2.5 shrink-0 pb-[env(safe-area-inset-bottom)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Tools */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 p-1 rounded-2xl">
            {[
              { id: 'pen', label: 'Pen', icon: Pen },
              { id: 'highlighter', label: 'Highlight', icon: Highlighter },
              { id: 'box', label: 'Hide Box', icon: Square },
              { id: 'eraser', label: 'Erase', icon: Eraser }
            ].map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                    active ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Size slider */}
          <label className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-2xl">
            <span className="text-[11px] font-semibold">Size</span>
            <input
              type="range"
              min={2}
              max={40}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 sm:w-28 accent-indigo-500"
            />
            <span className="font-mono text-[10px] w-7 text-right">{brushSize}px</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Colors */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {DRAW_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  if (tool === 'eraser') setTool('pen');
                }}
                className={`w-7 h-7 rounded-full border-2 cursor-pointer shrink-0 transition ${
                  color === c && tool !== 'eraser' ? 'border-white scale-110 ring-2 ring-indigo-500' : 'border-white/25'
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                if (tool === 'eraser') setTool('pen');
              }}
              className="w-7 h-7 rounded-full cursor-pointer bg-transparent border-0 shrink-0"
              title="Custom color"
            />
          </div>

          {/* Save */}
          <button
            type="button"
            disabled={!loaded || saving}
            onClick={handleSave}
            className="px-5 py-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-sky-500 hover:brightness-110 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg shrink-0"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Apply & Use Image'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
