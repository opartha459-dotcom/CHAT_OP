
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Type,
  Palette,
  Bold,
  Italic,
  Send,
  Loader2,
  AlertCircle,
  Globe,
  Users,
  Vote,
  Plus,
  Trash2,
  Check,
  Search,
  Lock,
  UserX,
  ChevronRight,
  Sparkles,
  Sliders,
  Pipette,
  Eye,
  EyeOff,
  Clock,
  Calendar,
  Infinity as InfinityIcon,
  Image as ImageIcon,
  Music,
  Film,
  Volume2,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  Pen,
  Crop,
  Play,
  Square,
  Link2,
  Highlighter,
  AlignLeft,
  AlignCenter,
  AlignRight
} from 'lucide-react';
import { ImageDrawModal } from '../common/ImageDrawModal';
import { ImageCropModal, parseCssImageUrl, buildCssImageUrl } from '../common/ImageCropModal';
import { VideoTrimCropModal } from '../common/VideoTrimCropModal';
import { MediaLibraryModal, mediaLibraryItemToFile } from '../common/MediaLibraryModal';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { packImagesIntoSprite, getSpriteTileFrameStyle, getImageFallbackUrl } from '../../utils/imageSpritePacker';
import {
  parseStoryAudioInput,
  STORY_MUSIC_LIBRARY,
  startBuiltInTrack,
  stopBuiltInTrack
} from '../../utils/storyAudio';
import { Avatar } from '../common/Avatar';
import {
  PRESET_BACKGROUNDS,
  PRESET_TEXT_COLORS,
  PRESET_TEXT_GRADIENTS,
  getStoryTextStyle
} from '../../utils/storyStyles';
import { StoryRichTextEditor } from './StoryRichTextEditor';
import { isHtmlEmpty, getPlainTextFromHtml, autolinkStoryHtml } from '../../utils/storyRichText';

const STORY_DRAFT_KEY_PREFIX = 'pulsechat_story_draft_v2';

const formatLocalDateTimeInput = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const FONTS = [
  { id: 'sans', label: 'Modern Sans', class: 'font-sans' },
  { id: 'serif', label: 'Classic Serif', class: 'font-serif' },
  { id: 'mono', label: 'Code Mono', class: 'font-mono' }
];

