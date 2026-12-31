import React, { useState, useRef, useEffect } from 'react';
import { autolinkStoryHtml, getPlainTextFromHtml, injectMentionCapsulesHtml } from '../../utils/storyRichText';
import { useFeatureFlags, getMentionCapsuleClasses } from '../../context/FeatureFlagsContext';
import { useStatus } from '../../context/StatusContext';
import {
  Check,
  CheckCheck,
  Clock,
  Reply,
  Smile,
  Edit2,
  Trash2,
  Flag,
  Download,
  File,
  FileText,
  Printer,
  Lock,
  ExternalLink,
  Users,
  ArrowRight,
  Info,
  Sparkles,
  UserPlus,
  UserMinus,
  Settings,
  Shield,
  Crown,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneOff,
  Video,
  VideoOff,
  ArrowDownLeft,
  ArrowUpRight,
  Share2,
  Pin,
  ImageOff,
  MessageCircle,
  Forward,
  CheckSquare,
  ZoomIn,
  ZoomOut,
  RotateCw,
  X,
  Eye,
  Copy,
  Code2,
  WrapText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useCall } from '../../context/CallContext';
import { Avatar } from '../common/Avatar';
import { SmartImage } from '../common/SmartImage';
import { ReportModal } from '../modals/ReportModal';
import { JoinGroupModal } from '../modals/JoinGroupModal';
import { shareContent } from '../../utils/share';
import { PollBubble } from './PollBubble';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import { extractSpriteTileDataUrl, getSpriteTileFrameStyle, getImageFallbackUrl } from '../../utils/imageSpritePacker';
import {
  triggerHaptic,
  detectSwipeDirection,
  isDoubleTap,
  GESTURE_THRESHOLDS
} from '../../utils/gestures';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|\/join\/[a-zA-Z0-9_-]+|\/chat\?[^\s]*invoiceId=[a-fA-F0-9]{24}[^\s]*)/gi;

// Selection mode state
const SELECTION_HOLD_MS = 500;

const ChatCodeBlock = ({ code = '', lang = '', inline = false }) => {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);

  const handleCopy = (e) => {
    e.stopPropagation();
    const text = String(code || '');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => { });
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch { }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const lines = String(code || '').split('\n');
  const showLineNumbers = !inline && lines.length > 1;

  return (
    <div
      data-no-gesture="true"
      onClick={(e) => e.stopPropagation()}
      className="my-1.5 w-full rounded-xl overflow-hidden bg-[#0b1020] border border-slate-700/80 shadow-lg text-left select-text"
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-900/95 border-b border-slate-800 text-[10px] select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-rose-500/80" />
            <span className="w-2 h-2 rounded-full bg-amber-400/80" />
            <span className="w-2 h-2 rounded-full bg-emerald-400/80" />
          </span>
          <Code2 className="w-3 h-3 text-sky-400 shrink-0 ml-1" />
          <span className="font-mono font-semibold text-slate-300 uppercase tracking-wider truncate">
            {lang || (inline ? 'code' : 'snippet')}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!inline && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWrap((w) => !w);
              }}
              className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${wrap
                  ? 'bg-accent text-white border-accent'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
              title={wrap ? 'Disable word wrap' : 'Enable word wrap'}
            >
              <WrapText className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${copied
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
            title="Copy code"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <div className={`px-3 py-2 font-mono text-[12px] leading-relaxed text-emerald-200/95 ${wrap ? 'whitespace-pre-wrap break-all' : 'overflow-x-auto whitespace-pre'}`}>
        {showLineNumbers ? (
          <div className="table w-full">
            {lines.map((line, idx) => (
              <div key={idx} className="table-row">
                <span className="table-cell pr-3 text-right text-slate-500 select-none w-6">{idx + 1}</span>
                <span className="table-cell">{line || ' '}</span>
              </div>
            ))}
          </div>
        ) : (
          <code>{code}</code>
        )}
      </div>
    </div>
  );
};

