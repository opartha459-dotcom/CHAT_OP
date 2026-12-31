import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Paperclip,
  Smile,
  X,
  File,
  AlertCircle,
  BarChart2,
  Mic,
  Loader2,
  ImageIcon,
  Pen,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Palette,
  Highlighter,
  Type,
  Sparkles,
  Code,
  Link2,
  RemoveFormatting
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useSocket } from '../../context/SocketContext';
import { CreatePollModal } from './CreatePollModal';
import { VoiceRecorder } from './VoiceRecorder';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { useMaintenance } from '../../context/MaintenanceContext';
import { packImagesIntoSprite } from '../../utils/imageSpritePacker';
import { ImageDrawModal } from '../common/ImageDrawModal';
import { VideoTrimCropModal } from '../common/VideoTrimCropModal';
import { MediaLibraryModal, mediaLibraryItemToFile } from '../common/MediaLibraryModal';
import { sanitizeStoryHtml, getPlainTextFromHtml } from '../../utils/storyRichText';

const EMOJI_LIST = [
  '😀', '😂', '😍', '🥳', '😎', '👍', '🔥', '🎉',
  '❤️', '🙏', '💯', '✨', '🚀', '👏', '🤔', '🤝',
  '💡', '⚡', '🌟', '💪', '🙌', '🤩', '🎯', '🌈'
];

// Client-side mirror of server upload security policy (blocks scripts, HTML, SVG, executables)
const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.html', '.htm', '.xhtml', '.svg', '.svgz', '.xml', '.xslt',
  '.php', '.php3', '.php4', '.php5', '.phtml', '.phar',
  '.py', '.pyc', '.pyo', '.rb', '.pl', '.cgi',
  '.sh', '.bash', '.zsh', '.bat', '.cmd', '.ps1', '.psm1',
  '.vbs', '.vbe', '.wsf', '.wsh', '.hta',
  '.exe', '.dll', '.sys', '.msi', '.com', '.scr', '.pif', '.lnk', '.reg',
  '.jar', '.war', '.class', '.apk', '.ipa', '.jsp', '.asp', '.aspx',
  '.iso', '.dmg', '.app', '.deb', '.rpm', '.run', '.bin', '.env'
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif']);
const ALLOWED_FILE_EXTENSIONS = new Set([
  '.mp4', '.webm', '.mov', '.m4v', '.ogv',
  '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.csv', '.txt', '.rtf', '.zip'
]);

const getFileExt = (name = '') => {
  const lower = String(name).trim().toLowerCase();
  const idx = lower.lastIndexOf('.');
  return idx >= 0 ? lower.slice(idx) : '';
};

const isDangerousFile = (file) => {
  const name = String(file?.name || '').trim().toLowerCase();
  const mime = String(file?.type || '').trim().toLowerCase();
  const ext = getFileExt(name);
  if (!ext || BLOCKED_UPLOAD_EXTENSIONS.has(ext)) return true;
  if (mime === 'image/svg+xml' || mime === 'text/html' || mime.includes('javascript') || mime.includes('php') || mime.includes('msdownload')) {
    return true;
  }
  const parts = name.split('.');
  if (parts.length > 2) {
    for (let i = 1; i < parts.length - 1; i++) {
      if (BLOCKED_UPLOAD_EXTENSIONS.has(`.${parts[i]}`)) return true;
    }
  }
  return false;
};

// ─── Image compression via Canvas ───────────────────────────────────────────
// Resizes to max 1600px on the longest side and re-encodes as JPEG at 82%
// quality. Falls back to the original File if anything goes wrong.
const MAX_IMG_PX = 1600;
const IMG_QUALITY = 0.82;

async function compressImage(file) {
  return new Promise((resolve) => {
    const blobUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(blobUrl);

      let { naturalWidth: w, naturalHeight: h } = img;
      const max = MAX_IMG_PX;

      if (w <= max && h <= max) {
        // Already small enough — skip re-encoding to avoid quality loss
        return resolve(file);
      }

      const scale = Math.min(max / w, max / h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file); // fallback
          const compressed = new File(
            [blob],
            file.name.replace(/\.[^.]+$/, '.jpg'),
            { type: 'image/jpeg', lastModified: Date.now() }
          );
          // Only use compressed version if it's actually smaller
          resolve(compressed.size < file.size ? compressed : file);
        },
        'image/jpeg',
        IMG_QUALITY
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(blobUrl);
      resolve(file); // fallback: original
    };

    img.src = blobUrl;
  });
}