export const CreateStatusModal = ({
  isOpen,
  onClose,
  onStatusCreated,
  businessId = null,
  businessName = '',
  isOfficial = false,
  initialData = null
}) => {
  const { user: currentUser, token } = useAuth();
  const { conversations } = useChat();
  const { featureFlags } = useFeatureFlags();
  const storyMode = isOfficial ? 'official' : businessId ? 'business' : 'user';
  const draftOwnerId = isOfficial
    ? (currentUser?._id || currentUser?.id || 'admin')
    : businessId
      ? businessId
      : (currentUser?._id || currentUser?.id || 'anon');
  const storyDraftKey = `${STORY_DRAFT_KEY_PREFIX}:${storyMode}:${draftOwnerId}`;
  const canBgImage = featureFlags?.storyBackgroundImageEnabled !== false;
  const canStoryMedia = featureFlags?.storyMediaEnabled !== false;
  const canStoryAudio = featureFlags?.storyAudioEnabled !== false;

  const [text, setText] = useState('');
  const [bgIndex, setBgIndex] = useState(0);
  const [fontIndex, setFontIndex] = useState(0);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Rich Text Color & Gradient State
  const [bgStyle, setBgStyle] = useState(PRESET_BACKGROUNDS[0].style);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textGradient, setTextGradient] = useState('');
  const [activeToolbar, setActiveToolbar] = useState('none'); // 'none' | 'bg' | 'text'

  // Custom Background State
  const [customBgTab, setCustomBgTab] = useState('presets'); // 'presets' | 'gradient' | 'solid' | 'image'
  const [bgImageUrl, setBgImageUrl] = useState('');
  const [bgImageUrlInput, setBgImageUrlInput] = useState('');
  const [uploadingBgImg, setUploadingBgImg] = useState(false);

  // Story Foreground Media State (single image, packed multi-image grid, or video)
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [storyMediaType, setStoryMediaType] = useState(''); // '' | 'image' | 'video' | 'image-grid'
  const [storySpriteGrid, setStorySpriteGrid] = useState(null);
  const [storyMediaAdjust, setStoryMediaAdjust] = useState({ scale: 1, x: 0, y: 0, rotate: 0 });
  const [selectedTileIdx, setSelectedTileIdx] = useState(0);
  const [showMediaAdjust, setShowMediaAdjust] = useState(false);
  const [mediaAdjustMinimized, setMediaAdjustMinimized] = useState(false);
  const [mediaAdjustTab, setMediaAdjustTab] = useState('layout'); // 'layout' | 'transform'
  const [adjustAllTiles, setAdjustAllTiles] = useState(false);
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [videoTrimFile, setVideoTrimFile] = useState(null);
  const [mediaLibraryState, setMediaLibraryState] = useState({ open: false, target: 'media', filter: 'image' });
  const [cropState, setCropState] = useState({
    isOpen: false,
    src: '',
    target: 'media', // 'media' | 'bg'
    title: 'Crop Story Image',
    objectUrl: null
  });
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const openCropModal = ({ src, target = 'media', title = 'Crop Story Image', objectUrl = null }) => {
    setCropState((prev) => {
      if (prev.objectUrl && prev.objectUrl !== objectUrl) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return { isOpen: true, src, target, title, objectUrl };
    });
  };

  const closeCropModal = () => {
    setCropState((prev) => {
      if (prev.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return { isOpen: false, src: '', target: 'media', title: 'Crop Story Image', objectUrl: null };
    });
  };

  // Story Layout: full-screen media toggle, media fit mode, true layers (Photoshop-style), drag positions, extra text layers
  const DEFAULT_STORY_LAYOUT = {
    mediaFullScreen: false,
    mediaFit: 'cover', // 'cover' | 'contain'
    layerOrder: ['media', 'text', 'poll'], // legacy/sub-order fallback
    hiddenLayers: [],
    customLayers: [{ id: 'layer_1', name: 'Layer 1', hidden: false }], // ordered bottom -> top
    activeLayerId: 'layer_1',
    itemLayerMap: {}, // { [itemKey]: layerId }
    positions: {
      media: { x: 0, y: 0 },
      text: { x: 0, y: 0 },
      poll: { x: 0, y: 0 }
    },
    textLayers: [] // [{ id, text, x, y, font, fontSize, bold, italic, textColor, textGradient }]
  };
  const [storyLayout, setStoryLayout] = useState(DEFAULT_STORY_LAYOUT);
  const [selectedTextId, setSelectedTextId] = useState(null); // null = main text, string = extra textLayer.id
  const [editingTextId, setEditingTextId] = useState(null); // which extra text box is in active typing mode
  const [dragLayerState, setDragLayerState] = useState(null); // { key, startX, startY, origX, origY }
  const [snapGuides, setSnapGuides] = useState({ x: null, y: null }); // active alignment guide offsets (px from center)
  const [dragTextLayerState, setDragTextLayerState] = useState(null); // { id, startX, startY, origX, origY }
  const [resizeTextState, setResizeTextState] = useState(null); // { id, startX, origWidth }
  const [linkInputOpenId, setLinkInputOpenId] = useState(null);

  const startResizeTextBox = (layer, e) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedTextId(layer.id);
    setResizeTextState({
      id: layer.id,
      startX: e.clientX,
      origWidth: Number(layer.boxWidth) || 220
    });
  };

  useEffect(() => {
    if (!resizeTextState) return;
    const onMove = (e) => {
      const dx = Math.round(e.clientX - resizeTextState.startX);
      const nextW = Math.max(110, Math.min(360, resizeTextState.origWidth + dx * 2));
      setStoryLayout((prev) => ({
        ...prev,
        textLayers: (prev.textLayers || []).map((t) =>
          t.id === resizeTextState.id ? { ...t, boxWidth: nextW } : t
        )
      }));
    };
    const onUp = () => setResizeTextState(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [resizeTextState]);
  const [dragTileState, setDragTileState] = useState(null); // { idx, startX, startY, origX, origY }
  const [resizeTileState, setResizeTileState] = useState(null); // { idx, mode, startX, startY, origWidthPct, origHeightPct, canvasW, canvasH }

  const startResizeTile = (idx, tile, e, mode = 'se') => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedTileIdx(idx);
    const canvasW = storyCanvasRef.current?.clientWidth || 360;
    const canvasH = storyCanvasRef.current?.clientHeight || 640;
    setResizeTileState({
      idx,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origWidthPct: Math.max(20, Math.min(100, Number(tile.widthPct) || 46)),
      origHeightPct: tile.heightPct ? Math.max(12, Math.min(95, Number(tile.heightPct))) : null,
      canvasW,
      canvasH
    });
  };

  useEffect(() => {
    if (!resizeTileState) return;
    const { mode, startX, startY, origWidthPct, origHeightPct, canvasW, canvasH, idx } = resizeTileState;
    const onMove = (e) => {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const patch = {};

      // Horizontal resize sign by side/corner
      const xSign = mode === 'right' || mode === 'ne' || mode === 'se' ? 1 : mode === 'left' || mode === 'nw' || mode === 'sw' ? -1 : 0;
      if (xSign !== 0) {
        const deltaW = ((dx * xSign * 2) / Math.max(200, canvasW)) * 100;
        patch.widthPct = Math.round(Math.max(20, Math.min(100, origWidthPct + deltaW)));
      }

      // Vertical resize sign by side/corner
      const ySign = mode === 'bottom' || mode === 'sw' || mode === 'se' ? 1 : mode === 'top' || mode === 'nw' || mode === 'ne' ? -1 : 0;
      const isCorner = mode === 'nw' || mode === 'ne' || mode === 'sw' || mode === 'se';
      if (ySign !== 0 && (!isCorner || origHeightPct != null)) {
        const baseH = origHeightPct ?? 35;
        const deltaH = ((dy * ySign * 2) / Math.max(300, canvasH)) * 100;
        patch.heightPct = Math.round(Math.max(12, Math.min(95, baseH + deltaH)));
      }

      if (Object.keys(patch).length > 0) {
        updateTileProps(idx, patch);
      }
    };
    const onUp = () => setResizeTileState(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [resizeTileState]);
  const [adjustPanelPos, setAdjustPanelPos] = useState({ x: 0, y: 0 });
  const [dragPanelState, setDragPanelState] = useState(null); // { startX, startY, origX, origY }
  const [toolbarPanelPos, setToolbarPanelPos] = useState({ x: 0, y: 0 });
  const [dragToolbarState, setDragToolbarState] = useState(null); // { startX, startY, origX, origY }
  const [dragFullImgState, setDragFullImgState] = useState(null); // { startX, startY, origX, origY }
  const storyCanvasRef = useRef(null);

  const startToolbarPanelDrag = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target?.closest?.('button, input, textarea, select, a')) return;
    e.stopPropagation();
    e.preventDefault();
    setDragToolbarState({
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      origX: toolbarPanelPos.x || 0,
      origY: toolbarPanelPos.y || 0,
      lastDy: 0
    });
  };

  useEffect(() => {
    if (!dragToolbarState) return;
    let latestDy = 0;
    const onMove = (e) => {
      const dx = Math.round(e.clientX - dragToolbarState.startX);
      const dy = Math.round(e.clientY - dragToolbarState.startY);
      latestDy = dy;
      setToolbarPanelPos({
        x: Math.max(-180, Math.min(180, dragToolbarState.origX + dx)),
        y: Math.max(-440, Math.min(180, dragToolbarState.origY + dy))
      });
    };
    const onUp = () => {
      const elapsed = Date.now() - (dragToolbarState.startTime || 0);
      const nextY = dragToolbarState.origY + latestDy;
      setDragToolbarState(null);
      // Modern swipe-down-to-close for all story panels (BG/Gradient, Text/Color, Media, Audio, Layers)
      if (nextY >= 92 || (latestDy >= 68 && elapsed < 420)) {
        setActiveToolbar('none');
        setToolbarPanelPos({ x: 0, y: 0 });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [dragToolbarState]);

  const ToolbarDragHandle = () => (
    <div
      onPointerDown={startToolbarPanelDrag}
      className="flex items-center justify-between gap-2 py-0.5 -mt-1 mb-1.5 cursor-grab active:cursor-grabbing touch-none select-none"
      title="Drag panel anywhere to see your story"
    >
      <span className="w-8 shrink-0" aria-hidden="true" />
      <span className="w-10 h-1 rounded-full bg-white/30 hover:bg-white/50 transition" />
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setActiveToolbar('none')}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[9px] font-semibold text-white/80 hover:text-white cursor-pointer shrink-0 transition"
        title="Hide panel to view full story"
        aria-label="Hide panel"
      >
        <EyeOff className="w-2.5 h-2.5" />
        <span>Hide</span>
      </button>
    </div>
  );

  const extraTextLayers = Array.isArray(storyLayout.textLayers) ? storyLayout.textLayers : [];
  const activeTextLayer = selectedTextId
    ? extraTextLayers.find((t) => t.id === selectedTextId) || null
    : null;

  // Effective style values synced to whichever text layer is currently selected
  const activeTextColor = activeTextLayer ? (activeTextLayer.textColor || '#ffffff') : textColor;
  const activeTextGradient = activeTextLayer ? (activeTextLayer.textGradient || '') : textGradient;
  const activeTextBold = activeTextLayer ? Boolean(activeTextLayer.bold) : isBold;
  const activeTextItalic = activeTextLayer ? Boolean(activeTextLayer.italic) : isItalic;

  const updateActiveTextStyle = (patch) => {
    if (selectedTextId) {
      setStoryLayout((prev) => ({
        ...prev,
        textLayers: (prev.textLayers || []).map((t) =>
          t.id === selectedTextId ? { ...t, ...patch } : t
        )
      }));
      return;
    }
    if ('textColor' in patch) setTextColor(patch.textColor);
    if ('textGradient' in patch) setTextGradient(patch.textGradient);
    if ('bold' in patch) setIsBold(Boolean(patch.bold));
    if ('italic' in patch) setIsItalic(Boolean(patch.italic));
    if ('font' in patch) {
      const idx = FONTS.findIndex((f) => f.id === patch.font);
      if (idx >= 0) setFontIndex(idx);
    }
  };

  const handleAddTextLayer = () => {
    const id = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const offsetStep = ((extraTextLayers.length % 4) - 1.5) * 28;
    const newLayer = {
      id,
      text: '',
      x: 0,
      y: Math.round(offsetStep),
      font: FONTS[fontIndex]?.id || 'sans',
      fontSize: 22,
      bold: true,
      italic: false,
      textColor: '#ffffff',
      textGradient: ''
    };
    setStoryLayout((prev) => {
      const targetLayerId = prev.activeLayerId || (prev.customLayers?.[0]?.id) || 'layer_1';
      return {
        ...prev,
        layerOrder: [...(prev.layerOrder || ['media', 'text', 'poll']), id],
        itemLayerMap: { ...(prev.itemLayerMap || {}), [id]: targetLayerId },
        textLayers: [...(prev.textLayers || []), newLayer]
      };
    });
    setSelectedTextId(id);
    setEditingTextId(id);
    setShowFormattingToolbars(true);
    setActiveToolbar('none');
  };

  const handleRemoveTextLayer = (id) => {
    setStoryLayout((prev) => {
      const nextMap = { ...(prev.itemLayerMap || {}) };
      delete nextMap[id];
      return {
        ...prev,
        layerOrder: (prev.layerOrder || ['media', 'text', 'poll']).filter((k) => k !== id),
        hiddenLayers: (prev.hiddenLayers || []).filter((k) => k !== id),
        itemLayerMap: nextMap,
        textLayers: (prev.textLayers || []).filter((t) => t.id !== id)
      };
    });
    if (selectedTextId === id) setSelectedTextId(null);
  };

  // True layer-group helpers (bottom -> top in customLayers; top = highest zIndex)
  const getCustomLayers = () => {
    const list = Array.isArray(storyLayout.customLayers) && storyLayout.customLayers.length > 0
      ? storyLayout.customLayers
      : [{ id: 'layer_1', name: 'Layer 1', hidden: false }];
    return list;
  };

  const getActiveLayerId = () => {
    const list = getCustomLayers();
    return list.some((l) => l.id === storyLayout.activeLayerId)
      ? storyLayout.activeLayerId
      : list[list.length - 1].id;
  };

  const getItemLayerId = (itemKey) => {
    const list = getCustomLayers();
    const mapped = storyLayout.itemLayerMap?.[itemKey];
    if (mapped && list.some((l) => l.id === mapped)) return mapped;
    return list[0].id;
  };

  const handleAddCustomLayer = () => {
    const list = getCustomLayers();
    const nextNum = list.length + 1;
    const newId = `layer_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newLayer = { id: newId, name: `Layer ${nextNum}`, hidden: false };
    setStoryLayout((prev) => ({
      ...prev,
      customLayers: [...getCustomLayers(), newLayer],
      activeLayerId: newId
    }));
  };

  const handleDeleteCustomLayer = (layerId) => {
    const list = getCustomLayers();
    if (list.length <= 1) return;
    const remaining = list.filter((l) => l.id !== layerId);
    const fallbackId = remaining[0].id;
    setStoryLayout((prev) => {
      const nextMap = { ...(prev.itemLayerMap || {}) };
      Object.keys(nextMap).forEach((k) => {
        if (nextMap[k] === layerId) nextMap[k] = fallbackId;
      });
      return {
        ...prev,
        customLayers: remaining,
        activeLayerId: prev.activeLayerId === layerId ? fallbackId : prev.activeLayerId,
        itemLayerMap: nextMap
      };
    });
  };

  const handleMoveCustomLayer = (layerId, direction) => {
    setStoryLayout((prev) => {
      const list = [...getCustomLayers()];
      const idx = list.findIndex((l) => l.id === layerId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= list.length) return prev;
      const [moved] = list.splice(idx, 1);
      list.splice(targetIdx, 0, moved);
      return { ...prev, customLayers: list };
    });
  };

  const handleToggleCustomLayerVisibility = (layerId) => {
    setStoryLayout((prev) => ({
      ...prev,
      customLayers: getCustomLayers().map((l) =>
        l.id === layerId ? { ...l, hidden: !l.hidden } : l
      )
    }));
  };

  const handleAssignItemToLayer = (itemKey, targetLayerId) => {
    setStoryLayout((prev) => ({
      ...prev,
      itemLayerMap: { ...(prev.itemLayerMap || {}), [itemKey]: targetLayerId }
    }));
  };

  const isLayerHidden = (key) => {
    if (Array.isArray(storyLayout.hiddenLayers) && storyLayout.hiddenLayers.includes(key)) {
      return true;
    }
    const layerId = getItemLayerId(key);
    const layer = getCustomLayers().find((l) => l.id === layerId);
    return Boolean(layer?.hidden);
  };

  const toggleLayerVisibility = (key) => {
    setStoryLayout((prev) => {
      const hidden = Array.isArray(prev.hiddenLayers) ? prev.hiddenLayers : [];
      return {
        ...prev,
        hiddenLayers: hidden.includes(key)
          ? hidden.filter((k) => k !== key)
          : [...hidden, key]
      };
    });
  };

  const startExtraTextDrag = (layer, e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const target = e.target;
    if (target && typeof target.closest === 'function') {
      if (target.closest('button, input, textarea, select')) return;
    }
    e.stopPropagation();
    setSelectedTextId(layer.id);
    try { storyCanvasRef.current?.setPointerCapture?.(e.pointerId); } catch {}
    setDragTextLayerState({
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x || 0,
      origY: layer.y || 0
    });
  };

  const getFullLayerOrder = () => {
    const base = Array.isArray(storyLayout.layerOrder) && storyLayout.layerOrder.length > 0
      ? [...storyLayout.layerOrder]
      : ['media', 'text', 'poll'];
    for (const k of ['media', 'text', 'poll']) {
      if (!base.includes(k)) base.push(k);
    }
    for (const tl of extraTextLayers) {
      if (!base.includes(tl.id)) base.push(tl.id);
    }
    // Remove deleted extra text layer IDs
    const validExtraIds = new Set(extraTextLayers.map((t) => t.id));
    return base.filter((k) => k === 'media' || k === 'text' || k === 'poll' || validExtraIds.has(k));
  };

  const getLayerZ = (key) => {
    const layers = getCustomLayers();
    const layerId = getItemLayerId(key);
    const layerIdx = Math.max(0, layers.findIndex((l) => l.id === layerId));
    const subIdx = Math.max(0, getFullLayerOrder().indexOf(key));
    return (layerIdx + 1) * 10 + subIdx + 1;
  };

  const getLayerFlexOrder = (key) => {
    const idx = getFullLayerOrder().indexOf(key);
    return idx >= 0 ? idx : 0;
  };

  useEffect(() => {
    if (!isOpen) {
      stopBuiltInTrack();
      setPreviewingTrackId('');
    }
    return () => stopBuiltInTrack();
  }, [isOpen]);

  const moveLayer = (key, direction) => {
    // direction: 'up' brings closer to front (higher index), 'down' sends back
    setStoryLayout((prev) => {
      const order = getFullLayerOrder();
      const idx = order.indexOf(key);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= order.length) return prev;
      const [item] = order.splice(idx, 1);
      order.splice(targetIdx, 0, item);
      return { ...prev, layerOrder: order };
    });
  };

  const moveGridTile = (idx, dir) => {
    setStorySpriteGrid((prev) => {
      if (!prev?.tiles?.length) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.tiles.length) return prev;
      const tiles = [...prev.tiles];
      const [moved] = tiles.splice(idx, 1);
      tiles.splice(target, 0, moved);
      return { ...prev, tiles };
    });
    setSelectedTileIdx((prevIdx) => {
      const next = prevIdx + dir;
      return next >= 0 ? next : prevIdx;
    });
  };

  const startLayerDrag = (key, e) => {
    e.stopPropagation();
    const pos = storyLayout.positions?.[key] || { x: 0, y: 0 };
    try { storyCanvasRef.current?.setPointerCapture?.(e.pointerId); } catch {}
    setDragLayerState({
      key,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y
    });
  };

  const startFullImgPan = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const target = e.target;
    if (target && typeof target.closest === 'function') {
      if (target.closest('button, input, textarea, select, a, label, video')) return;
    }
    e.stopPropagation();
    try { storyCanvasRef.current?.setPointerCapture?.(e.pointerId); } catch {}
    setDragFullImgState({
      startX: e.clientX,
      startY: e.clientY,
      origX: storyMediaAdjust.x || 0,
      origY: storyMediaAdjust.y || 0
    });
  };

  const startAdjustPanelDrag = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target?.closest?.('button, input, textarea, select, a')) return;
    e.stopPropagation();
    e.preventDefault();
    try { storyCanvasRef.current?.setPointerCapture?.(e.pointerId); } catch {}
    setDragPanelState({
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      origX: adjustPanelPos.x || 0,
      origY: adjustPanelPos.y || 0
    });
  };

  // Allow dragging a layer from ANY non-interactive area of the component (not just the handle button)
  const handleLayerContainerPointerDown = (key, e) => {
    if (key === 'media' && storyLayout.mediaFullScreen) {
      startFullImgPan(e);
      return;
    }
    if (e.button !== undefined && e.button !== 0) return;
    const target = e.target;
    if (target && typeof target.closest === 'function') {
      // Never hijack buttons, inputs, sliders, links, or video controls
      if (target.closest('button, input, textarea, select, a, label, video')) return;
      // For text editor, allow dragging if the user isn't currently focused/selecting text inside it
      const editable = target.closest('[contenteditable="true"]');
      if (editable && document.activeElement === editable) return;
    }
    startLayerDrag(key, e);
  };

  const startTileDrag = (idx, tile, e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target?.closest?.('button, input, textarea, select')) return;
    e.stopPropagation();
    setSelectedTileIdx(idx);
    if (tile?.fullScreen) return;
    const pos = tile?.pos || { x: 0, y: 0 };
    try { storyCanvasRef.current?.setPointerCapture?.(e.pointerId); } catch {}
    setDragTileState({
      idx,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x || 0,
      origY: pos.y || 0
    });
  };

  const applyBoundsAndSnap = (rawX, rawY, excludeId = '') => {
    const rect = storyCanvasRef.current?.getBoundingClientRect();
    const halfW = Math.max(100, Math.round((rect?.width || 380) / 2) - 8);
    const halfH = Math.max(140, Math.round((rect?.height || 640) / 2) - 16);

    const SNAP_PX = 8;
    const xTargets = [0];
    const yTargets = [0];

    // Collect alignment targets from other visible canvas elements
    if (excludeId !== 'poll' && hasPoll) {
      xTargets.push(storyLayout.positions?.poll?.x || 0);
      yTargets.push(storyLayout.positions?.poll?.y || 0);
    }
    if (excludeId !== 'media' && storyMediaUrl && !storyLayout.mediaFullScreen) {
      xTargets.push(storyLayout.positions?.media?.x || 0);
      yTargets.push(storyLayout.positions?.media?.y || 0);
    }
    if (Array.isArray(storySpriteGrid?.tiles)) {
      storySpriteGrid.tiles.forEach((t, i) => {
        if (`tile-${i}` !== excludeId && !t.fullScreen) {
          xTargets.push(t.pos?.x || 0);
          yTargets.push(t.pos?.y || 0);
        }
      });
    }
    extraTextLayers.forEach((tl) => {
      if (tl.id !== excludeId) {
        xTargets.push(tl.x || 0);
        yTargets.push(tl.y || 0);
      }
    });

    let x = Math.max(-halfW, Math.min(halfW, rawX));
    let y = Math.max(-halfH, Math.min(halfH, rawY));
    let guideX = null;
    let guideY = null;

    for (const tx of xTargets) {
      if (Math.abs(x - tx) <= SNAP_PX) {
        x = tx;
        guideX = tx;
        break;
      }
    }
    for (const ty of yTargets) {
      if (Math.abs(y - ty) <= SNAP_PX) {
        y = ty;
        guideY = ty;
        break;
      }
    }

    setSnapGuides({ x: guideX, y: guideY });
    return { x, y };
  };

  const onLayerDragMove = (e) => {
    if (dragTileState) {
      const dx = Math.round(e.clientX - dragTileState.startX);
      const dy = Math.round(e.clientY - dragTileState.startY);
      const { x, y } = applyBoundsAndSnap(dragTileState.origX + dx, dragTileState.origY + dy, `tile-${dragTileState.idx}`);
      setStorySpriteGrid((prev) => {
        if (!prev?.tiles?.[dragTileState.idx]) return prev;
        const tiles = prev.tiles.map((t, i) =>
          i === dragTileState.idx ? { ...t, pos: { x, y } } : t
        );
        return { ...prev, tiles };
      });
      return;
    }
    if (dragTextLayerState) {
      const dx = Math.round(e.clientX - dragTextLayerState.startX);
      const dy = Math.round(e.clientY - dragTextLayerState.startY);
      const { x, y } = applyBoundsAndSnap(dragTextLayerState.origX + dx, dragTextLayerState.origY + dy, dragTextLayerState.id);
      setStoryLayout((prev) => ({
        ...prev,
        textLayers: (prev.textLayers || []).map((t) =>
          t.id === dragTextLayerState.id ? { ...t, x, y } : t
        )
      }));
      return;
    }
    if (dragPanelState) {
      const rect = storyCanvasRef.current?.getBoundingClientRect();
      const maxX = Math.max(40, Math.round((rect?.width || 340) / 2) - 40);
      const maxYUp = Math.max(120, Math.round(rect?.height || 480) - 160);
      const dx = Math.round(e.clientX - dragPanelState.startX);
      const dy = Math.round(e.clientY - dragPanelState.startY);
      setAdjustPanelPos({
        x: Math.max(-maxX, Math.min(maxX, dragPanelState.origX + dx)),
        y: Math.max(-maxYUp, Math.min(160, dragPanelState.origY + dy))
      });
      return;
    }
    if (dragFullImgState) {
      const rect = storyCanvasRef.current?.getBoundingClientRect();
      const w = rect?.width || 320;
      const h = rect?.height || 460;
      const dxPct = Math.round(((e.clientX - dragFullImgState.startX) / w) * 100);
      const dyPct = Math.round(((e.clientY - dragFullImgState.startY) / h) * 100);
      setStoryMediaAdjust((prev) => ({
        ...prev,
        x: Math.max(-100, Math.min(100, dragFullImgState.origX + dxPct)),
        y: Math.max(-100, Math.min(100, dragFullImgState.origY + dyPct))
      }));
      return;
    }
    if (!dragLayerState) return;
    const dx = Math.round(e.clientX - dragLayerState.startX);
    const dy = Math.round(e.clientY - dragLayerState.startY);
    const { x, y } = applyBoundsAndSnap(dragLayerState.origX + dx, dragLayerState.origY + dy, dragLayerState.key);
    setStoryLayout((prev) => ({
      ...prev,
      positions: {
        ...(prev.positions || {}),
        [dragLayerState.key]: { x, y }
      }
    }));
  };

  const endLayerDrag = (e) => {
    if (dragTileState) setDragTileState(null);
    if (dragTextLayerState) setDragTextLayerState(null);
    if (dragLayerState) setDragLayerState(null);
    if (dragPanelState) {
      const dy = typeof e?.clientY === 'number' ? Math.round(e.clientY - dragPanelState.startY) : 0;
      const elapsed = Date.now() - (dragPanelState.startTime || 0);
      const nextY = dragPanelState.origY + dy;
      setDragPanelState(null);
      if (nextY >= 88 || (dy >= 68 && elapsed < 420)) {
        setShowMediaAdjust(false);
        setAdjustPanelPos({ x: 0, y: 0 });
      }
    }
    if (dragFullImgState) setDragFullImgState(null);
    if (snapGuides.x !== null || snapGuides.y !== null) {
      setSnapGuides({ x: null, y: null });
    }
  };

  // Global release guard: ensures NO dragged panel, photo, text, or layer can ever get stuck following the cursor
  const hasAnyCanvasDrag = Boolean(
    dragTileState || dragTextLayerState || dragLayerState || dragPanelState || dragFullImgState
  );
  useEffect(() => {
    if (!hasAnyCanvasDrag) return undefined;
    const onGlobalUp = () => {
      setDragTileState(null);
      setDragTextLayerState(null);
      setDragLayerState(null);
      setDragPanelState(null);
      setDragFullImgState(null);
      setSnapGuides({ x: null, y: null });
    };
    window.addEventListener('pointerup', onGlobalUp);
    window.addEventListener('pointercancel', onGlobalUp);
    window.addEventListener('mouseup', onGlobalUp);
    window.addEventListener('blur', onGlobalUp);
    return () => {
      window.removeEventListener('pointerup', onGlobalUp);
      window.removeEventListener('pointercancel', onGlobalUp);
      window.removeEventListener('mouseup', onGlobalUp);
      window.removeEventListener('blur', onGlobalUp);
    };
  }, [hasAnyCanvasDrag]);

  const updateTileProps = (tileIdx, patch) => {
    setStorySpriteGrid((prev) => {
      if (!prev?.tiles?.[tileIdx]) return prev;
      const tiles = prev.tiles.map((t, i) =>
        i === tileIdx ? { ...t, ...patch } : t
      );
      return { ...prev, tiles };
    });
  };

  const DEFAULT_ADJUST = { scale: 1, x: 0, y: 0, rotate: 0 };

  const updateTileAdjust = (tileIdx, patch) => {
    setStorySpriteGrid((prev) => {
      if (!prev?.tiles?.[tileIdx]) return prev;
      const tiles = prev.tiles.map((t, i) =>
        i === tileIdx ? { ...t, adjust: { ...DEFAULT_ADJUST, ...(t.adjust || {}), ...patch } } : t
      );
      return { ...prev, tiles };
    });
  };

  // Story Audio / YouTube Music State
  const [audioUrlInput, setAudioUrlInput] = useState('');
  const [audioTitleInput, setAudioTitleInput] = useState('');
  const [storyAudio, setStoryAudio] = useState(null); // { url, title, sourceType, youtubeId, autoPlay }
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [visibleSongCount, setVisibleSongCount] = useState(6);
  const [previewingTrackId, setPreviewingTrackId] = useState('');

  const toggleSongPreview = (track) => {
    if (previewingTrackId === track.id) {
      stopBuiltInTrack();
      setPreviewingTrackId('');
    } else {
      startBuiltInTrack(track.url, false);
      setPreviewingTrackId(track.id);
    }
  };

  const bgImageInputRef = useRef(null);
  const storyMediaInputRef = useRef(null);
  const storyVideoInputRef = useRef(null);
  const storyAudioInputRef = useRef(null);

  const uploadSingleStoryAsset = async (file, { durationSeconds = 0 } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (durationSeconds > 0) {
      formData.append('durationSeconds', String(durationSeconds));
    }
    const qs = new URLSearchParams({ scope: storyMode });
    if (durationSeconds > 0) qs.set('durationSeconds', String(durationSeconds));
    const res = await fetch(`/api/users/upload?${qs.toString()}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
      body: formData
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Upload failed.');
    }
    return data.file?.url || data.fileUrl || data.url || '';
  };

  const handleBgImageUpload = (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    const objectUrl = URL.createObjectURL(file);
    openCropModal({
      src: objectUrl,
      target: 'bg',
      title: 'Crop Story Background Image',
      objectUrl
    });
  };

  const handleStoryImagesUpload = async (e) => {
    const selected = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (selected.length === 0) return;
    setError('');
    if (selected.length === 1) {
      const objectUrl = URL.createObjectURL(selected[0]);
      openCropModal({
        src: objectUrl,
        target: 'media',
        title: 'Crop Story Image',
        objectUrl
      });
      setActiveToolbar('none');
      return;
    }
    setUploadingMedia(true);
    try {
      const { file: packedFile, spriteGrid } = await packImagesIntoSprite(selected);
      const url = await uploadSingleStoryAsset(packedFile);
      const total = spriteGrid.tiles.length;
      const freeTiles = spriteGrid.tiles.map((tile, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const offsetX = total === 2 ? (col === 0 ? -78 : 78) : (col === 0 ? -82 : 82);
        const offsetY = (row - Math.floor((Math.ceil(total / 2) - 1) / 2)) * 125;
        return {
          ...tile,
          pos: { x: offsetX, y: offsetY },
          widthPct: total === 2 ? 48 : total <= 4 ? 44 : 38,
          zOffset: idx,
          fullScreen: false,
          fit: 'cover',
          adjust: { scale: 1, x: 0, y: 0, rotate: 0 }
        };
      });
      setStoryMediaUrl(url);
      setStoryMediaType('image-grid');
      setStorySpriteGrid({ ...spriteGrid, layoutMode: 'free', tiles: freeTiles });
      setSelectedTileIdx(0);
      setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
      setShowMediaAdjust(false);
      setStoryLayout((prev) => ({
        ...prev,
        itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
      }));
      setActiveToolbar('none');
    } catch (err) {
      setError(err.message || 'Failed to upload story image(s).');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleStoryVideoUpload = (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setVideoTrimFile(file);
  };

  const handleStoryVideoConfirmed = async (processedFile, durationSeconds = 0) => {
    setVideoTrimFile(null);
    if (!processedFile) return;
    setUploadingMedia(true);
    setError('');
    try {
      const url = await uploadSingleStoryAsset(processedFile, { durationSeconds });
      setStoryMediaUrl(url);
      setStoryMediaType('video');
      setStorySpriteGrid(null);
      setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
      setStoryLayout((prev) => ({
        ...prev,
        itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
      }));
      setActiveToolbar('none');
    } catch (err) {
      setError(err.message || 'Failed to upload story video.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleStoryAudioUpload = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAudio(true);
    setError('');
    try {
      const url = await uploadSingleStoryAsset(file);
      setStoryAudio({
        url,
        title: audioTitleInput.trim() || file.name.replace(/\.[^/.]+$/, ''),
        sourceType: 'upload',
        youtubeId: '',
        autoPlay: true
      });
    } catch (err) {
      setError(err.message || 'Failed to upload audio file.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleApplyAudioLink = () => {
    const parsed = parseStoryAudioInput(audioUrlInput, audioTitleInput);
    if (!parsed) {
      setError('Enter a valid YouTube song URL or direct audio URL.');
      return;
    }
    setError('');
    setStoryAudio(parsed);
  };
  const [customBg1, setCustomBg1] = useState('#ec4899');
  const [customBg2, setCustomBg2] = useState('#8b5cf6');
  const [customBgAngle, setCustomBgAngle] = useState(135);
  const [customBgSolid, setCustomBgSolid] = useState('#1e1b4b');

  // Custom Text Color State
  const [customTextTab, setCustomTextTab] = useState('presets'); // 'presets' | 'gradients' | 'custom_color' | 'custom_gradient'
  const [customTextColor, setCustomTextColor] = useState('#ffffff');
  const [customText1, setCustomText1] = useState('#facc15');
  const [customText2, setCustomText2] = useState('#f43f5e');
  const [customTextAngle, setCustomTextAngle] = useState(135);

  const [hasPoll, setHasPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const [audience, setAudience] = useState(currentUser?.privacySettings?.statusAudience || 'everyone');
  const [bizVisibility, setBizVisibility] = useState('only_customers');
  const [bizOfferBadge, setBizOfferBadge] = useState('');
  const [officialAuthorName, setOfficialAuthorName] = useState('PulseChat');
  const [allowedUsers, setAllowedUsers] = useState([]);
  const [excludedUsers, setExcludedUsers] = useState([]);
  const [privacySheetOpen, setPrivacySheetOpen] = useState(false);
  const [lifeSheetOpen, setLifeSheetOpen] = useState(false);
  const [lifeMode, setLifeMode] = useState('24h'); // '24h' | 'custom' | 'forever'
  const [customExpiresAt, setCustomExpiresAt] = useState(() =>
    formatLocalDateTimeInput(new Date(Date.now() + 48 * 60 * 60 * 1000))
  );
  const [contactPickerMode, setContactPickerMode] = useState(null);
  const [contactSearchQuery, setContactSearchQuery] = useState('');
  const [searchedUsers, setSearchedUsers] = useState([]);
  const [searchingContacts, setSearchingContacts] = useState(false);
  const [showFormattingToolbars, setShowFormattingToolbars] = useState(true);

  const publishInFlightRef = useRef(false);

  const knownContacts = useMemo(() => {
    const map = new Map();

    (conversations || []).forEach((conversation) => {
      if (conversation.type === 'direct' && conversation.otherUser?._id) {
        map.set(conversation.otherUser._id.toString(), conversation.otherUser);
      } else if (conversation.type === 'group' && Array.isArray(conversation.participants)) {
        conversation.participants.forEach((participant) => {
          if (
            participant?._id &&
            participant._id.toString() !== currentUser?._id?.toString()
          ) {
            map.set(participant._id.toString(), participant);
          }
        });
      }
    });

    return Array.from(map.values());
  }, [conversations, currentUser?._id]);

  // Debounced contact search with cancellation of outdated requests.
  useEffect(() => {
    const query = contactSearchQuery.trim();

    if (!isOpen || !contactPickerMode || query.length < 2) {
      setSearchedUsers([]);
      setSearchingContacts(false);
      return undefined;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setSearchingContacts(true);

      try {
        const res = await fetch(
          `/api/users/search?query=${encodeURIComponent(query)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            credentials: 'include',
            signal: controller.signal
          }
        );

        const data = await res.json();

        if (res.ok && data.success && Array.isArray(data.users)) {
          setSearchedUsers(data.users);
        } else if (!controller.signal.aborted) {
          setSearchedUsers([]);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Contact search error:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingContacts(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, contactPickerMode, contactSearchQuery, token]);

  // Reset the composer (or restore saved draft) when opened.
  useEffect(() => {
    if (!isOpen) return;

    setError('');
    setPrivacySheetOpen(false);
    setLifeSheetOpen(false);
    setContactPickerMode(null);
    setContactSearchQuery('');
    setSearchedUsers([]);
    setActiveToolbar('none');
    setShowMediaAdjust(false);
    publishInFlightRef.current = false;

    if (!isOfficial && !businessId) {
      setAudience(currentUser?.privacySettings?.statusAudience || 'everyone');
      const initialAllowed = currentUser?.privacySettings?.statusAllowedUsers || [];
      const initialExcluded = currentUser?.privacySettings?.statusExcludedUsers || [];
      setAllowedUsers(Array.isArray(initialAllowed) ? initialAllowed : []);
      setExcludedUsers(Array.isArray(initialExcluded) ? initialExcluded : []);
    } else {
      setAudience('everyone');
      setAllowedUsers([]);
      setExcludedUsers([]);
    }

    // If reusing an existing story from history, load it directly into the studio
    let restored = false;
    if (initialData && typeof initialData === 'object') {
      const src = initialData;
      const srcStyle = src.style || {};
      setText(src.richText || src.text || '');
      setBgStyle(srcStyle.background || src.backgroundColor || PRESET_BACKGROUNDS[0].style);
      setBgImageUrl(src.backgroundImageUrl || '');
      setBgImageUrlInput(src.backgroundImageUrl || '');
      setTextColor(srcStyle.textColor || '#ffffff');
      setTextGradient(srcStyle.textGradient || '');
      const fIdx = FONTS.findIndex((f) => f.id === (srcStyle.font || 'sans'));
      setFontIndex(fIdx >= 0 ? fIdx : 0);
      setIsBold(Boolean(srcStyle.bold));
      setIsItalic(Boolean(srcStyle.italic));
      setStoryMediaUrl(src.mediaUrl || '');
      setStoryMediaType(src.mediaType || (src.mediaUrl ? 'image' : ''));
      setStorySpriteGrid(src.spriteGrid || null);
      setStoryMediaAdjust(src.mediaTransform || { scale: 1, x: 0, y: 0, rotate: 0 });
      setStoryLayout(src.storyLayout ? { ...DEFAULT_STORY_LAYOUT, ...src.storyLayout } : DEFAULT_STORY_LAYOUT);
      setStoryAudio(src.audio?.url ? src.audio : null);
      setHasPoll(Boolean(src.hasPoll && src.poll));
      setPollQuestion(src.poll?.question || '');
      setPollOptions(
        Array.isArray(src.poll?.options) && src.poll.options.length >= 2
          ? src.poll.options.map((o) => (typeof o === 'string' ? o : (o?.text || '')))
          : ['', '']
      );
      setLifeMode('24h');
      if (isOfficial) setOfficialAuthorName(src.officialAuthorName || 'PulseChat');
      if (businessId) {
        setBizOfferBadge(src.offerBadge || '');
        setBizVisibility(src.visibility || 'only_customers');
      }
      restored = true;
    } else try {
      const raw = localStorage.getItem(storyDraftKey);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && (d.text || d.storyMediaUrl || d.bgImageUrl || d.storyAudio?.url || d.hasPoll)) {
          setText(d.text || '');
          setBgStyle(d.bgStyle || PRESET_BACKGROUNDS[0].style);
          setBgImageUrl(d.bgImageUrl || '');
          setBgImageUrlInput(d.bgImageUrl || '');
          setTextColor(d.textColor || '#ffffff');
          setTextGradient(d.textGradient || '');
          setFontIndex(Number(d.fontIndex) || 0);
          setIsBold(Boolean(d.isBold));
          setIsItalic(Boolean(d.isItalic));
          setStoryMediaUrl(d.storyMediaUrl || '');
          setStoryMediaType(d.storyMediaType || '');
          setStorySpriteGrid(d.storySpriteGrid || null);
          setStoryMediaAdjust(d.storyMediaAdjust || { scale: 1, x: 0, y: 0, rotate: 0 });
          const restoredLayout = d.storyLayout ? { ...DEFAULT_STORY_LAYOUT, ...d.storyLayout } : DEFAULT_STORY_LAYOUT;
          const hasOtherElements = Boolean(d.storyMediaUrl || d.hasPoll || (restoredLayout.textLayers || []).length > 0);
          if (!hasOtherElements && Array.isArray(restoredLayout.hiddenLayers)) {
            restoredLayout.hiddenLayers = restoredLayout.hiddenLayers.filter((k) => k !== 'text');
          }
          setStoryLayout(restoredLayout);
          setStoryAudio(d.storyAudio || null);
          setHasPoll(Boolean(d.hasPoll));
          setPollQuestion(d.pollQuestion || '');
          setPollOptions(Array.isArray(d.pollOptions) && d.pollOptions.length >= 2 ? d.pollOptions : ['', '']);
          setLifeMode(d.lifeMode || '24h');
          if (isOfficial) setOfficialAuthorName(d.officialAuthorName || 'PulseChat');
          if (businessId) {
            setBizOfferBadge(d.bizOfferBadge || '');
            setBizVisibility(d.bizVisibility || 'only_customers');
          }
          restored = true;
        }
      }
    } catch {}

    if (!restored) {
      setText('');
      setHasPoll(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setBgIndex(0);
      setBgStyle(PRESET_BACKGROUNDS[0].style);
      setToolbarPanelPos({ x: 0, y: 0 });
      setAdjustPanelPos({ x: 0, y: 0 });
      setBgImageUrl('');
      setBgImageUrlInput('');
      setTextColor('#ffffff');
      setTextGradient('');
      setFontIndex(0);
      setIsBold(false);
      setIsItalic(false);
      setStoryMediaUrl('');
      setStoryMediaType('');
      setStorySpriteGrid(null);
      setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
      setStoryLayout(DEFAULT_STORY_LAYOUT);
      setStoryAudio(null);
      setAudioUrlInput('');
      setAudioTitleInput('');
      setLifeMode('24h');
      if (isOfficial) setOfficialAuthorName('PulseChat');
      if (businessId) {
        setBizOfferBadge('');
        setBizVisibility('only_customers');
      }
      setCustomExpiresAt(formatLocalDateTimeInput(new Date(Date.now() + 48 * 60 * 60 * 1000)));
    }
  }, [isOpen, storyDraftKey, isOfficial, businessId, initialData, currentUser?.privacySettings]);

  // Autosave unfinished story as draft (debounced, isolated per mode & owner)
  useEffect(() => {
    if (!isOpen) return undefined;
    const hasContent = Boolean(
      !isHtmlEmpty(text) || storyMediaUrl || bgImageUrl || storyAudio?.url || hasPoll
    );
    const t = setTimeout(() => {
      try {
        if (!hasContent) {
          localStorage.removeItem(storyDraftKey);
          return;
        }
        localStorage.setItem(
          storyDraftKey,
          JSON.stringify({
            text,
            bgStyle,
            bgImageUrl,
            textColor,
            textGradient,
            fontIndex,
            isBold,
            isItalic,
            storyMediaUrl,
            storyMediaType,
            storySpriteGrid,
            storyMediaAdjust,
            storyLayout,
            storyAudio,
            hasPoll,
            pollQuestion,
            pollOptions,
            lifeMode,
            ...(isOfficial ? { officialAuthorName } : {}),
            ...(businessId ? { bizOfferBadge, bizVisibility } : {}),
            updatedAt: Date.now()
          })
        );
      } catch {}
    }, 450);
    return () => clearTimeout(t);
  }, [
    isOpen, storyDraftKey, isOfficial, businessId, officialAuthorName, bizOfferBadge, bizVisibility,
    text, bgStyle, bgImageUrl, textColor, textGradient,
    fontIndex, isBold, isItalic, storyMediaUrl, storyMediaType, storySpriteGrid,
    storyMediaAdjust, storyLayout, storyAudio, hasPoll, pollQuestion, pollOptions, lifeMode
  ]);

  const clearStoryDraft = () => {
    try { localStorage.removeItem(storyDraftKey); } catch {}
    setText('');
    setHasPoll(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setBgStyle(PRESET_BACKGROUNDS[0].style);
    setToolbarPanelPos({ x: 0, y: 0 });
    setAdjustPanelPos({ x: 0, y: 0 });
    setBgImageUrl('');
    setBgImageUrlInput('');
    setStoryMediaUrl('');
    setStoryMediaType('');
    setStorySpriteGrid(null);
    setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
    setStoryLayout(DEFAULT_STORY_LAYOUT);
    setStoryAudio(null);
    setAudioUrlInput('');
    setAudioTitleInput('');
    setError('');
  };

  const displayedContacts = useMemo(() => {
    const list = [...knownContacts];

    searchedUsers.forEach((searchedUser) => {
      const searchedId = (searchedUser._id || searchedUser).toString();

      if (!list.some((contact) => (contact._id || contact).toString() === searchedId)) {
        list.push(searchedUser);
      }
    });

    if (!contactSearchQuery.trim()) return list;

    const query = contactSearchQuery.trim().toLowerCase();

    return list.filter(
      (contact) =>
        contact.nickname?.toLowerCase().includes(query) ||
        contact.username?.toLowerCase().includes(query)
    );
  }, [knownContacts, searchedUsers, contactSearchQuery]);

  const privacyLabel = useMemo(() => {
    if (audience === 'everyone') return 'Pulse Story · Everyone';

    if (audience === 'contacts') {
      return excludedUsers.length > 0
        ? `Pulse Story · Contacts (${excludedUsers.length} excluded)`
        : 'Pulse Story · My Contacts';
    }

    if (audience === 'custom' || audience === 'only_share_with') {
      return `Pulse Story · Only (${allowedUsers.length} selected)`;
    }

    return 'Pulse Story (24h)';
  }, [audience, allowedUsers.length, excludedUsers.length]);

  if (!isOpen) return null;

  const currentBg = PRESET_BACKGROUNDS[bgIndex];
  const currentFont = FONTS[fontIndex];

  const cycleBackground = () => {
    setBgIndex((prev) => {
      const next = (prev + 1) % PRESET_BACKGROUNDS.length;
      setBgStyle(PRESET_BACKGROUNDS[next].style);
      return next;
    });
  };

  const cycleFont = () => {
    if (activeTextLayer) {
      const curIdx = FONTS.findIndex((f) => f.id === (activeTextLayer.font || 'sans'));
      const nextFont = FONTS[(curIdx + 1) % FONTS.length].id;
      updateActiveTextStyle({ font: nextFont });
      return;
    }
    setFontIndex((prev) => (prev + 1) % FONTS.length);
  };

  const handleAddPollOption = () => {
    if (pollOptions.length < 4) {
      setPollOptions((prev) => [...prev, '']);
    }
  };

  const handleRemovePollOption = (index) => {
    if (pollOptions.length > 2) {
      setPollOptions((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handlePollOptionChange = (index, value) => {
    setPollOptions((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  const toggleContactSelection = (userObj) => {
    const userId = (userObj._id || userObj).toString();

    if (contactPickerMode === 'allowed') {
      setAllowedUsers((prev) => {
        const exists = prev.some((user) => (user._id || user).toString() === userId);

        return exists
          ? prev.filter((user) => (user._id || user).toString() !== userId)
          : [...prev, userObj];
      });
    } else if (contactPickerMode === 'excluded') {
      setExcludedUsers((prev) => {
        const exists = prev.some((user) => (user._id || user).toString() === userId);

        return exists
          ? prev.filter((user) => (user._id || user).toString() !== userId)
          : [...prev, userObj];
      });
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();

    if (publishInFlightRef.current || loading) return;

    const cleanText = text.trim();
    const cleanQuestion = pollQuestion.trim();
    const cleanOptions = pollOptions
      .map((option) => option.trim())
      .filter(Boolean);

    const hasExtraText = extraTextLayers.some((l) => l.text && l.text.trim());
    if (!hasPoll && isHtmlEmpty(cleanText) && !hasExtraText && !storyMediaUrl && !bgImageUrl && !storyAudio?.url) {
      setError('Add a story message, photo, video, background image, audio, or poll.');
      return;
    }

    if (hasPoll && !cleanQuestion) {
      setError('Please enter your poll question.');
      return;
    }

    if (hasPoll && (cleanOptions.length < 2 || cleanOptions.length > 4)) {
      setError('A poll must contain between 2 and 4 non-empty options.');
      return;
    }

    if (
      hasPoll &&
      new Set(cleanOptions.map((option) => option.toLowerCase())).size !== cleanOptions.length
    ) {
      setError('Poll options must be unique.');
      return;
    }

    if ((audience === 'custom' || audience === 'only_share_with') && allowedUsers.length === 0) {
      setError('Select at least one contact for Only Share With.');
      return;
    }

    if (lifeMode === 'custom') {
      const parsedExpiry = customExpiresAt ? new Date(customExpiresAt) : null;
      if (!parsedExpiry || Number.isNaN(parsedExpiry.getTime()) || parsedExpiry.getTime() <= Date.now()) {
        setError('Please select a valid future date and time for Story Life.');
        return;
      }
    }

    publishInFlightRef.current = true;
    setLoading(true);
    setError('');

    try {
      const targetAudience = audience === 'only_share_with' ? 'custom' : audience;
      const targetAllowedUsers = (audience === 'custom' || audience === 'only_share_with')
        ? allowedUsers.map((user) => (user._id || user).toString())
        : [];
      const targetExcludedUsers = (audience === 'contacts' || audience === 'custom')
        ? excludedUsers.map((user) => (user._id || user).toString())
        : [];

      const payload = {
        type: storyMediaUrl ? 'media' : 'text',
        text: cleanText,
        mediaUrl: storyMediaUrl || '',
        mediaType: storyMediaType || '',
        backgroundImageUrl: bgImageUrl || '',
        spriteGrid: storySpriteGrid || null,
        mediaTransform: storyMediaUrl && storyMediaType !== 'image-grid' ? storyMediaAdjust : null,
        storyLayout,
        audio: storyAudio || null,
        style: {
          background: bgStyle,
          font: currentFont.id,
          textColor,
          textGradient,
          bold: isBold,
          italic: isItalic
        },
        privacy: {
          audience: targetAudience,
          allowedUsers: targetAllowedUsers,
          excludedUsers: targetExcludedUsers
        },
        hasPoll,
        lifeMode,
        ...(lifeMode === 'custom' && customExpiresAt
          ? { customExpiresAt: new Date(customExpiresAt).toISOString() }
          : {}),
        ...(hasPoll
          ? {
            poll: {
              question: cleanQuestion,
              options: cleanOptions
            }
          }
          : {})
      };

      const endpoint = isOfficial
        ? '/api/admin/stories'
        : businessId
        ? `/api/business/${businessId}/stories`
        : '/api/status';

      const durationHours =
        lifeMode === 'forever'
          ? 168
          : lifeMode === 'custom' && customExpiresAt
            ? Math.max(1, Math.min(168, Math.round((new Date(customExpiresAt).getTime() - Date.now()) / 3600000)))
            : 24;

      const requestBody = isOfficial
        ? {
            officialAuthorName: (officialAuthorName || 'PulseChat').trim() || 'PulseChat',
            type: storyMediaUrl ? 'media' : 'text',
            text: cleanText,
            mediaUrl: storyMediaUrl || '',
            mediaType: storyMediaType || '',
            backgroundImageUrl: bgImageUrl || '',
            spriteGrid: storySpriteGrid || null,
            mediaTransform: storyMediaUrl && storyMediaType !== 'image-grid' ? storyMediaAdjust : null,
            storyLayout,
            audio: storyAudio || null,
            style: payload.style,
            hasPoll,
            ...(hasPoll ? { poll: { question: cleanQuestion, options: cleanOptions } } : {}),
            lifeMode,
            durationHours: lifeMode === 'forever' ? 'never' : lifeMode === 'custom' ? 'custom' : 24,
            ...(lifeMode === 'custom' && customExpiresAt
              ? { customExpiresAt: new Date(customExpiresAt).toISOString() }
              : {})
          }
        : businessId
        ? {
            mediaType: storyMediaUrl ? (storyMediaType || 'image') : 'text',
            mediaUrl: storyMediaUrl || '',
            backgroundImageUrl: bgImageUrl || '',
            spriteGrid: storySpriteGrid || null,
            mediaTransform: storyMediaUrl && storyMediaType !== 'image-grid' ? storyMediaAdjust : null,
            storyLayout,
            audio: storyAudio || null,
            hasPoll,
            ...(hasPoll ? { poll: { question: cleanQuestion, options: cleanOptions } } : {}),
            text: getPlainTextFromHtml(cleanText) || cleanText,
            richText: cleanText,
            backgroundColor: bgStyle,
            style: payload.style,
            offerBadge: bizOfferBadge.trim(),
            visibility: bizVisibility,
            hours: durationHours
          }
        : payload;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify(requestBody)
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        setError(data.message || `Failed to publish Pulse Story (${res.status}).`);
        return;
      }

      if (!businessId && !isOfficial) {
        // Persist chosen privacy settings to user profile defaults (like WhatsApp)
        fetch('/api/auth/privacy', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          credentials: 'include',
          body: JSON.stringify({
            statusAudience: targetAudience,
            statusAllowedUsers: targetAllowedUsers,
            statusExcludedUsers: targetExcludedUsers
          })
        }).catch(() => {});
      }

      if (onStatusCreated) {
        await onStatusCreated(data.status || data.story);
      }

      clearStoryDraft();
      setText('');
      setHasPoll(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setAllowedUsers([]);
      setExcludedUsers([]);
      setPrivacySheetOpen(false);
      setContactPickerMode(null);
      setContactSearchQuery('');
      setSearchedUsers([]);

      onClose();
    } catch (err) {
      console.error('Publish Pulse Story error:', err);
      setError('Network error publishing Pulse Story. Please try again.');
    } finally {
      publishInFlightRef.current = false;
      setLoading(false);
    }
  };

  const canPublish = Boolean(
    !isHtmlEmpty(text) || extraTextLayers.some((l) => l.text && l.text.trim()) || storyMediaUrl || bgImageUrl || storyAudio?.url || hasPoll
  );

  const parsedBgImg = parseCssImageUrl(bgImageUrl);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4 bg-slate-950/90 backdrop-blur-xl animate-in fade-in duration-200">
      <div
        className="w-full sm:max-w-[430px] h-[100dvh] sm:h-[710px] sm:rounded-[32px] overflow-hidden shadow-[0_28px_80px_-16px_rgba(0,0,0,0.9)] ring-1 ring-white/15 relative flex flex-col justify-between transition-all duration-300"
        style={!bgImageUrl ? { background: bgStyle } : { backgroundColor: '#09090b' }}
      >
        {/* Background Image Layer with non-destructive CSS adjust support */}
        {parsedBgImg.cleanUrl && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
            <img
              src={parsedBgImg.cleanUrl}
              alt=""
              className="w-full h-full object-cover"
              style={parsedBgImg.style}
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(180deg, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.18) 45%, rgba(0,0,0,0.62) 100%)'
              }}
            />
          </div>
        )}
        {/* Top Studio Bar — cohesive frosted glass hierarchy */}
        <div className="space-y-2 text-white relative z-[70] min-w-0 px-3 pt-3 sm:px-4 sm:pt-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          {/* Header row: Close / Discard on left, + Text & Hide/Show on right */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 inline-flex items-center justify-center bg-slate-950/45 hover:bg-slate-950/65 backdrop-blur-xl border border-white/15 rounded-full text-white/90 hover:text-white transition active:scale-95 cursor-pointer shadow-sm"
                title="Close (draft saved automatically)"
                aria-label="Close story editor"
              >
                <X className="w-4 h-4" />
              </button>
              {canPublish && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Discard this story draft?')) clearStoryDraft();
                  }}
                  className="w-9 h-9 inline-flex items-center justify-center bg-slate-950/45 hover:bg-rose-500/30 backdrop-blur-xl border border-white/15 hover:border-rose-400/40 text-white/75 hover:text-rose-200 rounded-full transition active:scale-95 cursor-pointer shadow-sm"
                  title="Discard draft"
                  aria-label="Discard story draft"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {showFormattingToolbars && (
                <button
                  type="button"
                  onClick={handleAddTextLayer}
                  className="h-9 px-2.5 rounded-full bg-white/95 hover:bg-white text-slate-950 transition active:scale-95 cursor-pointer inline-flex items-center justify-center gap-0.5 shadow-sm shrink-0"
                  title="Add a new movable text box with its own style"
                  aria-label="Add text box"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <Type className="w-4 h-4 stroke-[2.25]" />
                </button>
              )}

              {/* Circular Toggle Button for toolbars */}
              <button
                type="button"
                onClick={() => {
                  setShowFormattingToolbars((prev) => {
                    if (prev) setActiveToolbar('none');
                    return !prev;
                  });
                }}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer backdrop-blur-xl border shadow-sm shrink-0 ${
                  showFormattingToolbars
                    ? 'bg-slate-950/45 hover:bg-slate-950/65 border-white/15 text-white/90 hover:text-white'
                    : 'bg-accent bg-accent-hover border-accent text-white shadow-md'
                }`}
                title={showFormattingToolbars ? 'Hide formatting tools' : 'Show formatting tools'}
              >
                {showFormattingToolbars ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Single-row glass dock: Content | Style */}
          {showFormattingToolbars && (
            <div className="flex items-center justify-center min-w-0 animate-in fade-in zoom-in-95">
              <div className="max-w-full flex items-center gap-0.5 bg-slate-950/50 backdrop-blur-2xl p-1 rounded-full border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.28)] overflow-x-auto no-scrollbar">
                {/* Upload & Content */}
                {canStoryMedia && (
                  <button
                    type="button"
                    onClick={() => setActiveToolbar((prev) => (prev === 'media' ? 'none' : 'media'))}
                    className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer relative ${
                      activeToolbar === 'media' ? 'bg-accent text-white shadow-sm' : 'text-white/85 hover:text-white hover:bg-white/15'
                    }`}
                    title="Attach Image(s) or Video (multi-image packs into 1 upload)"
                  >
                    <ImageIcon className="w-4 h-4" />
                    {storyMediaUrl && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white ring-1 ring-slate-950/60" />}
                  </button>
                )}

                {canStoryAudio && (
                  <button
                    type="button"
                    onClick={() => setActiveToolbar((prev) => (prev === 'audio' ? 'none' : 'audio'))}
                    className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer relative ${
                      activeToolbar === 'audio' ? 'bg-accent text-white shadow-sm' : 'text-white/85 hover:text-white hover:bg-white/15'
                    }`}
                    title="Add Audio, Direct Sound URL, or YouTube Song"
                  >
                    <Music className="w-4 h-4" />
                    {storyAudio?.url && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white ring-1 ring-slate-950/60" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setHasPoll((prev) => {
                      const next = !prev;
                      if (next) {
                        setStoryLayout((l) => ({
                          ...l,
                          itemLayerMap: { ...(l.itemLayerMap || {}), poll: getActiveLayerId() }
                        }));
                      }
                      return next;
                    })
                  }
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    hasPoll ? 'bg-white/25 text-white' : 'text-white/85 hover:text-white hover:bg-white/15'
                  }`}
                  title={hasPoll ? 'Remove Poll' : 'Add Poll to Active Layer'}
                >
                  <Vote className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setStoryLayout((prev) => {
                      const currentlyHidden = (prev.hiddenLayers || []).includes('text');
                      if (currentlyHidden) {
                        return {
                          ...prev,
                          hiddenLayers: (prev.hiddenLayers || []).filter((k) => k !== 'text'),
                          customLayers: (prev.customLayers || []).map((l) =>
                            l.id === getItemLayerId('text') ? { ...l, hidden: false } : l
                          )
                        };
                      }
                      return {
                        ...prev,
                        hiddenLayers: [...(prev.hiddenLayers || []), 'text']
                      };
                    })
                  }
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer relative ${
                    !isLayerHidden('text') ? 'bg-accent text-white shadow-sm' : 'text-white/75 hover:text-white hover:bg-white/15'
                  }`}
                  title={isLayerHidden('text') ? 'Show Type Area (Caption)' : 'Hide Type Area (Caption)'}
                  aria-label={isLayerHidden('text') ? 'Show Type Area' : 'Hide Type Area'}
                >
                  <AlignCenter className="w-4 h-4" />
                  {!isLayerHidden('text') && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white ring-1 ring-slate-950/60" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveToolbar((prev) => (prev === 'layers' ? 'none' : 'layers'))}
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    activeToolbar === 'layers' ? 'bg-accent text-white shadow-sm' : 'text-white/85 hover:text-white hover:bg-white/15'
                  }`}
                  title="Layers, Visibility &amp; Arrange"
                >
                  <Layers className="w-4 h-4" />
                </button>

                <span className="w-px h-4 bg-white/15 mx-1 shrink-0" aria-hidden="true" />

                {/* Normal Style Controls */}
                <button
                  type="button"
                  onClick={() => setActiveToolbar((prev) => (prev === 'bg' ? 'none' : 'bg'))}
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    activeToolbar === 'bg' ? 'bg-accent text-white shadow-sm' : 'text-white/85 hover:text-white hover:bg-white/15'
                  }`}
                  title="Story Background (Presets, Custom Gradient, Solid, Image)"
                >
                  <Palette className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveToolbar((prev) => (prev === 'text' ? 'none' : 'text'))}
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    activeToolbar === 'text' ? 'bg-accent text-white shadow-sm' : 'text-white/85 hover:text-white hover:bg-white/15'
                  }`}
                  title="Text Color &amp; Gradient Options"
                >
                  <Sparkles className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={cycleFont}
                  className="w-8 h-8 shrink-0 inline-flex items-center justify-center text-white/85 hover:text-white hover:bg-white/15 rounded-full transition active:scale-95 cursor-pointer"
                  title={activeTextLayer ? 'Change selected text box font' : 'Change Font Family'}
                >
                  <Type className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => updateActiveTextStyle({ bold: !activeTextBold })}
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    activeTextBold ? 'bg-white/25 text-white' : 'text-white/85 hover:text-white hover:bg-white/15'
                  }`}
                  title={activeTextLayer ? 'Toggle Bold (selected text)' : 'Toggle Bold'}
                >
                  <Bold className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => updateActiveTextStyle({ italic: !activeTextItalic })}
                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    activeTextItalic ? 'bg-white/25 text-white' : 'text-white/85 hover:text-white hover:bg-white/15'
                  }`}
                  title={activeTextLayer ? 'Toggle Italic (selected text)' : 'Toggle Italic'}
                >
                  <Italic className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Slide-down Toolbar: Background Gradients & Colors (movable, docked low so preview stays visible) */}
        {activeToolbar === 'bg' && (
          <div
            className="absolute bottom-20 inset-x-3 sm:inset-x-4 z-[80] p-3.5 rounded-3xl bg-slate-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.55)] space-y-2.5 text-white"
            style={{ transform: `translate3d(${toolbarPanelPos.x}px, ${toolbarPanelPos.y}px, 0)` }}
          >
            <ToolbarDragHandle />
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-1 bg-white/10 p-1 rounded-xl overflow-x-auto no-scrollbar">
                {[
                  { id: 'presets', label: 'Presets' },
                  { id: 'gradient', label: 'Gradient' },
                  { id: 'solid', label: 'Solid' },
                  ...(canBgImage ? [{ id: 'image', label: 'Image' }] : [])
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCustomBgTab(tab.id)}
                    className={`flex-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      customBgTab === tab.id
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-white/70 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveToolbar('none')}
                className="w-8 h-8 shrink-0 inline-flex items-center justify-center text-white/65 hover:text-white rounded-xl bg-white/10 hover:bg-white/20 transition cursor-pointer"
                aria-label="Close background panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Presets Grid (clean inner padding so active ring never clips) */}
            {customBgTab === 'presets' && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 p-1 max-h-44 overflow-y-auto no-scrollbar">
                {PRESET_BACKGROUNDS.map((bg) => {
                  const isActive = bgStyle === bg.style;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBgStyle(bg.style)}
                      className={`relative h-10 rounded-xl flex items-center justify-center text-[10px] font-bold text-white shadow-sm transition hover:scale-[1.03] active:scale-95 cursor-pointer ${
                        isActive
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950'
                          : 'ring-1 ring-white/15 opacity-90 hover:opacity-100'
                      }`}
                      style={{ background: bg.style }}
                    >
                      <span className="truncate px-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">{bg.label}</span>
                      {isActive && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-white text-slate-950 flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom Gradient Builder */}
            {customBgTab === 'gradient' && (
              <div className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-white/80 mb-1">Color 1 (Start)</label>
                    <div className="flex items-center space-x-1.5 p-1 bg-white/10 rounded-xl border border-white/20">
                      <input
                        type="color"
                        value={customBg1}
                        onChange={(e) => {
                          setCustomBg1(e.target.value);
                          setBgStyle(`linear-gradient(${customBgAngle}deg, ${e.target.value} 0%, ${customBg2} 100%)`);
                        }}
                        className="w-6 h-6 rounded-lg border-0 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-white uppercase">{customBg1}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-white/80 mb-1">Color 2 (End)</label>
                    <div className="flex items-center space-x-1.5 p-1 bg-white/10 rounded-xl border border-white/20">
                      <input
                        type="color"
                        value={customBg2}
                        onChange={(e) => {
                          setCustomBg2(e.target.value);
                          setBgStyle(`linear-gradient(${customBgAngle}deg, ${customBg1} 0%, ${e.target.value} 100%)`);
                        }}
                        className="w-6 h-6 rounded-lg border-0 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-white uppercase">{customBg2}</span>
                    </div>
                  </div>
                </div>

                {/* Angle Presets */}
                <div>
                  <label className="block text-[10px] font-bold text-white/80 mb-1">Direction Angle</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[45, 90, 135, 180].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => {
                          setCustomBgAngle(deg);
                          setBgStyle(`linear-gradient(${deg}deg, ${customBg1} 0%, ${customBg2} 100%)`);
                        }}
                        className={`py-1 rounded-lg text-[10px] font-bold transition border ${
                          customBgAngle === deg ? 'bg-white text-slate-900 border-white' : 'bg-white/10 text-white border-white/10 hover:bg-white/20'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Custom Solid Background */}
            {customBgTab === 'solid' && (
              <div className="space-y-2 text-xs">
                <label className="block text-[10px] font-bold text-white/80">Choose Solid Background Color</label>
                <div className="flex items-center space-x-2 p-1.5 bg-white/10 rounded-xl border border-white/20">
                  <input
                    type="color"
                    value={customBgSolid}
                    onChange={(e) => {
                      setCustomBgSolid(e.target.value);
                      setBgStyle(e.target.value);
                    }}
                    className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={customBgSolid}
                    onChange={(e) => {
                      setCustomBgSolid(e.target.value);
                      setBgStyle(e.target.value);
                    }}
                    className="flex-1 bg-transparent text-white font-mono text-xs uppercase outline-none"
                  />
                </div>
              </div>
            )}
            {/* Custom Background Image */}
            {customBgTab === 'image' && canBgImage && (
              <div className="space-y-2.5 text-xs">
                <div className="space-y-1">
                  <label htmlFor="story-bg-image-url" className="block text-[10px] font-semibold text-white/75">
                    Direct Image URL
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="story-bg-image-url"
                      type="url"
                      value={bgImageUrlInput}
                      onChange={(e) => setBgImageUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = bgImageUrlInput.trim();
                          if (trimmed && /^https?:\/\//i.test(trimmed)) {
                            setError('');
                            setBgImageUrl(trimmed);
                          } else {
                            setError('Enter a valid image URL starting with http:// or https://');
                          }
                        }
                      }}
                      placeholder="https://example.com/background.jpg"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 text-xs focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = bgImageUrlInput.trim();
                        if (trimmed && /^https?:\/\//i.test(trimmed)) {
                          setError('');
                          setBgImageUrl(trimmed);
                        } else {
                          setError('Enter a valid image URL starting with http:// or https://');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-accent bg-accent-hover text-white font-bold text-xs cursor-pointer shrink-0 transition"
                    >
                      Use
                    </button>
                  </div>
                </div>
                <input
                  ref={bgImageInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleBgImageUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingBgImg}
                    onClick={() => setMediaLibraryState({ open: true, target: 'bg', filter: 'image' })}
                    className="flex-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {uploadingBgImg ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4 text-accent" />}
                    <span>{uploadingBgImg ? 'Uploading...' : bgImageUrl ? 'Change Background Image' : 'Or Upload Background Image'}</span>
                  </button>
                  {bgImageUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => openCropModal({ src: bgImageUrl, target: 'bg', title: 'Crop & Adjust Story Background' })}
                        className="px-3 py-2 rounded-xl bg-accent-light hover:bg-white/20 border border-accent-subtle text-white font-semibold cursor-pointer inline-flex items-center gap-1 transition"
                        title="Adjust zoom, position & rotation with CSS (no re-upload)"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Adjust</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBgImageUrl('');
                          setBgImageUrlInput('');
                        }}
                        className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
                <p className="text-[10px] text-white/60">Paste a direct image link or upload a file. Image fills the story background behind your text with a soft readable tint.</p>
              </div>
            )}
          </div>
        )}

        {/* Floating Panel: Story Media (Multi-image Grid or Video) */}
        {activeToolbar === 'media' && canStoryMedia && (
          <div
            className="absolute bottom-20 inset-x-3 sm:inset-x-4 z-[80] p-3.5 rounded-3xl bg-slate-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.55)] space-y-2.5 text-white text-xs"
            style={{ transform: `translate3d(${toolbarPanelPos.x}px, ${toolbarPanelPos.y}px, 0)` }}
          >
            <ToolbarDragHandle />
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="font-bold flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5 text-accent" /> Story Photo(s) &amp; Video</span>
              <button type="button" onClick={() => setActiveToolbar('none')} className="p-1 text-white/60 hover:text-white rounded-lg cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
            <input ref={storyMediaInputRef} type="file" multiple accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp" onChange={handleStoryImagesUpload} className="hidden" />
            <input ref={storyVideoInputRef} type="file" accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime" onChange={handleStoryVideoUpload} className="hidden" />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={uploadingMedia}
                onClick={() => setMediaLibraryState({ open: true, target: 'media', filter: 'image' })}
                className="px-3 py-2 rounded-xl bg-accent bg-accent-hover disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {uploadingMedia ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                <span>Photo(s)</span>
              </button>
              <button
                type="button"
                disabled={uploadingMedia}
                onClick={() => setMediaLibraryState({ open: true, target: 'video', filter: 'video' })}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {uploadingMedia ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5 text-accent" />}
                <span>Video</span>
              </button>
            </div>
            {isLayerHidden('text') && (
              <button
                type="button"
                onClick={() =>
                  setStoryLayout((prev) => ({
                    ...prev,
                    hiddenLayers: (prev.hiddenLayers || []).filter((k) => k !== 'text'),
                    customLayers: (prev.customLayers || []).map((l) =>
                      l.id === getItemLayerId('text') ? { ...l, hidden: false } : l
                    )
                  }))
                }
                className="w-full px-3 py-1.5 rounded-xl font-bold flex items-center justify-center gap-1.5 bg-accent bg-accent-hover text-white cursor-pointer transition shadow-sm"
              >
                <Type className="w-3.5 h-3.5" />
                <span>Show Main Type Area</span>
              </button>
            )}

            {storyMediaUrl && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-accent-light border border-accent-subtle">
                <span className="truncate text-[11px] text-white/90">
                  {storyMediaType === 'image-grid'
                    ? `${storySpriteGrid?.count || 2} photos packed into 1 upload`
                    : storyMediaType === 'video'
                      ? 'Video attached'
                      : 'Image attached'}
                </span>
                <button
                  type="button"
                  onClick={() => { setStoryMediaUrl(''); setStoryMediaType(''); setStorySpriteGrid(null); }}
                  className="text-rose-300 hover:text-rose-200 font-semibold text-[11px] cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
            <p className="text-[10px] text-white/60">Selecting 2+ photos automatically packs them into 1 single upload.</p>
          </div>
        )}

        {/* Floating Panel: Audio / Direct Sound URL / YouTube Song */}
        {activeToolbar === 'audio' && canStoryAudio && (
          <div
            className="absolute bottom-20 inset-x-3 sm:inset-x-4 z-[80] p-3.5 rounded-3xl bg-slate-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.55)] space-y-2.5 text-white text-xs"
            style={{ transform: `translate3d(${toolbarPanelPos.x}px, ${toolbarPanelPos.y}px, 0)` }}
          >
            <ToolbarDragHandle />
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="font-bold flex items-center gap-1.5"><Volume2 className="w-3.5 h-3.5 text-accent" /> Story Audio &amp; Music</span>
              <button type="button" onClick={() => setActiveToolbar('none')} className="p-1 text-white/60 hover:text-white rounded-lg cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
            <input ref={storyAudioInputRef} type="file" accept=".mp3,.wav,.ogg,.m4a,.aac,audio/*" onChange={handleStoryAudioUpload} className="hidden" />
            <div className="space-y-1.5">
              <label htmlFor="story-audio-title" className="block text-[10px] font-semibold text-white/75">Song / Track Title (optional)</label>
              <input
                id="story-audio-title"
                type="text"
                value={audioTitleInput}
                onChange={(e) => setAudioTitleInput(e.target.value)}
                placeholder="e.g. Chill Vibes"
                className="w-full px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 text-xs focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="story-audio-url" className="block text-[10px] font-semibold text-white/75">YouTube Song or Direct Audio URL</label>
              <div className="flex gap-1.5">
                <input
                  id="story-audio-url"
                  type="url"
                  value={audioUrlInput}
                  onChange={(e) => setAudioUrlInput(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... or .mp3 URL"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyAudioLink}
                  className="px-3 py-1.5 rounded-xl bg-accent bg-accent-hover text-white font-bold text-xs cursor-pointer shrink-0 transition"
                >
                  Use
                </button>
              </div>
            </div>
            <button
              type="button"
              disabled={uploadingAudio}
              onClick={() => storyAudioInputRef.current?.click()}
              className="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {uploadingAudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Music className="w-3.5 h-3.5 text-accent" />}
              <span>{uploadingAudio ? 'Uploading Audio...' : 'Or Upload Audio File (.mp3, .wav, .ogg)'}</span>
            </button>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-white/75">
                  Built-In Story Songs ({Math.min(visibleSongCount, STORY_MUSIC_LIBRARY.length)}/{STORY_MUSIC_LIBRARY.length})
                </span>
                {previewingTrackId && (
                  <button
                    type="button"
                    onClick={() => {
                      stopBuiltInTrack();
                      setPreviewingTrackId('');
                    }}
                    className="text-[10px] text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                  >
                    Stop Preview
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                {STORY_MUSIC_LIBRARY.slice(0, visibleSongCount).map((track) => {
                  const isSelected = storyAudio?.url === track.url;
                  const isPreviewing = previewingTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border transition ${
                        isSelected
                          ? 'bg-accent-light border-accent text-white'
                          : isPreviewing
                          ? 'bg-white/15 border-accent-subtle text-white'
                          : 'bg-white/10 border-white/10 text-white/85 hover:bg-white/15'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSongPreview(track)}
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer ${
                          isPreviewing
                            ? 'bg-accent text-white'
                            : 'bg-white/15 hover:bg-white/25 text-white'
                        }`}
                        title={isPreviewing ? 'Stop preview' : 'Preview song before selecting'}
                      >
                        {isPreviewing ? <Square className="w-2.5 h-2.5 fill-current" /> : <Play className="w-3 h-3 fill-current ml-0.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setStoryAudio({
                            url: track.url,
                            title: track.title,
                            sourceType: 'builtin',
                            youtubeId: '',
                            autoPlay: true
                          });
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                        title="Select this song"
                      >
                        <div className="font-bold text-[10px] truncate">♪ {track.title}</div>
                        <div className="text-[9px] text-white/55">{track.mood}</div>
                      </button>
                      {isSelected && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-2 pt-0.5">
                {visibleSongCount < STORY_MUSIC_LIBRARY.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleSongCount((c) => Math.min(c + 6, STORY_MUSIC_LIBRARY.length))}
                    className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white/90 transition cursor-pointer"
                  >
                    Load More ({STORY_MUSIC_LIBRARY.length - visibleSongCount} more)
                  </button>
                )}
                {visibleSongCount > 6 && (
                  <button
                    type="button"
                    onClick={() => setVisibleSongCount(6)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[10px] font-semibold text-white/60 hover:text-white transition cursor-pointer"
                  >
                    Show Less
                  </button>
                )}
              </div>
            </div>
            {storyAudio?.url && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-accent-light border border-accent-subtle">
                <span className="truncate text-[11px] text-white/90">
                  ♪ {storyAudio.title || 'Audio'} ({storyAudio.sourceType})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stopBuiltInTrack();
                    setPreviewingTrackId('');
                    setStoryAudio(null);
                  }}
                  className="text-rose-300 hover:text-rose-200 font-semibold text-[11px] cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        )}

        {/* Floating Panel: Text Color & Gradients */}
        {activeToolbar === 'text' && (
          <div
            className="absolute bottom-20 inset-x-3 sm:inset-x-4 z-[80] p-3.5 rounded-3xl bg-slate-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.55)] space-y-2.5 text-white"
            style={{ transform: `translate3d(${toolbarPanelPos.x}px, ${toolbarPanelPos.y}px, 0)` }}
          >
            <ToolbarDragHandle />
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-1 bg-white/10 p-1 rounded-xl overflow-x-auto no-scrollbar">
                {[
                  { id: 'presets', label: 'Colors' },
                  { id: 'gradients', label: 'Gradients' },
                  { id: 'custom_color', label: 'Custom' },
                  { id: 'custom_gradient', label: 'Mix' },
                  { id: 'box', label: 'Box' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCustomTextTab(tab.id)}
                    className={`flex-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      customTextTab === tab.id
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-white/70 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveToolbar('none')}
                className="w-8 h-8 shrink-0 inline-flex items-center justify-center text-white/65 hover:text-white rounded-xl bg-white/10 hover:bg-white/20 transition cursor-pointer"
                aria-label="Close text color panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeTextLayer && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-accent-light border border-accent-subtle text-[10px]">
                <span className="font-bold text-white truncate">Editing Extra Text Box</span>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="flex items-center gap-1.5 text-white/85">
                    <span>{activeTextLayer.fontSize || 22}px</span>
                    <input
                      type="range"
                      min="12"
                      max="48"
                      step="1"
                      value={activeTextLayer.fontSize || 22}
                      onChange={(e) => updateActiveTextStyle({ fontSize: Number(e.target.value) })}
                      className="w-20"
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSelectedTextId(null)}
                    className="px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                  >
                    Main Text
                  </button>
                </div>
              </div>
            )}

            {/* Box Style, Fill Color & Border Controls */}
            {customTextTab === 'box' && (
              activeTextLayer ? (
                <div className="space-y-2.5 text-[11px]">
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-white/70">Box Background</span>
                    <div className="flex items-center flex-wrap gap-1.5">
                      {[
                        { id: 'none', label: 'None' },
                        { id: 'dark', label: 'Dark' },
                        { id: 'light', label: 'Light' },
                        { id: 'accent', label: 'Accent' }
                      ].map((opt) => {
                        const active = (activeTextLayer.boxStyle || 'dark') === opt.id && !activeTextLayer.boxBgColor;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateActiveTextStyle({ boxStyle: opt.id, boxBgColor: '' })}
                            className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer transition ${
                              active ? 'bg-accent text-white border-accent' : 'bg-white/10 text-white/80 border-white/15 hover:bg-white/20'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 border border-white/15 cursor-pointer" title="Custom box fill color">
                        <input
                          type="color"
                          value={activeTextLayer.boxBgColor || '#1e1b4b'}
                          onChange={(e) => updateActiveTextStyle({ boxStyle: 'custom', boxBgColor: e.target.value })}
                          className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
                        />
                        <span className="text-[10px] text-white/80">Fill</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-white/70">Border Style</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { id: 'none', label: 'None' },
                        { id: 'solid', label: 'Solid' },
                        { id: 'dashed', label: 'Dashed' },
                        { id: 'dotted', label: 'Dotted' }
                      ].map((bs) => {
                        const active = (activeTextLayer.boxBorderStyle || 'none') === bs.id;
                        return (
                          <button
                            key={bs.id}
                            type="button"
                            onClick={() => updateActiveTextStyle({ boxBorderStyle: bs.id })}
                            className={`py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition ${
                              active ? 'bg-white text-slate-950 border-white' : 'bg-white/10 text-white/80 border-white/15 hover:bg-white/20'
                            }`}
                          >
                            {bs.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(activeTextLayer.boxBorderStyle || 'none') !== 'none' && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] font-semibold text-white/70 shrink-0">Border Color</span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {['#ffffff', '#000000', '#facc15', '#38bdf8', '#22c55e', '#f43f5e', '#a855f7'].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateActiveTextStyle({ boxBorderColor: hex })}
                            className={`w-5 h-5 rounded-full cursor-pointer transition hover:scale-110 ${
                              (activeTextLayer.boxBorderColor || '#ffffff') === hex
                                ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-950'
                                : 'ring-1 ring-white/30'
                            }`}
                            style={{ backgroundColor: hex }}
                            title={`Border ${hex}`}
                          />
                        ))}
                        <input
                          type="color"
                          value={activeTextLayer.boxBorderColor || '#ffffff'}
                          onChange={(e) => updateActiveTextStyle({ boxBorderColor: e.target.value })}
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                          title="Custom border color"
                        />
                      </div>
                    </div>
                  )}

                  {/* Highlight & Clickable Link (cleanly tucked inside Style > Box) */}
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                    <span className="text-[10px] font-semibold text-white/70 shrink-0">Highlight</span>
                    <div className="flex items-center gap-1.5">
                      {['', '#fde047', '#86efac', '#7dd3fc', '#f9a8d4'].map((hex) => {
                        const active = (activeTextLayer.highlightBg || '') === hex;
                        return (
                          <button
                            key={hex || 'none'}
                            type="button"
                            onClick={() => updateActiveTextStyle({ highlightBg: hex })}
                            className={`w-5 h-5 rounded-full cursor-pointer transition hover:scale-110 flex items-center justify-center text-[9px] font-bold ${
                              active ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-950' : 'ring-1 ring-white/25'
                            } ${!hex ? 'bg-white/10 text-white/70' : ''}`}
                            style={hex ? { backgroundColor: hex } : undefined}
                            title={hex ? `Highlight ${hex}` : 'No highlight'}
                          >
                            {!hex ? '×' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <Link2 className="w-3.5 h-3.5 text-white/60 shrink-0" />
                    <input
                      type="url"
                      value={activeTextLayer.linkUrl || ''}
                      onChange={(e) => updateActiveTextStyle({ linkUrl: e.target.value })}
                      placeholder="Optional link (https://...)"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[10px] text-white placeholder-white/40 outline-none focus:border-accent"
                    />
                  </div>
                </div>
              ) : (
                <div className="py-2 text-center text-[11px] text-white/75 space-y-2">
                  <p>Add or select a movable text box to customize its box fill, dotted/dashed border, and border color.</p>
                  <button
                    type="button"
                    onClick={handleAddTextLayer}
                    className="px-3 py-1.5 rounded-xl bg-accent bg-accent-hover text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Text Box</span>
                  </button>
                </div>
              )
            )}

            {/* Preset Solid Colors */}
            {customTextTab === 'presets' && (
              <div className="flex items-center justify-between sm:justify-start flex-wrap gap-2.5 p-1">
                {PRESET_TEXT_COLORS.map((col) => {
                  const isActive = activeTextColor === col.value && !activeTextGradient;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        updateActiveTextStyle({ textColor: col.value, textGradient: '' });
                      }}
                      className={`w-8 h-8 rounded-full shadow-sm transition hover:scale-110 active:scale-95 flex items-center justify-center cursor-pointer ${
                        isActive
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950 scale-105'
                          : 'ring-1 ring-white/25 hover:ring-white/60'
                      }`}
                      style={{ background: col.value }}
                      title={col.label}
                    >
                      {isActive && (
                        <Check className={`w-3.5 h-3.5 stroke-[3] ${col.value === '#ffffff' || col.value === '#facc15' ? 'text-slate-950' : 'text-white'}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Preset Text Gradients */}
            {customTextTab === 'gradients' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-1">
                {PRESET_TEXT_GRADIENTS.map((grad) => (
                  <button
                    key={grad.id}
                    type="button"
                    onClick={() => {
                      updateActiveTextStyle({ textGradient: grad.value, textColor: grad.value });
                    }}
                    className={`h-8 rounded-xl px-2 flex items-center justify-center font-black text-xs transition border shadow-xs ${
                      activeTextGradient === grad.value ? 'ring-2 ring-white border-white' : 'border-white/20 hover:border-white/60'
                    }`}
                    style={{ background: grad.value, color: '#000000' }}
                  >
                    <span className="drop-shadow-sm font-extrabold text-[10px]">{grad.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Custom Solid Text Color */}
            {customTextTab === 'custom_color' && (
              <div className="space-y-2 text-xs">
                <label className="block text-[10px] font-bold text-white/80">Pick Any Custom Text Color</label>
                <div className="flex items-center space-x-2 p-1.5 bg-white/10 rounded-xl border border-white/20">
                  <input
                    type="color"
                    value={customTextColor}
                    onChange={(e) => {
                      setCustomTextColor(e.target.value);
                      updateActiveTextStyle({ textColor: e.target.value, textGradient: '' });
                    }}
                    className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={customTextColor}
                    onChange={(e) => {
                      setCustomTextColor(e.target.value);
                      updateActiveTextStyle({ textColor: e.target.value, textGradient: '' });
                    }}
                    className="flex-1 bg-transparent text-white font-mono text-xs uppercase outline-none"
                  />
                </div>
              </div>
            )}

            {/* Custom Text Gradient */}
            {customTextTab === 'custom_gradient' && (
              <div className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-white/80 mb-1">Gradient Start Color</label>
                    <div className="flex items-center space-x-1.5 p-1 bg-white/10 rounded-xl border border-white/20">
                      <input
                        type="color"
                        value={customText1}
                        onChange={(e) => {
                          setCustomText1(e.target.value);
                          const g = `linear-gradient(${customTextAngle}deg, ${e.target.value} 0%, ${customText2} 100%)`;
                          updateActiveTextStyle({ textGradient: g, textColor: g });
                        }}
                        className="w-6 h-6 rounded-lg border-0 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-white uppercase">{customText1}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-white/80 mb-1">Gradient End Color</label>
                    <div className="flex items-center space-x-1.5 p-1 bg-white/10 rounded-xl border border-white/20">
                      <input
                        type="color"
                        value={customText2}
                        onChange={(e) => {
                          setCustomText2(e.target.value);
                          const g = `linear-gradient(${customTextAngle}deg, ${customText1} 0%, ${e.target.value} 100%)`;
                          updateActiveTextStyle({ textGradient: g, textColor: g });
                        }}
                        className="w-6 h-6 rounded-lg border-0 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-white uppercase">{customText2}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-white/80 mb-1">Gradient Angle</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[45, 90, 135, 180].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => {
                          setCustomTextAngle(deg);
                          const g = `linear-gradient(${deg}deg, ${customText1} 0%, ${customText2} 100%)`;
                          updateActiveTextStyle({ textGradient: g, textColor: g });
                        }}
                        className={`py-1 rounded-lg text-[10px] font-bold transition border ${
                          customTextAngle === deg ? 'bg-white text-slate-900 border-white' : 'bg-white/10 text-white border-white/10 hover:bg-white/20'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Floating Panel: Layers, Full-Screen & Drag Arrange */}
        {activeToolbar === 'layers' && (
          <div
            className="absolute bottom-20 inset-x-3 sm:inset-x-4 z-[80] p-3.5 rounded-3xl bg-slate-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.55)] space-y-2.5 text-white text-xs"
            style={{ transform: `translate3d(${toolbarPanelPos.x}px, ${toolbarPanelPos.y}px, 0)` }}
          >
            <ToolbarDragHandle />
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="font-bold flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-accent" />
                <span>Layers ({getCustomLayers().length})</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleAddCustomLayer}
                  className="px-2 py-1 rounded-lg bg-accent bg-accent-hover text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer transition"
                  title="Create a new separate layer"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>New Layer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveToolbar('none')}
                  className="p-1 text-white/60 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {isLayerHidden('text') && (
              <button
                type="button"
                onClick={() =>
                  setStoryLayout((prev) => ({
                    ...prev,
                    hiddenLayers: (prev.hiddenLayers || []).filter((k) => k !== 'text'),
                    customLayers: (prev.customLayers || []).map((l) =>
                      l.id === getItemLayerId('text') ? { ...l, hidden: false } : l
                    )
                  }))
                }
                className="w-full px-3 py-1.5 rounded-xl font-bold flex items-center justify-center gap-1.5 bg-accent bg-accent-hover text-white cursor-pointer transition shadow-sm"
              >
                <Type className="w-3.5 h-3.5" />
                <span>Show Main Type Area</span>
              </button>
            )}

            {storyMediaUrl && (
              <button
                type="button"
                onClick={() =>
                  setStoryLayout((prev) => ({ ...prev, mediaFullScreen: !prev.mediaFullScreen }))
                }
                className={`w-full px-3 py-1.5 rounded-xl font-semibold flex items-center justify-between border cursor-pointer transition ${
                  storyLayout.mediaFullScreen
                    ? 'bg-accent-light border-accent text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                <span className="flex items-center gap-2">
                  {storyLayout.mediaFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>Full-Screen Photo / Video</span>
                </span>
                <span className="text-[10px] font-mono uppercase">{storyLayout.mediaFullScreen ? 'ON' : 'OFF'}</span>
              </button>
            )}

            {/* Real Layer Stack (Top = highest z-index, Bottom = lowest z-index) */}
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
              <p className="text-[10px] text-white/60 font-semibold">
                Select a layer, then add Poll / Text / Media to it. Top layer renders on top.
              </p>
              {[...getCustomLayers()].reverse().map((layer, revIdx, arr) => {
                const isActive = getActiveLayerId() === layer.id;
                const canUp = revIdx > 0;
                const canDown = revIdx < arr.length - 1;
                const itemsOnLayer = getFullLayerOrder().filter((k) => {
                  if (k === 'media' && !storyMediaUrl) return false;
                  if (k === 'poll' && !hasPoll) return false;
                  return getItemLayerId(k) === layer.id;
                });

                return (
                  <div
                    key={layer.id}
                    onClick={() => setStoryLayout((prev) => ({ ...prev, activeLayerId: layer.id }))}
                    className={`p-2 rounded-xl border transition cursor-pointer space-y-1.5 ${
                      isActive
                        ? 'bg-accent-light border-accent shadow-sm'
                        : 'bg-white/10 border-white/10 hover:bg-white/15'
                    } ${layer.hidden ? 'opacity-55' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${isActive ? 'bg-accent' : 'bg-white/30'}`} />
                        <span className="font-bold text-[11px] truncate">{layer.name}</span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-bold uppercase shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleToggleCustomLayerVisibility(layer.id)}
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            layer.hidden ? 'bg-rose-500/25 text-rose-200' : 'bg-white/10 hover:bg-white/25 text-white'
                          }`}
                          title={layer.hidden ? 'Show layer' : 'Hide layer'}
                        >
                          {layer.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          disabled={!canUp}
                          onClick={() => handleMoveCustomLayer(layer.id, 'up')}
                          className="p-1 rounded-lg bg-white/10 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                          title="Move layer UP (in front)"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!canDown}
                          onClick={() => handleMoveCustomLayer(layer.id, 'down')}
                          className="p-1 rounded-lg bg-white/10 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                          title="Move layer DOWN (behind)"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        {getCustomLayers().length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomLayer(layer.id)}
                            className="p-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 cursor-pointer"
                            title="Delete layer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Items currently living inside this layer + quick move-to-layer dropdown */}
                    {itemsOnLayer.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5" onClick={(e) => e.stopPropagation()}>
                        {itemsOnLayer.map((key) => {
                          const extra = extraTextLayers.find((t) => t.id === key);
                          const label = key === 'media'
                            ? 'Media'
                            : key === 'text'
                            ? 'Main Text'
                            : key === 'poll'
                            ? 'Poll'
                            : `Txt: ${(extra?.text || 'Empty').slice(0, 10)}`;
                          return (
                            <div
                              key={key}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-black/45 border border-white/15 text-[9px]"
                            >
                              <span className="font-semibold text-white/90">{label}</span>
                              {getCustomLayers().length > 1 && (
                                <select
                                  value={layer.id}
                                  onChange={(e) => handleAssignItemToLayer(key, e.target.value)}
                                  className="bg-transparent text-white/70 outline-none cursor-pointer text-[9px]"
                                  title="Move item to another layer"
                                >
                                  {getCustomLayers().map((opt) => (
                                    <option key={opt.id} value={opt.id} className="bg-slate-900 text-white">
                                      → {opt.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px] text-white/65">
              <span>Drag items freely anywhere on canvas.</span>
              <button
                type="button"
                onClick={() =>
                  setStoryLayout((prev) => ({
                    ...prev,
                    positions: {
                      media: { x: 0, y: 0 },
                      text: { x: 0, y: 0 },
                      poll: { x: 0, y: 0 }
                    },
                    textLayers: (prev.textLayers || []).map((t) => ({ ...t, x: 0, y: 0 }))
                  }))
                }
                className="text-accent hover:underline font-semibold cursor-pointer"
              >
                Reset Positions
              </button>
            </div>
          </div>
        )}

        <div
          ref={storyCanvasRef}
          onPointerMove={onLayerDragMove}
          onPointerUp={endLayerDrag}
          onPointerCancel={endLayerDrag}
          onClick={(e) => {
            // Clicking empty canvas space deselects all active elements (text boxes, photos, toolbars, link popovers)
            if (e.target === e.currentTarget) {
              setSelectedTextId(null);
              setEditingTextId(null);
              setSelectedTileIdx(-1);
              setLinkInputOpenId(null);
              setActiveToolbar('none');
            }
          }}
          className="absolute inset-0 flex flex-col justify-between z-10 isolate w-full h-full overflow-hidden"
        >
          {/* Smart Alignment Guide Lines (visible only while dragging) */}
          {snapGuides.x !== null && (
            <div
              className="absolute top-0 bottom-0 w-px pointer-events-none z-[55] border-l border-dashed border-sky-400/90 shadow-[0_0_8px_rgba(56,189,248,0.65)]"
              style={{ left: `calc(50% + ${snapGuides.x}px)` }}
              aria-hidden="true"
            />
          )}
          {snapGuides.y !== null && (
            <div
              className="absolute left-0 right-0 h-px pointer-events-none z-[55] border-t border-dashed border-sky-400/90 shadow-[0_0_8px_rgba(56,189,248,0.65)]"
              style={{ top: `calc(50% + ${snapGuides.y}px)` }}
              aria-hidden="true"
            />
          )}
          {error && (
            <div className="mb-2 px-3 py-1.5 bg-rose-900/80 text-rose-200 text-xs rounded-xl flex items-center space-x-1.5 border border-rose-700 shadow-sm animate-in shake shrink-0">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {storyMediaUrl && !isLayerHidden('media') && (() => {
            const isGrid = storyMediaType === 'image-grid' && storySpriteGrid?.tiles?.length > 1;
            const isFreeMulti = isGrid && storySpriteGrid?.layoutMode === 'free';
            const activeTile = isGrid ? storySpriteGrid.tiles[selectedTileIdx] || storySpriteGrid.tiles[0] : null;

            const mPos = storyLayout.positions?.media || { x: 0, y: 0 };
            const mFull = Boolean(storyLayout.mediaFullScreen);
            const mFit = storyLayout.mediaFit === 'contain' ? 'contain' : 'cover';

            if (isFreeMulti) {
              return (
                <>
                  {storySpriteGrid.tiles.map((tile, idx) => {
                    const tAdj = { ...DEFAULT_ADJUST, ...(tile.adjust || {}) };
                    const tPos = tile.pos || { x: 0, y: 0 };
                    const tFull = Boolean(tile.fullScreen);
                    const tWidth = Math.max(20, Math.min(100, Number(tile.widthPct) || 46));
                    const tRadius = Number.isFinite(Number(tile.borderRadius)) ? Number(tile.borderRadius) : 16;
                    const tZ = Number(tile.zOffset) || 0;
                    const RATIO_MAP = {
                      '1:1': '1 / 1',
                      '4:5': '4 / 5',
                      '9:16': '9 / 16',
                      '16:9': '16 / 9',
                      '4:3': '4 / 3'
                    };
                    const tAspect = tFull || tile.heightPct
                      ? undefined
                      : RATIO_MAP[tile.aspectRatio] || `${tile.sw} / ${tile.sh}`;
                    const tHeight = tFull
                      ? '100%'
                      : tile.heightPct
                        ? `${Math.max(12, Math.min(95, Number(tile.heightPct)))}%`
                        : undefined;
                    const isSelected = idx === selectedTileIdx;
                    return (
                      <div
                        key={tile.index ?? idx}
                        onPointerDown={(e) => startTileDrag(idx, tile, e)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTileIdx(idx);
                          setShowMediaAdjust(true);
                        }}
                        className={
                          tFull
                            ? 'absolute inset-0 w-full h-full overflow-hidden bg-black cursor-pointer'
                            : `absolute left-1/2 top-1/2 overflow-hidden bg-transparent shadow-2xl cursor-grab active:cursor-grabbing touch-none transition-shadow ${
                                isSelected ? 'ring-2 ring-accent shadow-accent/40' : 'hover:ring-1 hover:ring-white/50'
                              }`
                        }
                        style={{
                          width: tFull ? '100%' : `${tWidth}%`,
                          height: tHeight,
                          aspectRatio: tAspect,
                          borderRadius: tFull ? 0 : `${tRadius}px`,
                          zIndex: tFull
                            ? Math.max(1, getLayerZ('media') + tZ - 1)
                            : getLayerZ('media') + tZ + (isSelected ? 20 : 0),
                          transform: tFull
                            ? undefined
                            : `translate3d(calc(-50% + ${tPos.x}px), calc(-50% + ${tPos.y}px), 0)`
                        }}
                        title={`Drag to move Photo ${idx + 1} · Tap to resize & adjust`}
                      >
                        <div
                          className="w-full h-full relative overflow-hidden"
                          style={{
                            transform: `translate(${tAdj.x}%, ${tAdj.y}%) scale(${tAdj.scale}) rotate(${tAdj.rotate}deg)`,
                            transformOrigin: 'center center'
                          }}
                        >
                          <img
                            src={storyMediaUrl}
                            alt={tile.name || `Photo ${idx + 1}`}
                            draggable={false}
                            style={getSpriteTileFrameStyle(storyMediaUrl, storySpriteGrid, tile)}
                          />
                        </div>
                        {!isSelected && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[9px] font-bold text-white leading-none pointer-events-none">
                            {idx + 1}
                          </span>
                        )}
                        {isSelected && (
                          <div
                            className={`absolute flex items-center gap-1 z-20 px-1.5 py-0.5 rounded-full bg-slate-950/80 backdrop-blur-md border border-white/20 shadow-lg ${
                              tFull ? 'top-2 right-2' : 'top-5 left-1/2 -translate-x-1/2'
                            }`}
                            onPointerDown={(e) => e.stopPropagation()}
                          >
                            <span className="px-1 text-[9px] font-bold text-white/90 leading-none select-none">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateTileProps(idx, { fullScreen: !tFull })}
                              className={`p-1 rounded-full cursor-pointer transition ${
                                tFull ? 'bg-accent text-white' : 'text-white/85 hover:text-white hover:bg-white/20'
                              }`}
                              title={tFull ? 'Exit full screen for this photo' : 'Full screen this photo'}
                            >
                              {tFull ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMediaAdjustMinimized(false);
                                setShowMediaAdjust(true);
                              }}
                              className="p-1 rounded-full text-white/85 hover:text-white hover:bg-white/20 cursor-pointer transition"
                              title="Resize & adjust this photo"
                            >
                              <Sliders className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                        {isSelected && !tFull && (
                          <>
                            {/* 4 Corner Handles */}
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'nw')}
                              className="absolute top-1 left-1 z-30 w-4 h-4 rounded-full bg-white shadow-md border border-black/30 cursor-nwse-resize touch-none hover:scale-125 transition"
                              title="Resize from top-left corner"
                              aria-label="Resize top-left"
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'ne')}
                              className="absolute top-1 right-1 z-30 w-4 h-4 rounded-full bg-white shadow-md border border-black/30 cursor-nesw-resize touch-none hover:scale-125 transition"
                              title="Resize from top-right corner"
                              aria-label="Resize top-right"
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'sw')}
                              className="absolute bottom-1 left-1 z-30 w-4 h-4 rounded-full bg-white shadow-md border border-black/30 cursor-nesw-resize touch-none hover:scale-125 transition"
                              title="Resize from bottom-left corner"
                              aria-label="Resize bottom-left"
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'se')}
                              className="absolute bottom-1 right-1 z-30 w-5 h-5 rounded-full bg-white text-slate-950 shadow-md border border-black/30 flex items-center justify-center cursor-nwse-resize touch-none hover:scale-125 transition"
                              title="Resize from bottom-right corner"
                              aria-label="Resize bottom-right"
                            >
                              <Maximize2 className="w-2.5 h-2.5 rotate-90" />
                            </button>

                            {/* 4 Side Edge Handles */}
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'left')}
                              className="absolute top-1/2 -translate-y-1/2 left-0.5 z-30 w-2 h-8 rounded-full bg-white/95 shadow border border-black/25 cursor-ew-resize touch-none hover:scale-x-125 transition"
                              title="Drag left edge to resize width"
                              aria-label="Resize left width"
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'right')}
                              className="absolute top-1/2 -translate-y-1/2 right-0.5 z-30 w-2 h-8 rounded-full bg-white/95 shadow border border-black/25 cursor-ew-resize touch-none hover:scale-x-125 transition"
                              title="Drag right edge to resize width"
                              aria-label="Resize right width"
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'top')}
                              className="absolute left-1/2 -translate-x-1/2 top-0.5 z-30 h-2 w-8 rounded-full bg-white/95 shadow border border-black/25 cursor-ns-resize touch-none hover:scale-y-125 transition"
                              title="Drag top edge to resize height"
                              aria-label="Resize top height"
                            />
                            <button
                              type="button"
                              onPointerDown={(e) => startResizeTile(idx, tile, e, 'bottom')}
                              className="absolute left-1/2 -translate-x-1/2 bottom-0.5 z-30 h-2 w-8 rounded-full bg-white/95 shadow border border-black/25 cursor-ns-resize touch-none hover:scale-y-125 transition"
                              title="Drag bottom edge to resize height"
                              aria-label="Resize bottom height"
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                </>
              );
            }

            return (
              <>
                <div
                  onPointerDown={(e) => handleLayerContainerPointerDown('media', e)}
                  className={
                    mFull
                      ? 'absolute inset-0 w-full h-full pointer-events-auto cursor-grab active:cursor-grabbing touch-none'
                      : 'w-full shrink-0 mb-2 space-y-1.5 relative cursor-grab active:cursor-grabbing touch-none'
                  }
                  style={{
                    zIndex: getLayerZ('media'),
                    order: mFull ? 0 : getLayerFlexOrder('media'),
                    transform: !mFull ? `translate3d(${mPos.x}px, ${mPos.y}px, 0)` : undefined
                  }}
                >
                  <div
                    className={
                      mFull
                        ? 'relative w-full h-full overflow-hidden bg-black'
                        : 'relative w-full rounded-2xl overflow-hidden bg-transparent shadow-lg'
                    }
                  >
                    {storyMediaType === 'video' ? (
                      <video
                        src={storyMediaUrl}
                        controls
                        playsInline
                        className={mFull ? `w-full h-full bg-black ${mFit === 'contain' ? 'object-contain' : 'object-cover'}` : 'w-full max-h-[210px] object-contain bg-black'}
                        style={{
                          transform: `translate(${storyMediaAdjust.x}%, ${storyMediaAdjust.y}%) scale(${storyMediaAdjust.scale}) rotate(${storyMediaAdjust.rotate}deg)`
                        }}
                      />
                    ) : isGrid ? (
                      <div
                        className={`grid gap-1 p-1 ${
                          storySpriteGrid.tiles.length >= 5 ? 'grid-cols-3' : 'grid-cols-2'
                        }`}
                      >
                        {storySpriteGrid.tiles.map((tile, idx) => {
                          const tAdj = { ...DEFAULT_ADJUST, ...(tile.adjust || {}) };
                          const isSelected = idx === selectedTileIdx;
                          return (
                            <button
                              key={tile.index ?? idx}
                              type="button"
                              onClick={() => {
                                setSelectedTileIdx(idx);
                                setShowMediaAdjust(true);
                              }}
                              className={`relative overflow-hidden rounded-xl bg-black/40 w-full cursor-pointer transition ${
                                isSelected ? 'ring-2 ring-white' : 'ring-1 ring-white/15 hover:ring-white/40'
                              }`}
                              style={{ aspectRatio: `${tile.sw} / ${tile.sh}`, maxHeight: '140px' }}
                              title={`Tap to adjust Photo ${idx + 1}`}
                            >
                              <div
                                className="w-full h-full relative"
                                style={{
                                  transform: `translate(${tAdj.x}%, ${tAdj.y}%) scale(${tAdj.scale}) rotate(${tAdj.rotate}deg)`,
                                  transformOrigin: 'center center'
                                }}
                              >
                                <img
                                  src={storyMediaUrl}
                                  alt={tile.name || `Photo ${idx + 1}`}
                                  draggable={false}
                                  style={getSpriteTileFrameStyle(storyMediaUrl, storySpriteGrid, tile)}
                                />
                              </div>
                              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-black/65 text-[9px] font-bold text-white leading-none">
                                {idx + 1}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className={`${mFull ? 'w-full h-full bg-black' : 'w-full max-h-[300px] bg-transparent'} overflow-hidden flex items-center justify-center`}>
                        <img
                          src={parseCssImageUrl(storyMediaUrl).cleanUrl || storyMediaUrl}
                          alt="Story preview"
                          draggable={false}
                          className={`${
                            mFull
                              ? (mFit === 'contain' ? 'max-w-full max-h-full w-auto h-auto object-contain' : 'w-full h-full object-cover')
                              : (mFit === 'cover' ? 'w-full h-[240px] object-cover' : 'max-w-full max-h-[300px] w-auto h-auto object-contain')
                          } transition-transform duration-100 select-none`}
                          style={{
                            transform: `translate(${storyMediaAdjust.x || 0}%, ${storyMediaAdjust.y || 0}%) scale(${storyMediaAdjust.scale || 1}) rotate(${storyMediaAdjust.rotate || 0}deg)`,
                            transformOrigin: 'center center'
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
                    )}

                    {/* Quick overlay bar: drops below Top Studio Bar in full-screen so controls are NEVER hidden */}
                    <div
                      className={`absolute flex items-center gap-1 z-30 ${
                        mFull ? 'top-28 right-3' : 'top-2 right-2'
                      }`}
                    >
                      {storyMediaType === 'image' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCropModal({
                              src: buildCssImageUrl(storyMediaUrl, {
                                scale: storyMediaAdjust.scale,
                                rotation: storyMediaAdjust.rotate,
                                offsetX: storyMediaAdjust.x,
                                offsetY: storyMediaAdjust.y
                              }),
                              target: 'media',
                              title: 'Crop & Adjust Story Image'
                            })}
                            className="p-1.5 rounded-full bg-slate-950/75 hover:bg-slate-900 backdrop-blur-md text-white border border-white/20 cursor-pointer transition"
                            title="Crop & adjust image"
                          >
                            <Crop className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDrawModalOpen(true)}
                            className="p-1.5 rounded-full bg-slate-950/75 hover:bg-slate-900 backdrop-blur-md text-white border border-white/20 cursor-pointer transition"
                            title="Draw, highlight, or hide info on image"
                          >
                            <Pen className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      {!mFull && (
                        <button
                          type="button"
                          onPointerDown={(e) => startLayerDrag('media', e)}
                          className="p-1.5 rounded-full bg-slate-950/75 hover:bg-slate-900 backdrop-blur-md text-white border border-white/20 cursor-grab active:cursor-grabbing touch-none"
                          title="Drag to move media"
                        >
                          <Move className="w-3 h-3" />
                        </button>
                      )}
                      {storyMediaType === 'image' && (
                        <button
                          type="button"
                          onClick={() =>
                            setStoryLayout((prev) => ({
                              ...prev,
                              mediaFit: prev.mediaFit === 'contain' ? 'cover' : 'contain'
                            }))
                          }
                          className="px-2 py-1 rounded-full text-[10px] font-bold bg-slate-950/75 hover:bg-slate-900 backdrop-blur-md text-white border border-white/20 cursor-pointer transition"
                          title="Switch between Fit (full image, no crop) and Cover (fill frame)"
                        >
                          {mFit === 'contain' ? 'Fit' : 'Fill'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setStoryLayout((prev) => ({ ...prev, mediaFullScreen: !prev.mediaFullScreen }));
                          setStoryMediaAdjust({ ...DEFAULT_ADJUST });
                        }}
                        className={`p-1.5 rounded-full backdrop-blur-md border cursor-pointer transition ${
                          storyLayout.mediaFullScreen
                            ? 'bg-accent text-white border-accent'
                            : 'bg-slate-950/75 text-white border-white/20 hover:bg-slate-900'
                        }`}
                        title={storyLayout.mediaFullScreen ? 'Exit full screen' : 'Full screen image/video'}
                      >
                        {storyLayout.mediaFullScreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaAdjustMinimized(false);
                          setShowMediaAdjust((p) => !p);
                        }}
                        className={`px-2 py-1 rounded-full text-[10px] font-bold backdrop-blur-md border cursor-pointer flex items-center gap-1 transition ${
                          showMediaAdjust
                            ? 'bg-accent text-white border-accent'
                            : 'bg-slate-950/75 text-white border-white/20 hover:bg-slate-900'
                        }`}
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Adjust</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStoryMediaUrl('');
                          setStoryMediaType('');
                          setStorySpriteGrid(null);
                          setStoryMediaAdjust({ ...DEFAULT_ADJUST });
                          setShowMediaAdjust(false);
                          setAdjustPanelPos({ x: 0, y: 0 });
                          setStoryLayout((prev) => ({ ...prev, mediaFullScreen: false }));
                        }}
                        className="p-1 rounded-lg bg-black/60 hover:bg-rose-600/80 text-white border border-white/20 cursor-pointer"
                        title="Remove media"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            );
          })()}

          {!isLayerHidden('text') && (
          <div
            onClick={() => setSelectedTextId(null)}
            onPointerDown={(e) => handleLayerContainerPointerDown('text', e)}
            className={`w-full flex-1 flex flex-col min-h-0 relative cursor-grab active:cursor-grabbing touch-none rounded-2xl transition ${
              selectedTextId === null && extraTextLayers.length > 0 ? 'ring-1 ring-white/25' : ''
            }`}
            style={{
              zIndex: getLayerZ('text'),
              order: getLayerFlexOrder('text'),
              transform: `translate3d(${storyLayout.positions?.text?.x || 0}px, ${storyLayout.positions?.text?.y || 0}px, 0)`
            }}
          >
            <div className="absolute -top-1 right-1 z-20 flex items-center gap-1">
              <button
                type="button"
                onPointerDown={(e) => startLayerDrag('text', e)}
                className="p-1 rounded-lg bg-black/50 hover:bg-black/75 text-white/85 border border-white/15 cursor-grab active:cursor-grabbing touch-none"
                title="Drag to move caption layer"
              >
                <Move className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLayerVisibility('text');
                }}
                className="p-1 rounded-lg bg-black/50 hover:bg-rose-600/80 text-white/85 border border-white/15 cursor-pointer transition"
                title="Remove / hide caption (restore from Layers)"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <StoryRichTextEditor
              value={text}
              onChange={setText}
              maxLength={700}
              showToolbar={showFormattingToolbars}
              placeholder={hasPoll ? 'Add a caption for your poll...' : storyMediaUrl ? 'Add a caption...' : 'Type a Pulse Story...'}
              fontClass={currentFont.class}
              isCompact={hasPoll || Boolean(storyMediaUrl)}
              minHeight={hasPoll || storyMediaUrl ? '64px' : '160px'}
              containerStyle={{
                color: textColor || '#ffffff',
                ...getStoryTextStyle({ textColor, textGradient, bold: isBold, italic: isItalic })
              }}
              className="h-full flex-1 flex flex-col justify-between"
            />
          </div>
          )}

          {/* Independent Movable Extra Text Layers */}
          {extraTextLayers.filter((layer) => !isLayerHidden(layer.id)).map((layer) => {
            const isSel = selectedTextId === layer.id;
            const isEditing = editingTextId === layer.id;
            const fontObj = FONTS.find((f) => f.id === layer.font) || FONTS[0];
            const boxStyle = layer.boxStyle || 'dark';
            const BOX_CYCLE = ['none', 'dark', 'light', 'accent', 'outline'];
            const boxStyleClass =
              boxStyle === 'none'
                ? 'bg-transparent'
                : boxStyle === 'light'
                ? 'bg-white/95 shadow-xl'
                : boxStyle === 'accent'
                ? 'bg-accent/90 shadow-xl'
                : boxStyle === 'outline'
                ? 'bg-transparent border-2 border-white shadow-lg'
                : 'bg-black/55 backdrop-blur-md border border-white/15 shadow-xl';
            const nextBoxStyle = BOX_CYCLE[(BOX_CYCLE.indexOf(boxStyle) + 1) % BOX_CYCLE.length];
            const effectiveColor =
              layer.textColor || (boxStyle === 'light' ? '#0f172a' : '#ffffff');
            const flipBarBelow = (layer.y || 0) < -120;
            const hasHighlight = Boolean(layer.highlightBg);
            return (
              <div
                key={layer.id}
                onPointerDown={(e) => {
                  if (isEditing && (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA')) return;
                  startExtraTextDrag(layer, e);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (selectedTextId === layer.id && !isEditing) {
                    setEditingTextId(layer.id);
                  } else {
                    setSelectedTextId(layer.id);
                  }
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setSelectedTextId(layer.id);
                  setEditingTextId(layer.id);
                }}
                className={`absolute left-1/2 top-1/2 px-3 py-2 rounded-2xl cursor-grab active:cursor-grabbing touch-none transition ${boxStyleClass} ${
                  isSel
                    ? 'outline outline-1 outline-dashed outline-white/60 outline-offset-4'
                    : 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-white/30 hover:outline-offset-2'
                }`}
                style={{
                  width: layer.boxWidth ? `${layer.boxWidth}px` : undefined,
                  minWidth: '110px',
                  maxWidth: '90%',
                  zIndex: getLayerZ(layer.id),
                  transform: `translate3d(calc(-50% + ${layer.x || 0}px), calc(-50% + ${layer.y || 0}px), 0)`,
                  backgroundColor: layer.boxBgColor || undefined,
                  borderStyle: layer.boxBorderStyle && layer.boxBorderStyle !== 'none' ? layer.boxBorderStyle : undefined,
                  borderWidth: layer.boxBorderStyle && layer.boxBorderStyle !== 'none' ? '2px' : undefined,
                  borderColor: layer.boxBorderStyle && layer.boxBorderStyle !== 'none' ? (layer.boxBorderColor || '#ffffff') : undefined
                }}
              >
                {isSel && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.preventDefault()}
                    className={`absolute ${
                      (layer.x || 0) > 55
                        ? 'right-0'
                        : (layer.x || 0) < -55
                          ? 'left-0'
                          : 'left-1/2 -translate-x-1/2'
                    } ${
                      flipBarBelow ? 'top-full mt-2' : 'bottom-full mb-2'
                    } w-max max-w-[calc(100vw-2rem)] p-1 rounded-2xl bg-slate-950/90 backdrop-blur-2xl border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.55)] z-[20] space-y-1`}
                  >
                    {/* Row 1: Move · Edit · Align · Box · Style | Delete */}
                    <div className="flex items-center justify-center gap-0.5 whitespace-nowrap">
                      <button
                        type="button"
                        onPointerDown={(e) => startExtraTextDrag(layer, e)}
                        className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-grab active:cursor-grabbing touch-none transition"
                        title="Drag to move"
                      >
                        <Move className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingTextId((prev) => (prev === layer.id ? null : layer.id));
                        }}
                        className={`p-1.5 rounded-xl cursor-pointer transition ${
                          isEditing ? 'bg-accent text-white' : 'text-white/80 hover:text-white hover:bg-white/15'
                        }`}
                        title={isEditing ? 'Done typing' : 'Edit text'}
                      >
                        <Type className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const ALIGN_CYCLE = ['center', 'left', 'right'];
                          const nextAlign = ALIGN_CYCLE[(ALIGN_CYCLE.indexOf(layer.textAlign || 'center') + 1) % ALIGN_CYCLE.length];
                          setStoryLayout((prev) => ({
                            ...prev,
                            textLayers: (prev.textLayers || []).map((t) =>
                              t.id === layer.id ? { ...t, textAlign: nextAlign } : t
                            )
                          }));
                        }}
                        className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer transition"
                        title={`Align: ${layer.textAlign || 'center'} (tap to cycle)`}
                      >
                        {layer.textAlign === 'left' ? (
                          <AlignLeft className="w-3.5 h-3.5" />
                        ) : layer.textAlign === 'right' ? (
                          <AlignRight className="w-3.5 h-3.5" />
                        ) : (
                          <AlignCenter className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStoryLayout((prev) => ({
                            ...prev,
                            textLayers: (prev.textLayers || []).map((t) =>
                              t.id === layer.id
                                ? {
                                    ...t,
                                    boxStyle: nextBoxStyle,
                                    textColor:
                                      nextBoxStyle === 'light' && (!t.textColor || t.textColor === '#ffffff')
                                        ? '#0f172a'
                                        : nextBoxStyle !== 'light' && t.textColor === '#0f172a'
                                        ? '#ffffff'
                                        : t.textColor
                                  }
                                : t
                            )
                          }));
                        }}
                        className={`p-1.5 rounded-xl cursor-pointer transition ${
                          boxStyle !== 'none' ? 'text-white bg-white/15' : 'text-white/75 hover:text-white hover:bg-white/15'
                        }`}
                        title={`Box style: ${boxStyle} (tap to cycle)`}
                      >
                        <Square className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveToolbar('text');
                        }}
                        className={`p-1.5 rounded-xl cursor-pointer transition ${
                          activeToolbar === 'text' ? 'bg-accent text-white' : 'text-white/80 hover:text-white hover:bg-white/15'
                        }`}
                        title="Full style panel (Colors, Gradients, Borders)"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-px h-3.5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveTextLayer(layer.id);
                        }}
                        className="p-1.5 rounded-xl text-rose-300 hover:bg-rose-500/25 hover:text-rose-200 cursor-pointer transition"
                        title="Delete text box"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Row 2: Size (A- 22 A+) | Highlight · Link */}
                    <div className="flex items-center justify-center gap-0.5 pt-1 border-t border-white/10 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStoryLayout((prev) => ({
                            ...prev,
                            textLayers: (prev.textLayers || []).map((t) =>
                              t.id === layer.id
                                ? { ...t, fontSize: Math.max(12, (t.fontSize || 22) - 2) }
                                : t
                            )
                          }));
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold text-white/85 hover:text-white hover:bg-white/15 cursor-pointer transition"
                        title="Decrease text size"
                      >
                        A-
                      </button>
                      <span className="text-[10px] font-mono text-white/60 min-w-[24px] text-center select-none">
                        {layer.fontSize || 22}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStoryLayout((prev) => ({
                            ...prev,
                            textLayers: (prev.textLayers || []).map((t) =>
                              t.id === layer.id
                                ? { ...t, fontSize: Math.min(64, (t.fontSize || 22) + 2) }
                                : t
                            )
                          }));
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold text-white/85 hover:text-white hover:bg-white/15 cursor-pointer transition"
                        title="Increase text size"
                      >
                        A+
                      </button>
                      <span className="w-px h-3.5 bg-white/15 mx-1 shrink-0" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const HL_CYCLE = ['', '#fde047', '#86efac', '#7dd3fc', '#f9a8d4'];
                          const nextHl = HL_CYCLE[(HL_CYCLE.indexOf(layer.highlightBg || '') + 1) % HL_CYCLE.length];
                          setStoryLayout((prev) => ({
                            ...prev,
                            textLayers: (prev.textLayers || []).map((t) =>
                              t.id === layer.id ? { ...t, highlightBg: nextHl } : t
                            )
                          }));
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer transition ${
                          hasHighlight ? 'bg-accent text-white' : 'text-white/80 hover:text-white hover:bg-white/15'
                        }`}
                        title="Highlight text (tap to cycle colors)"
                      >
                        <Highlighter className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLinkInputOpenId((prev) => (prev === layer.id ? null : layer.id));
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer transition ${
                          layer.linkUrl ? 'bg-accent text-white' : 'text-white/80 hover:text-white hover:bg-white/15'
                        }`}
                        title={layer.linkUrl ? `Linked: ${layer.linkUrl}` : 'Attach clickable link'}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {linkInputOpenId === layer.id && (
                      <div className="flex items-center gap-1 pt-1 border-t border-white/10">
                        <input
                          type="url"
                          value={layer.linkUrl || ''}
                          onChange={(e) =>
                            setStoryLayout((prev) => ({
                              ...prev,
                              textLayers: (prev.textLayers || []).map((t) =>
                                t.id === layer.id ? { ...t, linkUrl: e.target.value } : t
                              )
                            }))
                          }
                          placeholder="https://example.com"
                          className="flex-1 min-w-[130px] px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-[10px] text-white placeholder-white/40 outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() => setLinkInputOpenId(null)}
                          className="px-2 py-1 rounded-lg bg-accent text-white text-[10px] font-bold cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Draggable bottom-right corner resize handle (selected box only) */}
                {isSel && (
                  <button
                    type="button"
                    onPointerDown={(e) => startResizeTextBox(layer, e)}
                    className="absolute -bottom-2 -right-2 w-5 h-5 rounded-md bg-white text-slate-950 border border-slate-300 shadow-lg flex items-center justify-center cursor-nwse-resize touch-none z-[15]"
                    title="Drag corner to resize box width"
                    aria-label="Resize text box"
                  >
                    <Maximize2 className="w-3 h-3 rotate-90" />
                  </button>
                )}
                {isEditing ? (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full"
                  >
                    <StoryRichTextEditor
                      value={layer.text === 'Tap to edit' ? '' : (layer.text || '')}
                      onChange={(html) =>
                        setStoryLayout((prev) => ({
                          ...prev,
                          textLayers: (prev.textLayers || []).map((t) =>
                            t.id === layer.id ? { ...t, text: html } : t
                          )
                        }))
                      }
                      maxLength={500}
                      showToolbar={true}
                      placeholder="Type your text... (select to style)"
                      fontClass={fontObj.class}
                      isCompact={true}
                      minHeight="28px"
                      containerStyle={{
                        fontSize: `${layer.fontSize || 22}px`,
                        textAlign: layer.textAlign || 'center',
                        backgroundColor: layer.highlightBg || undefined,
                        borderRadius: layer.highlightBg ? '6px' : undefined,
                        padding: layer.highlightBg ? '0 4px' : undefined,
                        ...getStoryTextStyle({
                          textColor: layer.highlightBg ? '#0f172a' : effectiveColor,
                          textGradient: layer.highlightBg ? '' : (layer.textGradient || ''),
                          bold: Boolean(layer.bold),
                          italic: Boolean(layer.italic)
                        })
                      }}
                    />
                  </div>
                ) : (
                  <div
                    className={`w-full leading-snug break-words [overflow-wrap:anywhere] select-none cursor-grab active:cursor-grabbing ${
                      layer.textAlign === 'left'
                        ? 'text-left'
                        : layer.textAlign === 'right'
                        ? 'text-right'
                        : 'text-center'
                    } ${fontObj.class}`}
                    style={{
                      fontSize: `${layer.fontSize || 22}px`,
                      minHeight: '1.35em',
                      backgroundColor: layer.highlightBg || undefined,
                      borderRadius: layer.highlightBg ? '6px' : undefined,
                      padding: layer.highlightBg ? '0 4px' : undefined,
                      ...getStoryTextStyle({
                        textColor: layer.highlightBg ? '#0f172a' : effectiveColor,
                        textGradient: layer.highlightBg ? '' : (layer.textGradient || ''),
                        bold: Boolean(layer.bold),
                        italic: Boolean(layer.italic)
                      })
                    }}
                  >
                    {!isHtmlEmpty(layer.text) ? (
                      <span dangerouslySetInnerHTML={{ __html: autolinkStoryHtml(layer.text) }} />
                    ) : (
                      <span className={boxStyle === 'light' ? 'text-slate-500' : 'text-white/55'}>
                        Tap to edit
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {hasPoll && !isLayerHidden('poll') && (
            <div
              onPointerDown={(e) => handleLayerContainerPointerDown('poll', e)}
              className="absolute left-1/2 top-1/2 w-[90%] max-w-[340px] p-3.5 bg-black/75 backdrop-blur-xl rounded-2xl border border-white/25 space-y-2.5 shadow-2xl max-h-[270px] overflow-y-auto no-scrollbar cursor-grab active:cursor-grabbing touch-none"
              style={{
                zIndex: getLayerZ('poll'),
                transform: `translate3d(calc(-50% + ${storyLayout.positions?.poll?.x || 0}px), calc(-50% + ${storyLayout.positions?.poll?.y || 0}px), 0)`
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-white/90">
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onPointerDown={(e) => startLayerDrag('poll', e)}
                    className="p-1 rounded-md bg-white/10 hover:bg-white/20 cursor-grab active:cursor-grabbing touch-none"
                    title="Drag to move poll"
                  >
                    <Move className="w-3 h-3" />
                  </button>
                  <Vote className="w-4 h-4 text-accent" />
                  <span>Status Poll</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHasPoll(false)}
                  className="text-white/60 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
                  title="Remove Poll"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="text"
                placeholder="Ask a question..."
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                className="w-full px-3 py-2 bg-white/10 text-white placeholder-white/50 text-xs rounded-xl border border-white/20 outline-none focus:border-white/50"
              />

              <div className="space-y-1.5">
                {pollOptions.map((option, index) => (
                  <div key={index} className="flex items-center space-x-1.5">
                    <input
                      type="text"
                      placeholder={`Option ${index + 1}`}
                      value={option}
                      onChange={(e) => handlePollOptionChange(index, e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white/10 text-white placeholder-white/50 text-xs rounded-xl border border-white/20 outline-none focus:border-white/50"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePollOption(index)}
                        className="p-1.5 text-rose-300 hover:text-rose-100 hover:bg-white/10 rounded-lg cursor-pointer"
                        title="Remove option"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddPollOption}
                  className="text-[11px] text-white/80 hover:text-white flex items-center space-x-1 font-semibold cursor-pointer pt-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Option ({pollOptions.length}/4)</span>
                </button>
              )}
            </div>
          )}

          {(() => {
            const plain = getPlainTextFromHtml(text);
            const charCount = plain.length;
            const words = plain.trim() ? plain.trim().split(/\s+/).filter(Boolean).length : 0;
            const isLimit = charCount >= 700;

            return (
              <div className="flex items-center justify-center space-x-2 text-[11px] font-mono mt-1 select-none shrink-0">
                <span
                  className={
                    isLimit
                      ? 'text-rose-400 font-bold animate-pulse'
                      : charCount >= 650
                      ? 'text-amber-300 font-semibold'
                      : 'text-white/60'
                  }
                >
                  {charCount}/700 chars
                </span>
                <span className="text-white/30">•</span>
                <span className="text-white/60">
                  {words} {words === 1 ? 'word' : 'words'}
                </span>
                {isLimit && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] bg-rose-600 text-white font-bold uppercase tracking-wider">
                    Limit Reached
                  </span>
                )}
              </div>
            );
          })()}
          {/* Top-level Movable Floating Media Adjust Panel (collapsible so content stays visible) */}
          {storyMediaUrl && showMediaAdjust && showFormattingToolbars && (() => {
            if (mediaAdjustMinimized) {
              return (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMediaAdjustMinimized(false);
                  }}
                  className="absolute bottom-20 right-3 z-[90] h-8 px-3 rounded-full bg-slate-950/85 hover:bg-slate-900 backdrop-blur-xl border border-white/20 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-2xl cursor-pointer pointer-events-auto"
                  title="Show Adjust Media controls"
                >
                  <Eye className="w-3.5 h-3.5 text-accent" />
                  <span>Show Controls</span>
                </button>
              );
            }
            const isGrid = storyMediaType === 'image-grid' && storySpriteGrid?.tiles?.length > 1;
            const activeTile = isGrid ? storySpriteGrid.tiles[selectedTileIdx] || storySpriteGrid.tiles[0] : null;
            const activeAdj = isGrid
              ? { ...DEFAULT_ADJUST, ...(activeTile?.adjust || {}) }
              : { ...DEFAULT_ADJUST, ...storyMediaAdjust };
            const setAdj = (patch) => {
              if (isGrid && adjustAllTiles) {
                setStorySpriteGrid((prev) => {
                  if (!prev?.tiles?.length) return prev;
                  return {
                    ...prev,
                    tiles: prev.tiles.map((t) => ({
                      ...t,
                      adjust: { ...DEFAULT_ADJUST, ...(t.adjust || {}), ...patch }
                    }))
                  };
                });
              } else if (isGrid) {
                updateTileAdjust(selectedTileIdx, patch);
              } else {
                setStoryMediaAdjust((prev) => ({ ...prev, ...patch }));
              }
            };
            const applyTileProps = (patch) => {
              if (isGrid && adjustAllTiles) {
                setStorySpriteGrid((prev) => {
                  if (!prev?.tiles?.length) return prev;
                  return {
                    ...prev,
                    tiles: prev.tiles.map((t) => ({ ...t, ...patch }))
                  };
                });
              } else {
                updateTileProps(selectedTileIdx, patch);
              }
            };
            const mFull = Boolean(storyLayout.mediaFullScreen);
            const mFit = storyLayout.mediaFit === 'contain' ? 'contain' : 'cover';

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-3 inset-x-2 z-[90] p-3 rounded-3xl bg-slate-950/90 backdrop-blur-2xl border border-white/15 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)] space-y-2.5 text-[10px] text-white pointer-events-auto"
                style={{
                  transform: `translate3d(${adjustPanelPos.x}px, ${adjustPanelPos.y}px, 0)`
                }}
              >
                {/* Clean drag header */}
                <div
                  onPointerDown={startAdjustPanelDrag}
                  className="space-y-2 cursor-grab active:cursor-grabbing touch-none select-none"
                >
                  <div className="flex justify-center -mt-1">
                    <span className="w-9 h-1 rounded-full bg-white/25" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-[11px] text-white tracking-tight truncate">
                        Adjust Media
                      </span>
                      {isGrid && (
                        <span className="px-1.5 py-0.5 rounded-full bg-accent/25 border border-accent/40 text-white text-[9px] font-bold shrink-0">
                          {adjustAllTiles ? 'All Photos' : `Photo ${selectedTileIdx + 1}`}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                      {mFull && !isGrid && (
                        <div className="flex items-center p-0.5 rounded-full bg-white/10 border border-white/10 mr-0.5">
                          <button
                            type="button"
                            onClick={() => setStoryLayout((prev) => ({ ...prev, mediaFit: 'cover' }))}
                            className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer transition ${
                              mFit === 'cover' ? 'bg-accent text-white' : 'text-white/70 hover:text-white'
                            }`}
                          >
                            Cover
                          </button>
                          <button
                            type="button"
                            onClick={() => setStoryLayout((prev) => ({ ...prev, mediaFit: 'contain' }))}
                            className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer transition ${
                              mFit === 'contain' ? 'bg-accent text-white' : 'text-white/70 hover:text-white'
                            }`}
                          >
                            Fit
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setMediaAdjustMinimized(true)}
                        className="h-6 px-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white/85 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                        title="Hide controls to view full story"
                      >
                        <EyeOff className="w-3 h-3" />
                        <span>Hide</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaAdjustMinimized(false);
                          setShowMediaAdjust(false);
                        }}
                        className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white/85 inline-flex items-center justify-center cursor-pointer transition"
                        title="Close adjust panel"
                        aria-label="Close adjust panel"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Multi-photo selector & mode row (zero clipping!) */}
                {isGrid && (
                  <div className="space-y-2 pb-2 border-b border-white/10" onPointerDown={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5">
                        <button
                          type="button"
                          onClick={() => setAdjustAllTiles((v) => !v)}
                          className={`h-6 px-2.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer transition border ${
                            adjustAllTiles
                              ? 'bg-white text-slate-950 border-white shadow-sm'
                              : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/15 hover:text-white'
                          }`}
                          title="Control all photos together"
                        >
                          All
                        </button>
                        {storySpriteGrid.tiles.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setAdjustAllTiles(false);
                              setSelectedTileIdx(idx);
                            }}
                            className={`min-w-[26px] h-6 px-2 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer transition border ${
                              adjustAllTiles || idx === selectedTileIdx
                                ? 'bg-accent text-white border-accent shadow-sm'
                                : 'bg-white/[0.06] text-white/75 border-white/10 hover:bg-white/15 hover:text-white'
                            }`}
                            title={`Select Photo ${idx + 1}`}
                          >
                            {idx + 1}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setStorySpriteGrid((prev) => ({
                              ...prev,
                              layoutMode: prev?.layoutMode === 'free' ? 'grid' : 'free'
                            }))
                          }
                          className={`h-6 px-2.5 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer border transition ${
                            storySpriteGrid.layoutMode === 'free'
                              ? 'bg-accent text-white border-accent'
                              : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/15'
                          }`}
                          title="Switch between free movable photos and grid"
                        >
                          {storySpriteGrid.layoutMode === 'free' ? 'Free Move' : 'Grid'}
                        </button>
                        {storySpriteGrid.layoutMode === 'free' && activeTile && (
                          <button
                            type="button"
                            onClick={() => updateTileProps(selectedTileIdx, { fullScreen: !activeTile.fullScreen })}
                            className={`h-6 px-2 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer border transition ${
                              activeTile.fullScreen
                                ? 'bg-accent text-white border-accent'
                                : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/15'
                            }`}
                            title="Toggle full-screen for this photo"
                          >
                            {activeTile.fullScreen ? 'Card' : 'Full'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Compact tab switcher */}
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-full bg-white/[0.06] border border-white/10">
                      <button
                        type="button"
                        onClick={() => setMediaAdjustTab('layout')}
                        className={`py-1 rounded-full text-[10px] font-bold cursor-pointer transition ${
                          mediaAdjustTab === 'layout' ? 'bg-white text-slate-950 shadow-sm' : 'text-white/70 hover:text-white'
                        }`}
                      >
                        Layout &amp; Ratio
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaAdjustTab('transform')}
                        className={`py-1 rounded-full text-[10px] font-bold cursor-pointer transition ${
                          mediaAdjustTab === 'transform' ? 'bg-white text-slate-950 shadow-sm' : 'text-white/70 hover:text-white'
                        }`}
                      >
                        Zoom &amp; Rotate
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 1: Layout, Ratio, Width, Radius, Layer Order */}
                {isGrid && storySpriteGrid.layoutMode === 'free' && activeTile && mediaAdjustTab === 'layout' && (
                  <div className="space-y-2.5" onPointerDown={(e) => e.stopPropagation()}>
                    {/* Layout + Ratio cleanly grouped */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-white/45 w-11 shrink-0">Layout</span>
                        {[
                          { id: 'grid', label: 'Grid' },
                          { id: 'side', label: 'Side' },
                          { id: 'stack', label: 'Stack' },
                          { id: 'hero', label: 'Hero' },
                          { id: 'split', label: 'Split' },
                          { id: 'pip', label: 'PiP' },
                          { id: 'collage', label: 'Collage' },
                          { id: 'polaroid', label: 'Polaroid' },
                          { id: 'diagonal', label: 'Cascade' }
                        ].map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setStorySpriteGrid((prev) => {
                                if (!prev?.tiles?.length) return prev;
                                const n = prev.tiles.length;
                                if (preset.id === 'grid') {
                                  const cols = n >= 5 ? 3 : 2;
                                  const rows = Math.ceil(n / cols);
                                  const nextTiles = prev.tiles.map((t, i) => {
                                    const col = i % cols;
                                    const row = Math.floor(i / cols);
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: cols === 3 ? 30 : 45,
                                      aspectRatio: '1:1',
                                      borderRadius: 14,
                                      pos: {
                                        x: Math.round((col - (cols - 1) / 2) * (cols === 3 ? 112 : 162)),
                                        y: Math.round((row - (rows - 1) / 2) * (cols === 3 ? 118 : 166))
                                      },
                                      zOffset: i,
                                      adjust: { ...(t.adjust || DEFAULT_ADJUST), rotate: 0 }
                                    };
                                  });
                                  return { ...prev, layoutMode: 'free', tiles: nextTiles };
                                }
                                const nextTiles = prev.tiles.map((t, i) => {
                                  const baseAdj = { ...(t.adjust || DEFAULT_ADJUST), rotate: 0 };
                                  if (preset.id === 'side') {
                                    const cols = Math.min(n, 3);
                                    const col = i % cols;
                                    const row = Math.floor(i / cols);
                                    const rows = Math.ceil(n / cols);
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: cols === 2 ? 46 : 31,
                                      aspectRatio: cols === 2 ? '4:5' : '9:16',
                                      borderRadius: 16,
                                      pos: {
                                        x: Math.round((col - (cols - 1) / 2) * (cols === 2 ? 155 : 108)),
                                        y: Math.round((row - (rows - 1) / 2) * 145)
                                      },
                                      zOffset: i,
                                      adjust: baseAdj
                                    };
                                  }
                                  if (preset.id === 'stack') {
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: 76,
                                      aspectRatio: '16:9',
                                      borderRadius: 14,
                                      pos: { x: 0, y: Math.round((i - (n - 1) / 2) * Math.max(96, 300 / Math.max(2, n))) },
                                      zOffset: i,
                                      adjust: baseAdj
                                    };
                                  }
                                  if (preset.id === 'hero') {
                                    if (i === 0) {
                                      return {
                                        ...t,
                                        fullScreen: false,
                                        widthPct: 88,
                                        aspectRatio: '4:3',
                                        borderRadius: 18,
                                        pos: { x: 0, y: -76 },
                                        zOffset: 2,
                                        adjust: baseAdj
                                      };
                                    }
                                    const restCount = Math.max(1, n - 1);
                                    const rIdx = i - 1;
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: Math.max(20, Math.min(42, Math.round(86 / restCount) - 2)),
                                      aspectRatio: '1:1',
                                      borderRadius: 12,
                                      pos: {
                                        x: Math.round((rIdx - (restCount - 1) / 2) * Math.min(126, 260 / Math.max(1, restCount - 0.5))),
                                        y: 124
                                      },
                                      zOffset: i + 2,
                                      adjust: baseAdj
                                    };
                                  }
                                  if (preset.id === 'split') {
                                    if (i === 0) {
                                      return {
                                        ...t,
                                        fullScreen: false,
                                        widthPct: 50,
                                        aspectRatio: '9:16',
                                        borderRadius: 18,
                                        pos: { x: -78, y: 0 },
                                        zOffset: 2,
                                        adjust: baseAdj
                                      };
                                    }
                                    const restCount = Math.max(1, n - 1);
                                    const rIdx = i - 1;
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: 38,
                                      aspectRatio: '1:1',
                                      borderRadius: 14,
                                      pos: {
                                        x: 84,
                                        y: Math.round((rIdx - (restCount - 1) / 2) * Math.min(128, 300 / Math.max(1, restCount)))
                                      },
                                      zOffset: i + 2,
                                      adjust: baseAdj
                                    };
                                  }
                                  if (preset.id === 'pip') {
                                    if (i === 0) {
                                      return {
                                        ...t,
                                        fullScreen: false,
                                        widthPct: 90,
                                        aspectRatio: '9:16',
                                        borderRadius: 20,
                                        pos: { x: 0, y: 0 },
                                        zOffset: 0,
                                        adjust: baseAdj
                                      };
                                    }
                                    const rIdx = i - 1;
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: 32,
                                      aspectRatio: '4:5',
                                      borderRadius: 20,
                                      pos: {
                                        x: rIdx % 2 === 0 ? -102 : 102,
                                        y: -145 + Math.floor(rIdx / 2) * 140
                                      },
                                      zOffset: i + 4,
                                      adjust: baseAdj
                                    };
                                  }
                                  if (preset.id === 'collage') {
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: i === 0 ? 88 : 44,
                                      aspectRatio: i === 0 ? '4:5' : '1:1',
                                      borderRadius: 18,
                                      pos: i === 0 ? { x: 0, y: -12 } : { x: (i % 2 === 1 ? -75 : 75), y: 95 - Math.floor((i - 1) / 2) * 95 },
                                      zOffset: i,
                                      adjust: baseAdj
                                    };
                                  }
                                  if (preset.id === 'polaroid') {
                                    const tilts = [-8, 7, -5, 9, -6, 5];
                                    return {
                                      ...t,
                                      fullScreen: false,
                                      widthPct: 52,
                                      aspectRatio: '4:5',
                                      borderRadius: 22,
                                      pos: {
                                        x: Math.round(((i % 2 === 0 ? -1 : 1) * 42) + (i - (n - 1) / 2) * 8),
                                        y: Math.round((i - (n - 1) / 2) * 58)
                                      },
                                      zOffset: i,
                                      adjust: { ...baseAdj, rotate: tilts[i % tilts.length] }
                                    };
                                  }
                                  return {
                                    ...t,
                                    fullScreen: false,
                                    widthPct: 50,
                                    aspectRatio: '4:5',
                                    borderRadius: 16,
                                    pos: {
                                      x: Math.round((i - (n - 1) / 2) * 44),
                                      y: Math.round((i - (n - 1) / 2) * 52)
                                    },
                                    zOffset: i,
                                    adjust: baseAdj
                                  };
                                });
                                return { ...prev, layoutMode: 'free', tiles: nextTiles };
                              });
                            }}
                            className="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/20 text-white/85 border border-white/10 text-[10px] font-semibold shrink-0 whitespace-nowrap cursor-pointer transition"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-white/45 w-11 shrink-0">Ratio</span>
                        {[
                          { id: 'original', label: 'Orig' },
                          { id: '1:1', label: '1:1' },
                          { id: '4:5', label: '4:5' },
                          { id: '9:16', label: '9:16' },
                          { id: '4:3', label: '4:3' },
                          { id: '16:9', label: '16:9' }
                        ].map((r) => {
                          const curRatio = activeTile.aspectRatio || 'original';
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => applyTileProps({ aspectRatio: r.id, heightPct: null })}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer border transition ${
                                curRatio === r.id
                                  ? 'bg-accent text-white border-accent shadow-sm'
                                  : 'bg-white/[0.07] text-white/75 border-white/10 hover:bg-white/20'
                              }`}
                            >
                              {r.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sliders */}
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="flex justify-between text-white/75">
                          <span>Width</span>
                          <span className="font-mono text-white">{Math.round(Number(activeTile.widthPct) || 46)}%</span>
                        </span>
                        <input
                          type="range"
                          min="20"
                          max="100"
                          step="1"
                          value={Math.round(Number(activeTile.widthPct) || 46)}
                          onChange={(e) => applyTileProps({ widthPct: Number(e.target.value) })}
                          className="w-full h-1 cursor-pointer accent-indigo-500"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="flex justify-between text-white/75">
                          <span>Radius</span>
                          <span className="font-mono text-white">{Number.isFinite(Number(activeTile.borderRadius)) ? Number(activeTile.borderRadius) : 16}px</span>
                        </span>
                        <input
                          type="range"
                          min="0"
                          max="36"
                          step="2"
                          value={Number.isFinite(Number(activeTile.borderRadius)) ? Number(activeTile.borderRadius) : 16}
                          onChange={(e) => applyTileProps({ borderRadius: Number(e.target.value) })}
                          className="w-full h-1 cursor-pointer accent-indigo-500"
                        />
                      </label>
                    </div>

                    {/* Layer Order + Quick Order */}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => applyTileProps({ zOffset: Math.max(-5, (Number(activeTile.zOffset) || 0) - 1) })}
                          className="h-6 px-2.5 rounded-full bg-white/[0.07] hover:bg-white/20 border border-white/10 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" /><span>Back</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyTileProps({ zOffset: Math.min(20, (Number(activeTile.zOffset) || 0) + 1) })}
                          className="h-6 px-2.5 rounded-full bg-white/[0.07] hover:bg-white/20 border border-white/10 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" /><span>Front</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAdj({ ...DEFAULT_ADJUST });
                          setAdjustPanelPos({ x: 0, y: 0 });
                        }}
                        className="h-6 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/15 text-white/75 hover:text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 2 (or Single Media): Zoom, X, Y, Rotate, Reorder, Reset */}
                {(!isGrid || storySpriteGrid.layoutMode !== 'free' || activeTile?.fullScreen || mediaAdjustTab === 'transform') && (
                  <div className="space-y-2.5" onPointerDown={(e) => e.stopPropagation()}>
                    <div className="grid grid-cols-3 gap-2.5">
                      <label className="space-y-1">
                        <span className="flex justify-between text-white/75">
                          <span>Zoom</span><span className="font-mono text-white">{Math.round(activeAdj.scale * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min="0.3"
                          max="3.5"
                          step="0.05"
                          value={activeAdj.scale}
                          onChange={(e) => setAdj({ scale: Number(e.target.value) })}
                          className="w-full h-1 cursor-pointer accent-indigo-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between text-white/75">
                          <span>X</span><span className="font-mono text-white">{activeAdj.x}%</span>
                        </span>
                        <input
                          type="range"
                          min="-100"
                          max="100"
                          step="1"
                          value={activeAdj.x}
                          onChange={(e) => setAdj({ x: Number(e.target.value) })}
                          className="w-full h-1 cursor-pointer accent-indigo-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between text-white/75">
                          <span>Y</span><span className="font-mono text-white">{activeAdj.y}%</span>
                        </span>
                        <input
                          type="range"
                          min="-100"
                          max="100"
                          step="1"
                          value={activeAdj.y}
                          onChange={(e) => setAdj({ y: Number(e.target.value) })}
                          className="w-full h-1 cursor-pointer accent-indigo-500"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-white/10 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAdj({ rotate: (activeAdj.rotate + 90) % 360 })}
                        className="h-6 px-2.5 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/10 font-semibold cursor-pointer"
                      >
                        Rotate 90° ({activeAdj.rotate}°)
                      </button>
                      {isGrid && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={selectedTileIdx <= 0}
                            onClick={() => moveGridTile(selectedTileIdx, -1)}
                            className="w-6 h-6 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/10 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                            title="Move photo left"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={selectedTileIdx >= storySpriteGrid.tiles.length - 1}
                            onClick={() => moveGridTile(selectedTileIdx, 1)}
                            className="w-6 h-6 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/10 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                            title="Move photo right"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAdj({ ...DEFAULT_ADJUST });
                          setAdjustPanelPos({ x: 0, y: 0 });
                        }}
                        className="h-6 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/15 text-white/75 hover:text-white font-semibold cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Bottom Studio Dock — cohesive frosted glass pills matching top bar */}
        <div className="flex items-center justify-between gap-2 px-3 pb-3 sm:px-4 sm:pb-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] relative z-[70] select-none min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {isOfficial ? (
              <label className="h-9 flex items-center gap-1.5 px-3 bg-slate-950/45 backdrop-blur-xl rounded-full text-white/90 text-xs font-medium border border-white/15 shadow-sm min-w-0" title="Publisher name shown on the official story">
                <Sparkles className="w-3.5 h-3.5 text-white/80 shrink-0" />
                <input
                  type="text"
                  value={officialAuthorName}
                  onChange={(e) => setOfficialAuthorName(e.target.value)}
                  placeholder="PulseChat"
                  maxLength={40}
                  className="bg-transparent text-white placeholder-white/45 text-xs font-semibold outline-none w-[92px] sm:w-[110px]"
                  aria-label="Official publisher name"
                />
              </label>
            ) : businessId ? (
              <>
                <div className="h-9 flex items-center gap-1.5 px-3 bg-slate-950/45 backdrop-blur-xl rounded-full text-white/90 text-xs font-medium border border-white/15 shadow-sm min-w-0">
                  <Users className="w-3.5 h-3.5 text-white/80 shrink-0" />
                  <select
                    value={bizVisibility}
                    onChange={(e) => setBizVisibility(e.target.value)}
                    className="bg-transparent text-white text-xs font-medium focus:outline-none cursor-pointer truncate max-w-[90px] sm:max-w-[120px]"
                  >
                    <option value="only_customers" className="bg-slate-900 text-white">Customers</option>
                    <option value="customers_and_staff" className="bg-slate-900 text-white">All Members</option>
                    <option value="staff" className="bg-slate-900 text-white">Staff Only</option>
                    <option value="public" className="bg-slate-900 text-white">Public</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={bizOfferBadge}
                  onChange={(e) => setBizOfferBadge(e.target.value)}
                  placeholder="Badge (e.g. 20% OFF)"
                  maxLength={24}
                  className="hidden sm:block h-9 px-3 bg-slate-950/45 backdrop-blur-xl rounded-full text-white placeholder-white/45 text-[11px] font-medium border border-white/15 outline-none w-[124px]"
                  aria-label="Business offer badge"
                />
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPrivacySheetOpen(true)}
                className="h-9 flex items-center gap-1.5 px-3 bg-slate-950/45 hover:bg-slate-950/65 backdrop-blur-xl rounded-full text-white/90 hover:text-white text-xs font-medium border border-white/15 transition cursor-pointer active:scale-95 shadow-sm min-w-0"
              >
                {audience === 'everyone' ? (
                  <Globe className="w-3.5 h-3.5 text-white/80 shrink-0" />
                ) : audience === 'custom' ? (
                  <Lock className="w-3.5 h-3.5 text-white/80 shrink-0" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-white/80 shrink-0" />
                )}
                <span className="truncate max-w-[130px] sm:max-w-[160px]">{privacyLabel}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLifeSheetOpen(true)}
              className="h-9 flex items-center gap-1.5 px-3 bg-slate-950/45 hover:bg-slate-950/65 backdrop-blur-xl rounded-full text-white/90 hover:text-white text-xs font-medium border border-white/15 transition cursor-pointer active:scale-95 shadow-sm shrink-0 whitespace-nowrap"
              title="Set how long this story stays visible"
            >
              {lifeMode === 'forever' ? (
                <InfinityIcon className="w-3.5 h-3.5 text-white/80 shrink-0" />
              ) : lifeMode === 'custom' ? (
                <Calendar className="w-3.5 h-3.5 text-white/80 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-white/80 shrink-0" />
              )}
              <span>
                {lifeMode === 'forever'
                  ? 'Forever'
                  : lifeMode === 'custom'
                  ? 'Custom'
                  : '24h'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePublish}
            disabled={loading || publishInFlightRef.current || !canPublish}
            className={`h-9 flex items-center gap-1.5 px-4 bg-accent bg-accent-hover text-white font-semibold text-xs rounded-full shadow-md border border-white/20 transition shrink-0 whitespace-nowrap ${
              loading || publishInFlightRef.current || !canPublish
                ? 'opacity-45 cursor-not-allowed pointer-events-none'
                : 'active:scale-95 cursor-pointer'
            }`}
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{loading ? 'Sharing...' : 'Share Story'}</span>
          </button>
        </div>

        {lifeSheetOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-[95] bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl rounded-3xl p-5 flex flex-col justify-between animate-in fade-in zoom-in-95 duration-150 text-slate-900 dark:text-white"
          >
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">Story Life</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Choose when this story expires</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLifeSheetOpen(false)}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 mt-4">
                <button
                  type="button"
                  onClick={() => setLifeMode('24h')}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                    lifeMode === '24h'
                      ? 'border-accent bg-accent-light'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Clock className="w-5 h-5 text-accent" />
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">24 Hours (Default)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Automatically disappears after 24 hours</div>
                    </div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    lifeMode === '24h' ? 'border-accent bg-accent' : 'border-slate-400 dark:border-slate-600'
                  }`}>
                    {lifeMode === '24h' && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                  </div>
                </button>

                <div
                  onClick={() => setLifeMode('custom')}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer space-y-2.5 ${
                    lifeMode === 'custom'
                      ? 'border-accent bg-accent-light'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Calendar className="w-5 h-5 text-accent" />
                      <div>
                        <div className="font-semibold text-xs text-slate-900 dark:text-white">Custom Date & Time</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Pick an exact expiration date and time</div>
                      </div>
                    </div>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      lifeMode === 'custom' ? 'border-accent bg-accent' : 'border-slate-400 dark:border-slate-600'
                    }`}>
                      {lifeMode === 'custom' && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                    </div>
                  </div>

                  {lifeMode === 'custom' && (
                    <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="datetime-local"
                        value={customExpiresAt}
                        min={formatLocalDateTimeInput(new Date(Date.now() + 5 * 60 * 1000))}
                        onChange={(e) => setCustomExpiresAt(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setLifeMode('forever')}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                    lifeMode === 'forever'
                      ? 'border-accent bg-accent-light'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <InfinityIcon className="w-5 h-5 text-accent" />
                    <div>
                      <div className="font-semibold text-xs text-slate-900 dark:text-white">Stay Until Deleted</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Stays visible until you manually delete it</div>
                    </div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    lifeMode === 'forever' ? 'border-accent bg-accent' : 'border-slate-400 dark:border-slate-600'
                  }`}>
                    {lifeMode === 'forever' && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                  </div>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLifeSheetOpen(false)}
              className="w-full py-2.5 bg-accent bg-accent-hover text-white rounded-2xl font-bold text-xs transition cursor-pointer shadow-lg"
            >
              Done
            </button>
          </div>
        )}

        {privacySheetOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pulse-adaptive-surface absolute inset-0 z-[95] bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl rounded-3xl p-5 flex flex-col justify-between animate-in fade-in zoom-in-95 duration-150 text-slate-900 dark:text-white"
          >
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h3 className="font-bold text-sm text-white">Story Privacy</h3>
                  <p className="text-[11px] text-slate-400">Who can see my Pulse Stories (like WhatsApp)</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrivacySheetOpen(false)}
                  className="p-1.5 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 mt-4">
                <button
                  type="button"
                  onClick={() => setAudience('everyone')}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${audience === 'everyone'
                    ? 'border-accent bg-accent-light'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900/60'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <Globe className="w-5 h-5 text-accent" />
                    <div>
                      <div className="font-semibold text-xs text-white">Everyone</div>
                      <div className="text-[11px] text-slate-400">All registered users can view</div>
                    </div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${audience === 'everyone' ? 'border-accent bg-accent' : 'border-slate-600'
                    }`}>
                    {audience === 'everyone' && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAudience('contacts');
                    setExcludedUsers([]);
                  }}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${audience === 'contacts' && excludedUsers.length === 0
                    ? 'border-emerald-500 bg-emerald-950/40'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900/60'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <Users className="w-5 h-5 text-emerald-400" />
                    <div>
                      <div className="font-semibold text-xs text-white">My Contacts</div>
                      <div className="text-[11px] text-slate-400">All your chat contacts can view</div>
                    </div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${audience === 'contacts' && excludedUsers.length === 0 ? 'border-emerald-400 bg-emerald-500' : 'border-slate-600'
                    }`}>
                    {audience === 'contacts' && excludedUsers.length === 0 && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAudience('contacts');
                    setContactPickerMode('excluded');
                  }}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${audience === 'contacts' && excludedUsers.length > 0
                    ? 'border-rose-500 bg-rose-950/40'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900/60'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <UserX className="w-5 h-5 text-rose-400" />
                    <div>
                      <div className="font-semibold text-xs text-white">My Contacts Except...</div>
                      <div className="text-[11px] text-slate-400">
                        {excludedUsers.length > 0
                          ? `${excludedUsers.length} contact${excludedUsers.length > 1 ? 's' : ''} excluded`
                          : 'Hide status from specific people'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1.5 text-xs text-rose-400 font-medium">
                    <span>{excludedUsers.length > 0 ? `${excludedUsers.length} excluded` : 'Select'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAudience('custom');
                    setContactPickerMode('allowed');
                  }}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${audience === 'custom'
                    ? 'border-amber-500 bg-amber-950/40'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900/60'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <Lock className="w-5 h-5 text-amber-400" />
                    <div>
                      <div className="font-semibold text-xs text-white">Only Share With...</div>
                      <div className="text-[11px] text-slate-400">
                        {allowedUsers.length > 0
                          ? `${allowedUsers.length} contact${allowedUsers.length > 1 ? 's' : ''} selected`
                          : 'Custom list: only selected contacts'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1.5 text-xs text-amber-400 font-medium">
                    <span>{allowedUsers.length > 0 ? `${allowedUsers.length} selected` : 'Select'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPrivacySheetOpen(false)}
              className="w-full py-2.5 bg-accent bg-accent-hover text-white rounded-2xl font-bold text-xs transition cursor-pointer shadow-lg mt-4"
            >
              Done
            </button>
          </div>
        )}

        {contactPickerMode && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pulse-adaptive-surface absolute inset-0 z-[96] bg-white/98 dark:bg-slate-950/98 backdrop-blur-2xl rounded-3xl p-5 flex flex-col justify-between animate-in slide-in-from-right duration-200 text-slate-900 dark:text-white"
          >
            <div className="flex flex-col flex-1 min-h-0">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {contactPickerMode === 'allowed' ? 'Only Share With...' : 'Hide Status From...'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {contactPickerMode === 'allowed'
                      ? `${allowedUsers.length} contacts selected`
                      : `${excludedUsers.length} contacts excluded`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setContactPickerMode(null)}
                  className="p-1.5 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative mt-3">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search contacts..."
                  value={contactSearchQuery}
                  onChange={(e) => setContactSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 outline-none focus:border-accent"
                />
              </div>

              <div className="overflow-y-auto space-y-1 mt-3 flex-1 pr-1 no-scrollbar">
                {searchingContacts && (
                  <div className="py-2 text-center text-xs text-slate-500 flex items-center justify-center space-x-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching directory...</span>
                  </div>
                )}

                {displayedContacts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No contacts found.
                  </div>
                ) : (
                  displayedContacts.map((contact) => {
                    const contactId = (contact._id || contact).toString();

                    const isSelected =
                      contactPickerMode === 'allowed'
                        ? allowedUsers.some((user) => (user._id || user).toString() === contactId)
                        : excludedUsers.some((user) => (user._id || user).toString() === contactId);

                    return (
                      <button
                        key={contactId}
                        type="button"
                        onClick={() => toggleContactSelection(contact)}
                        className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition ${isSelected
                          ? 'bg-accent-light border border-accent-subtle'
                          : 'hover:bg-slate-900/60'
                          }`}
                      >
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <Avatar src={contact.avatar} name={contact.nickname || contact.username} size="sm" />
                          <div className="truncate">
                            <div className="text-xs font-semibold text-white truncate">
                              {contact.nickname || contact.username}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono truncate">
                              @{contact.username}
                            </div>
                          </div>
                        </div>

                        <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition ${isSelected
                          ? contactPickerMode === 'allowed'
                            ? 'border-accent bg-accent text-white'
                            : 'border-rose-400 bg-rose-500 text-white'
                          : 'border-slate-600 bg-slate-800'
                          }`}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setContactPickerMode(null)}
              className="w-full py-2.5 bg-accent bg-accent-hover text-white rounded-2xl font-bold text-xs transition cursor-pointer shadow-lg mt-3"
            >
              Done (
              {contactPickerMode === 'allowed'
                ? `${allowedUsers.length} Included`
                : `${excludedUsers.length} Excluded`}
              )
            </button>
          </div>
        )}
      </div>

      <ImageDrawModal
        isOpen={drawModalOpen}
        imageSrc={storyMediaUrl}
        fileName="story-image.jpg"
        title="Draw & Hide on Story Image"
        onClose={() => setDrawModalOpen(false)}
        onSave={async (editedFile) => {
          setUploadingMedia(true);
          try {
            const url = await uploadSingleStoryAsset(editedFile);
            if (url) setStoryMediaUrl(url);
          } catch (err) {
            setError(err.message || 'Failed to upload edited story image.');
          } finally {
            setUploadingMedia(false);
          }
        }}
      />

      <MediaLibraryModal
        isOpen={mediaLibraryState.open}
        onClose={() => setMediaLibraryState((prev) => ({ ...prev, open: false }))}
        mediaFilter={mediaLibraryState.filter}
        title={
          mediaLibraryState.target === 'video'
            ? 'Choose or Upload Video'
            : mediaLibraryState.target === 'bg'
              ? 'Choose or Upload Background'
              : 'Choose or Upload Photo'
        }
        onBrowseDevice={() => {
          if (mediaLibraryState.target === 'video') storyVideoInputRef.current?.click();
          else if (mediaLibraryState.target === 'bg') bgImageInputRef.current?.click();
          else storyMediaInputRef.current?.click();
        }}
        allowMultiple={mediaLibraryState.target === 'media'}
        onSelectMultiple={async (selectedItems) => {
          if (!Array.isArray(selectedItems) || selectedItems.length === 0) return;

          // Zero-upload reuse: if all selected items share the exact same existing collage URL, reuse it directly!
          const firstUrl = selectedItems[0]?.url;
          const allFromSameAtlas =
            firstUrl &&
            selectedItems.every((it) => it.url === firstUrl && it.spriteGrid && it.tile);
          if (allFromSameAtlas) {
            const baseGrid = selectedItems[0].spriteGrid;
            const total = selectedItems.length;
            const reusedTiles = selectedItems.map((it, idx) => {
              const col = idx % 2;
              const row = Math.floor(idx / 2);
              const offsetX = total === 1 ? 0 : total === 2 ? (col === 0 ? -78 : 78) : (col === 0 ? -82 : 82);
              const offsetY = total === 1 ? 0 : (row - Math.floor((Math.ceil(total / 2) - 1) / 2)) * 125;
              return {
                ...it.tile,
                index: idx,
                pos: { x: offsetX, y: offsetY },
                widthPct: total === 1 ? 82 : total === 2 ? 48 : total <= 4 ? 44 : 38,
                zOffset: idx,
                fullScreen: false,
                adjust: { scale: 1, x: 0, y: 0, rotate: 0 }
              };
            });
            setStoryMediaUrl(firstUrl);
            setStoryMediaType('image-grid');
            setStorySpriteGrid({
              ...baseGrid,
              count: reusedTiles.length,
              layoutMode: 'free',
              tiles: reusedTiles
            });
            setSelectedTileIdx(0);
            setStoryLayout((prev) => ({
              ...prev,
              itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
            }));
            setActiveToolbar('none');
            return;
          }

          // Zero-upload reuse: single non-sprite image
          if (selectedItems.length === 1 && !selectedItems[0].spriteGrid) {
            const item = selectedItems[0];
            setStoryMediaUrl(item.url);
            setStoryMediaType(item.kind === 'video' ? 'video' : 'image');
            setStorySpriteGrid(null);
            setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
            setShowMediaAdjust(false);
            setStoryLayout((prev) => ({
              ...prev,
              itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
            }));
            setActiveToolbar('none');
            return;
          }

          setUploadingMedia(true);
          setError('');
          try {
            const files = (await Promise.all(selectedItems.map((it, i) => mediaLibraryItemToFile(it, i)))).filter(Boolean);
            if (files.length === 0) {
              setError('Could not load selected photo(s). Please try again.');
              return;
            }
            if (files.length === 1) {
              // Avoid re-uploading a plain URL if already remote
              const singleItem = selectedItems[0];
              const url = singleItem?.url && !singleItem?.spriteGrid
                ? singleItem.url
                : await uploadSingleStoryAsset(files[0]);
              setStoryMediaUrl(url);
              setStoryMediaType('image');
              setStorySpriteGrid(null);
              setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
              setShowMediaAdjust(false);
              setStoryLayout((prev) => ({
                ...prev,
                itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
              }));
              setActiveToolbar('none');
              return;
            }
            const { file: packedFile, spriteGrid } = await packImagesIntoSprite(files);
            const url = await uploadSingleStoryAsset(packedFile);
            const total = spriteGrid.tiles.length;
            const freeTiles = spriteGrid.tiles.map((tile, idx) => {
              const col = idx % 2;
              const row = Math.floor(idx / 2);
              const offsetX = total === 2 ? (col === 0 ? -78 : 78) : (col === 0 ? -82 : 82);
              const offsetY = (row - Math.floor((Math.ceil(total / 2) - 1) / 2)) * 125;
              return {
                ...tile,
                pos: { x: offsetX, y: offsetY },
                widthPct: total === 2 ? 48 : total <= 4 ? 44 : 38,
                zOffset: idx,
                fullScreen: false,
                adjust: { scale: 1, x: 0, y: 0, rotate: 0 }
              };
            });
            setStoryMediaUrl(url);
            setStoryMediaType('image-grid');
            setStorySpriteGrid({ ...spriteGrid, layoutMode: 'free', tiles: freeTiles });
            setSelectedTileIdx(0);
            setStoryLayout((prev) => ({
              ...prev,
              itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
            }));
            setActiveToolbar('none');
          } catch (err) {
            setError(err.message || 'Failed to reuse selected photo(s).');
          } finally {
            setUploadingMedia(false);
          }
        }}
        onSelectMedia={(item) => {
          if (!item?.url) return;
          if (mediaLibraryState.target === 'bg') {
            setBgImageUrl(item.url);
            setBgImageUrlInput(item.url);
            setActiveToolbar('none');
          } else if (item.spriteGrid && item.tile) {
            // Reuse exact existing collage URL with a 1-tile crop — zero re-upload & zero duplicate!
            setStoryMediaUrl(item.url);
            setStoryMediaType('image-grid');
            setStorySpriteGrid({
              ...item.spriteGrid,
              count: 1,
              layoutMode: 'free',
              tiles: [
                {
                  ...item.tile,
                  index: 0,
                  pos: { x: 0, y: 0 },
                  widthPct: 82,
                  zOffset: 0,
                  fullScreen: false,
                  adjust: { scale: 1, x: 0, y: 0, rotate: 0 }
                }
              ]
            });
            setSelectedTileIdx(0);
            setShowMediaAdjust(false);
            setStoryLayout((prev) => ({
              ...prev,
              itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
            }));
            setActiveToolbar('none');
          } else {
            setStoryMediaUrl(item.url);
            setStoryMediaType(item.kind === 'video' ? 'video' : 'image');
            setStorySpriteGrid(null);
            setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
            setShowMediaAdjust(false);
            setStoryLayout((prev) => ({
              ...prev,
              itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
            }));
            setActiveToolbar('none');
          }
        }}
      />

      <VideoTrimCropModal
        isOpen={Boolean(videoTrimFile)}
        file={videoTrimFile}
        isOfficial={isOfficial}
        maxDurationSeconds={isOfficial ? 0 : (featureFlags?.maxVideoDurationSeconds ?? 60)}
        defaultAspect="9:16"
        title="Trim & Crop Story Video"
        onCancel={() => setVideoTrimFile(null)}
        onConfirm={handleStoryVideoConfirmed}
      />

      <ImageCropModal
        isOpen={cropState.isOpen}
        onClose={closeCropModal}
        imageSrc={cropState.src}
        initialAspectRatio="9:16"
        token={token}
        uploadEndpoint={`/api/users/upload?scope=${storyMode}`}
        title={cropState.title}
        onCropComplete={(resultUrl) => {
          if (!resultUrl) {
            closeCropModal();
            return;
          }
          if (cropState.target === 'bg') {
            setBgImageUrl(resultUrl);
            setBgImageUrlInput(resultUrl);
          } else {
            const isFreshUpload = Boolean(cropState.objectUrl);
            if (isFreshUpload) {
              setStoryMediaUrl(resultUrl);
              setStoryMediaType('image');
              setStorySpriteGrid(null);
              setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
              setShowMediaAdjust(false);
              setStoryLayout((prev) => ({
                ...prev,
                itemLayerMap: { ...(prev.itemLayerMap || {}), media: getActiveLayerId() }
              }));
            } else {
              const parsed = parseCssImageUrl(resultUrl);
              setStoryMediaUrl(parsed.cleanUrl);
              setStoryMediaAdjust({
                scale: parsed.scale,
                x: parsed.offsetX,
                y: parsed.offsetY,
                rotate: parsed.rotation
              });
            }
          }
          closeCropModal();
        }}
      />
    </div>
  );
};
