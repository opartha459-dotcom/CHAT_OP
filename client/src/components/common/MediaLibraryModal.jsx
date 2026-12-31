import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Upload,
  Image as ImageIcon,
  Film,
  Loader2,
  CircleDashed,
  MessageSquare,
  User,
  Building2,
  Code2,
  Layers,
  Check
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SmartImage } from './SmartImage';
import {
  getImageFallbackUrl,
  getSpriteTileFrameStyle,
  extractSpriteTileDataUrl
} from '../../utils/imageSpritePacker';

const CATEGORIES = [
  { id: 'all', label: 'All', icon: Layers },
  { id: 'stories', label: 'Stories', icon: CircleDashed },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'avatars', label: 'Avatars', icon: User },
  { id: 'business', label: 'Business', icon: Building2 },
  { id: 'developer', label: 'Developer', icon: Code2 }
];

const dataUrlToFile = (dataUrl, fileName = 'image.png') => {
  const arr = dataUrl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/png';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], fileName, { type: mime });
};

/**
 * Helper: converts a selected MediaLibraryModal item (single URL or unpacked sprite tile)
 * into a clean File object so multiple disparate items can be re-packed into one upload.
 */
export const mediaLibraryItemToFile = async (item, idx = 0) => {
  if (!item) return null;
  if (item.spriteGrid && item.tile) {
    const clean = item.url.split('#')[0];
    const dataUrl =
      (await extractSpriteTileDataUrl(clean, item.tile)) ||
      (await extractSpriteTileDataUrl(getImageFallbackUrl(clean) || '', item.tile));
    if (dataUrl) {
      return dataUrlToFile(dataUrl, item.label || `photo-${idx + 1}.png`);
    }
  }
  const clean = String(item.url || '').split('#')[0];
  try {
    let res = await fetch(clean);
    if (!res.ok) {
      const fb = getImageFallbackUrl(clean);
      if (fb) res = await fetch(fb);
    }
    const blob = await res.blob();
    const ext = (blob.type || 'image/jpeg').split('/')[1]?.split('+')[0] || 'jpg';
    return new File([blob], item.label ? `${item.label}.${ext}` : `photo-${idx + 1}.${ext}`, {
      type: blob.type || 'image/jpeg'
    });
  } catch {
    return null;
  }
};