// ─── Upload a File to the server ─────────────────────────────────────────────
async function uploadFile(file, token, { durationSeconds = 0 } = {}) {
  const formData = new FormData();
  formData.append('file', file);
  if (durationSeconds > 0) {
    formData.append('durationSeconds', String(durationSeconds));
  }
  const qs = new URLSearchParams({ scope: 'user' });
  if (durationSeconds > 0) qs.set('durationSeconds', String(durationSeconds));

  const res = await fetch(`/api/users/upload?${qs.toString()}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
    body: formData
  });

  const data = await res.json();
  if (!data.success) throw new Error(data.message || 'Upload failed');
  return data; // { fileUrl, fileName, fileSize, fileMimeType }
}

// ─── Derive messageType from MIME ────────────────────────────────────────────
function mimeToType(mime = '') {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'file';
}

// ─── Component ───────────────────────────────────────────────────────────────
export const MessageInput = () => {
  const { user, token } = useAuth();
  const { activeConversation, replyMessage, setReplyMessage, sendMessage } = useChat();
  const { sendTypingStart, sendTypingStop } = useSocket();
  const { featureFlags } = useFeatureFlags();
  const { isFeatureInMaintenance } = useMaintenance();

  const [text, setText] = useState('');

  // pendingFile: local File object + object-URL preview — NOT yet uploaded
  const [pendingFile, setPendingFile] = useState(null);
  // { file: File, previewUrl: string, name: string, type: string (image|video|audio|file) }

  const [sending, setSending] = useState(false);  // upload + send in progress
  const [activeUpload, setActiveUpload] = useState(null); // { name, previewUrl, stage }
  const [sendError, setSendError] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [formatBar, setFormatBar] = useState({ show: false, menu: 'none' });
  const savedRangeRef = useRef(null);
  const [isTyping, setIsTyping] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [drawTarget, setDrawTarget] = useState(null); // { src, name, gridIndex }
  const [videoTrimFile, setVideoTrimFile] = useState(null);
  const [mediaLibOpen, setMediaLibOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null); // null = hidden, string = active query after @

  const imageInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Clean up object-URLs to avoid memory leaks
  const revokePending = useCallback(() => {
    if (pendingFile?.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(pendingFile.previewUrl);
    }
    if (Array.isArray(pendingFile?.previewUrls)) {
      pendingFile.previewUrls.forEach((u) => {
        if (u?.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    }
  }, [pendingFile]);

  const clearComposer = useCallback(() => {
    setText('');
    if (textareaRef.current) textareaRef.current.innerHTML = '';
    savedRangeRef.current = null;
    setFormatBar({ show: false, menu: 'none' });
  }, []);

  // Reset everything when conversation changes
  useEffect(() => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    setIsTyping(false);
    clearComposer();
    revokePending();
    setPendingFile(null);
    setSendError('');
    setIsRecordingVoice(false);
  }, [activeConversation?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Group permission check
  const isGroup = activeConversation?.type === 'group';
  const onlyAdminsCanMessage = isGroup && activeConversation?.groupDetails?.onlyAdminsCanMessage;
  const isOwner = isGroup && activeConversation?.groupDetails?.owner?.toString() === user?._id?.toString();
  const isAdmin = isGroup && activeConversation?.groupDetails?.admins?.some((a) => a.toString() === user?._id?.toString());
  const canSend = !onlyAdminsCanMessage || isOwner || isAdmin;

  const isChatInMaintenance = isFeatureInMaintenance('chat') && user?.role !== 'admin';
  const isChatDisabled = (featureFlags.chatEnabled === false || isChatInMaintenance) && user?.role !== 'admin';

  const readComposerPayload = () => {
    const el = textareaRef.current;
    if (!el) return { plain: '', payload: '' };
    const plain = (el.innerText || el.textContent || '').replace(/\u00a0/g, ' ').trim();
    if (!plain) return { plain: '', payload: '' };
    const rawHtml = el.innerHTML || '';
    const hasFormatTags = /<(?:b|strong|i|em|u|s|strike|font|span|a|code)(?:\s|>)/i.test(rawHtml);
    if (!hasFormatTags) {
      return { plain, payload: plain };
    }
    // Convert <font color="..."> to safe <span style="color:..."> and sanitize strictly
    const normalized = rawHtml
      .replace(/<strike>/gi, '<s>')
      .replace(/<\/strike>/gi, '</s>')
      .replace(/<font[^>]*color=["']?([^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/font>/gi, '<span style="color:$1">$2</span>');
    const cleanHtml = sanitizeStoryHtml(normalized).trim();
    return { plain, payload: cleanHtml || plain };
  };

  // ── Typing indicator ───────────────────────────────────────────────────────
  const handleInputChange = () => {
    const el = textareaRef.current;
    const plain = el ? (el.innerText || el.textContent || '') : '';
    setText(plain);

    // Detect @mention token at end of text
    const mMatch = plain.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);
    if (mMatch) setMentionQuery(mMatch[1].toLowerCase());
    else setMentionQuery(null);
    if (activeConversation && !isTyping) {
      setIsTyping(true);
      sendTypingStart(activeConversation._id);
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      if (activeConversation) sendTypingStop(activeConversation._id);
    }, 2000);
  };

  // Strip scripts/HTML on paste — plain text only
  const handlePaste = (e) => {
    e.preventDefault();
    const plainText = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    if (!plainText) return;
    document.execCommand('insertText', false, plainText);
    handleInputChange();
  };

  const insertEmoji = (emoji) => {
    const el = textareaRef.current;
    if (el) {
      el.focus();
      try {
        document.execCommand('insertText', false, emoji);
      } catch {
        el.innerText = (el.innerText || '') + emoji;
      }
      handleInputChange();
    } else {
      setText((prev) => prev + emoji);
    }
  };

  // ── Image(s) selected → multi-image grid preview (no upload yet) ──────────
  const handleImageChange = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    const validImages = [];
    for (const f of selected) {
      const ext = getFileExt(f.name);
      if (isDangerousFile(f) || !ALLOWED_IMAGE_EXTENSIONS.has(ext) || (f.type && !f.type.startsWith('image/'))) {
        setSendError('Security block: only safe raster images (JPG, PNG, WEBP, GIF) are allowed. Scripts and SVGs are blocked.');
        return;
      }
      validImages.push(f);
    }

    revokePending();
    setSendError('');

    if (validImages.length >= 2) {
      const capped = validImages.slice(0, 12);
      const previewUrls = capped.map((f) => URL.createObjectURL(f));
      setPendingFile({
        files: capped,
        previewUrls,
        previewUrl: previewUrls[0],
        name: `${capped.length} photos (1 grid upload)`,
        type: 'image-grid',
        count: capped.length
      });
      return;
    }

    const file = validImages[0];
    setPendingFile({ file, previewUrl: URL.createObjectURL(file), name: file.name, type: 'image' });
  };

  // ── File selected → safe documents / audio / video only ───────────────────
  const handleFileChange = (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;

    const ext = getFileExt(file.name);
    if (isDangerousFile(file) || !ALLOWED_FILE_EXTENSIONS.has(ext)) {
      setSendError('Security block: scripts, HTML, SVG, and executable files cannot be uploaded. Use PDF, Office docs, TXT, CSV, ZIP, audio, or video.');
      return;
    }

    const nextType = mimeToType(file.type);
    if (nextType === 'video') {
      setSendError('');
      setVideoTrimFile(file);
      return;
    }

    revokePending();
    setSendError('');
    setPendingFile({
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      type: nextType
    });
  };

  // ── Voice sent callback (VoiceRecorder already uploaded) ──────────────────
  const handleVoiceSent = async ({ url, name, size, mimeType }) => {
    setIsRecordingVoice(false);
    await sendMessage({
      content: '🎙️ Voice note',
      fileUrl: url,
      fileName: name,
      fileSize: size,
      fileMimeType: mimeType,
      messageType: 'audio'
    });
  };

  // ── WYSIWYG Selection Formatting (no raw HTML tags shown in chat box) ──────
  const handleTextSelect = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setFormatBar((prev) => (prev.show ? { show: false, menu: 'none' } : prev));
      return;
    }
    const range = sel.getRangeAt(0);
    if (!el.contains(range.commonAncestorContainer)) return;
    const selectedText = sel.toString();
    if (selectedText && selectedText.trim().length > 0) {
      savedRangeRef.current = range.cloneRange();
      setFormatBar((prev) => ({ show: true, menu: prev.show ? prev.menu : 'none' }));
    } else {
      setFormatBar((prev) => (prev.show ? { show: false, menu: 'none' } : prev));
    }
  }, []);

  // Listen to native selectionchange so mouse drag, double-click, touch handles & Shift+Arrow ALL trigger the popup
  useEffect(() => {
    const onSelectionChange = () => handleTextSelect();
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [handleTextSelect]);

  const restoreSavedSelection = () => {
    const el = textareaRef.current;
    if (!el) return false;
    el.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
      return true;
    }
    return false;
  };

  const applyChatCommand = (command, value = null) => {
    if (!restoreSavedSelection()) return;
    try {
      document.execCommand('styleWithCSS', false, true);
    } catch {}
    document.execCommand(command, false, value);
    // Keep selection range updated after command
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
    handleInputChange();
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  // Wrap ONLY the exact selected text inside a clean inline tag/style (never touches unselected text)
  const wrapSelectionWithStyle = (styleMap = {}, tagName = 'span', attrs = {}) => {
    if (!restoreSavedSelection()) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const el = textareaRef.current;
    if (!el || !el.contains(range.commonAncestorContainer)) return;

    const wrapper = document.createElement(tagName);
    Object.entries(styleMap).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        wrapper.style[k] = v;
      }
    });
    Object.entries(attrs).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        wrapper.setAttribute(k, v);
      }
    });

    try {
      const frag = range.extractContents();
      wrapper.appendChild(frag);
      range.insertNode(wrapper);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(wrapper);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
    } catch {
      return;
    }
    handleInputChange();
  };

  const applyChatColor = (hex) => {
    wrapSelectionWithStyle({ color: hex });
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  const applyChatHighlight = (bgHex) => {
    wrapSelectionWithStyle({
      backgroundColor: bgHex,
      color: '#0f172a',
      padding: '1px 5px',
      borderRadius: '6px'
    });
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  const applyChatFontSize = (px) => {
    wrapSelectionWithStyle({ fontSize: px, lineHeight: '1.35' });
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  const applyChatStylePreset = (preset) => {
    if (preset === 'glow') {
      wrapSelectionWithStyle({
        textShadow: '0 0 8px rgba(168,85,247,0.9), 0 0 18px rgba(99,102,241,0.7)',
        fontWeight: '700'
      });
    } else if (preset === 'gradient') {
      wrapSelectionWithStyle({
        backgroundImage: 'linear-gradient(90deg, #a78bfa, #f472b6, #38bdf8)',
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
        fontWeight: '800'
      });
    } else if (preset === 'pill') {
      wrapSelectionWithStyle({
        backgroundColor: 'rgba(139,92,246,0.28)',
        border: '1px solid rgba(167,139,250,0.6)',
        color: '#f5f3ff',
        padding: '1px 7px',
        borderRadius: '9999px',
        fontWeight: '600'
      });
    } else if (preset === 'shadow') {
      wrapSelectionWithStyle({
        textShadow: '2px 2px 0 rgba(0,0,0,0.65)',
        fontWeight: '700'
      });
    } else if (preset === 'outline') {
      wrapSelectionWithStyle({
        WebkitTextStroke: '0.6px #e2e8f0',
        color: 'transparent',
        fontWeight: '800'
      });
    } else if (preset === 'neon') {
      wrapSelectionWithStyle({
        color: '#22d3ee',
        textShadow: '0 0 6px rgba(34,211,238,0.95), 0 0 14px rgba(34,211,238,0.75)',
        fontWeight: '700'
      });
    }
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  const applyChatCode = () => {
    wrapSelectionWithStyle(
      {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        backgroundColor: 'rgba(15,23,42,0.55)',
        color: '#67e8f9',
        padding: '1px 5px',
        borderRadius: '5px',
        fontSize: '0.9em'
      },
      'code'
    );
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  const applyChatLink = () => {
    if (!restoreSavedSelection()) return;
    const raw = window.prompt('Enter URL (https://...)');
    if (!raw || !raw.trim()) return;
    const href = /^https?:\/\/|^mailto:|^tel:/i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
    wrapSelectionWithStyle(
      {
        textDecoration: 'underline',
        color: '#38bdf8',
        fontWeight: '600'
      },
      'a',
      { href, target: '_blank', rel: 'noopener noreferrer' }
    );
    setFormatBar((prev) => ({ ...prev, menu: 'none' }));
  };

  const clearChatFormat = () => {
    if (!restoreSavedSelection()) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const plain = sel.toString();
    document.execCommand('removeFormat', false, null);
    document.execCommand('unlink', false, null);
    // Also strip any wrapper spans around the exact selection
    if (plain) {
      document.execCommand('insertText', false, plain);
    }
    handleInputChange();
    setFormatBar({ show: false, menu: 'none' });
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!canSend || sending) return;

    const { plain: trimmedText, payload: sanitizedPayload } = readComposerPayload();
    if (!trimmedText && !pendingFile) return;

    // Capture and immediately clear the input so the UI feels instant
    const capturedText = sanitizedPayload;
    const capturedFile = pendingFile;

    // Keep preview URL alive until upload completes so the live uploading card stays visible
    const previewToKeep =
      capturedFile?.previewUrl ||
      (Array.isArray(capturedFile?.previewUrls) ? capturedFile.previewUrls[0] : null);
    const urlsToRevoke = [];
    if (capturedFile?.previewUrl) urlsToRevoke.push(capturedFile.previewUrl);
    if (Array.isArray(capturedFile?.previewUrls)) {
      capturedFile.previewUrls.forEach((u) => {
        if (u && !urlsToRevoke.includes(u)) urlsToRevoke.push(u);
      });
    }

    clearComposer();
    setPendingFile(null);
    setShowEmojis(false);
    setSendError('');
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    setIsTyping(false);
    if (activeConversation) sendTypingStop(activeConversation._id);

    if (!capturedFile) {
      // Text-only: instant path (no upload needed)
      try {
        await sendMessage({ content: capturedText, messageType: 'text' });
      } catch (err) {
        console.error('Send error:', err);
        setSendError('Failed to send message.');
      }
      return;
    }

    // File path: keep instant preview visible with live progress status while uploading & sending together
    setSending(true);
    setActiveUpload({
      name: capturedFile.name || 'Media',
      previewUrl: previewToKeep,
      type: capturedFile.type,
      stage: capturedFile.type === 'image-grid' ? 'Preparing collage...' : capturedFile.type === 'image' ? 'Optimizing & uploading...' : 'Uploading...'
    });
    try {
      let fileToUpload = capturedFile.file;
      let spriteGrid = null;

      if (capturedFile.type === 'image-grid' && Array.isArray(capturedFile.files)) {
        const packed = await packImagesIntoSprite(capturedFile.files);
        fileToUpload = packed.file;
        spriteGrid = packed.spriteGrid;
        setActiveUpload((prev) => prev ? { ...prev, stage: 'Uploading collage...' } : prev);
      } else if (capturedFile.type === 'image') {
        fileToUpload = await compressImage(capturedFile.file);
        setActiveUpload((prev) => prev ? { ...prev, stage: 'Uploading photo...' } : prev);
      }

      const uploadResult = await uploadFile(fileToUpload, token, {
        durationSeconds: capturedFile.durationSeconds || 0
      });

      setActiveUpload((prev) => prev ? { ...prev, stage: 'Sending...' } : prev);
      await sendMessage({
        content: capturedText,
        fileUrl: uploadResult.fileUrl,
        fileName: uploadResult.fileName,
        fileSize: uploadResult.fileSize,
        fileMimeType: uploadResult.fileMimeType,
        spriteGrid,
        messageType: spriteGrid ? 'image' : mimeToType(uploadResult.fileMimeType)
      });
    } catch (err) {
      console.error('Upload/send error:', err);
      setSendError(err.message || 'Failed to send. Please try again.');
    } finally {
      urlsToRevoke.forEach((u) => {
        try { URL.revokeObjectURL(u); } catch {}
      });
      setActiveUpload(null);
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // ── Guards ─────────────────────────────────────────────────────────────────
  if (isChatDisabled) {
    return (
      <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400 select-none">
        <span className="inline-flex items-center space-x-1.5 font-medium text-amber-500 dark:text-amber-400">
          <AlertCircle className="w-4 h-4" />
          <span>
            {isChatInMaintenance
              ? 'Chat & Messaging is temporarily unavailable due to scheduled maintenance.'
              : 'Chat messaging is temporarily disabled by administrators.'}
          </span>
        </span>
      </div>
    );
  }

  if (!canSend) {
    return (
      <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 flex items-center justify-center space-x-2">
        <AlertCircle className="w-4 h-4 text-amber-500" />
        <span>Only administrators can send messages in this group.</span>
      </div>
    );
  }

  const hasPendingContent = text.trim() || pendingFile;

  return (
    <div className="p-2 sm:p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 select-none w-full min-w-0">

      {/* Reply banner */}
      {replyMessage && (
        <div className="flex items-center justify-between gap-2 p-2 mb-2 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-xl border border-indigo-200/70 dark:border-indigo-900/60 text-xs animate-card-in min-w-0">
          <div className="truncate min-w-0 flex-1">
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              Replying to {replyMessage.sender?.nickname || replyMessage.sender?.username}:{' '}
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {replyMessage.content ? getPlainTextFromHtml(replyMessage.content) : 'Attachment'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setReplyMessage(null)}
            className="p-1 text-slate-400 hover:text-rose-500 rounded-lg shrink-0 cursor-pointer"
            aria-label="Cancel reply"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Send error banner */}
      {sendError && (
        <div className="flex items-center justify-between gap-2 p-2 mb-2 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900 text-xs animate-card-in min-w-0">
          <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{sendError}</span>
          </div>
          <button type="button" onClick={() => setSendError('')} className="p-0.5 text-rose-400 hover:text-rose-600 shrink-0 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Uploading / compressing indicator */}
      {sending && (
        <div className="flex items-center gap-2 p-2 mb-2 bg-indigo-50 dark:bg-indigo-950/30 rounded-xl border border-indigo-200 dark:border-indigo-900/60 text-xs text-indigo-600 dark:text-indigo-400 animate-card-in">
          <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
          <span>Compressing &amp; uploading…</span>
        </div>
      )}

      {/* File preview chip (local blob — not yet uploaded) */}
      {pendingFile && (
        <div className="flex items-center gap-2 p-2 mb-2 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-900/60 text-xs w-fit max-w-full sm:max-w-sm animate-card-in min-w-0">
          {pendingFile.type === 'image-grid' ? (
            <div className="grid grid-cols-2 gap-0.5 w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-slate-900">
              {pendingFile.previewUrls.slice(0, 4).map((url, idx) => (
                <img key={idx} src={url} alt="" className="w-full h-full object-cover" />
              ))}
            </div>
          ) : pendingFile.type === 'image' ? (
            <img
              src={pendingFile.previewUrl}
              alt="preview"
              className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
            />
          ) : pendingFile.type === 'video' ? (
            <video
              src={pendingFile.previewUrl}
              className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
              muted
            />
          ) : (
            <File className="w-5 h-5 text-emerald-500 flex-shrink-0" />
          )}
          <div className="flex flex-col min-w-0 flex-1">
            <span className="truncate max-w-[180px] font-medium text-slate-800 dark:text-slate-200">
              {pendingFile.name}
            </span>
            <span className="text-[10px] text-slate-400">
              {pendingFile.type === 'image-grid'
                ? `${pendingFile.count} photos packed into 1 single upload`
                : `${Math.round(pendingFile.file.size / 1024)} KB${pendingFile.type === 'image' ? ' · will be compressed' : ''}`}
            </span>
          </div>
          {(pendingFile.type === 'image' || pendingFile.type === 'image-grid') && (
            <button
              type="button"
              onClick={() => {
                if (pendingFile.type === 'image-grid') {
                  setDrawTarget({
                    src: pendingFile.previewUrls[0],
                    name: pendingFile.files[0]?.name || 'photo-1.jpg',
                    gridIndex: 0
                  });
                } else {
                  setDrawTarget({
                    src: pendingFile.previewUrl,
                    name: pendingFile.name || 'image.jpg',
                    gridIndex: null
                  });
                }
              }}
              className="px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              title="Draw, highlight, hide sensitive info, or erase"
            >
              <Pen className="w-3 h-3" />
              <span className="hidden sm:inline">Draw</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => { revokePending(); setPendingFile(null); }}
            className="p-1 text-slate-400 hover:text-rose-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-full flex-shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Uploading Preview Bar (shows instant thumbnail + status while uploading & sending) */}
      {activeUpload && (
        <div className="mb-2 flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-500/35 text-xs animate-in fade-in duration-150">
          {activeUpload.previewUrl && (activeUpload.type === 'image' || activeUpload.type === 'image-grid') ? (
            <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-white/20">
              <img src={activeUpload.previewUrl} alt="" className="w-full h-full object-cover opacity-80" />
              <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                <Loader2 className="w-4 h-4 text-white animate-spin" />
              </div>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-slate-900 dark:text-white truncate">{activeUpload.name}</div>
            <div className="text-[11px] text-indigo-600 dark:text-indigo-300 font-medium">{activeUpload.stage}</div>
            <div className="mt-1 h-1 w-full rounded-full bg-indigo-200/60 dark:bg-indigo-900/60 overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 animate-pulse" />
            </div>
          </div>
        </div>
      )}

      {/* Main input row or voice recorder */}
      {isRecordingVoice ? (
        <VoiceRecorder
          onSendVoice={handleVoiceSent}
          onCancel={() => setIsRecordingVoice(false)}
        />
      ) : (
        <div className="flex items-end gap-2 min-w-0 w-full">
          {/* Unified Modern Composer Pill */}
          <div className="relative flex-1 min-w-0 flex items-end bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-white/10 rounded-[24px] px-1.5 py-1 shadow-xs focus-within:border-indigo-500/50 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
            {/* Emoji Button */}
            <button
              type="button"
              onClick={() => setShowEmojis(!showEmojis)}
              className={`w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-full cursor-pointer transition ${
                showEmojis
                  ? 'text-indigo-500 dark:text-indigo-400 bg-indigo-500/15'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10'
              }`}
              title="Emoji picker"
              aria-label="Emoji picker"
            >
              <Smile className="w-[19px] h-[19px]" />
            </button>

            {showEmojis && (
              <div className="fixed left-3 right-3 bottom-[4.75rem] sm:absolute sm:bottom-full sm:left-0 sm:right-auto sm:mb-2 sm:w-64 p-2.5 sm:p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-30 grid grid-cols-6 gap-1 sm:gap-2 animate-card-in">
                {EMOJI_LIST.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => insertEmoji(emoji)}
                    className="p-1.5 hover:bg-amber-500/10 rounded-lg text-lg text-center hover:scale-125 transition cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Selection-only floating text design popup (live WYSIWYG with Story-style icons & effects) */}
            {formatBar.show && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="fixed left-3 right-3 bottom-[4.75rem] sm:absolute sm:bottom-full sm:left-0 sm:right-auto sm:mb-2 z-40 bg-slate-950/95 backdrop-blur-2xl border border-accent-subtle rounded-2xl p-1.5 shadow-2xl text-white text-xs space-y-1.5 animate-in fade-in zoom-in-95 max-w-[calc(100vw-1.5rem)] sm:max-w-md"
              >
                <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => applyChatCommand('bold')}
                    className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
                    title="Bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyChatCommand('italic')}
                    className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
                    title="Italic"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyChatCommand('underline')}
                    className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
                    title="Underline"
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyChatCommand('strikeThrough')}
                    className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
                    title="Strikethrough"
                  >
                    <Strikethrough className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-4 bg-white/20 mx-0.5 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setFormatBar((p) => ({ ...p, menu: p.menu === 'color' ? 'none' : 'color' }))}
                    className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                      formatBar.menu === 'color' ? 'bg-accent text-white' : 'hover:bg-white/20'
                    }`}
                    title="Text Color"
                  >
                    <Palette className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatBar((p) => ({ ...p, menu: p.menu === 'bg' ? 'none' : 'bg' }))}
                    className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                      formatBar.menu === 'bg' ? 'bg-accent text-white' : 'hover:bg-white/20'
                    }`}
                    title="Highlight"
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatBar((p) => ({ ...p, menu: p.menu === 'size' ? 'none' : 'size' }))}
                    className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                      formatBar.menu === 'size' ? 'bg-accent text-white' : 'hover:bg-white/20'
                    }`}
                    title="Font Size"
                  >
                    <Type className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatBar((p) => ({ ...p, menu: p.menu === 'style' ? 'none' : 'style' }))}
                    className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                      formatBar.menu === 'style' ? 'bg-accent text-white' : 'hover:bg-white/20'
                    }`}
                    title="Text Effects (Glow, Gradient, Neon, Pill)"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={applyChatCode}
                    className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
                    title="Inline Code"
                  >
                    <Code className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={applyChatLink}
                    className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
                    title="Add Link"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-px h-4 bg-white/20 mx-0.5 shrink-0" />
                  <button
                    type="button"
                    onClick={clearChatFormat}
                    className="p-1.5 rounded-lg hover:bg-rose-500/30 text-rose-300 cursor-pointer shrink-0"
                    title="Clear formatting"
                  >
                    <RemoveFormatting className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatBar({ show: false, menu: 'none' })}
                    className="p-1.5 rounded-lg hover:bg-white/20 text-white/70 cursor-pointer shrink-0"
                    title="Close"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {formatBar.menu === 'color' && (
                  <div className="flex items-center gap-1.5 px-1 pt-1.5 border-t border-white/10 flex-wrap">
                    {['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#14b8a6', '#38bdf8', '#6366f1', '#a855f7', '#f472b6', '#ffffff'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => applyChatColor(hex)}
                        className="w-5 h-5 rounded-full border border-white/30 hover:scale-110 transition cursor-pointer"
                        style={{ backgroundColor: hex }}
                        title={`Text color ${hex}`}
                      />
                    ))}
                    <label
                      className="w-5 h-5 rounded-full border border-white/40 cursor-pointer overflow-hidden flex items-center justify-center bg-gradient-to-tr from-rose-500 via-amber-400 to-sky-400"
                      title="Custom color"
                    >
                      <input
                        type="color"
                        onChange={(e) => applyChatColor(e.target.value)}
                        className="opacity-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  </div>
                )}

                {formatBar.menu === 'bg' && (
                  <div className="flex items-center gap-1.5 px-1 pt-1.5 border-t border-white/10 flex-wrap">
                    {['#fde047', '#86efac', '#7dd3fc', '#f9a8d4', '#d8b4fe', '#fdba74'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => applyChatHighlight(hex)}
                        className="w-5 h-5 rounded-md border border-white/30 hover:scale-110 transition cursor-pointer"
                        style={{ backgroundColor: hex }}
                        title={`Highlight ${hex}`}
                      />
                    ))}
                    <label
                      className="w-5 h-5 rounded-md border border-white/40 cursor-pointer overflow-hidden flex items-center justify-center bg-gradient-to-tr from-lime-300 via-yellow-200 to-pink-300"
                      title="Custom highlight color"
                    >
                      <input
                        type="color"
                        onChange={(e) => applyChatHighlight(e.target.value)}
                        className="opacity-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  </div>
                )}

                {formatBar.menu === 'size' && (
                  <div className="flex items-center gap-1 px-1 pt-1.5 border-t border-white/10">
                    {[
                      { label: 'S', value: '0.82em' },
                      { label: 'M', value: '1em' },
                      { label: 'L', value: '1.22em' },
                      { label: 'XL', value: '1.45em' }
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => applyChatFontSize(s.value)}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-accent text-[11px] font-bold cursor-pointer transition"
                        title={`Size ${s.label}`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}

                {formatBar.menu === 'style' && (
                  <div className="flex items-center gap-1.5 px-1 pt-1.5 border-t border-white/10 flex-wrap">
                    {[
                      { id: 'glow', label: 'Glow' },
                      { id: 'gradient', label: 'Gradient' },
                      { id: 'neon', label: 'Neon' },
                      { id: 'pill', label: 'Pill' },
                      { id: 'shadow', label: 'Shadow' },
                      { id: 'outline', label: 'Outline' }
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => applyChatStylePreset(st.id)}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-accent text-[11px] font-semibold cursor-pointer transition"
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* @mention autocomplete popup (@pulse + group/chat members) */}
            {mentionQuery !== null && (() => {
              const members = [
                { id: 'pulse', username: 'pulse', label: 'PulseChat Official', isOfficial: true },
                ...(Array.isArray(activeConversation?.participants)
                  ? activeConversation.participants
                      .filter((p) => p && typeof p === 'object' && p.username)
                      .map((p) => ({
                        id: p._id || p.username,
                        username: p.username,
                        label: p.nickname || p.username,
                        isOfficial: Boolean(p.isOfficial)
                      }))
                  : activeConversation?.otherUser?.username
                    ? [{
                        id: activeConversation.otherUser._id || activeConversation.otherUser.username,
                        username: activeConversation.otherUser.username,
                        label: activeConversation.otherUser.nickname || activeConversation.otherUser.username,
                        isOfficial: Boolean(activeConversation.otherUser.isOfficial)
                      }]
                    : [])
              ];
              const seen = new Set();
              const candidates = members.filter((m) => {
                const k = m.username.toLowerCase();
                if (seen.has(k)) return false;
                seen.add(k);
                return !mentionQuery || k.includes(mentionQuery) || m.label.toLowerCase().includes(mentionQuery);
              }).slice(0, 6);
              if (candidates.length === 0) return null;
              return (
                <div className="fixed left-3 right-3 bottom-[4.75rem] sm:absolute sm:bottom-full sm:left-0 sm:right-auto sm:mb-2 sm:w-64 bg-slate-950/95 backdrop-blur-2xl border border-slate-700/80 rounded-2xl shadow-2xl z-40 p-1.5 space-y-0.5">
                  {candidates.map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const el = textareaRef.current;
                        if (el) {
                          const cur = el.innerText || '';
                          const next = cur.replace(/@([a-zA-Z0-9_]*)$/, `@${cand.username} `);
                          el.innerText = next;
                          setText(next);
                          el.focus();
                          try {
                            const range = document.createRange();
                            range.selectNodeContents(el);
                            range.collapse(false);
                            const sel = window.getSelection();
                            sel.removeAllRanges();
                            sel.addRange(range);
                          } catch {}
                        }
                        setMentionQuery(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl hover:bg-white/10 flex items-center justify-between gap-2 text-left text-xs text-white cursor-pointer"
                    >
                      <span className="truncate font-semibold">@{cand.username}</span>
                      <span className={`text-[10px] truncate ${cand.isOfficial ? 'text-violet-400 font-bold' : 'text-slate-400'}`}>
                        {cand.isOfficial ? 'OFFICIAL' : cand.label}
                      </span>
                    </button>
                  ))}
                </div>
              );
            })()}

            <div className="relative flex-1 min-w-0">
              {!text.trim() && (
                <span className="pointer-events-none absolute left-1.5 top-[7px] text-sm text-slate-400 dark:text-slate-500 select-none truncate right-2">
                  Message...
                </span>
              )}
              <div
                ref={textareaRef}
                role="textbox"
                aria-multiline="true"
                aria-label="Message input"
                contentEditable
                suppressContentEditableWarning
                onInput={handleInputChange}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                onMouseUp={handleTextSelect}
                onKeyUp={handleTextSelect}
                onTouchEnd={handleTextSelect}
                onContextMenu={(e) => {
                  const sel = window.getSelection();
                  if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
                    e.preventDefault();
                    handleTextSelect();
                  }
                }}
                className="flex-1 min-w-0 w-full max-h-32 min-h-[36px] overflow-y-auto px-1.5 py-[7px] text-sm bg-transparent border-0 text-slate-900 dark:text-slate-100 focus:outline-none leading-snug break-words [overflow-wrap:anywhere] select-text"
              />
            </div>

            {/* Subtle Integrated Action Icons inside the pill */}
            {(featureFlags.fileSharingEnabled !== false || featureFlags.pollsEnabled !== false) && (
              <div className="flex items-center gap-0.5 shrink-0 pl-0.5">
                {featureFlags.fileSharingEnabled !== false && (
                  <>
                    <input
                      type="file"
                      ref={imageInputRef}
                      onChange={handleImageChange}
                      multiple
                      className="hidden"
                      accept=".jpg,.jpeg,.png,.gif,.webp,.bmp,.avif,image/jpeg,image/png,image/gif,image/webp"
                    />
                    <button
                      type="button"
                      onClick={() => setMediaLibOpen(true)}
                      disabled={sending}
                      className="w-8 h-9 inline-flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40 transition shrink-0"
                      title="Photo or Video"
                      aria-label="Upload images"
                    >
                      <ImageIcon className="w-[18px] h-[18px]" />
                    </button>

                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      className="hidden"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.rtf,.zip,.mp4,.webm,.mov,.mp3,.wav,.ogg,.m4a"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending}
                      className="w-8 h-9 inline-flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40 transition shrink-0"
                      title="Attach file"
                      aria-label="Attach file"
                    >
                      <Paperclip className="w-[18px] h-[18px]" />
                    </button>
                  </>
                )}

                {featureFlags.pollsEnabled !== false && (
                  <button
                    type="button"
                    onClick={() => setPollModalOpen(true)}
                    className="w-8 h-9 inline-flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer transition shrink-0"
                    title="Create a Poll"
                    aria-label="Create a Poll"
                  >
                    <BarChart2 className="w-[18px] h-[18px]" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right Primary Circular Action Button (Unified theme-matched Indigo) */}
          {!hasPendingContent && featureFlags.voiceMessagesEnabled !== false ? (
            <button
              type="button"
              onClick={() => setIsRecordingVoice(true)}
              className="w-11 h-11 shrink-0 inline-flex items-center justify-center bg-gradient-to-tr from-indigo-600 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white rounded-full shadow-md shadow-indigo-500/25 transition active:scale-95 cursor-pointer"
              title="Record voice note"
              aria-label="Record voice note"
            >
              <Mic className="w-[19px] h-[19px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || !hasPendingContent}
              className="w-11 h-11 shrink-0 inline-flex items-center justify-center bg-gradient-to-tr from-indigo-600 to-violet-500 hover:from-indigo-500 hover:to-violet-400 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-full shadow-md shadow-indigo-500/25 transition active:scale-95 cursor-pointer"
              title="Send"
              aria-label="Send message"
            >
              {sending ? (
                <Loader2 className="w-[19px] h-[19px] animate-spin" />
              ) : (
                <Send className="w-[18px] h-[18px] -ml-0.5" />
              )}
            </button>
          )}
        </div>
      )}

      <CreatePollModal
        isOpen={pollModalOpen}
        onClose={() => setPollModalOpen(false)}
        conversationId={activeConversation?._id}
      />

      <MediaLibraryModal
        isOpen={mediaLibOpen}
        onClose={() => setMediaLibOpen(false)}
        mediaFilter="all"
        title="Send Photo or Video"
        onBrowseDevice={() => imageInputRef.current?.click()}
        allowMultiple={true}
        onSelectMultiple={async (selectedItems) => {
          if (!Array.isArray(selectedItems) || selectedItems.length === 0 || !activeConversation) return;
          setSending(true);
          setSendError('');
          try {
            // Zero-upload reuse: if all selected items come from the same collage URL, reuse it directly!
            const firstUrl = selectedItems[0]?.url;
            const allFromSameAtlas =
              firstUrl &&
              selectedItems.every((it) => it.url === firstUrl && it.spriteGrid && it.tile);
            if (allFromSameAtlas) {
              const baseGrid = selectedItems[0].spriteGrid;
              await sendMessage({
                content: text.trim(),
                fileUrl: firstUrl,
                fileName: selectedItems.length === 1 ? (selectedItems[0].label || 'image.jpg') : 'collage.jpg',
                fileMimeType: 'image/jpeg',
                spriteGrid: {
                  ...baseGrid,
                  count: selectedItems.length,
                  tiles: selectedItems.map((it, idx) => ({ ...it.tile, index: idx }))
                },
                messageType: 'image'
              });
              clearComposer();
              return;
            }

            // Zero-upload reuse: single non-sprite item
            if (selectedItems.length === 1 && !selectedItems[0].spriteGrid) {
              const item = selectedItems[0];
              const isVid = item.kind === 'video';
              await sendMessage({
                content: text.trim(),
                fileUrl: item.url,
                fileName: item.label || (isVid ? 'video.mp4' : 'image.jpg'),
                fileMimeType: isVid ? 'video/mp4' : 'image/jpeg',
                messageType: isVid ? 'video' : 'image'
              });
              clearComposer();
              return;
            }

            const files = (await Promise.all(selectedItems.map((it, i) => mediaLibraryItemToFile(it, i)))).filter(Boolean);
            if (files.length === 0) {
              setSendError('Could not load selected photo(s).');
              return;
            }
            if (files.length === 1) {
              const singleItem = selectedItems[0];
              if (singleItem?.url && !singleItem?.spriteGrid) {
                await sendMessage({
                  content: text.trim(),
                  fileUrl: singleItem.url,
                  fileName: singleItem.label || 'image.jpg',
                  fileMimeType: 'image/jpeg',
                  messageType: 'image'
                });
              } else {
                const up = await uploadFile(files[0], token);
                await sendMessage({
                  content: text.trim(),
                  fileUrl: up.fileUrl,
                  fileName: up.fileName,
                  fileSize: up.fileSize,
                  fileMimeType: up.fileMimeType,
                  messageType: 'image'
                });
              }
            } else {
              const packed = await packImagesIntoSprite(files);
              const up = await uploadFile(packed.file, token);
              await sendMessage({
                content: text.trim(),
                fileUrl: up.fileUrl,
                fileName: up.fileName,
                fileSize: up.fileSize,
                fileMimeType: up.fileMimeType,
                spriteGrid: packed.spriteGrid,
                messageType: 'image'
              });
            }
            clearComposer();
          } catch (err) {
            setSendError(err.message || 'Failed to send selected photo(s).');
          } finally {
            setSending(false);
          }
        }}
        onSelectMedia={async (item) => {
          if (!item?.url || !activeConversation) return;
          setSending(true);
          setSendError('');
          try {
            const isVid = item.kind === 'video';
            const payload = {
              content: text.trim(),
              fileUrl: item.url,
              fileName: item.label || (isVid ? 'video.mp4' : 'image.jpg'),
              fileMimeType: isVid ? 'video/mp4' : 'image/jpeg',
              messageType: isVid ? 'video' : 'image'
            };
            // Reuse exact collage URL with a 1-tile crop — zero re-upload & zero duplicate!
            if (!isVid && item.spriteGrid && item.tile) {
              payload.spriteGrid = {
                ...item.spriteGrid,
                count: 1,
                tiles: [{ ...item.tile, index: 0 }]
              };
            }
            await sendMessage(payload);
            clearComposer();
          } catch (err) {
            setSendError(err.message || 'Failed to send media.');
          } finally {
            setSending(false);
          }
        }}
      />

      <VideoTrimCropModal
        isOpen={Boolean(videoTrimFile)}
        file={videoTrimFile}
        isOfficial={Boolean(user?.isOfficial)}
        maxDurationSeconds={user?.isOfficial ? 0 : (featureFlags?.maxVideoDurationSeconds ?? 60)}
        defaultAspect="original"
        title="Trim & Crop Video"
        onCancel={() => setVideoTrimFile(null)}
        onConfirm={(processedFile, durationSeconds = 0) => {
          setVideoTrimFile(null);
          if (!processedFile) return;
          revokePending();
          setSendError('');
          setPendingFile({
            file: processedFile,
            previewUrl: URL.createObjectURL(processedFile),
            name: processedFile.name,
            type: 'video',
            durationSeconds
          });
        }}
      />

      <ImageDrawModal
        isOpen={Boolean(drawTarget)}
        imageSrc={drawTarget?.src}
        fileName={drawTarget?.name}
        title="Draw, Highlight & Hide Info"
        onClose={() => setDrawTarget(null)}
        onSave={(editedFile, previewUrl) => {
          setPendingFile((prev) => {
            if (!prev) return prev;
            if (drawTarget?.gridIndex !== null && drawTarget?.gridIndex !== undefined && prev.type === 'image-grid') {
              const idx = drawTarget.gridIndex;
              const nextFiles = [...prev.files];
              const nextUrls = [...prev.previewUrls];
              nextFiles[idx] = editedFile;
              nextUrls[idx] = previewUrl;
              return { ...prev, files: nextFiles, previewUrls: nextUrls, previewUrl: nextUrls[0] };
            }
            return {
              ...prev,
              file: editedFile,
              previewUrl,
              name: editedFile.name,
              type: 'image'
            };
          });
        }}
      />
    </div>
  );
};
