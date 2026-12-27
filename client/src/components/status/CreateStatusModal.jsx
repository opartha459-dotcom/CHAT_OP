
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
  Square
} from 'lucide-react';
import { ImageDrawModal } from '../common/ImageDrawModal';
import { ImageCropModal, parseCssImageUrl, buildCssImageUrl } from '../common/ImageCropModal';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { packImagesIntoSprite, getSpriteTileFrameStyle } from '../../utils/imageSpritePacker';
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
import { isHtmlEmpty, getPlainTextFromHtml } from '../../utils/storyRichText';

const STORY_DRAFT_KEY = 'pulsechat_story_draft_v1';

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
  businessName = ''
}) => {
  const { user: currentUser, token } = useAuth();
  const { conversations } = useChat();
  const { featureFlags } = useFeatureFlags();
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
  const [drawModalOpen, setDrawModalOpen] = useState(false);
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
  const [dragTextLayerState, setDragTextLayerState] = useState(null); // { id, startX, startY, origX, origY }
  const [adjustPanelPos, setAdjustPanelPos] = useState({ x: 0, y: 0 });
  const [dragPanelState, setDragPanelState] = useState(null); // { startX, startY, origX, origY }
  const [dragFullImgState, setDragFullImgState] = useState(null); // { startX, startY, origX, origY }
  const storyCanvasRef = useRef(null);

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

  const onLayerDragMove = (e) => {
    if (dragTextLayerState) {
      const dx = Math.round(e.clientX - dragTextLayerState.startX);
      const dy = Math.round(e.clientY - dragTextLayerState.startY);
      setStoryLayout((prev) => ({
        ...prev,
        textLayers: (prev.textLayers || []).map((t) =>
          t.id === dragTextLayerState.id
            ? {
                ...t,
                x: Math.max(-180, Math.min(180, dragTextLayerState.origX + dx)),
                y: Math.max(-260, Math.min(260, dragTextLayerState.origY + dy))
              }
            : t
        )
      }));
      return;
    }
    if (dragPanelState) {
      const dx = Math.round(e.clientX - dragPanelState.startX);
      const dy = Math.round(e.clientY - dragPanelState.startY);
      setAdjustPanelPos({
        x: Math.max(-160, Math.min(160, dragPanelState.origX + dx)),
        y: Math.max(-280, Math.min(160, dragPanelState.origY + dy))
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
    setStoryLayout((prev) => ({
      ...prev,
      positions: {
        ...(prev.positions || {}),
        [dragLayerState.key]: {
          x: Math.max(-200, Math.min(200, dragLayerState.origX + dx)),
          y: Math.max(-460, Math.min(320, dragLayerState.origY + dy))
        }
      }
    }));
  };

  const endLayerDrag = () => {
    if (dragTextLayerState) setDragTextLayerState(null);
    if (dragLayerState) setDragLayerState(null);
    if (dragPanelState) setDragPanelState(null);
    if (dragFullImgState) setDragFullImgState(null);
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

  const uploadSingleStoryAsset = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/users/upload', {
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
      setStoryMediaUrl(url);
      setStoryMediaType('image-grid');
      setStorySpriteGrid(spriteGrid);
      setSelectedTileIdx(0);
      setStoryMediaAdjust({ scale: 1, x: 0, y: 0, rotate: 0 });
      setShowMediaAdjust(true);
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

  const handleStoryVideoUpload = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    setError('');
    try {
      const url = await uploadSingleStoryAsset(file);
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

    setAudience(currentUser?.privacySettings?.statusAudience || 'everyone');
    setError('');
    setPrivacySheetOpen(false);
    setLifeSheetOpen(false);
    setContactPickerMode(null);
    setContactSearchQuery('');
    setSearchedUsers([]);
    setActiveToolbar('none');
    setShowMediaAdjust(false);
    publishInFlightRef.current = false;

    const initialAllowed = currentUser?.privacySettings?.statusAllowedUsers || [];
    const initialExcluded = currentUser?.privacySettings?.statusExcludedUsers || [];
    setAllowedUsers(Array.isArray(initialAllowed) ? initialAllowed : []);
    setExcludedUsers(Array.isArray(initialExcluded) ? initialExcluded : []);

    // Try restoring saved draft (personal stories only)
    let restored = false;
    if (!businessId) {
      try {
        const raw = localStorage.getItem(STORY_DRAFT_KEY);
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
            setStoryLayout(d.storyLayout || DEFAULT_STORY_LAYOUT);
            setStoryAudio(d.storyAudio || null);
            setHasPoll(Boolean(d.hasPoll));
            setPollQuestion(d.pollQuestion || '');
            setPollOptions(Array.isArray(d.pollOptions) && d.pollOptions.length >= 2 ? d.pollOptions : ['', '']);
            setLifeMode(d.lifeMode || '24h');
            restored = true;
          }
        }
      } catch {}
    }

    if (!restored) {
      setText('');
      setHasPoll(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setBgIndex(0);
      setBgStyle(PRESET_BACKGROUNDS[0].style);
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
      setCustomExpiresAt(formatLocalDateTimeInput(new Date(Date.now() + 48 * 60 * 60 * 1000)));
    }
  }, [isOpen, businessId, currentUser?.privacySettings]);

  // Autosave unfinished story as draft (debounced)
  useEffect(() => {
    if (!isOpen || businessId) return undefined;
    const hasContent = Boolean(
      !isHtmlEmpty(text) || storyMediaUrl || bgImageUrl || storyAudio?.url || hasPoll
    );
    const t = setTimeout(() => {
      try {
        if (!hasContent) {
          localStorage.removeItem(STORY_DRAFT_KEY);
          return;
        }
        localStorage.setItem(
          STORY_DRAFT_KEY,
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
            updatedAt: Date.now()
          })
        );
      } catch {}
    }, 450);
    return () => clearTimeout(t);
  }, [
    isOpen, businessId, text, bgStyle, bgImageUrl, textColor, textGradient,
    fontIndex, isBold, isItalic, storyMediaUrl, storyMediaType, storySpriteGrid,
    storyMediaAdjust, storyLayout, storyAudio, hasPoll, pollQuestion, pollOptions, lifeMode
  ]);

  const clearStoryDraft = () => {
    try { localStorage.removeItem(STORY_DRAFT_KEY); } catch {}
    setText('');
    setHasPoll(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setBgStyle(PRESET_BACKGROUNDS[0].style);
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

      const endpoint = businessId ? `/api/business/${businessId}/stories` : '/api/status';
      const requestBody = businessId
        ? {
            mediaType: 'text',
            text: getPlainTextFromHtml(cleanText) || cleanText,
            richText: cleanText,
            backgroundColor: bgStyle,
            style: payload.style,
            visibility: bizVisibility,
            hours:
              lifeMode === 'forever'
                ? 168
                : lifeMode === 'custom' && customExpiresAt
                  ? Math.max(1, Math.min(168, Math.round((new Date(customExpiresAt).getTime() - Date.now()) / 3600000)))
                  : 24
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

      if (!businessId) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-950/90 backdrop-blur-xl animate-in fade-in duration-200">
      <div
        className="w-full sm:max-w-[430px] h-[100dvh] sm:h-[710px] sm:rounded-[32px] overflow-hidden shadow-[0_28px_80px_-16px_rgba(0,0,0,0.9)] ring-1 ring-white/15 relative flex flex-col justify-between p-4 sm:p-5 transition-all duration-300"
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
        {/* Top Studio Bar */}
        <div className="space-y-1.5 text-white relative z-[70] min-w-0 pt-[env(safe-area-inset-top)]">
          {/* Header row: Close / Discard on left, + Text & Toggle Tools on right */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 inline-flex items-center justify-center bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/15 rounded-full transition active:scale-95 cursor-pointer shadow-md"
                title="Close (draft saved automatically)"
                aria-label="Close story editor"
              >
                <X className="w-4.5 h-4.5" />
              </button>
              {!businessId && canPublish && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Discard this story draft?')) clearStoryDraft();
                  }}
                  className="w-9 h-9 inline-flex items-center justify-center bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-rose-200 rounded-full transition cursor-pointer shadow-md"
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
                  className="h-9 px-3 rounded-full bg-accent bg-accent-hover text-white font-bold text-xs transition active:scale-95 cursor-pointer flex items-center gap-1 shadow-md border border-white/15"
                  title="Add a new movable text box with its own style"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Text</span>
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
                className={`w-9 h-9 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer backdrop-blur-md border shadow-md shrink-0 ${
                  showFormattingToolbars
                    ? 'bg-black/40 hover:bg-black/60 border-white/20 text-white'
                    : 'bg-accent bg-accent-hover border-accent text-white ring-2 ring-white/25 animate-pulse'
                }`}
                title={showFormattingToolbars ? 'Hide formatting tools' : 'Show formatting tools'}
              >
                {showFormattingToolbars ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Two clean grouped bars: Upload/Content vs Style (never overflows!) */}
          {showFormattingToolbars && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 animate-in fade-in zoom-in-95">
              {/* Group 1: Upload & Content */}
              <div className="flex items-center gap-0.5 bg-black/45 backdrop-blur-xl px-1.5 py-1 rounded-full border border-white/15 shadow-lg">
                {canStoryMedia && (
                  <button
                    type="button"
                    onClick={() => setActiveToolbar((prev) => (prev === 'media' ? 'none' : 'media'))}
                    className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer relative ${
                      activeToolbar === 'media' ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                    }`}
                    title="Attach Image(s) or Video (multi-image packs into 1 upload)"
                  >
                    <ImageIcon className="w-4 h-4" />
                    {storyMediaUrl && <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-accent ring-1 ring-black/60" />}
                  </button>
                )}

                {canStoryAudio && (
                  <button
                    type="button"
                    onClick={() => setActiveToolbar((prev) => (prev === 'audio' ? 'none' : 'audio'))}
                    className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer relative ${
                      activeToolbar === 'audio' ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                    }`}
                    title="Add Audio, Direct Sound URL, or YouTube Song"
                  >
                    <Music className="w-4 h-4" />
                    {storyAudio?.url && <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-accent ring-1 ring-black/60" />}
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
                  className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                    hasPoll ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                  }`}
                  title={hasPoll ? 'Remove Poll' : 'Add Poll to Active Layer'}
                >
                  <Vote className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveToolbar((prev) => (prev === 'layers' ? 'none' : 'layers'))}
                  className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                    activeToolbar === 'layers' ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                  }`}
                  title="Layers, Visibility &amp; Arrange"
                >
                  <Layers className="w-4 h-4" />
                </button>
              </div>

              {/* Group 2: Normal Style Controls */}
              <div className="flex items-center gap-0.5 bg-black/45 backdrop-blur-xl px-1.5 py-1 rounded-full border border-white/15 shadow-lg">
                <button
                  type="button"
                  onClick={() => setActiveToolbar((prev) => (prev === 'bg' ? 'none' : 'bg'))}
                  className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                    activeToolbar === 'bg' ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                  }`}
                  title="Story Background (Presets, Custom Gradient, Solid, Image)"
                >
                  <Palette className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveToolbar((prev) => (prev === 'text' ? 'none' : 'text'))}
                  className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                    activeToolbar === 'text' ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                  }`}
                  title="Text Color &amp; Gradient Options"
                >
                  <Sparkles className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={cycleFont}
                  className="p-1.5 hover:bg-white/20 rounded-full transition active:scale-95 text-white cursor-pointer"
                  title={activeTextLayer ? 'Change selected text box font' : 'Change Font Family'}
                >
                  <Type className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => updateActiveTextStyle({ bold: !activeTextBold })}
                  className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                    activeTextBold ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                  }`}
                  title={activeTextLayer ? 'Toggle Bold (selected text)' : 'Toggle Bold'}
                >
                  <Bold className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => updateActiveTextStyle({ italic: !activeTextItalic })}
                  className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                    activeTextItalic ? 'bg-accent text-white font-bold shadow-sm' : 'hover:bg-white/20 text-white'
                  }`}
                  title={activeTextLayer ? 'Toggle Italic (selected text)' : 'Toggle Italic'}
                >
                  <Italic className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Slide-down Toolbar: Background Gradients & Colors */}
        {activeToolbar === 'bg' && (
          <div className="absolute top-[116px] inset-x-4 z-[80] p-3 rounded-2xl bg-black/90 backdrop-blur-xl border border-white/20 shadow-2xl space-y-3 animate-in fade-in slide-in-from-top-2 text-white">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setCustomBgTab('presets')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    customBgTab === 'presets' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Presets ({PRESET_BACKGROUNDS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCustomBgTab('gradient')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    customBgTab === 'gradient' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Custom Gradient
                </button>
                <button
                  type="button"
                  onClick={() => setCustomBgTab('solid')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    customBgTab === 'solid' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Solid
                </button>
                {canBgImage && (
                  <button
                    type="button"
                    onClick={() => setCustomBgTab('image')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      customBgTab === 'image' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    Image
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveToolbar('none')}
                className="p-1 text-white/60 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Presets Grid */}
            {customBgTab === 'presets' && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-36 overflow-y-auto pr-1">
                {PRESET_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setBgStyle(bg.style)}
                    className={`h-9 rounded-xl flex items-center justify-center text-[9px] font-bold text-white shadow-xs transition transform hover:scale-105 active:scale-95 border ${
                      bgStyle === bg.style ? 'ring-2 ring-white border-white scale-105' : 'border-transparent opacity-85 hover:opacity-100'
                    }`}
                    style={{ background: bg.style }}
                  >
                    {bg.label}
                  </button>
                ))}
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
                    onClick={() => bgImageInputRef.current?.click()}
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

        {/* Slide-down Toolbar: Story Media (Multi-image Grid or Video) */}
        {activeToolbar === 'media' && canStoryMedia && (
          <div className="absolute top-[116px] inset-x-4 z-[80] p-3 rounded-2xl bg-black/90 backdrop-blur-xl border border-white/20 shadow-2xl space-y-2.5 animate-card-in text-white text-xs">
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
                onClick={() => storyMediaInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-accent bg-accent-hover disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {uploadingMedia ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                <span>Photo(s)</span>
              </button>
              <button
                type="button"
                disabled={uploadingMedia}
                onClick={() => storyVideoInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {uploadingMedia ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5 text-accent" />}
                <span>Video</span>
              </button>
            </div>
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

        {/* Slide-down Toolbar: Audio / Direct Sound URL / YouTube Song */}
        {activeToolbar === 'audio' && canStoryAudio && (
          <div className="absolute top-[116px] inset-x-4 z-[80] p-3 rounded-2xl bg-black/90 backdrop-blur-xl border border-white/20 shadow-2xl space-y-2.5 animate-card-in text-white text-xs">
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

        {/* Slide-down Toolbar: Text Color & Gradients */}
        {activeToolbar === 'text' && (
          <div className="absolute top-[116px] inset-x-4 z-[80] p-3 rounded-2xl bg-black/90 backdrop-blur-xl border border-white/20 shadow-2xl space-y-3 animate-in fade-in slide-in-from-top-2 text-white">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setCustomTextTab('presets')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                    customTextTab === 'presets' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Solid Colors
                </button>
                <button
                  type="button"
                  onClick={() => setCustomTextTab('gradients')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                    customTextTab === 'gradients' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Gradients
                </button>
                <button
                  type="button"
                  onClick={() => setCustomTextTab('custom_color')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                    customTextTab === 'custom_color' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Custom Color
                </button>
                <button
                  type="button"
                  onClick={() => setCustomTextTab('custom_gradient')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                    customTextTab === 'custom_gradient' ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  Custom Gradient
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveToolbar('none')}
                className="p-1 text-white/60 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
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

            {/* Preset Solid Colors */}
            {customTextTab === 'presets' && (
              <div className="flex items-center justify-start flex-wrap gap-2 py-1">
                {PRESET_TEXT_COLORS.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      updateActiveTextStyle({ textColor: col.value, textGradient: '' });
                    }}
                    className={`w-7 h-7 rounded-full shadow-xs transition transform hover:scale-110 active:scale-95 border flex items-center justify-center ${
                      activeTextColor === col.value && !activeTextGradient ? 'ring-2 ring-white border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ background: col.value }}
                    title={col.label}
                  >
                    {activeTextColor === col.value && !activeTextGradient && (
                      <Check className={`w-3 h-3 stroke-[3] ${col.value === '#ffffff' || col.value === '#facc15' ? 'text-black' : 'text-white'}`} />
                    )}
                  </button>
                ))}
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

        {/* Slide-down Toolbar: Layers, Full-Screen & Drag Arrange */}
        {activeToolbar === 'layers' && (
          <div className="absolute top-[116px] inset-x-4 z-[80] p-3 rounded-2xl bg-black/90 backdrop-blur-xl border border-white/20 shadow-2xl space-y-2.5 animate-card-in text-white text-xs">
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
          className="flex-1 flex flex-col justify-between my-2 relative z-10 isolate w-full min-h-0 overflow-hidden"
        >
          {error && (
            <div className="mb-2 px-3 py-1.5 bg-rose-900/80 text-rose-200 text-xs rounded-xl flex items-center space-x-1.5 border border-rose-700 shadow-sm animate-in shake shrink-0">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {storyMediaUrl && !isLayerHidden('media') && (() => {
            const isGrid = storyMediaType === 'image-grid' && storySpriteGrid?.tiles?.length > 1;
            const activeTile = isGrid ? storySpriteGrid.tiles[selectedTileIdx] || storySpriteGrid.tiles[0] : null;
            const activeAdj = isGrid
              ? { ...DEFAULT_ADJUST, ...(activeTile?.adjust || {}) }
              : { ...DEFAULT_ADJUST, ...storyMediaAdjust };
            const setAdj = (patch) => {
              if (isGrid) updateTileAdjust(selectedTileIdx, patch);
              else setStoryMediaAdjust((prev) => ({ ...prev, ...patch }));
            };

            const mPos = storyLayout.positions?.media || { x: 0, y: 0 };
            const mFull = Boolean(storyLayout.mediaFullScreen);
            const mFit = storyLayout.mediaFit === 'contain' ? 'contain' : 'cover';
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
                        : 'relative w-full rounded-2xl overflow-hidden bg-black/35 border border-white/15 shadow-lg'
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
                      <div className={`${mFull ? 'w-full h-full' : 'w-full h-[210px]'} overflow-hidden flex items-center justify-center bg-black/30`}>
                        <img
                          src={storyMediaUrl}
                          alt="Story preview"
                          draggable={false}
                          className={`${mFull ? (mFit === 'contain' ? 'max-w-full max-h-full object-contain' : 'w-full h-full object-cover') : 'max-w-full max-h-full object-contain'} transition-transform duration-100`}
                          style={{
                            transform: `translate(${storyMediaAdjust.x}%, ${storyMediaAdjust.y}%) scale(${storyMediaAdjust.scale}) rotate(${storyMediaAdjust.rotate}deg)`
                          }}
                        />
                      </div>
                    )}

                    {/* Quick overlay bar: Drag / Full Screen / Draw / Adjust / Remove */}
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-20">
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
                            className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/20 cursor-pointer transition"
                            title="Crop & adjust image (CSS · no re-upload)"
                          >
                            <Crop className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDrawModalOpen(true)}
                            className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/20 cursor-pointer transition"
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
                          className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/20 cursor-grab active:cursor-grabbing touch-none"
                          title="Drag to move media"
                        >
                          <Move className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setStoryLayout((prev) => ({ ...prev, mediaFullScreen: !prev.mediaFullScreen }))
                        }
                        className={`p-1.5 rounded-lg backdrop-blur-md border cursor-pointer transition ${
                          storyLayout.mediaFullScreen
                            ? 'bg-accent text-white border-accent'
                            : 'bg-black/60 text-white border-white/20 hover:bg-black/80'
                        }`}
                        title={storyLayout.mediaFullScreen ? 'Exit full screen' : 'Full screen image/video'}
                      >
                        {storyLayout.mediaFullScreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMediaAdjust((p) => !p)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold backdrop-blur-md border cursor-pointer flex items-center gap-1 transition ${
                          showMediaAdjust
                            ? 'bg-accent text-white border-accent'
                            : 'bg-black/60 text-white border-white/20 hover:bg-black/80'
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
            return (
              <div
                key={layer.id}
                onPointerDown={(e) => {
                  if (isEditing && e.target?.tagName === 'INPUT') return;
                  startExtraTextDrag(layer, e);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedTextId(layer.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setSelectedTextId(layer.id);
                  setEditingTextId(layer.id);
                }}
                className={`absolute left-1/2 top-1/2 min-w-[130px] max-w-[85%] px-3 py-2 rounded-xl cursor-grab active:cursor-grabbing touch-none transition ${
                  isSel
                    ? 'ring-2 ring-white bg-black/45 backdrop-blur-sm shadow-xl'
                    : 'hover:ring-1 hover:ring-white/40 bg-black/20'
                }`}
                style={{
                  zIndex: getLayerZ(layer.id),
                  transform: `translate3d(calc(-50% + ${layer.x || 0}px), calc(-50% + ${layer.y || 0}px), 0)`
                }}
              >
                {isSel && (
                  <div className="absolute -top-7 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-black/80 backdrop-blur-md border border-white/20 shadow-lg z-[5]">
                    <button
                      type="button"
                      onPointerDown={(e) => startExtraTextDrag(layer, e)}
                      className="p-1 rounded text-white/90 hover:bg-white/20 cursor-grab active:cursor-grabbing touch-none"
                      title="Drag to move anywhere"
                    >
                      <Move className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingTextId((prev) => (prev === layer.id ? null : layer.id));
                      }}
                      className={`p-1 rounded cursor-pointer transition ${
                        isEditing ? 'bg-accent text-white' : 'text-white/90 hover:bg-white/20'
                      }`}
                      title={isEditing ? 'Done typing (drag mode)' : 'Edit text'}
                    >
                      <Type className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveToolbar('text');
                      }}
                      className="p-1 rounded bg-accent text-white shadow cursor-pointer"
                      title="Style this text box"
                    >
                      <Sparkles className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveTextLayer(layer.id);
                      }}
                      className="p-1 rounded bg-rose-600/90 hover:bg-rose-500 text-white shadow cursor-pointer"
                      title="Delete text box"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <input
                  type="text"
                  value={layer.text}
                  readOnly={!isEditing}
                  autoFocus={isEditing}
                  onFocus={() => {
                    if (layer.text === 'Tap to edit') {
                      setStoryLayout((prev) => ({
                        ...prev,
                        textLayers: (prev.textLayers || []).map((t) =>
                          t.id === layer.id ? { ...t, text: '' } : t
                        )
                      }));
                    }
                  }}
                  onBlur={() => {
                    if (editingTextId === layer.id) setEditingTextId(null);
                  }}
                  onChange={(e) =>
                    setStoryLayout((prev) => ({
                      ...prev,
                      textLayers: (prev.textLayers || []).map((t) =>
                        t.id === layer.id ? { ...t, text: e.target.value } : t
                      )
                    }))
                  }
                  placeholder={isEditing ? 'Type your text...' : 'Double-tap to edit'}
                  className={`w-full bg-transparent text-center outline-none placeholder-white/50 ${
                    isEditing ? 'cursor-text select-text' : 'cursor-grab active:cursor-grabbing select-none pointer-events-none'
                  } ${fontObj.class}`}
                  style={{
                    fontSize: `${layer.fontSize || 22}px`,
                    ...getStoryTextStyle({
                      textColor: layer.textColor || '#ffffff',
                      textGradient: layer.textGradient || '',
                      bold: Boolean(layer.bold),
                      italic: Boolean(layer.italic)
                    })
                  }}
                />
              </div>
            );
          })}

          {hasPoll && !isLayerHidden('poll') && (
            <div
              onPointerDown={(e) => handleLayerContainerPointerDown('poll', e)}
              className="w-full mt-2.5 p-3.5 bg-black/60 backdrop-blur-md rounded-2xl border border-white/20 space-y-2.5 animate-in fade-in zoom-in-95 shadow-xl max-h-[260px] overflow-y-auto no-scrollbar shrink-0 relative cursor-grab active:cursor-grabbing touch-none"
              style={{
                zIndex: getLayerZ('poll'),
                order: getLayerFlexOrder('poll'),
                transform: `translate3d(${storyLayout.positions?.poll?.x || 0}px, ${storyLayout.positions?.poll?.y || 0}px, 0)`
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
                  <Vote className="w-4 h-4 text-purple-300" />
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
          {/* Top-level Movable Floating Media Adjust Panel (never clipped, sliders never hijacked!) */}
          {storyMediaUrl && showMediaAdjust && (() => {
            const isGrid = storyMediaType === 'image-grid' && storySpriteGrid?.tiles?.length > 1;
            const activeTile = isGrid ? storySpriteGrid.tiles[selectedTileIdx] || storySpriteGrid.tiles[0] : null;
            const activeAdj = isGrid
              ? { ...DEFAULT_ADJUST, ...(activeTile?.adjust || {}) }
              : { ...DEFAULT_ADJUST, ...storyMediaAdjust };
            const setAdj = (patch) => {
              if (isGrid) updateTileAdjust(selectedTileIdx, patch);
              else setStoryMediaAdjust((prev) => ({ ...prev, ...patch }));
            };
            const mFull = Boolean(storyLayout.mediaFullScreen);
            const mFit = storyLayout.mediaFit === 'contain' ? 'contain' : 'cover';

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-3 inset-x-2 z-[90] p-2.5 rounded-2xl bg-black/85 backdrop-blur-xl border border-white/25 shadow-2xl space-y-2 text-[10px] text-white pointer-events-auto animate-card-in"
                style={{
                  transform: `translate3d(${adjustPanelPos.x}px, ${adjustPanelPos.y}px, 0)`
                }}
              >
                {/* Dedicated drag handle header */}
                <div
                  onPointerDown={startAdjustPanelDrag}
                  className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/15 cursor-grab active:cursor-grabbing touch-none select-none"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold text-white/95">
                    <Move className="w-3 h-3 text-accent" />
                    <span>Adjust Media (Drag Header)</span>
                  </span>
                  <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
                    {mFull && !isGrid && (
                      <>
                        <button
                          type="button"
                          onClick={() => setStoryLayout((prev) => ({ ...prev, mediaFit: 'cover' }))}
                          className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition ${
                            mFit === 'cover' ? 'bg-accent text-white' : 'bg-white/10 text-white/75 hover:bg-white/20'
                          }`}
                        >
                          Cover
                        </button>
                        <button
                          type="button"
                          onClick={() => setStoryLayout((prev) => ({ ...prev, mediaFit: 'contain' }))}
                          className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition ${
                            mFit === 'contain' ? 'bg-accent text-white' : 'bg-white/10 text-white/75 hover:bg-white/20'
                          }`}
                        >
                          Fit
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowMediaAdjust(false)}
                      className="p-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer"
                      title="Close adjust panel"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {isGrid && (
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1 border-b border-white/10" onPointerDown={(e) => e.stopPropagation()}>
                    {storySpriteGrid.tiles.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedTileIdx(idx)}
                        className={`px-2 py-0.5 rounded-md font-bold shrink-0 cursor-pointer ${
                          idx === selectedTileIdx
                            ? 'bg-accent text-white'
                            : 'bg-white/10 text-white/70 hover:bg-white/20'
                        }`}
                      >
                        Photo {idx + 1}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2" onPointerDown={(e) => e.stopPropagation()}>
                  <label className="space-y-0.5">
                    <span className="flex justify-between text-white/80">
                      <span>Size</span><span>{Math.round(activeAdj.scale * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0.3"
                      max="3.5"
                      step="0.05"
                      value={activeAdj.scale}
                      onChange={(e) => setAdj({ scale: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="flex justify-between text-white/80">
                      <span>X</span><span>{activeAdj.x}%</span>
                    </span>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      step="1"
                      value={activeAdj.x}
                      onChange={(e) => setAdj({ x: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="flex justify-between text-white/80">
                      <span>Y</span><span>{activeAdj.y}%</span>
                    </span>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      step="1"
                      value={activeAdj.y}
                      onChange={(e) => setAdj({ y: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between pt-0.5 flex-wrap gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setAdj({ rotate: (activeAdj.rotate + 90) % 360 })}
                    className="px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 font-semibold cursor-pointer"
                  >
                    Rotate 90° ({activeAdj.rotate}°)
                  </button>
                  {isGrid && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={selectedTileIdx <= 0}
                        onClick={() => moveGridTile(selectedTileIdx, -1)}
                        className="p-1 rounded-md bg-white/15 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                        title="Move photo left"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={selectedTileIdx >= storySpriteGrid.tiles.length - 1}
                        onClick={() => moveGridTile(selectedTileIdx, 1)}
                        className="p-1 rounded-md bg-white/15 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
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
                    className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white/85 font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            );
          })()}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/15 relative z-[70] select-none">
          <div className="flex items-center gap-1.5 flex-wrap">
            {businessId ? (
              <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-black/40 rounded-xl text-white text-xs font-medium border border-white/20">
                <Users className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <select
                  value={bizVisibility}
                  onChange={(e) => setBizVisibility(e.target.value)}
                  className="bg-transparent text-white text-xs font-medium focus:outline-none cursor-pointer"
                >
                  <option value="only_customers" className="bg-slate-900 text-white">Only Customers</option>
                  <option value="customers_and_staff" className="bg-slate-900 text-white">Customers &amp; Staff</option>
                  <option value="staff" className="bg-slate-900 text-white">Staff Only</option>
                  <option value="public" className="bg-slate-900 text-white">Public (All)</option>
                </select>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPrivacySheetOpen(true)}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-black/35 hover:bg-black/50 rounded-xl text-white text-xs font-medium border border-white/20 transition cursor-pointer active:scale-95 shadow-sm"
              >
                {audience === 'everyone' ? (
                  <Globe className="w-3.5 h-3.5 text-indigo-300" />
                ) : audience === 'custom' ? (
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-emerald-300" />
                )}
                <span className="truncate max-w-[140px]">{privacyLabel}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLifeSheetOpen(true)}
              className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-black/35 hover:bg-black/50 rounded-xl text-white text-xs font-medium border border-white/20 transition cursor-pointer active:scale-95 shadow-sm"
              title="Set how long this story stays visible"
            >
              {lifeMode === 'forever' ? (
                <InfinityIcon className="w-3.5 h-3.5 text-fuchsia-300" />
              ) : lifeMode === 'custom' ? (
                <Calendar className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-sky-300" />
              )}
              <span>
                {lifeMode === 'forever'
                  ? 'Until Deleted'
                  : lifeMode === 'custom'
                  ? 'Custom Date'
                  : '24h'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePublish}
            disabled={loading || publishInFlightRef.current || !canPublish}
            className={`flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white font-bold text-xs rounded-full shadow-lg shadow-indigo-950/40 border border-white/20 transition shrink-0 ${
              loading || publishInFlightRef.current || !canPublish
                ? 'opacity-40 cursor-not-allowed pointer-events-none'
                : 'hover:brightness-110 active:scale-95 cursor-pointer'
            }`}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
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
                        className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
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
            className="pulse-adaptive-surface absolute inset-0 z-50 bg-white/98 dark:bg-slate-950/98 backdrop-blur-2xl rounded-3xl p-5 flex flex-col justify-between animate-in slide-in-from-right duration-200 text-slate-900 dark:text-white"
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
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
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

      <ImageCropModal
        isOpen={cropState.isOpen}
        onClose={closeCropModal}
        imageSrc={cropState.src}
        initialAspectRatio="9:16"
        token={token}
        uploadEndpoint="/api/users/upload"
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