export const MediaLibraryModal = ({
  isOpen,
  onClose,
  mediaFilter = 'all', // 'all' | 'image' | 'video'
  title = 'Choose Photo or Video',
  allowMultiple = true,
  onBrowseDevice,
  onSelectMedia,
  onSelectMultiple
}) => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(false);
  const [rawData, setRawData] = useState(null);
  const [category, setCategory] = useState('all');
  const [kindFilter, setKindFilter] = useState(mediaFilter);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]); // ordered array of IDs
  const longPressRef = useRef(null);
  const longPressFiredRef = useRef(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [tabShiftX, setTabShiftX] = useState(0);
  const sheetDragRef = useRef(null);
  const swipeTabRef = useRef(null);

  const stepCategory = useCallback((delta) => {
    setCategory((prev) => {
      const idx = CATEGORIES.findIndex((c) => c.id === prev);
      if (idx === -1) return prev;
      const nextIdx = Math.max(0, Math.min(CATEGORIES.length - 1, idx + delta));
      if (nextIdx === idx) return prev;
      setTabShiftX(delta > 0 ? 22 : -22);
      requestAnimationFrame(() => setTabShiftX(0));
      return CATEGORIES[nextIdx].id;
    });
  }, []);

  // PC keyboard shortcuts: Escape closes, Left/Right switches category tabs
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
      else if (e.key === 'ArrowRight') stepCategory(1);
      else if (e.key === 'ArrowLeft') stepCategory(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, stepCategory]);

  // Reset drag state whenever modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setSheetDragY(0);
      setSheetDragging(false);
      setIsExpanded(false);
    }
  }, [isOpen]);

  const clearLongPress = () => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      setKindFilter(mediaFilter || 'all');
      setCategory('all');
      setSelectMode(false);
      setSelectedIds([]);
    }
  }, [isOpen, mediaFilter]);

  const loadLibrary = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/users/my-media', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) setRawData(data);
    } catch {}
    finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (isOpen) loadLibrary();
  }, [isOpen, loadLibrary]);

  // Expand every multi-image spriteGrid upload into INDIVIDUAL reusable photo items!
  const items = useMemo(() => {
    if (!rawData) return [];
    const list = [];
    const seen = new Set();

    const pushEntry = (url, kind, cat, label, spriteGrid = null) => {
      if (!url || typeof url !== 'string') return;
      const clean = url.split('#')[0];

      // Unpack multi-image collage into individual photos!
      if (
        kind === 'image' &&
        spriteGrid &&
        Array.isArray(spriteGrid.tiles) &&
        spriteGrid.tiles.length > 1 &&
        Number(spriteGrid.atlasWidth) > 0 &&
        Number(spriteGrid.atlasHeight) > 0
      ) {
        spriteGrid.tiles.forEach((tile, tIdx) => {
          const tileKey = `${cat}:${clean}#tile-${tile.index ?? tIdx}`;
          if (seen.has(tileKey)) return;
          seen.add(tileKey);
          list.push({
            id: tileKey,
            url: clean,
            rawUrl: url,
            kind: 'image',
            category: cat,
            label: tile.name || `${label || 'Photo'} ${tIdx + 1}`,
            spriteGrid,
            tile
          });
        });
        return;
      }

      const key = `${cat}:${clean}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ id: key, url: clean, rawUrl: url, kind, category: cat, label: label || cat, spriteGrid: null, tile: null });
    };

    (rawData.stories || []).forEach((s) => pushEntry(s.url, s.kind || 'image', 'stories', s.label || 'Story', s.spriteGrid));
    (rawData.chatMedia || []).forEach((m) => pushEntry(m.url, m.kind || 'image', 'chat', m.label || 'Chat', m.spriteGrid));
    (rawData.profile?.uploadedAvatars || []).forEach((u) => pushEntry(u, 'image', 'avatars', 'Avatar'));
    (rawData.businessStories || []).forEach((b) => pushEntry(b.url, b.kind || 'image', 'business', b.label || 'Business Story', b.spriteGrid));
    (rawData.businesses || []).forEach((b) => {
      if (b.logo) pushEntry(b.logo, 'image', 'business', `${b.name} Logo`);
      (b.upiQrHistory || []).forEach((qr) => pushEntry(qr, 'image', 'business', `${b.name} QR`));
    });
    (rawData.developer?.images || []).forEach((d) => pushEntry(d.url, 'image', 'developer', d.label || d.appName));
    (rawData.developer?.videos || []).forEach((d) => pushEntry(d.url, 'video', 'developer', d.label || d.appName));

    return list;
  }, [rawData]);

  const filtered = useMemo(() => {
    const seenInView = new Set();
    return items.filter((it) => {
      if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
      if (category !== 'all' && it.category !== category) return false;
      // Deduplicate identical URLs / sprite tiles using real sx,sy,sw,sh coordinates
      // so every individual photo inside a collage displays separately!
      const dedupeKey = it.tile
        ? `${it.url}#tile-${it.tile.sx ?? 0}_${it.tile.sy ?? 0}_${it.tile.sw ?? 0}_${it.tile.sh ?? 0}`
        : it.url;
      if (seenInView.has(dedupeKey)) return false;
      seenInView.add(dedupeKey);
      return true;
    });
  }, [items, kindFilter, category]);

  const toggleSelectItem = (item) => {
    setSelectedIds((prev) => {
      if (prev.includes(item.id)) return prev.filter((id) => id !== item.id);
      if (prev.length >= 12) return prev;
      return [...prev, item.id];
    });
  };

  const handleConfirmMultiple = () => {
    const chosen = selectedIds
      .map((id) => items.find((it) => it.id === id))
      .filter(Boolean);
    if (chosen.length === 0) return;
    if (chosen.length === 1) {
      onSelectMedia?.(chosen[0]);
    } else if (onSelectMultiple) {
      onSelectMultiple(chosen);
    } else {
      onSelectMedia?.(chosen[0]);
    }
    onClose();
  };

  const handleItemClick = (item, e) => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    if ((e?.ctrlKey || e?.metaKey) && canMultiSelect && item.kind === 'image') {
      setSelectMode(true);
      toggleSelectItem(item);
      return;
    }
    if (selectMode && allowMultiple && item.kind === 'image') {
      toggleSelectItem(item);
      return;
    }
    // Always reuse existing library item directly without re-uploading!
    onSelectMedia?.(item);
    onClose();
  };

  if (!isOpen) return null;

  const canMultiSelect = allowMultiple && kindFilter !== 'video' && Boolean(onSelectMultiple);

  return createPortal(
    <div
      style={{
        backgroundColor: `rgba(2, 6, 23, ${Math.max(0.25, 0.85 - Math.max(0, sheetDragY) / 360)})`
      }}
      className="fixed inset-0 z-[200] backdrop-blur-xl flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150 overscroll-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: sheetDragY !== 0 ? `translate3d(0, ${sheetDragY}px, 0)` : undefined,
          transition: sheetDragging
            ? 'none'
            : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1), max-height 260ms cubic-bezier(0.22, 1, 0.36, 1), max-width 260ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className={`w-full bg-slate-950/95 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-white will-change-transform ${
          isExpanded
            ? 'h-[100dvh] max-h-[100dvh] sm:max-w-none rounded-none'
            : 'sm:max-w-xl max-h-[88dvh] sm:rounded-3xl rounded-t-3xl'
        }`}
      >
        {/* Drag Handle (Drag up for fullscreen • Drag down to collapse/close) */}
        <div
          onDoubleClick={() => setIsExpanded((v) => !v)}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            sheetDragRef.current = { startY: e.clientY, dy: 0 };
            setSheetDragging(true);
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          }}
          onPointerMove={(e) => {
            if (!sheetDragRef.current) return;
            const dy = e.clientY - sheetDragRef.current.startY;
            sheetDragRef.current.dy = dy;
            setSheetDragY(dy > 0 ? dy : Math.max(-70, dy * 0.45));
          }}
          onPointerUp={() => {
            if (!sheetDragRef.current) return;
            const { dy } = sheetDragRef.current;
            sheetDragRef.current = null;
            setSheetDragging(false);
            setSheetDragY(0);
            if (dy <= -55) {
              setIsExpanded(true);
            } else if (dy >= 95) {
              if (isExpanded) setIsExpanded(false);
              else onClose?.();
            }
          }}
          onPointerCancel={() => {
            sheetDragRef.current = null;
            setSheetDragging(false);
            setSheetDragY(0);
          }}
          className="pt-2.5 pb-1 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none"
          aria-label="Drag up for fullscreen, down to close"
        >
          <span className={`h-1 rounded-full transition-all ${isExpanded ? 'w-14 bg-indigo-400/70' : 'w-10 bg-white/25'}`} />
        </div>

        {/* Header */}
        <div
          onPointerDown={(e) => {
            if (e.target.closest('button')) return;
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            sheetDragRef.current = { startY: e.clientY, dy: 0 };
            setSheetDragging(true);
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          }}
          onPointerMove={(e) => {
            if (!sheetDragRef.current) return;
            const dy = e.clientY - sheetDragRef.current.startY;
            sheetDragRef.current.dy = dy;
            setSheetDragY(dy > 0 ? dy : 0);
          }}
          onPointerUp={() => {
            if (!sheetDragRef.current) return;
            const { dy } = sheetDragRef.current;
            sheetDragRef.current = null;
            setSheetDragging(false);
            if (dy >= 95) {
              setSheetDragY(0);
              onClose?.();
            } else {
              setSheetDragY(0);
            }
          }}
          onPointerCancel={() => {
            sheetDragRef.current = null;
            setSheetDragging(false);
            setSheetDragY(0);
          }}
          className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10 shrink-0 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">{title}</h3>
            <p className="text-[11px] text-white/55 truncate">
              {selectMode
                ? `Tap photos to combine (${selectedIds.length}/12 selected)`
                : 'Individual photos from collages are shown separately'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close media library"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Browse Device Bar (clean, no extra Select button — hold to multi-select) */}
        <div className="px-4 pt-3 pb-2 shrink-0 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onBrowseDevice) onBrowseDevice();
            }}
            className="h-9 px-4 rounded-full bg-accent bg-accent-hover text-white text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer transition active:scale-95"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Browse Device</span>
          </button>

          {mediaFilter === 'all' && (
            <div className="flex items-center gap-1 p-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px]">
              {[
                { id: 'all', label: 'All' },
                { id: 'image', label: 'Photos' },
                { id: 'video', label: 'Videos' }
              ].map((kf) => (
                <button
                  key={kf.id}
                  type="button"
                  onClick={() => setKindFilter(kf.id)}
                  className={`px-3 py-1 rounded-full font-semibold cursor-pointer transition ${
                    kindFilter === kf.id ? 'bg-white text-slate-950' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {kf.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category Pills */}
        <div className="px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 border-b border-white/10">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            const count = items.filter((it) => {
              if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
              return cat.id === 'all' || it.category === cat.id;
            }).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer border transition ${
                  active
                    ? 'bg-accent text-white border-accent'
                    : 'bg-white/[0.05] text-white/75 border-white/10 hover:bg-white/15 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/30 text-[9px] font-mono">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Media Grid (Swipe left/right to switch tabs on phone & PC; swipe down at top to close) */}
        <div
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            const t = e.touches[0];
            swipeTabRef.current = {
              startX: t.clientX,
              startY: t.clientY,
              scrollTop: e.currentTarget.scrollTop
            };
          }}
          onTouchMove={(e) => {
            const s = swipeTabRef.current;
            if (!s || e.touches.length !== 1) return;
            const t = e.touches[0];
            const dx = t.clientX - s.startX;
            const dy = t.clientY - s.startY;
            if (s.scrollTop <= 2 && dy > 16 && dy > Math.abs(dx) * 1.4) {
              setSheetDragging(true);
              setSheetDragY(dy - 12);
            }
          }}
          onTouchEnd={(e) => {
            const s = swipeTabRef.current;
            swipeTabRef.current = null;
            if (!s) return;
            const t = e.changedTouches?.[0];
            if (!t) {
              setSheetDragging(false);
              setSheetDragY(0);
              return;
            }
            const dx = t.clientX - s.startX;
            const dy = t.clientY - s.startY;
            if (sheetDragging && dy >= 95 && dy > Math.abs(dx) * 1.2) {
              setSheetDragging(false);
              setSheetDragY(0);
              onClose?.();
              return;
            }
            setSheetDragging(false);
            setSheetDragY(0);
            if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.35) {
              stepCategory(dx < 0 ? 1 : -1);
            }
          }}
          style={{
            transform: tabShiftX ? `translate3d(${tabShiftX}px, 0, 0)` : undefined,
            transition: tabShiftX ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
          className="flex-1 overflow-y-auto p-3 sm:p-4 min-h-[240px] overscroll-contain touch-pan-y"
        >
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-white/60 text-xs gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-accent" />
              <span>Loading your uploaded media...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center text-center text-white/55 text-xs gap-2">
              {kindFilter === 'video' ? <Film className="w-7 h-7 opacity-60" /> : <ImageIcon className="w-7 h-7 opacity-60" />}
              <span className="font-semibold text-white/80">No uploaded {kindFilter === 'video' ? 'videos' : kindFilter === 'image' ? 'photos' : 'media'} in this category</span>
              <span className="text-[11px]">Tap Browse Device above to upload a new file.</span>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {filtered.map((item) => {
                const selIdx = selectedIds.indexOf(item.id);
                const isSel = selIdx !== -1;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onPointerDown={() => {
                      if (!canMultiSelect || item.kind !== 'image' || selectMode) return;
                      longPressFiredRef.current = false;
                      clearLongPress();
                      longPressRef.current = setTimeout(() => {
                        longPressRef.current = null;
                        longPressFiredRef.current = true;
                        try { navigator?.vibrate?.(18); } catch {}
                        setSelectMode(true);
                        toggleSelectItem(item);
                      }, 450);
                    }}
                    onPointerUp={clearLongPress}
                    onPointerLeave={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onTouchMove={clearLongPress}
                    onContextMenu={(e) => {
                      if (!canMultiSelect || item.kind !== 'image') return;
                      e.preventDefault();
                      setSelectMode(true);
                      toggleSelectItem(item);
                    }}
                    onClick={(e) => handleItemClick(item, e)}
                    className={`group relative aspect-square rounded-2xl overflow-hidden bg-slate-900 border cursor-pointer transition active:scale-95 ${
                      isSel ? 'border-accent ring-2 ring-accent' : 'border-white/10 hover:border-accent'
                    }`}
                    title={selectMode ? 'Tap to select/deselect' : `Reuse ${item.label}`}
                  >
                    {item.kind === 'video' ? (
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : item.spriteGrid && item.tile ? (
                      <div className="relative w-full h-full overflow-hidden flex items-center justify-center bg-gradient-to-r from-slate-800/80 via-slate-700/60 to-slate-800/80 animate-pulse">
                        <div
                          className="relative overflow-hidden shrink-0"
                          style={{
                            aspectRatio: `${item.tile.sw} / ${item.tile.sh}`,
                            minWidth: '100%',
                            minHeight: '100%'
                          }}
                        >
                          <img
                            src={item.url}
                            alt={item.label}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            className="opacity-0 transition-opacity duration-200"
                            style={getSpriteTileFrameStyle(item.url, item.spriteGrid, item.tile)}
                            onLoad={(e) => {
                              e.currentTarget.classList.remove('opacity-0');
                              e.currentTarget.classList.add('opacity-100');
                              e.currentTarget.parentElement?.parentElement?.classList.remove('animate-pulse');
                            }}
                            onError={(e) => {
                              const fb = getImageFallbackUrl(e.currentTarget.src);
                              if (fb && !e.currentTarget.dataset.retried) {
                                e.currentTarget.dataset.retried = '1';
                                e.currentTarget.src = fb;
                              }
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <SmartImage
                        src={item.url}
                        alt={item.label}
                        loading="lazy"
                        wrapperClassName="w-full h-full bg-slate-900"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />

                    {item.kind === 'video' && (
                      <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center">
                        <Film className="w-3 h-3" />
                      </span>
                    )}

                    {item.spriteGrid && !isSel && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/65 text-[8px] font-bold text-white/85 uppercase pointer-events-none">
                        Tile
                      </span>
                    )}

                    <span className="absolute bottom-1.5 left-1.5 right-1.5 text-[9px] font-semibold text-white/90 truncate text-left">
                      {item.category}
                    </span>

                    {selectMode && item.kind === 'image' ? (
                      <span
                        className={`absolute top-1.5 left-1.5 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center border transition ${
                          isSel
                            ? 'bg-accent text-white border-accent shadow'
                            : 'bg-black/55 text-white/70 border-white/50'
                        }`}
                      >
                        {isSel ? selIdx + 1 : ''}
                      </span>
                    ) : (
                      <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-accent text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Multi-Select Confirm Footer */}
        {selectMode && selectedIds.length > 0 && (
          <div className="px-4 py-3 border-t border-white/10 bg-slate-950 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedIds([]);
                }}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center cursor-pointer"
                title="Cancel selection"
                aria-label="Cancel selection"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs text-white/80 font-semibold">
                {selectedIds.length} photo{selectedIds.length > 1 ? 's' : ''} selected
              </span>
            </div>
            <button
              type="button"
              onClick={handleConfirmMultiple}
              className="h-9 px-5 rounded-full bg-accent bg-accent-hover text-white text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Use Selected ({selectedIds.length})</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