// Splits message text ONLY when wrapped in backticks (`code` or ```lang\ncode\n```)
const BACKTICK_TOKEN_REGEX = /(```[a-zA-Z0-9_-]*\n?[\s\S]*?```|`[^`\n]+`)/g;

const MENTION_REGEX = /(@[a-zA-Z0-9_]{2,32})/g;

const isOfficialHandle = (handle = '') => {
  const clean = handle.replace(/^@/, '').toLowerCase();
  return clean === 'pulse' || clean === 'pulsechat';
};

const getSafeMentionStyle = (cap) => ({
  backgroundColor: cap?.bgColor || '#1e293b',
  color: cap?.textColor || '#38bdf8',
  borderColor: cap?.borderColor || '#0ea5e9'
});

const RenderMessageContent = ({ content, isMe, onOpenJoinModal }) => {
  const { mentionCapsuleConfig } = useFeatureFlags();
  if (!content) return null;

  // Find any group join code in message (e.g. /join/:code or full url with join/:code)
  const groupJoinMatch = content.match(/(?:join\/)([a-fA-F0-9_-]{6,32})/i);
  const groupInviteCode = groupJoinMatch ? groupJoinMatch[1] : null;

  // Detect shared/automated business invoice link
  const invoiceLinkMatch = content.match(/(?:https?:\/\/[^\s]+)?\/chat\?[^\s]*invoiceId=([a-fA-F0-9]{24})[^\s]*/i);
  const detectedInvoiceId = invoiceLinkMatch ? invoiceLinkMatch[1] : null;

  const displayContent = detectedInvoiceId
    ? content
      .replace(/\n*View Invoice:\s*(?:https?:\/\/[^\s]+)?\/chat\?[^\s]*invoiceId=[a-fA-F0-9]{24}[^\s]*/gi, '')
      .replace(/(?:https?:\/\/[^\s]+)?\/chat\?[^\s]*invoiceId=[a-fA-F0-9]{24}[^\s]*/gi, '')
      .trim()
    : content;

  const invNumberMatch = displayContent.match(/\*([^*]+)\*/);
  const invBizMatch = displayContent.match(/\(([^)]+)\)/);
  const invCustomerMatch = displayContent.match(/Customer:\s*([^\n]+)/i);
  const invTotalMatch = displayContent.match(/Total:\s*([^\n]+)/i);
  const invBalanceMatch = displayContent.match(/Balance Due:\s*([^\n]+)/i);
  const invStatusMatch = displayContent.match(/Status:\s*([^\n]+)/i);
  const isReminderMsg = /Payment Reminder/i.test(displayContent);

  const hasBackticks = /```[\s\S]*?```|`[^`\n]+`/.test(displayContent);
  const hasRichFormatting = /<\/?(?:b|strong|i|em|u|s|span)(?:\s[^>]*)?>/i.test(displayContent);

  const renderPlainSegment = (segment, segKey) => {
    const segParts = segment.split(URL_REGEX);
    return segParts.map((part, i) => {
      if (!part) return null;

      if (part.match(URL_REGEX)) {
        let href = part;
        if (part.startsWith('www.')) href = `https://${part}`;
        else if (part.startsWith('/join/') || part.startsWith('/chat?')) href = `${window.location.origin}${part}`;

        const isJoinLink = part.toLowerCase().includes('/join/');
        const invoiceMatch = href.match(/[?&]invoiceId=([a-fA-F0-9]{24})/i);
        const sharedInvoiceId = invoiceMatch ? invoiceMatch[1] : null;

        return (
          <a
            key={`${segKey}-${i}`}
            href={href}
            target={sharedInvoiceId || isJoinLink ? undefined : '_blank'}
            rel={sharedInvoiceId || isJoinLink ? undefined : 'noopener noreferrer'}
            onClick={(e) => {
              if (sharedInvoiceId) {
                e.preventDefault();
                window.dispatchEvent(
                  new CustomEvent('pulse:open-invoice', { detail: { invoiceId: sharedInvoiceId } })
                );
                return;
              }
              if (isJoinLink && groupInviteCode) {
                e.preventDefault();
                onOpenJoinModal(groupInviteCode);
              }
            }}
            className={`inline underline underline-offset-2 break-all [overflow-wrap:anywhere] font-semibold transition ${isMe
                ? 'text-sky-200 hover:text-white'
                : 'text-indigo-600 dark:text-indigo-400 hover:text-indigo-500'
              }`}
          >
            <span>{part}</span>
            <ExternalLink className="w-3 h-3 inline align-baseline opacity-80 ml-1" />
          </a>
        );
      }

      if (!part.includes('@')) return <span key={`${segKey}-${i}`}>{part}</span>;
      const offCap = mentionCapsuleConfig?.official;
      const usrCap = mentionCapsuleConfig?.user;
      const partsWithMentions = part.split(MENTION_REGEX);
      return (
        <span key={`${segKey}-${i}`}>
          {partsWithMentions.map((sub, si) => {
            if (!sub) return null;
            if (/^@[a-zA-Z0-9_]{2,32}$/.test(sub)) {
              // Avoid turning email local@domain into a mention capsule
              const prevSub = partsWithMentions[si - 1] || '';
              if (/[a-zA-Z0-9._%+-]$/.test(prevSub)) {
                return <React.Fragment key={si}>{sub}</React.Fragment>;
              }
              const cap = isOfficialHandle(sub) ? offCap : usrCap;
              return (
                <span
                  key={si}
                  className={getMentionCapsuleClasses(cap?.shape, cap?.animation)}
                  style={getSafeMentionStyle(cap)}
                >
                  {sub}
                </span>
              );
            }
            return <React.Fragment key={si}>{sub}</React.Fragment>;
          })}
        </span>
      );
    });
  };

  return (
    <div className="space-y-2 min-w-0 max-w-full">
      {displayContent && hasBackticks ? (
        <div className="whitespace-pre-wrap leading-relaxed break-words [overflow-wrap:anywhere]">
          {displayContent.split(BACKTICK_TOKEN_REGEX).map((token, idx) => {
            if (!token) return null;
            if (token.startsWith('```') && token.endsWith('```') && token.length >= 6) {
              const inner = token.slice(3, -3);
              const langMatch = inner.match(/^([a-zA-Z0-9_-]+)\n([\s\S]*)$/);
              const lang = langMatch ? langMatch[1] : '';
              const code = (langMatch ? langMatch[2] : inner).replace(/^\n+|\n+$/g, '');
              return <ChatCodeBlock key={`code-${idx}`} code={code} lang={lang} />;
            }
            if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
              return <ChatCodeBlock key={`code-${idx}`} code={token.slice(1, -1)} inline />;
            }
            if (hasRichFormatting && /<\/?(?:b|strong|i|em|u|s|span)(?:\s[^>]*)?>/i.test(token)) {
              return (
                <span
                  key={`html-${idx}`}
                  dangerouslySetInnerHTML={{ __html: injectMentionCapsulesHtml(autolinkStoryHtml(token), mentionCapsuleConfig, getMentionCapsuleClasses) }}
                />
              );
            }
            return <React.Fragment key={`txt-${idx}`}>{renderPlainSegment(token, `s-${idx}`)}</React.Fragment>;
          })}
        </div>
      ) : displayContent && hasRichFormatting ? (
        <div
          className="whitespace-pre-wrap leading-relaxed break-words [overflow-wrap:anywhere]"
          dangerouslySetInnerHTML={{ __html: injectMentionCapsulesHtml(autolinkStoryHtml(displayContent), mentionCapsuleConfig, getMentionCapsuleClasses) }}
        />
      ) : displayContent && (
        <div className="whitespace-pre-wrap leading-relaxed break-words [overflow-wrap:anywhere]">
          {renderPlainSegment(displayContent, 'plain')}
        </div>
      )}

      {/* Visual Invoice Picture Card (replaces file icon / raw link in chat) */}
      {detectedInvoiceId && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            window.dispatchEvent(
              new CustomEvent('pulse:open-invoice', { detail: { invoiceId: detectedInvoiceId } })
            );
          }}
          className="w-full max-w-[260px] text-left rounded-xl overflow-hidden bg-white text-slate-900 border border-slate-200 shadow-md hover:shadow-lg transition cursor-pointer group/inv"
        >
          {/* Mini Invoice Top Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-2 text-white flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-wider font-bold opacity-85">
                {isReminderMsg ? 'Payment Reminder' : 'Tax Invoice'}
              </div>
              <div className="text-xs font-extrabold truncate">
                {invBizMatch ? invBizMatch[1] : 'PulseChat Business'}
              </div>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-bold uppercase shrink-0">
              {invStatusMatch ? invStatusMatch[1] : 'INVOICE'}
            </span>
          </div>

          {/* Mini Invoice Body (Paper Receipt Look) */}
          <div className="p-3 space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-slate-800 truncate">
                {invNumberMatch ? invNumberMatch[1].replace(/^Payment Reminder:\s*/i, '') : 'Invoice'}
              </span>
              {invTotalMatch && (
                <span className="font-extrabold text-xs text-emerald-700 shrink-0">
                  {invTotalMatch[1]}
                </span>
              )}
            </div>
            {invCustomerMatch && (
              <div className="text-[10px] text-slate-500 truncate">
                Bill To: <span className="text-slate-700 font-semibold">{invCustomerMatch[1]}</span>
              </div>
            )}
            {invBalanceMatch && (
              <div className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 inline-block">
                Due: {invBalanceMatch[1]}
              </div>
            )}
            <div className="pt-2 border-t border-dashed border-slate-300 flex items-center justify-between text-[10px] font-bold text-indigo-600 group-hover/inv:text-indigo-700">
              <span className="flex items-center gap-1">
                <Printer className="w-3 h-3" />
                <span>Tap to View · Print / Share</span>
              </span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </div>
          </div>
        </button>
      )}

      {/* If this message contains a group invite link, render interactive card */}
      {groupInviteCode && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 shadow-xs select-none ${isMe
              ? 'bg-indigo-700/70 border-indigo-400/40 text-white'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white'
            }`}
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${isMe
                  ? 'bg-indigo-800/80 text-white'
                  : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                }`}
            >
              <Users className="w-4 h-4" />
            </div>
            <div className="truncate">
              <div className="font-semibold text-xs truncate">Group Invite Link</div>
              <div className={`text-[10px] font-mono truncate ${isMe ? 'text-indigo-200' : 'text-slate-400'}`}>
                Code: {groupInviteCode}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenJoinModal(groupInviteCode)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1 transition flex-shrink-0 cursor-pointer ${isMe
                ? 'bg-white text-indigo-700 hover:bg-indigo-50 shadow-sm'
                : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
              }`}
          >
            <span>Join Group</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};

export const MessageBubble = React.memo(({
  message,
  isGroup = false,
  isFirstInGroup = true,
  isLastInGroup = true,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
  onStartSelect,
  onForwardSingle
}) => {
  const { user } = useAuth();
  const { setActiveUserId, fetchFeed } = useStatus();
  const { setReplyMessage, replyPrivatelyFromGroup, editMessage, deleteMessage, reactToMessage, activeConversation, authHeaders } = useChat();
  const { startCall } = useCall();

  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeTileIndex, setActiveTileIndex] = useState(null);
  const [activeTileUrl, setActiveTileUrl] = useState(null);
  const [imgZoom, setImgZoom] = useState(1);
  const [imgRotate, setImgRotate] = useState(0);
  const [imgPan, setImgPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lightboxDismissY, setLightboxDismissY] = useState(0);
  const viewportRef = useRef(null);
  const imgZoomRef = useRef(1);
  const imgPanRef = useRef({ x: 0, y: 0 });
  const pinchStateRef = useRef(null);
  const dragStateRef = useRef(null);
  const lbSwipeRef = useRef(null);
  const lbLastTapRef = useRef(0);
  const [selectionModeActive, setSelectionModeActive] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState(new Set());

  imgZoomRef.current = imgZoom;
  imgPanRef.current = imgPan;

  const resetImgTransform = () => {
    setImgZoom(1);
    setImgRotate(0);
    setImgPan({ x: 0, y: 0 });
  };

  const hasSpriteGrid =
    Boolean(message.spriteGrid?.tiles?.length > 1) &&
    Number(message.spriteGrid?.atlasWidth) > 0 &&
    Number(message.spriteGrid?.atlasHeight) > 0;

  const openSpriteTileLightbox = async (idx) => {
    const tiles = message.spriteGrid?.tiles || [];
    const tile = tiles[idx];
    if (!tile) return;
    resetImgTransform();
    setActiveTileIndex(idx);
    setActiveTileUrl(null);
    setLightboxOpen(true);
    const extracted = await extractSpriteTileDataUrl(message.fileUrl, tile);
    setActiveTileUrl(extracted || message.fileUrl);
  };

  const activeLightboxSrc =
    hasSpriteGrid && activeTileIndex !== null
      ? activeTileUrl || message.fileUrl
      : message.fileUrl;

  const activeLightboxName =
    hasSpriteGrid && activeTileIndex !== null
      ? message.spriteGrid.tiles[activeTileIndex]?.name || `image-${activeTileIndex + 1}.png`
      : message.fileName || 'image';

  const applyZoomAtPoint = (nextZoomRaw, clientX, clientY) => {
    const prevZoom = imgZoomRef.current;
    const prevPan = imgPanRef.current;
    const nextZoom = Math.min(5, Math.max(0.5, Number(nextZoomRaw.toFixed(3))));
    if (nextZoom === prevZoom) return;

    const el = viewportRef.current;
    if (el && typeof clientX === 'number' && typeof clientY === 'number') {
      const rect = el.getBoundingClientRect();
      const cx = clientX - (rect.left + rect.width / 2);
      const cy = clientY - (rect.top + rect.height / 2);
      const ratio = nextZoom / prevZoom;
      if (nextZoom <= 1) {
        setImgPan({ x: 0, y: 0 });
      } else {
        setImgPan({
          x: cx - (cx - prevPan.x) * ratio,
          y: cy - (cy - prevPan.y) * ratio
        });
      }
    } else if (nextZoom <= 1) {
      setImgPan({ x: 0, y: 0 });
    }
    setImgZoom(nextZoom);
  };

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const el = viewportRef.current;

    const onWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      // Handles both mouse wheel and two-finger laptop trackpad pinch (ctrlKey=true)
      const factor = e.ctrlKey ? 0.012 : 0.002;
      const scaleFactor = Math.exp(-e.deltaY * factor);
      applyZoomAtPoint(imgZoomRef.current * scaleFactor, e.clientX, e.clientY);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setLightboxDismissY(0);
      } else if (e.key === 'ArrowRight' && hasSpriteGrid && activeTileIndex !== null) {
        if (activeTileIndex < message.spriteGrid.tiles.length - 1) {
          openSpriteTileLightbox(activeTileIndex + 1);
        }
      } else if (e.key === 'ArrowLeft' && hasSpriteGrid && activeTileIndex !== null) {
        if (activeTileIndex > 0) {
          openSpriteTileLightbox(activeTileIndex - 1);
        }
      } else if (e.key === '+' || e.key === '=') {
        applyZoomAtPoint(imgZoomRef.current + 0.35);
      } else if (e.key === '-') {
        applyZoomAtPoint(imgZoomRef.current - 0.35);
      } else if (e.key === '0') {
        resetImgTransform();
      }
    };

    const onTouchMoveLock = (e) => {
      // Prevent browser page zoom/scroll during 2-finger pinch/rotate WITHOUT blocking React's handler
      if (e.touches && e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    if (el) {
      el.addEventListener('wheel', onWheel, { passive: false });
      el.addEventListener('touchmove', onTouchMoveLock, { passive: false });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (el) {
        el.removeEventListener('wheel', onWheel);
        el.removeEventListener('touchmove', onTouchMoveLock);
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen, hasSpriteGrid, activeTileIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  const [filePreviewOpen, setFilePreviewOpen] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const [joinModalCode, setJoinModalCode] = useState(null);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const holdTimerRef = useRef(null);
  const swipeStartRef = useRef(null);

  useEffect(() => {
    if (!mobileActionsOpen) return undefined;
    const closeMenu = () => setMobileActionsOpen(false);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [mobileActionsOpen]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleBubblePointerDown = (e) => {
    if (isDeleted || lightboxOpen) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    swipeStartRef.current = { x: clientX, y: clientY };
    clearHoldTimer();
    // Enter selection mode on long press (hold > 500ms)
    holdTimerRef.current = setTimeout(() => {
      triggerHaptic('medium');
      setMobileActionsOpen(true);
      setSelectionModeActive(true);
      holdTimerRef.current = null;
    }, SELECTION_HOLD_MS);
  };

  const handleBubblePointerMove = (e) => {
    if (!swipeStartRef.current || selectionMode || isDeleted || lightboxOpen) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const dx = clientX - swipeStartRef.current.x;
    const dy = Math.abs(clientY - swipeStartRef.current.y);
    if (Math.abs(dx) > 8 || dy > 8) {
      clearHoldTimer();
    }
    if (dx > 8 && dy < 40) {
      setSwipeX(Math.min(72, dx));
    }
  };

  const handleBubblePointerEnd = () => {
    clearHoldTimer();
    if (lightboxOpen) {
      swipeStartRef.current = null;
      setSwipeX(0);
      return;
    }
    if (swipeX >= 48 && !selectionMode && !isDeleted) {
      triggerHaptic('light');
      setReplyMessage(message);
    }
    setSwipeX(0);
    swipeStartRef.current = null;
  };

  const handleTogglePin = async () => {
    try {
      const method = message.isPinned ? 'DELETE' : 'POST';
      await fetch(`/api/messages/${message._id}/pin`, {
        method,
        headers: authHeaders(),
        credentials: 'include'
      });
    } catch (err) {
      console.error('Failed to toggle pin:', err);
    }
  };

  const senderId = (message.sender?._id || message.sender)?.toString();
  const isMe = senderId === user?._id?.toString();
  const isDeleted = message.isDeletedForEveryone;

  // Group role checks
  const isSenderOwner = isGroup && (activeConversation?.groupDetails?.owner?._id || activeConversation?.groupDetails?.owner)?.toString() === senderId;
  const isSenderAdmin = isGroup && activeConversation?.groupDetails?.admins?.some((a) => (a._id || a)?.toString() === senderId);

  const timeString = new Date(message.createdAt || Date.now()).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });

  // Calculate read / delivered indicators
  const isRead = message.readBy && message.readBy.some((r) => (r.user?._id || r.user || r)?.toString() !== user?._id?.toString());
  const isDelivered = message.deliveredTo && message.deliveredTo.some((d) => (d.user?._id || d.user || d)?.toString() !== user?._id?.toString());

  // Group reactions by emoji
  const reactionGroups = (message.reactions || []).reduce((acc, curr) => {
    acc[curr.emoji] = (acc[curr.emoji] || 0) + 1;
    return acc;
  }, {});

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (editContent.trim() && editContent !== message.content) {
      await editMessage(message._id, editContent);
    }
    setIsEditing(false);
  };

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [showScheduleDelete, setShowScheduleDelete] = useState(false);
  const [scheduleTarget, setScheduleTarget] = useState('forMe');
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  const handleDelete = () => {
    setDeleteErr('');
    setShowScheduleDelete(false);
    setScheduleTarget(isMe ? 'forEveryone' : 'forMe');
    setDeleteModalOpen(true);
  };

  const runDeleteChoice = async (type, opts = {}) => {
    setDeleteBusy(true);
    setDeleteErr('');
    try {
      await deleteMessage(message._id, type, opts);
      setDeleteModalOpen(false);
      setShowScheduleDelete(false);
    } catch (err) {
      setDeleteErr(err.message || 'Failed to delete message.');
    } finally {
      setDeleteBusy(false);
    }
  };

  // Dedicated Call History / Missed Call Bubble
  if (message.messageType === 'call') {
    const callMeta = message.callMetadata || {};
    const isVideo = callMeta.callType === 'video';
    const status = callMeta.status || 'completed';
    const duration = callMeta.duration || 0;
    const mins = Math.floor(duration / 60);
    const secs = duration % 60;
    const durationStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

    const isMissed = !isMe && (status === 'missed' || status === 'busy');
    const isBusy = status === 'busy';

    let title = '';
    let subtitle = '';
    let themeBadge = '';
    let IconComponent = isVideo ? Video : Phone;

    if (isMe) {
      if (status === 'completed') {
        title = isVideo ? 'Outgoing Video Call' : 'Outgoing Voice Call';
        subtitle = `${durationStr} • ${timeString}`;
        themeBadge = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
        IconComponent = isVideo ? Video : PhoneOutgoing;
      } else if (status === 'busy') {
        title = isVideo ? 'Video Call (Busy)' : 'Voice Call (Busy)';
        subtitle = `User was on another call • ${timeString}`;
        themeBadge = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
        IconComponent = isVideo ? VideoOff : PhoneOff;
      } else if (status === 'rejected') {
        title = isVideo ? 'Video Call' : 'Voice Call';
        subtitle = `Declined • ${timeString}`;
        themeBadge = 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20';
        IconComponent = isVideo ? VideoOff : PhoneOff;
      } else {
        title = isVideo ? 'Outgoing Video Call' : 'Outgoing Voice Call';
        subtitle = `Unanswered • ${timeString}`;
        themeBadge = 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20';
        IconComponent = isVideo ? VideoOff : PhoneMissed;
      }
    } else {
      if (status === 'completed') {
        title = isVideo ? 'Incoming Video Call' : 'Incoming Voice Call';
        subtitle = `${durationStr} • ${timeString}`;
        themeBadge = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
        IconComponent = isVideo ? Video : PhoneIncoming;
      } else if (status === 'busy') {
        title = isVideo ? 'Missed Video Call' : 'Missed Voice Call';
        subtitle = `Missed (You were in a call) • ${timeString}`;
        themeBadge = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30';
        IconComponent = isVideo ? VideoOff : PhoneMissed;
      } else if (status === 'rejected') {
        title = isVideo ? 'Declined Video Call' : 'Declined Voice Call';
        subtitle = `Declined by you • ${timeString}`;
        themeBadge = 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20';
        IconComponent = isVideo ? VideoOff : PhoneOff;
      } else {
        title = isVideo ? 'Missed Video Call' : 'Missed Voice Call';
        subtitle = `Missed call • ${timeString}`;
        themeBadge = 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30';
        IconComponent = isVideo ? VideoOff : PhoneMissed;
      }
    }

    const handleCallBack = (type = isVideo ? 'video' : 'audio') => {
      const conv = activeConversation;
      if (!conv) return;
      const isGroupConv = conv.type === 'group';
      let targetUser = null;
      if (!isGroupConv) {
        targetUser = !isMe
          ? message.sender
          : conv.otherUser ||
          conv.participants?.find((p) => (p._id || p)?.toString() !== user?._id?.toString());
      }
      startCall({
        conversationId: conv._id,
        isGroup: isGroupConv,
        callType: type,
        targetUser,
        participants: conv.participants || []
      });
    };

    return (
      <div className={`flex items-end space-x-2 my-2.5 select-none ${isMe ? 'justify-end' : 'justify-start'}`}>
        {!isMe && isGroup && (
          <Avatar
            src={message.sender?.avatar}
            name={message.sender?.nickname || message.sender?.username}
            size="sm"
          />
        )}
        <div
          className={`flex flex-col p-3.5 rounded-2xl border shadow-xs max-w-xs sm:max-w-sm transition ${isMissed
              ? 'bg-rose-50/80 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50'
              : isBusy
                ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50'
                : isMe
                  ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200/60 dark:border-indigo-800/40'
                  : 'bg-white dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700/80'
            }`}
        >
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${themeBadge}`}>
              <IconComponent className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className={`text-xs font-bold truncate ${isMissed ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>
                  {title}
                </span>
                {isMe ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                ) : (
                  <ArrowDownLeft className={`w-3.5 h-3.5 flex-shrink-0 ${isMissed ? 'text-rose-500' : 'text-slate-400'}`} />
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {subtitle}
              </p>
            </div>
          </div>

          {/* Action buttons (Call Back) */}
          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              {timeString}
            </span>
            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                onClick={() => handleCallBack('audio')}
                title="Call Back (Voice)"
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 transition active:scale-95"
              >
                <Phone className="w-3 h-3" />
                <span>Call</span>
              </button>
              <button
                type="button"
                onClick={() => handleCallBack('video')}
                title="Call Back (Video)"
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 transition active:scale-95"
              >
                <Video className="w-3 h-3" />
                <span>Video</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Check if message is a system notification (group creation, settings update, join, leave, etc.)
  const isSystemMessage =
    message.messageType === 'system' ||
    (message.content &&
      (/created group|updated the group settings|joined via invite link|left the group|added .* to the group|removed .* from the group|promoted to .*admin|demoted to regular member|transferred group ownership/i.test(
        message.content
      ) &&
        !message.fileUrl));

  if (isSystemMessage) {
    const content = message.content || '';
    let Icon = Info;
    let iconColor = 'text-indigo-500 dark:text-indigo-400';

    if (/created group/i.test(content)) {
      Icon = Sparkles;
      iconColor = 'text-amber-500';
    } else if (/joined|added/i.test(content)) {
      Icon = UserPlus;
      iconColor = 'text-emerald-500';
    } else if (/left|removed/i.test(content)) {
      Icon = UserMinus;
      iconColor = 'text-rose-500';
    } else if (/promoted|demoted|ownership/i.test(content)) {
      Icon = Shield;
      iconColor = 'text-purple-500';
    } else if (/updated/i.test(content)) {
      Icon = Settings;
      iconColor = 'text-sky-500';
    }

    return (
      <div className="flex items-center justify-center my-3.5 w-full select-none animate-in fade-in duration-200">
        <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 rounded-full shadow-xs backdrop-blur-xs text-center max-w-[92%] sm:max-w-md">
          <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${iconColor}`} />
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 break-words leading-tight">
            {content}
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 flex-shrink-0">
            {timeString}
          </span>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        id={`msg-${message._id}`}
        onClick={selectionMode ? () => setSelectedMessageIds((prev) => prev.has(message._id) ? prev.delete(message._id) : prev.add(message._id)) : undefined}
        className={`group relative flex items-end space-x-2 my-0 transition-all duration-200 ${selectionMode ? 'cursor-pointer select-none rounded-xl' : 'select-text'
          } ${isSelected ? 'bg-indigo-500/10 dark:bg-indigo-500/15' : ''} ${isMe ? 'justify-end' : 'justify-start'
          }`}
      >
        {/* Selection checkbox in selection mode */}
        {selectionMode && (
          <div
            className={`self-center w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition ${isSelected
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
              }`}
          >
            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
          </div>
        )}
        {/* Selection mode overlay (shown when any message in conversation is selected) */}
        {selectionModeActive && selectedMessageIds.size > 0 && (
          <div
            className={`absolute inset-0 flex items-center justify-center select-none z-20 bg-black/60 backdrop-blur-sm`}
          >
            <div className="flex flex-col items-center gap-3 text-white">
              <span className="text-xs font-medium">Select messages</span>
              <div className="flex items-center gap-2">
                <span className="text-sm">
                  {selectedMessageIds.size} message{selectedMessageIds.size > 1 ? 's' : ''}
                </span>
                <button
                  onClick={() => setSelectionModeActive(false)}
                  className="px-2 py-1 rounded text-[10px] text-slate-300 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // Delete selected messages for everyone
                    const ids = Array.from(selectedMessageIds);
                    ids.forEach((id) => deleteMessage(id, 'forEveryone'));
                    setSelectionModeActive(false);
                    setSelectedMessageIds(new Set());
                  }}
                  className="px-2 py-1 rounded text-[10px] text-rose-400 hover:text-rose-200 transition"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Multi-select checkbox */}
        {selectionMode && (
          <div
            className={`self-center w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${isSelected
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
              } ${isMe ? 'order-first mr-auto' : 'mr-1'}`}
          >
            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
          </div>
        )}
        {/* Other user avatar in groups (only on last message in group; aligned spacer otherwise) */}
        {!isMe && isGroup && (
          isLastInGroup ? (
            <Avatar
              src={message.sender?.avatar}
              name={message.sender?.nickname || message.sender?.username}
              size="sm"
            />
          ) : (
            <div className="w-8 shrink-0" aria-hidden="true" />
          )
        )}

        {/* Message wrapper */}
        <div className={`relative max-w-[85%] sm:max-w-[75%] lg:max-w-[65%] min-w-0 flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
          {/* Sender nickname & role badge in group (first message in group only) */}
          {!isMe && isGroup && isFirstInGroup && (
            <div className="flex items-center space-x-1.5 mb-1 ml-1 select-none">
              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                {message.sender?.nickname || message.sender?.username}
              </span>
              {isSenderOwner && (
                <span className="inline-flex items-center space-x-0.5 text-[9px] font-bold px-1.5 py-0.2 bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 rounded shadow-2xs">
                  <Crown className="w-2.5 h-2.5" />
                  <span>Owner</span>
                </span>
              )}
              {!isSenderOwner && isSenderAdmin && (
                <span className="inline-flex items-center space-x-0.5 text-[9px] font-bold px-1.5 py-0.2 bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 rounded shadow-2xs">
                  <Shield className="w-2.5 h-2.5" />
                  <span>Admin</span>
                </span>
              )}
            </div>
          )}

          {/* Forwarded indicator */}
          {message.forwardFrom && (
            <div className="flex items-center space-x-1 text-[10px] italic text-slate-400 dark:text-slate-400 mb-0.5 px-1 select-none">
              <Forward className="w-3 h-3" />
              <span>Forwarded</span>
            </div>
          )}

          {/* Replied preview header */}
          {message.replyTo && (
            <div className={`text-xs px-3 py-1.5 mb-1 rounded-t-xl border-l-2 bg-slate-100 dark:bg-slate-800/80 max-w-full truncate ${isMe ? 'border-indigo-500' : 'border-indigo-400'
              }`}>
              <div className="font-semibold text-slate-600 dark:text-slate-300 text-[10px]">
                {message.replyTo.sender?.nickname || message.replyTo.sender?.username || 'Replied message'}
              </div>
              <div className="text-slate-500 dark:text-slate-400 text-xs truncate">
                {message.replyTo.content ? getPlainTextFromHtml(message.replyTo.content) : 'Attachment'}
              </div>
            </div>
          )}

          {/* Story Mention / Reply preview card — click directly to view story */}
          {Boolean(message.storyReply?.statusId || message.storyReply?.storyText || message.storyReply?.storyMediaUrl) && (() => {
            const isMentionCard = /^Mentioned you in/i.test(message.content || '');
            const storyOwnerId = message.storyReply?.isAdminStory
              ? 'official_pulsechat'
              : (message.sender?._id || message.sender || '').toString();
            const handleOpenStory = async (e) => {
              e.stopPropagation();
              if (!setActiveUserId) return;
              if (fetchFeed) {
                try { await fetchFeed(); } catch {}
              }
              if (message.storyReply?.isAdminStory) {
                setActiveUserId('official_pulsechat');
              } else if (storyOwnerId) {
                setActiveUserId(storyOwnerId);
              }
            };
            return (
              <button
                type="button"
                onClick={handleOpenStory}
                title="Click to view story"
                className={`text-left text-xs px-3 py-2 mb-1.5 rounded-xl border-l-4 bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 transition cursor-pointer w-full max-w-full flex items-center space-x-2.5 overflow-hidden shadow-sm ${
                  isMentionCard ? 'border-fuchsia-500' : isMe ? 'border-indigo-500' : 'border-purple-500'
                }`}
              >
                {message.storyReply.storyMediaUrl ? (
                  <img
                    src={message.storyReply.storyMediaUrl}
                    alt="Story thumbnail"
                    className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-tr from-indigo-500 via-purple-600 to-pink-500 flex items-center justify-center text-white text-[9px] font-black uppercase flex-shrink-0 shadow-sm">
                    STORY
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[11px] text-indigo-600 dark:text-indigo-400 flex items-center space-x-1 truncate">
                    <span>
                      {isMentionCard
                        ? `Tagged by ${message.storyReply.authorName || 'Story'} · Tap to view`
                        : `Replied to ${message.storyReply.authorName || 'Story'}`}
                    </span>
                    {message.storyReply.isAdminStory && (
                      <span className="px-1 py-0.2 rounded text-[8px] bg-violet-600 text-white font-extrabold uppercase shrink-0">
                        Official
                      </span>
                    )}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 text-xs truncate">
                    {message.storyReply.storyText || (message.storyReply.storyMediaUrl ? 'Photo / Video' : 'Tap to view story')}
                  </div>
                </div>
              </button>
            );
          })()}

          {/* Bubble content (Hold for menu, Swipe right to reply) */}
          <div className="relative flex items-center max-w-full">
            {swipeX > 10 && (
              <div
                className="absolute -left-8 flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 transition-opacity"
                style={{ opacity: Math.min(1, swipeX / 48) }}
              >
                <Reply className="w-3.5 h-3.5" />
              </div>
            )}
            <div
              onTouchStart={handleBubblePointerDown}
              onTouchMove={handleBubblePointerMove}
              onTouchEnd={handleBubblePointerEnd}
              onTouchCancel={handleBubblePointerEnd}
              onMouseDown={handleBubblePointerDown}
              onMouseMove={handleBubblePointerMove}
              onMouseUp={handleBubblePointerEnd}
              onMouseLeave={handleBubblePointerEnd}
              onContextMenu={(e) => {
                if (selectionMode || isDeleted) return;
                e.preventDefault();
                setMobileActionsOpen(true);
              }}
              onClick={(e) => {
                if (mobileActionsOpen) e.stopPropagation();
              }}
              style={{
                transform: swipeX > 0 ? `translateX(${swipeX}px)` : undefined,
                transition: swipeX === 0 ? 'transform 160ms ease-out' : 'none'
              }}
              className={`relative max-w-full min-w-0 px-3.5 sm:px-4 py-2 shadow-sm text-sm break-words [overflow-wrap:anywhere] select-none sm:select-text ${isMe
                  ? `bg-accent text-white rounded-2xl ${!isFirstInGroup ? 'rounded-tr-md' : ''} ${isLastInGroup ? 'rounded-br-xs' : 'rounded-br-md'}`
                  : `bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-100 dark:border-slate-700/60 rounded-2xl ${!isFirstInGroup ? 'rounded-tl-md' : ''} ${isLastInGroup ? 'rounded-bl-xs' : 'rounded-bl-md'}`
                }`}
            >
              {isDeleted ? (
                <span className="italic text-xs opacity-75">This message was deleted</span>
              ) : isEditing ? (
                <form onSubmit={handleSaveEdit} className="space-y-2 min-w-[200px]">
                  <input
                    type="text"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full px-2 py-1 text-xs bg-black/10 rounded border border-white/20 text-white focus:outline-none"
                    autoFocus
                  />
                  <div className="flex items-center justify-end space-x-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-2 py-0.5 rounded hover:bg-black/20"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-2 py-0.5 rounded bg-white text-indigo-600 font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </form>
              ) : message.messageType === 'poll' ? (
                <PollBubble message={message} />
              ) : (
                <>
                  {/* Media attachments */}
                  {message.fileUrl && (
                    <div className="mb-2">
                      {message.fileMimeType?.startsWith('image/') || message.messageType === 'image' ? (
                        <>
                          {!imgBroken ? (
                            hasSpriteGrid ? (() => {
                              const tiles = message.spriteGrid.tiles || [];
                              const totalCount = tiles.length;
                              const visibleTiles = tiles.slice(0, 4);
                              const remainingCount = Math.max(0, totalCount - 4);

                              return (
                                <div className="grid grid-cols-2 gap-1 rounded-2xl overflow-hidden w-[250px] sm:w-[330px] max-w-full bg-black/20">
                                  {visibleTiles.map((tile, idx) => {
                                    const isHeroThree = totalCount === 3 && idx === 0;
                                    const isLastOverflow = idx === 3 && remainingCount > 0;
                                    const tileHeightClass =
                                      totalCount === 2
                                        ? 'h-[190px] sm:h-[225px]'
                                        : isHeroThree
                                          ? 'col-span-2 h-[175px] sm:h-[210px]'
                                          : totalCount === 3
                                            ? 'h-[115px] sm:h-[135px]'
                                            : 'h-[125px] sm:h-[155px]';

                                    return (
                                      <button
                                        key={tile.index ?? idx}
                                        type="button"
                                        onClick={() => openSpriteTileLightbox(idx)}
                                        className={`relative overflow-hidden bg-slate-900/60 cursor-pointer group/tile focus:outline-none w-full flex items-center justify-center ${tileHeightClass} ${totalCount >= 4 || totalCount === 2 ? 'rounded-sm' : 'rounded-sm'
                                          }`}
                                        title={isLastOverflow ? `View all ${totalCount} photos` : tile.name || `Photo ${idx + 1}`}
                                      >
                                        {/* Strict clipped sprite frame scaled cleanly without collapsing inside flex */}
                                        <div className="relative w-full h-full overflow-hidden flex items-center justify-center bg-gradient-to-r from-slate-800/80 via-slate-700/60 to-slate-800/80 animate-pulse">
                                          <div
                                            className="relative overflow-hidden shrink-0"
                                            style={{
                                              width: '100%',
                                              height: '100%',
                                              aspectRatio: `${tile.sw} / ${tile.sh}`
                                            }}
                                          >
                                            <img
                                              src={message.fileUrl}
                                              alt={tile.name || `Photo ${idx + 1}`}
                                              loading="eager"
                                              decoding="async"
                                              draggable={false}
                                              className="opacity-0 transition-all duration-200 group-hover/tile:scale-[1.03]"
                                              style={getSpriteTileFrameStyle(message.fileUrl, message.spriteGrid, tile)}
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
                                                  return;
                                                }
                                                setImgBroken(true);
                                              }}
                                            />
                                          </div>
                                        </div>

                                        {isLastOverflow && (
                                          <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex flex-col items-center justify-center text-white font-bold">
                                            <span className="text-2xl sm:text-3xl tracking-tight leading-none">+{remainingCount}</span>
                                            <span className="text-[10px] font-medium text-white/80 mt-0.5">{totalCount} photos</span>
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              );
                            })() : (
                              <SmartImage
                                src={message.fileUrl}
                                alt={message.fileName || 'Shared image'}
                                loading="eager"
                                wrapperClassName="rounded-xl bg-slate-900/50 min-h-[120px] min-w-[160px]"
                                onClick={() => {
                                  resetImgTransform();
                                  setActiveTileIndex(null);
                                  setActiveTileUrl(null);
                                  setLightboxOpen(true);
                                }}
                                onTouchStart={(e) => {
                                  // 2-finger pinch on the small chat image seamlessly opens the full-screen lightbox
                                  if (e.touches.length === 2) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    resetImgTransform();
                                    setActiveTileIndex(null);
                                    setActiveTileUrl(null);
                                    setLightboxOpen(true);
                                  }
                                }}
                                onTouchMove={(e) => {
                                  if (e.touches.length === 2) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }
                                }}
                                className="max-h-64 min-h-[120px] min-w-[160px] max-w-full w-auto rounded-xl object-cover cursor-pointer hover:opacity-95 touch-pan-y select-none"
                                onError={() => setImgBroken(true)}
                              />
                            )
                          ) : (
                            <div
                              className={`flex items-center space-x-2.5 p-2.5 rounded-xl border transition ${isMe
                                  ? 'bg-indigo-700/60 border-indigo-500/40 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white'
                                }`}
                            >
                              <div className="p-2 rounded-lg bg-black/20 flex-shrink-0">
                                <ImageOff className="w-4 h-4 opacity-80" />
                              </div>
                              <div className="text-left overflow-hidden min-w-0 flex-1">
                                <div className="font-semibold text-xs truncate">{message.fileName || 'Image'}</div>
                                <div className="text-[10px] opacity-75">Photo unavailable or expired</div>
                              </div>
                            </div>
                          )}
                          {lightboxOpen && !imgBroken && (
                            <div
                              onTouchStart={(e) => e.stopPropagation()}
                              onTouchMove={(e) => e.stopPropagation()}
                              onTouchEnd={(e) => e.stopPropagation()}
                              onTouchCancel={(e) => e.stopPropagation()}
                              onMouseDown={(e) => e.stopPropagation()}
                              onMouseMove={(e) => e.stopPropagation()}
                              onMouseUp={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxDismissY(0);
                                setLightboxOpen(false);
                              }}
                              style={{
                                backgroundColor: `rgba(0, 0, 0, ${Math.max(0.25, 0.92 - Math.abs(lightboxDismissY) / 380)})`
                              }}
                              className="fixed inset-0 z-[150] flex flex-col items-center justify-center p-3 sm:p-6 backdrop-blur-md animate-fadeIn transition-colors touch-none overscroll-none"
                            >
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="mb-3 flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-slate-900/90 border border-slate-700 text-xs text-slate-200 shadow-xl"
                              >
                                <button
                                  type="button"
                                  onClick={() => applyZoomAtPoint(imgZoom - 0.25)}
                                  className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                                  title="Zoom Out"
                                >
                                  <ZoomOut className="w-4 h-4" />
                                </button>
                                <span className="px-2 font-mono font-semibold">{Math.round(imgZoom * 100)}%</span>
                                <button
                                  type="button"
                                  onClick={() => applyZoomAtPoint(imgZoom + 0.25)}
                                  className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                                  title="Zoom In"
                                >
                                  <ZoomIn className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setImgRotate((r) => (r + 90) % 360)}
                                  className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                                  title="Rotate 90°"
                                >
                                  <RotateCw className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={resetImgTransform}
                                  className="px-2 py-1 rounded-lg hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                                >
                                  Reset
                                </button>
                                {hasSpriteGrid && activeTileIndex !== null && (
                                  <div className="flex items-center gap-1 pr-1 border-r border-slate-700">
                                    <button
                                      type="button"
                                      disabled={activeTileIndex <= 0}
                                      onClick={() => openSpriteTileLightbox(activeTileIndex - 1)}
                                      className="px-2 py-1 rounded-lg hover:bg-slate-800 disabled:opacity-30 cursor-pointer text-[11px] font-semibold"
                                      title="Previous photo"
                                    >
                                      Prev
                                    </button>
                                    <span className="text-[10px] font-mono text-slate-400">
                                      {activeTileIndex + 1}/{message.spriteGrid.tiles.length}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={activeTileIndex >= message.spriteGrid.tiles.length - 1}
                                      onClick={() => openSpriteTileLightbox(activeTileIndex + 1)}
                                      className="px-2 py-1 rounded-lg hover:bg-slate-800 disabled:opacity-30 cursor-pointer text-[11px] font-semibold"
                                      title="Next photo"
                                    >
                                      Next
                                    </button>
                                  </div>
                                )}
                                <a
                                  href={activeLightboxSrc}
                                  download={activeLightboxName}
                                  className="p-1.5 rounded-lg hover:bg-slate-800 text-emerald-400 cursor-pointer"
                                  title="Download"
                                >
                                  <Download className="w-4 h-4" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => setLightboxOpen(false)}
                                  className="p-1.5 rounded-lg hover:bg-slate-800 text-rose-400 cursor-pointer"
                                  title="Close"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                              <div
                                ref={viewportRef}
                                onClick={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  if (imgZoomRef.current > 1.05) {
                                    resetImgTransform();
                                  } else {
                                    applyZoomAtPoint(2.25, e.clientX, e.clientY);
                                  }
                                }}
                                onMouseDown={(e) => {
                                  if (e.button !== 0 || imgZoomRef.current <= 1) return;
                                  e.preventDefault();
                                  setIsPanning(true);
                                  dragStateRef.current = {
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    panX: imgPanRef.current.x,
                                    panY: imgPanRef.current.y
                                  };
                                }}
                                onMouseMove={(e) => {
                                  if (!dragStateRef.current) return;
                                  setImgPan({
                                    x: dragStateRef.current.panX + (e.clientX - dragStateRef.current.startX),
                                    y: dragStateRef.current.panY + (e.clientY - dragStateRef.current.startY)
                                  });
                                }}
                                onMouseUp={() => {
                                  dragStateRef.current = null;
                                  setIsPanning(false);
                                }}
                                onMouseLeave={() => {
                                  dragStateRef.current = null;
                                  setIsPanning(false);
                                }}
                                onTouchStart={(e) => {
                                  if (e.touches.length === 2) {
                                    const [t1, t2] = [e.touches[0], e.touches[1]];
                                    const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
                                    const angle = Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * (180 / Math.PI);
                                    pinchStateRef.current = {
                                      startDist: dist,
                                      startAngle: angle,
                                      startRotate: imgRotate || 0,
                                      startZoom: imgZoomRef.current,
                                      startPanX: imgPanRef.current.x,
                                      startPanY: imgPanRef.current.y,
                                      midX: (t1.clientX + t2.clientX) / 2,
                                      midY: (t1.clientY + t2.clientY) / 2
                                    };
                                    dragStateRef.current = null;
                                    setIsPanning(true);
                                  } else if (e.touches.length === 1 && imgZoomRef.current > 1.05) {
                                    const t = e.touches[0];
                                    lbSwipeRef.current = null;
                                    dragStateRef.current = {
                                      startX: t.clientX,
                                      startY: t.clientY,
                                      panX: imgPanRef.current.x,
                                      panY: imgPanRef.current.y
                                    };
                                    setIsPanning(true);
                                  } else if (e.touches.length === 1) {
                                    const t = e.touches[0];
                                    const now = Date.now();
                                    if (isDoubleTap(lbLastTapRef.current, now)) {
                                      lbLastTapRef.current = 0;
                                      lbSwipeRef.current = null;
                                      triggerHaptic('light');
                                      if (imgZoomRef.current > 1.05) resetImgTransform();
                                      else applyZoomAtPoint(2.25, t.clientX, t.clientY);
                                      return;
                                    }
                                    lbLastTapRef.current = now;
                                    lbSwipeRef.current = {
                                      startX: t.clientX,
                                      startY: t.clientY,
                                      dx: 0,
                                      dy: 0
                                    };
                                  }
                                }}
                                onTouchMove={(e) => {
                                  if (e.touches.length === 2 && pinchStateRef.current) {
                                    e.preventDefault();
                                    const [t1, t2] = [e.touches[0], e.touches[1]];
                                    const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
                                    const angle = Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * (180 / Math.PI);
                                    const midX = (t1.clientX + t2.clientX) / 2;
                                    const midY = (t1.clientY + t2.clientY) / 2;
                                    const p = pinchStateRef.current;
                                    const nextZoom = Math.min(5, Math.max(0.5, Number((p.startZoom * (dist / p.startDist)).toFixed(3))));
                                    const angleDelta = angle - (p.startAngle ?? angle);
                                    if (Math.abs(angleDelta) > 6) {
                                      setImgRotate(Math.round(p.startRotate + angleDelta));
                                    }
                                    const el = viewportRef.current;
                                    if (el && nextZoom > 1) {
                                      const rect = el.getBoundingClientRect();
                                      const cx = p.midX - (rect.left + rect.width / 2);
                                      const cy = p.midY - (rect.top + rect.height / 2);
                                      const ratio = nextZoom / p.startZoom;
                                      setImgPan({
                                        x: cx - (cx - p.startPanX) * ratio + (midX - p.midX),
                                        y: cy - (cy - p.startPanY) * ratio + (midY - p.midY)
                                      });
                                    } else if (nextZoom <= 1) {
                                      setImgPan({ x: 0, y: 0 });
                                    }
                                    setImgZoom(nextZoom);
                                  } else if (e.touches.length === 1 && dragStateRef.current) {
                                    e.preventDefault();
                                    const t = e.touches[0];
                                    setImgPan({
                                      x: dragStateRef.current.panX + (t.clientX - dragStateRef.current.startX),
                                      y: dragStateRef.current.panY + (t.clientY - dragStateRef.current.startY)
                                    });
                                  } else if (e.touches.length === 1 && lbSwipeRef.current) {
                                    const t = e.touches[0];
                                    const dx = t.clientX - lbSwipeRef.current.startX;
                                    const dy = t.clientY - lbSwipeRef.current.startY;
                                    lbSwipeRef.current.dx = dx;
                                    lbSwipeRef.current.dy = dy;
                                    // Visual feedback when dragging up or down to dismiss (WhatsApp-style)
                                    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.15) {
                                      setLightboxDismissY(dy);
                                    }
                                  }
                                }}
                                onTouchEnd={(e) => {
                                  if (e.touches.length < 2) pinchStateRef.current = null;
                                  if (e.touches.length === 0) {
                                    dragStateRef.current = null;
                                    setIsPanning(false);
                                    if (lbSwipeRef.current && imgZoomRef.current <= 1.05) {
                                      const { dx, dy } = lbSwipeRef.current;
                                      const dir = detectSwipeDirection(dx, dy, GESTURE_THRESHOLDS.SWIPE_MIN_DISTANCE);
                                      if ((dir === 'down' || dir === 'up') && Math.abs(dy) >= GESTURE_THRESHOLDS.SWIPE_DISMISS_DISTANCE) {
                                        triggerHaptic('light');
                                        setLightboxDismissY(0);
                                        setLightboxOpen(false);
                                      } else if (dir === 'left' && hasSpriteGrid && activeTileIndex !== null && activeTileIndex < message.spriteGrid.tiles.length - 1) {
                                        triggerHaptic('light');
                                        openSpriteTileLightbox(activeTileIndex + 1);
                                      } else if (dir === 'right' && hasSpriteGrid && activeTileIndex !== null && activeTileIndex > 0) {
                                        triggerHaptic('light');
                                        openSpriteTileLightbox(activeTileIndex - 1);
                                      }
                                    }
                                    lbSwipeRef.current = null;
                                    setLightboxDismissY(0);
                                  }
                                }}
                                className={`flex-1 w-full flex items-center justify-center overflow-hidden select-none touch-none ${imgZoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
                                  }`}
                              >
                                <img
                                  src={activeLightboxSrc}
                                  alt={activeLightboxName}
                                  draggable={false}
                                  className={`max-h-[82vh] max-w-[92vw] object-contain rounded-xl will-change-transform ${isPanning ? '' : 'transition-transform duration-150 ease-out'
                                    }`}
                                  style={{
                                    transformOrigin: 'center center',
                                    transform: `translate3d(${imgPan.x}px, ${imgPan.y + lightboxDismissY}px, 0) scale(${imgZoom}) rotate(${imgRotate}deg)`
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </>
                      ) : message.fileMimeType?.startsWith('video/') || message.messageType === 'video' ? (
                        <video src={message.fileUrl} controls className="max-h-60 rounded-xl" />
                      ) : message.fileMimeType?.startsWith('audio/') || message.messageType === 'audio' ? (
                        <VoiceMessagePlayer src={message.fileUrl} isMe={isMe} />
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFilePreviewOpen(true);
                            }}
                            className={`w-full flex items-center space-x-2 p-2.5 rounded-xl transition cursor-pointer ${isMe
                                ? 'bg-indigo-700/80 hover:bg-indigo-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-800 dark:text-white'
                              }`}
                          >
                            <File className="w-5 h-5 flex-shrink-0" />
                            <div className="text-left overflow-hidden min-w-0 flex-1">
                              <div className="font-semibold text-xs truncate">{message.fileName || 'Document'}</div>
                              <div className="text-[10px] opacity-75">
                                {message.fileSize ? `${Math.round(message.fileSize / 1024)} KB · ` : ''}Tap to preview
                              </div>
                            </div>
                            <Eye className="w-4 h-4 ml-auto flex-shrink-0 opacity-85" />
                          </button>

                          {filePreviewOpen && (
                            <div
                              onClick={() => setFilePreviewOpen(false)}
                              className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 animate-fadeIn"
                            >
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="w-full max-w-4xl h-[86dvh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
                              >
                                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/80">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <File className="w-4 h-4 text-indigo-400 shrink-0" />
                                    <span className="font-bold text-xs sm:text-sm truncate">{message.fileName || 'File Preview'}</span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <a
                                      href={message.fileUrl}
                                      download={message.fileName || 'file'}
                                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Download</span>
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => setFilePreviewOpen(false)}
                                      className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                                <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-auto p-2">
                                  {/pdf|text|json|csv|xml|html/i.test(message.fileMimeType || message.fileName || '') ? (
                                    <iframe
                                      src={message.fileUrl}
                                      title={message.fileName || 'File Preview'}
                                      className="w-full h-full rounded-xl bg-white"
                                    />
                                  ) : (
                                    <div className="text-center space-y-3 p-6">
                                      <File className="w-12 h-12 mx-auto text-indigo-400 opacity-80" />
                                      <div className="text-sm font-bold text-white">{message.fileName || 'Attachment'}</div>
                                      <div className="text-xs text-slate-400">
                                        {message.fileMimeType || 'Binary file'} {message.fileSize ? `· ${Math.round(message.fileSize / 1024)} KB` : ''}
                                      </div>
                                      <a
                                        href={message.fileUrl}
                                        download={message.fileName || 'file'}
                                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                                      >
                                        <Download className="w-4 h-4" />
                                        <span>Download File</span>
                                      </a>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Plaintext / E2EE Content with Clickable Links */}
                  {message.content && (
                    <RenderMessageContent
                      content={message.content}
                      isMe={isMe}
                      onOpenJoinModal={(code) => setJoinModalCode(code)}
                    />
                  )}
                </>
              )}

              {/* Bubble Footer: Timestamp, Edit tag, and Read Status */}
              <div
                className={`flex items-center space-x-1.5 mt-1 text-[10px] shrink-0 whitespace-nowrap select-none ${isMe ? 'text-indigo-200 justify-end' : 'text-slate-400 justify-end'
                  }`}
              >
                {message.isPinned && (
                  <Pin className="w-3 h-3 text-amber-400 fill-amber-400 flex-shrink-0" title="Pinned message" />
                )}
                {message.isEdited && <span className="italic">edited</span>}
                <span>{timeString}</span>

                {isMe && (
                  <span className="inline-flex items-center">
                    {message.status === 'failed' ? (
                      <span className="text-rose-300 font-semibold text-[9px]" title="Failed to send">
                        Failed
                      </span>
                    ) : message.status === 'sending' || message.isOptimistic ? (
                      <Clock className="w-3.5 h-3.5 opacity-80 animate-pulse" title="Sending..." />
                    ) : isRead ? (
                      <CheckCheck
                        className="w-3.5 h-3.5 text-sky-400 drop-shadow-[0_0_4px_rgba(56,189,248,0.55)] animate-tick-pop"
                        title="Read"
                      />
                    ) : isDelivered ? (
                      <CheckCheck
                        className="w-3.5 h-3.5 text-white/80 animate-tick-pop"
                        title="Delivered"
                      />
                    ) : (
                      <Check
                        className="w-3.5 h-3.5 text-white/65"
                        title="Sent"
                      />
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Reactions Pill Display with user active state */}
          {Object.keys(reactionGroups).length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {Object.entries(reactionGroups).map(([emoji, count]) => {
                const userReactedThis = (message.reactions || []).some(
                  (r) => (r.user?._id || r.user)?.toString() === user?._id?.toString() && r.emoji === emoji
                );

                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => reactToMessage(message._id, emoji)}
                    className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs transition cursor-pointer ${userReactedThis
                        ? 'bg-indigo-100 dark:bg-indigo-950/70 border border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-300 font-bold shadow-xs'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:scale-105 shadow-xs'
                      }`}
                    title={userReactedThis ? `Remove reaction ${emoji}` : `React with ${emoji}`}
                  >
                    <span>{emoji}</span>
                    <span className="text-[10px] font-semibold">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Micro-Actions Toolbar (Opens ONLY on Hold / Long-Press / Right-Click for both PC and Mobile) */}
        {!selectionMode && !isDeleted && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`${mobileActionsOpen
                ? `flex opacity-100 scale-100 z-30 shadow-lg absolute bottom-full mb-1.5 ${isMe ? 'right-0' : 'left-0'
                } max-w-[calc(100vw-2rem)]`
                : 'hidden'
              } transition-all duration-150 items-center space-x-0.5 p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-md`}
          >
            {/* Quick Emoji Reaction popup */}
            <div className="relative">
              <button
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                title="React"
              >
                <Smile className="w-3.5 h-3.5" />
              </button>

              {showEmojiPicker && (
                <div
                  className={`absolute bottom-full mb-1.5 ${isMe ? 'right-0 md:left-0 md:right-auto' : 'left-0'
                    } flex items-center space-x-1 p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-40`}
                >
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => {
                        reactToMessage(message._id, emoji);
                        setShowEmojiPicker(false);
                        setMobileActionsOpen(false);
                      }}
                      className="p-1 hover:scale-125 transition text-sm"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Reply */}
            <button
              onClick={() => setReplyMessage(message)}
              className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              title="Reply"
            >
              <Reply className="w-3.5 h-3.5" />
            </button>

            {/* Reply Privately (Group Chats) */}
            {isGroup && !isMe && message.sender?._id && (
              <button
                onClick={() => replyPrivatelyFromGroup(message)}
                className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                title="Reply privately"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Forward */}
            <button
              onClick={() => onForwardSingle?.(message)}
              className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              title="Forward message"
            >
              <Forward className="w-3.5 h-3.5" />
            </button>

            {/* Select multiple */}
            <button
              onClick={() => onStartSelect?.(message._id)}
              className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              title="Select messages"
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>

            {/* Pin / Unpin message */}
            <button
              onClick={handleTogglePin}
              className={`p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition ${message.isPinned ? 'text-amber-500 fill-amber-500' : 'text-slate-400 hover:text-amber-500'
                }`}
              title={message.isPinned ? 'Unpin message' : 'Pin message'}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>

            {/* Edit (if me) */}
            {isMe && (
              <button
                onClick={() => {
                  setEditContent(message.content);
                  setIsEditing(true);
                }}
                className="p-1 text-slate-400 hover:text-amber-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                title="Edit message"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Delete options */}
            <button
              onClick={handleDelete}
              className="p-1 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              title="Delete / Unsend options"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            {/* Share message */}
            <button
              onClick={async () => {
                await shareContent({
                  title: 'Message from PulseChat',
                  text: message.content || '',
                  url: message.fileUrl || undefined
                });
              }}
              className="p-1 text-slate-400 hover:text-sky-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              title="Share message"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>

            {/* Report (if not me) */}
            {!isMe && (
              <button
                onClick={() => setReportModalOpen(true)}
                className="p-1 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                title="Report message"
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[200] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !deleteBusy && setDeleteModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-slate-950 border border-white/15 shadow-2xl p-5 space-y-3 text-white"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold">Delete / Unsend Message</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="p-1 rounded-full hover:bg-white/10 text-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {message.scheduledDeleteAt && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                <span className="truncate">
                  Scheduled ({message.scheduledDeleteType === 'forEveryone' ? 'Both' : 'Me'}):{' '}
                  {new Date(message.scheduledDeleteAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => runDeleteChoice('forMe', { cancelSchedule: true })}
                  className="px-2 py-0.5 rounded-md bg-amber-500/30 hover:bg-amber-500/50 text-white font-bold shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {deleteErr && (
              <div className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">
                {deleteErr}
              </div>
            )}

            {!showScheduleDelete ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => runDeleteChoice('forMe')}
                  className="w-full px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-left text-xs font-semibold flex items-center justify-between cursor-pointer disabled:opacity-50"
                >
                  <span>Delete for me</span>
                  <span className="text-[10px] text-white/50">Hide on your side</span>
                </button>

                {isMe && (
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => runDeleteChoice('forEveryone')}
                    className="w-full px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-left text-xs font-bold flex items-center justify-between cursor-pointer disabled:opacity-50"
                  >
                    <span>Delete for both (Unsend)</span>
                    <span className="text-[10px] text-rose-100/80">Remove everywhere</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => setShowScheduleDelete(true)}
                  className="w-full px-4 py-2.5 rounded-2xl bg-indigo-600/25 hover:bg-indigo-600/35 border border-indigo-400/35 text-left text-xs font-semibold flex items-center justify-between text-indigo-100 cursor-pointer disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-300" />
                    Schedule delete
                  </span>
                  <span className="text-[10px] text-indigo-200/70">Auto-remove timer</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {isMe && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setScheduleTarget('forMe')}
                      className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                        scheduleTarget === 'forMe' ? 'bg-white text-slate-950' : 'text-white/70 hover:text-white'
                      }`}
                    >
                      For Me
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleTarget('forEveryone')}
                      className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                        scheduleTarget === 'forEveryone' ? 'bg-rose-500 text-white' : 'text-white/70 hover:text-white'
                      }`}
                    >
                      For Both
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: '1 min', ms: 60 * 1000 },
                    { label: '5 min', ms: 5 * 60 * 1000 },
                    { label: '1 hr', ms: 60 * 60 * 1000 },
                    { label: '24 hr', ms: 24 * 60 * 60 * 1000 }
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={deleteBusy}
                      onClick={() =>
                        runDeleteChoice(scheduleTarget, {
                          scheduledDeleteAt: new Date(Date.now() + p.ms).toISOString()
                        })
                      }
                      className="py-2 rounded-xl bg-white/10 hover:bg-indigo-600 text-[11px] font-bold cursor-pointer transition disabled:opacity-50"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-white/60 font-medium">Custom date &amp; time</label>
                  <input
                    type="datetime-local"
                    value={scheduleDateTime}
                    onChange={(e) => setScheduleDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScheduleDelete(false)}
                    className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={deleteBusy || !scheduleDateTime}
                    onClick={() =>
                      runDeleteChoice(scheduleTarget, {
                        scheduledDeleteAt: new Date(scheduleDateTime).toISOString()
                      })
                    }
                    className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-bold cursor-pointer"
                  >
                    Set Schedule
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        targetUser={message.sender}
        targetMessage={message}
      />

      {joinModalCode && (
        <JoinGroupModal
          isOpen={!!joinModalCode}
          onClose={() => setJoinModalCode(null)}
          initialCode={joinModalCode}
        />
      )}
    </>
  );
});
