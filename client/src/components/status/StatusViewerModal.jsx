
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  Clock,
  Users,
  Vote,
  Heart,
  Smile,
  Flame,
  Check,
  CheckCircle2,
  Circle,
  Lock,
  Sparkles,
  BarChart3,
  AlertCircle,
  Send,
  MessageCircle,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  Music
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useFeatureFlags, getMentionCapsuleClasses } from '../../context/FeatureFlagsContext';
import { useGSAP } from '@gsap/react';
import { animateStorySlideIn } from '../../utils/gsapAnimations';
import { Avatar } from '../common/Avatar';
import { StoryRing } from '../common/StoryRing';
import { getStoryTextStyle } from '../../utils/storyStyles';
import { autolinkStoryHtml, getPlainTextFromHtml, injectMentionCapsulesHtml } from '../../utils/storyRichText';
import { getSpriteTileFrameStyle, getImageFallbackUrl } from '../../utils/imageSpritePacker';
import { parseCssImageUrl } from '../common/ImageCropModal';
import {
  getYouTubeEmbedUrl,
  startBuiltInTrack,
  stopBuiltInTrack,
  setBuiltInTrackMuted
} from '../../utils/storyAudio';

const QUICK_EMOJIS = ['❤️', '😂', '🔥', '👏', '😮', '😢'];

export const StatusViewerModal = ({
  isOpen,
  onClose,
  statusGroup,
  initialSlideMode = 'auto',
  onNextUser,
  onPrevUser,
  onStatusDeleted,
  onStatusViewed
}) => {
  const { user: currentUser, token } = useAuth();
  const { socket } = useSocket();
  const { mentionCapsuleConfig } = useFeatureFlags();
  const storySlideRef = useRef(null);

  const [currentIndex, setCurrentIndex] = useState(0);

  useGSAP(
    () => {
      if (!isOpen || !storySlideRef.current) return;
      animateStorySlideIn(storySlideRef.current);
    },
    { dependencies: [isOpen, currentIndex, statusGroup?.user?._id] }
  );
  const [activeStatus, setActiveStatus] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [sheetTab, setSheetTab] = useState(null);
  const [voting, setVoting] = useState(false);
  const [pollError, setPollError] = useState('');
  const [floatingParticles, setFloatingParticles] = useState([]);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replySuccess, setReplySuccess] = useState(false);
  const [isTextExpanded, setIsTextExpanded] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [mediaError, setMediaError] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const viewerRef = useRef(null);
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const holdTimerRef = useRef(null);
  const gestureRef = useRef(null);

  const activeStatusRef = useRef(activeStatus);
  // Ref mirror of `voting` so socket closures always see the live value.
  const votingRef = useRef(false);
  // Incremented on every vote start; lets us discard stale network responses.
  const voteVersionRef = useRef(0);

  useEffect(() => {
    activeStatusRef.current = activeStatus;
  }, [activeStatus]);

  const timerRef = useRef(null);
  const elapsedRef = useRef(0);
  const DURATION_MS = 6500;

  const statuses = statusGroup?.statuses || [];
  const authorUserId = (
    statusGroup?.user?._id ||
    statusGroup?.user ||
    activeStatus?.user?._id ||
    activeStatus?.user
  )?.toString();
  const currentUserId = currentUser?._id?.toString();
  const isMine = Boolean(authorUserId && currentUserId && authorUserId === currentUserId);
  const isOwnerOrAdmin = isMine || Boolean(currentUser?.role === 'admin' && (activeStatus?.isAdminStory || statusGroup?.isOfficial));
  const viewerIsOfficial = Boolean(
    activeStatus?.isAdminStory ||
    statusGroup?.user?.isOfficial ||
    (statusGroup?.user?.nickname || '').toLowerCase().includes('pulsechat')
  );

  // Floating reaction particle spawner.
  const spawnFloatingReaction = (emoji) => {
    const burst = Array.from({ length: 9 }).map((_, i) => ({
      id: `${Date.now()}_${Math.random()}_${i}`,
      emoji,
      left: 18 + Math.random() * 64,
      size: 26 + Math.floor(Math.random() * 22),
      duration: 2.0 + Math.random() * 0.4,
      delay: i * 0.06
    }));

    setFloatingParticles((prev) => [...prev, ...burst]);

    setTimeout(() => {
      setFloatingParticles((prev) =>
        prev.filter((p) => !burst.some((b) => b.id === p.id))
      );
    }, 2800);
  };

  // Set starting slide index when switching to a user's story group
  useEffect(() => {
    if (!statuses || statuses.length === 0) {
      setCurrentIndex(0);
      return;
    }

    let targetIndex = 0;
    if (initialSlideMode === 'last') {
      targetIndex = statuses.length - 1;
    } else if (initialSlideMode === 'first') {
      targetIndex = 0;
    } else {
      const firstUncompletedIndex = statuses.findIndex((s) => !s.hasViewed);
      targetIndex = firstUncompletedIndex >= 0 ? firstUncompletedIndex : 0;
    }

    setCurrentIndex(targetIndex);
    elapsedRef.current = 0;
    setProgress(0);
    setSheetTab(null);
  }, [statusGroup?.user?._id, statusGroup?.user, initialSlideMode]);

  // Clamp currentIndex if statuses shrink (e.g. deleted status)
  useEffect(() => {
    if (statuses.length > 0 && currentIndex >= statuses.length) {
      setCurrentIndex(statuses.length - 1);
    }
  }, [statuses.length, currentIndex]);

  // Sync activeStatus whenever slide index or statusGroup updates.
  useEffect(() => {
    if (statuses && statuses[currentIndex]) {
      const incoming = statuses[currentIndex];
      if (!incoming) return; // guard against sparse arrays

      setActiveStatus((prev) => {
        if (!prev || prev._id?.toString() !== incoming._id?.toString()) {
          return incoming;
        }

        // Merge incoming feed data with local live data (viewers/reactions/poll).
        // Always ensure poll options have a valid votes[] array.
        const mergePoll = () => {
          // Don't let a stale feed update overwrite our optimistic/confirmed poll
          // while a vote network request is still in-flight.
          if (votingRef.current) return prev.poll;
          const src = incoming.poll || prev.poll;
          if (!src) return undefined;
          return {
            ...src,
            options: (src.options || []).filter(Boolean).map((opt) => ({
              ...opt,
              votes: Array.isArray(opt.votes) ? opt.votes : []
            }))
          };
        };

        return {
          ...incoming,
          viewers: incoming.viewers || prev.viewers || [],
          reactions: incoming.reactions || prev.reactions || [],
          poll: mergePoll()
        };
      });
    } else {
      setActiveStatus(null);
    }
  }, [currentIndex, statusGroup]);

  // Mark status item as fully completed (only called when user finishes watching it or advances)
  const handleCompleteCurrentStatus = useCallback(
    (statusId) => {
      if (!statusId || isOwnerOrAdmin) return;
      const sIdStr = statusId.toString();

      // Mark locally as viewed/completed
      setActiveStatus((prev) =>
        prev && prev._id?.toString() === sIdStr
          ? { ...prev, hasViewed: true }
          : prev
      );

      // Inform StatusContext to update group completion state
      onStatusViewed?.(sIdStr, authorUserId, true);

      // Inform server of completion
      if (token) {
        const viewUrl = statusGroup?.isBusiness && statusGroup?.businessId
          ? `/api/business/${statusGroup.businessId}/stories/${sIdStr}/view`
          : `/api/status/${sIdStr}/view`;
        fetch(viewUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ completed: true }),
          credentials: 'include'
        }).catch(console.error);
      }
    },
    [isOwnerOrAdmin, authorUserId, onStatusViewed, token, statusGroup?.isBusiness, statusGroup?.businessId]
  );

  // Immediately record the view on the server for real-time viewer count without marking completed prematurely
  useEffect(() => {
    if (!activeStatus?._id || !isOpen) return;

    if (!isOwnerOrAdmin && token) {
      const viewUrl = statusGroup?.isBusiness && statusGroup?.businessId
        ? `/api/business/${statusGroup.businessId}/stories/${activeStatus._id}/view`
        : `/api/status/${activeStatus._id}/view`;
      fetch(viewUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ completed: false }),
        credentials: 'include'
      })
        .then((res) => res.json())
        .then((data) => {
          if (data?.viewersCount !== undefined) {
            setActiveStatus((prev) =>
              prev && prev._id?.toString() === activeStatus._id?.toString()
                ? { ...prev, viewersCount: data.viewersCount }
                : prev
            );
          }
        })
        .catch(console.error);
    }
  }, [activeStatus?._id, isOwnerOrAdmin, isOpen, token]);

  // Fetch fresh status details (creator or admin viewing official story gets live viewers/reactions list)
  const fetchLiveStatusData = async () => {
    if (!activeStatus?._id || !token || !isOwnerOrAdmin) return;

    try {
      const endpoint = statusGroup?.isBusiness && statusGroup?.businessId
        ? `/api/business/${statusGroup.businessId}/stories`
        : (activeStatus.isAdminStory || statusGroup?.isOfficial)
          ? '/api/admin/stories'
          : '/api/status/mine';

      const res = await fetch(endpoint, {
        headers: {
          Authorization: `Bearer ${token}`
        },
        credentials: 'include'
      });

      const data = await res.json();
      const list = data.stories || data.statuses || [];

      if (data.success && Array.isArray(list)) {
        const found = list.find(
          (s) => s._id?.toString() === activeStatus._id?.toString()
        );

        if (found) {
          setActiveStatus((prev) => ({
            ...prev,
            viewers: found.viewers || prev?.viewers || [],
            viewersCount: (found.viewers || []).length,
            reactions: found.reactions || prev?.reactions || [],
            poll: found.poll || prev?.poll
          }));
        }
      }
    } catch (err) {
      console.warn('Fetch live status error:', err);
    }
  };

  // Real-time socket updates.
  useEffect(() => {
    if (!socket || !isOpen) return undefined;

    const handleStatusViewed = (payload) => {
      // Live viewer list updates for creator or admin
      if (!isOwnerOrAdmin) return;

      const curId = activeStatusRef.current?._id?.toString();

      if (payload.statusId?.toString() === curId && payload.viewer) {
        setActiveStatus((prev) => {
          if (!prev || prev._id?.toString() !== payload.statusId?.toString()) {
            return prev;
          }

          const viewers = prev.viewers || [];

          const exists = viewers.some(
            (v) =>
              (v.user?._id || v.user)?.toString() ===
              (payload.viewer?._id || payload.viewer)?.toString()
          );

          if (exists) return prev;

          const updatedViewers = [
            ...viewers,
            {
              user: payload.viewer,
              viewedAt: payload.viewer.viewedAt || new Date()
            }
          ];

          return {
            ...prev,
            viewers: updatedViewers,
            viewersCount: payload.totalViewers || updatedViewers.length
          };
        });
      }
    };

    const handleStatusReaction = (payload) => {
      const curId = activeStatusRef.current?._id?.toString();

      if (payload.statusId?.toString() === curId) {
        if (payload.emoji && payload.action !== 'removed') {
          spawnFloatingReaction(payload.emoji);
        }

        // Only the creator maintains the live list of who reacted
        if (isMine) {
          setActiveStatus((prev) => {
            if (!prev || prev._id?.toString() !== payload.statusId?.toString()) {
              return prev;
            }

            return {
              ...prev,
              reactions: payload.reactions || []
            };
          });
        }
      }
    };

    const handleReactionAnim = (payload) => {
      const curId = activeStatusRef.current?._id?.toString();
      if (payload.statusId?.toString() === curId && payload.emoji && payload.action !== 'removed') {
        spawnFloatingReaction(payload.emoji);
      }
    };

    const handleStatusPollVoted = (payload) => {
      const curId = activeStatusRef.current?._id?.toString();

      if (payload.statusId?.toString() === curId) {
        // Skip socket broadcast while we have an in-flight vote — our optimistic
        // state is fresher than a potentially stale server broadcast.
        if (votingRef.current) return;

        setActiveStatus((prev) => {
          if (!prev || prev._id?.toString() !== payload.statusId?.toString()) {
            return prev;
          }

          const incomingPoll = payload.poll;
          if (!incomingPoll) return prev;

          // Normalise options: guard against undefined entries and ensure
          // opt.votes is always an array so .some()/.length never throws.
          const rawOptions = Array.isArray(incomingPoll.options)
            ? incomingPoll.options
            : [];

          const normalizedOptions = rawOptions
            .filter(Boolean) // drop any undefined / null entries
            .map((opt, idx) => {
              const prevOpt = prev.poll?.options?.[idx];
              const votes = Array.isArray(opt.votes)
                ? opt.votes
                : Array.isArray(prevOpt?.votes)
                  ? prevOpt.votes   // keep the previous voter list when server stripped it
                  : [];
              return { ...opt, votes };
            });

          return {
            ...prev,
            poll: { ...incomingPoll, options: normalizedOptions }
          };
        });
      }
    };

    const handleStatusReply = (payload) => {
      const curId = activeStatusRef.current?._id?.toString();
      if (payload.statusId?.toString() === curId && isOwnerOrAdmin) {
        setActiveStatus((prev) => {
          if (!prev || prev._id?.toString() !== payload.statusId?.toString()) return prev;
          const replies = prev.replies || [];
          return {
            ...prev,
            replies: [
              ...replies,
              {
                _id: payload.replyId || `${Date.now()}`,
                message: payload.message,
                user: payload.sender,
                conversationId: payload.conversationId,
                createdAt: payload.createdAt || new Date()
              }
            ],
            repliesCount: (prev.repliesCount || replies.length) + 1
          };
        });
      }
    };

    socket.on('status:viewed', handleStatusViewed);
    socket.on('status:reaction', handleStatusReaction);
    socket.on('status:reaction_anim', handleReactionAnim);
    socket.on('status:poll_voted', handleStatusPollVoted);
    socket.on('status:reply', handleStatusReply);
    socket.on('status:admin_story_reply', handleStatusReply);

    return () => {
      socket.off('status:viewed', handleStatusViewed);
      socket.off('status:reaction', handleStatusReaction);
      socket.off('status:reaction_anim', handleReactionAnim);
      socket.off('status:poll_voted', handleStatusPollVoted);
      socket.off('status:reply', handleStatusReply);
      socket.off('status:admin_story_reply', handleStatusReply);
    };
  }, [socket, isOpen, isOwnerOrAdmin]);

  const isVideoStatus = Boolean(
    activeStatus?.mediaUrl &&
    !mediaError &&
    (activeStatus.mediaType === 'video' ||
      /(\.mp4|\.webm|\.ogg|\.mov)(\?.*)?$/i.test(activeStatus.mediaUrl) ||
      activeStatus.mediaUrl.startsWith('data:video/'))
  );

  // Determine if story timer must stay paused
  const shouldPause = Boolean(
    !autoAdvance ||
    isPaused ||
    isReplying ||
    isTextExpanded ||
    replyText.trim().length > 0 ||
    sendingReply ||
    sheetTab !== null
  );

  const handleNext = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    elapsedRef.current = 0;
    setProgress(0);
    setSheetTab(null);
    setReplyText('');
    setIsReplying(false);
    setIsPaused(false);
    setIsTextExpanded(false);

    if (activeStatusRef.current?._id) {
      handleCompleteCurrentStatus(activeStatusRef.current._id);
    }

    if (currentIndex < statuses.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else if (onNextUser) {
      onNextUser();
    } else {
      onClose();
    }
  }, [currentIndex, statuses.length, handleCompleteCurrentStatus, onNextUser, onClose]);

  const handlePrev = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    elapsedRef.current = 0;
    setProgress(0);
    setSheetTab(null);
    setReplyText('');
    setIsReplying(false);
    setIsPaused(false);
    setIsTextExpanded(false);

    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    } else if (onPrevUser) {
      onPrevUser();
    }
  }, [currentIndex, onPrevUser]);

  // Keyboard navigation (Desktop: Arrows, Escape, Spacebar)
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      const target = event.target;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (isTyping) return;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handlePrev();
      } else if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        setIsPaused((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleNext, handlePrev, onClose]);

  // Story timer and animated progress bar (images & text; videos advance on onEnded).
  useEffect(() => {
    if (!isOpen || shouldPause || !activeStatus || isVideoStatus) {
      return undefined;
    }

    const interval = 50;

    timerRef.current = setInterval(() => {
      elapsedRef.current = Math.min(DURATION_MS, elapsedRef.current + interval);
      setProgress((elapsedRef.current / DURATION_MS) * 100);

      if (elapsedRef.current >= DURATION_MS) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        handleNext();
      }
    }, interval);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isOpen, shouldPause, activeStatus, isVideoStatus, handleNext]);

  // Sync video playback with pause/resume state
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideoStatus) return;

    if (shouldPause || !isOpen) {
      video.pause();
    } else {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    }
  }, [shouldPause, isOpen, isVideoStatus, activeStatus?._id]);

  // Reset elapsed time and media error whenever the displayed status changes.
  useEffect(() => {
    elapsedRef.current = 0;
    setProgress(0);
    setReplyText('');
    setIsReplying(false);
    setIsPaused(false);
    setIsTextExpanded(false);
    setMediaError(false);

    return () => {
      if (videoRef.current) {
        videoRef.current.pause();
      }
    };
  }, [activeStatus?._id]);

  // Play/pause/stop story audio (built-in Web Audio tracks & uploaded/direct audio)
  useEffect(() => {
    const activeTrack = activeStatus?.audio?.url ? activeStatus.audio : null;
    if (!isOpen || !activeTrack) {
      stopBuiltInTrack();
      setAudioBlocked(false);
      return undefined;
    }

    if (activeTrack.sourceType === 'builtin' || activeTrack.url.startsWith('builtin:')) {
      if (shouldPause) {
        stopBuiltInTrack();
      } else {
        const started = startBuiltInTrack(activeTrack.url, isAudioMuted);
        setAudioBlocked(!started);
      }
      return () => stopBuiltInTrack();
    }

    stopBuiltInTrack();
    if (activeTrack.sourceType !== 'youtube' && audioRef.current) {
      audioRef.current.muted = isAudioMuted;
      if (shouldPause) {
        audioRef.current.pause();
      } else {
        const p = audioRef.current.play();
        if (p && typeof p.then === 'function') {
          p.then(() => setAudioBlocked(false)).catch(() => setAudioBlocked(true));
        }
      }
    }
    return undefined;
  }, [isOpen, shouldPause, isAudioMuted, activeStatus?._id, activeStatus?.audio]);

  useEffect(() => {
    setBuiltInTrackMuted(isAudioMuted);
    if (audioRef.current) audioRef.current.muted = isAudioMuted;
  }, [isAudioMuted]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (videoRef.current) videoRef.current.pause();
      stopBuiltInTrack();
    };
  }, []);

  if (!isOpen || !activeStatus) return null;

  const formatTime = (d) =>
    d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

  // Unified Pointer Events for Tap, Swipe Left/Right, and Long-Press Pause
  const handlePointerDown = (e) => {
    // Only primary mouse button (0) or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Ignore interactions with buttons, links, inputs, polls, or explicit no-gesture regions
    if (e.target.closest('button, input, textarea, a, [data-no-gesture="true"]')) return;

    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      moved: false,
      wasHold: false
    };

    holdTimerRef.current = setTimeout(() => {
      if (gestureRef.current && !gestureRef.current.moved) {
        gestureRef.current.wasHold = true;
        setIsPaused(true);
      }
    }, 180);
  };

  const handlePointerMove = (e) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.hypot(dx, dy) > 10) {
      g.moved = true;
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    }
  };

  const handlePointerUp = (e) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    const g = gestureRef.current;
    gestureRef.current = null;

    if (!g || g.pointerId !== e.pointerId) return;

    if (g.wasHold) {
      if (!isReplying && !replyText.trim() && !sendingReply) {
        setIsPaused(false);
      }
      return;
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const dt = Date.now() - g.startTime;

    // Vertical swipe down -> dismiss story viewer smoothly
    if (dy >= 75 && dy > Math.abs(dx) * 1.25) {
      if (onClose) onClose();
      return;
    }

    // Horizontal swipe threshold: >= 48px and predominantly horizontal
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        // Swipe left -> Next user's story (or close if final user)
        if (onNextUser) onNextUser();
        else onClose();
      } else {
        // Swipe right -> Previous user's story (or stay if first user)
        if (onPrevUser) onPrevUser();
      }
      return;
    }

    // Tap detection (no significant movement, short duration)
    if (!g.moved && dt < 260) {
      if (isReplying || replyText.trim()) {
        if (!replyText.trim()) {
          setIsReplying(false);
          setIsPaused(false);
        }
        return;
      }
      if (isTextExpanded) {
        setIsTextExpanded(false);
        return;
      }

      const rect = viewerRef.current?.getBoundingClientRect();
      if (rect) {
        const relX = e.clientX - rect.left;
        if (relX < rect.width * 0.35) {
          handlePrev();
        } else {
          handleNext();
        }
      } else {
        handleNext();
      }
    }
  };

  const handlePointerCancel = (e) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const g = gestureRef.current;
    if (g && (!e || g.pointerId === e.pointerId)) {
      if (g.wasHold && !isReplying && !replyText.trim() && !sendingReply) {
        setIsPaused(false);
      }
      gestureRef.current = null;
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this status update?')) return;

    try {
      const deleteUrl = statusGroup?.isBusiness && statusGroup?.businessId
        ? `/api/business/${statusGroup.businessId}/stories/${activeStatus._id}`
        : `/api/status/${activeStatus._id}`;
      const res = await fetch(deleteUrl, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        credentials: 'include'
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.success === false) {
        console.error(data.message || 'Failed to delete status');
        return;
      }

      if (onStatusDeleted) {
        onStatusDeleted(activeStatus._id);
      }

      if (statuses.length <= 1) {
        onClose();
      } else {
        handleNext();
      }
    } catch (err) {
      console.error('Delete status error:', err);
    }
  };

  const handleSendReaction = async (emoji) => {
    if (!token || !activeStatus?._id) return;

    spawnFloatingReaction(emoji);
    handleCompleteCurrentStatus(activeStatus._id);

    try {
      const res = await fetch(`/api/status/${activeStatus._id}/react`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        credentials: 'include',
        body: JSON.stringify({ emoji })
      });

      const data = await res.json();

      if (data.success && data.reactions) {
        setActiveStatus((prev) =>
          prev
            ? {
              ...prev,
              reactions: data.reactions,
              viewers: data.viewers || prev.viewers
            }
            : prev
        );
      }
    } catch (err) {
      console.error('React error:', err);
    }
  };

  const handleSendReply = async (e) => {
    if (e) e.preventDefault();
    if (!replyText.trim() || sendingReply || !activeStatus?._id) return;

    const sId = activeStatus._id.toString();
    const messageToSend = replyText.trim();
    setSendingReply(true);
    setIsPaused(true);
    setIsReplying(true);

    try {
      const replyUrl = statusGroup?.isBusiness && statusGroup?.businessId
        ? `/api/business/${statusGroup.businessId}/stories/${sId}/reply`
        : `/api/status/${sId}/reply`;
      const res = await fetch(replyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        credentials: 'include',
        body: JSON.stringify({ message: messageToSend })
      });
      const data = await res.json();
      if (data.success) {
        setReplyText('');
        setIsReplying(false);
        setIsPaused(false);
        setReplySuccess(true);
        setTimeout(() => setReplySuccess(false), 2500);
        // Mark status completed and advance view
        handleCompleteCurrentStatus(sId);
      }
    } catch (err) {
      console.error('Error replying to story:', err);
    } finally {
      setSendingReply(false);
      setIsReplying(false);
      setIsPaused(false);
    }
  };

  const handleVotePoll = async (optionIndex) => {
    if (!token || voting || activeStatus?.poll?.isClosed) return;

    handleCompleteCurrentStatus(activeStatus._id);
    setVoting(true);
    votingRef.current = true;
    // Bump version so stale network responses can be detected and discarded.
    voteVersionRef.current += 1;
    const myVersion = voteVersionRef.current;
    setPollError('');

    const curUserId = currentUserId?.toString();
    const prevStatusState = activeStatus;
    const prevPollState = activeStatus.poll;
    if (!prevPollState) {
      setVoting(false);
      return;
    }

    // 1. INSTANT OPTIMISTIC UPDATE (0ms on tap)
    const options = Array.isArray(prevPollState.options) ? prevPollState.options : [];
    const targetOpt = options[optionIndex];
    if (!targetOpt) {
      setVoting(false);
      return;
    }

    const alreadyVotedTarget = (targetOpt.votes || []).some(
      (v) => (v?._id || v)?.toString() === curUserId
    );

    const optimisticOptions = options.map((opt, idx) => {
      const votes = Array.isArray(opt.votes) ? [...opt.votes] : [];
      // Status polls enforce one vote per user; clicking again removes vote
      let nextVotes = votes.filter((v) => (v?._id || v)?.toString() !== curUserId);

      if (idx === optionIndex && !alreadyVotedTarget) {
        nextVotes.push({
          _id: curUserId,
          username: currentUser?.username,
          nickname: currentUser?.nickname,
          avatar: currentUser?.avatar
        });
      }

      return {
        ...opt,
        votes: nextVotes,
        voteCount: nextVotes.length
      };
    });

    const optimisticPoll = {
      ...prevPollState,
      options: optimisticOptions
    };

    setActiveStatus((prev) => (prev ? { ...prev, poll: optimisticPoll } : prev));

    // 2. Background server synchronization
    try {
      const res = await fetch(`/api/status/${activeStatus._id}/poll/vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        credentials: 'include',
        body: JSON.stringify({ optionIndex })
      });

      const data = await res.json();

      // Discard if a newer vote was already issued (user changed option quickly)
      if (voteVersionRef.current !== myVersion) return;

      if (data.success && data.poll) {
        setActiveStatus((prev) => {
          if (!prev) return prev;
          const sPoll = data.poll;
          const normOpts = (sPoll.options || []).map((opt) => ({
            ...opt,
            votes: Array.isArray(opt.votes) ? opt.votes : []
          }));
          return {
            ...prev,
            poll: { ...sPoll, options: normOpts },
            viewers: data.viewers || prev.viewers
          };
        });
      } else {
        // Rollback on server error
        setActiveStatus(prevStatusState);
        setPollError(data.message || 'Failed to submit vote');
      }
    } catch (err) {
      console.error('Vote poll error:', err);
      // Rollback on network failure
      if (voteVersionRef.current === myVersion) {
        setActiveStatus(prevStatusState);
        setPollError('Network error voting on poll');
      }
    } finally {
      if (voteVersionRef.current === myVersion) {
        setVoting(false);
        votingRef.current = false;
      }
    }
  };

  const handleClosePoll = async () => {
    if (
      !window.confirm(
        'Are you sure you want to end this status poll? No further votes will be counted.'
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/status/${activeStatus._id}/poll/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        credentials: 'include'
      });

      const data = await res.json();

      if (data.success && data.poll) {
        setActiveStatus((prev) =>
          prev ? { ...prev, poll: data.poll } : prev
        );
      }
    } catch (err) {
      console.error('Close poll error:', err);
    }
  };

  const timeAgo = (dateStr) => {
    const diff = Math.floor(
      (Date.now() - new Date(dateStr).getTime()) / 1000
    );

    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;

    return `${Math.floor(diff / 3600)}h ago`;
  };

  const bgStyle =
    activeStatus.style?.background ||
    'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)';

  const fontClass =
    activeStatus.style?.font === 'serif'
      ? 'font-serif'
      : activeStatus.style?.font === 'mono'
        ? 'font-mono'
        : 'font-sans';

  // Check current user reaction.
  const reactionsList = activeStatus.reactions || [];
  const repliesList = activeStatus.replies || [];

  const myReaction = reactionsList.find(
    (r) => (r.user?._id || r.user)?.toString() === currentUserId
  );

  // Group reactions by emoji.
  const reactionCounts = reactionsList.reduce((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {});

  // Poll calculations.
  const poll = activeStatus.poll;
  const pollOptions = poll?.options || [];

  // For non-owners the server sends voteCount (number) instead of a full votes[]
  // to protect voter privacy. Use voteCount if present, else fall back to array length.
  const totalPollVotes = pollOptions.reduce(
    (sum, opt) => sum + (
      typeof opt.voteCount === 'number'
        ? opt.voteCount
        : (Array.isArray(opt.votes) ? opt.votes.length : 0)
    ),
    0
  );

  // Draw / winner detection for status poll
  const pollMaxVotes = pollOptions.reduce(
    (max, opt) => Math.max(max, typeof opt.voteCount === 'number' ? opt.voteCount : (opt.votes?.length || 0)),
    0
  );
  const pollTopOptions = pollMaxVotes > 0
    ? pollOptions.filter((opt) => (typeof opt.voteCount === 'number' ? opt.voteCount : (opt.votes?.length || 0)) === pollMaxVotes)
    : [];
  const isPollDraw = pollTopOptions.length > 1;

  const isPollClosed = Boolean(poll?.isClosed);

  const hasSpriteGrid =
    activeStatus.mediaType === 'image-grid' &&
    Boolean(activeStatus.spriteGrid?.tiles?.length > 1) &&
    Number(activeStatus.spriteGrid?.atlasWidth) > 0 &&
    Number(activeStatus.spriteGrid?.atlasHeight) > 0;
  const activeAudio = activeStatus.audio?.url ? activeStatus.audio : null;
  const parsedBgImg = parseCssImageUrl(activeStatus.backgroundImageUrl);
  const parsedFgMedia = parseCssImageUrl(activeStatus.mediaUrl);
  const containerBgStyle = !activeStatus.backgroundImageUrl
    ? { background: bgStyle }
    : { backgroundColor: '#09090b' };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4 bg-black/95 backdrop-blur-xl animate-in fade-in duration-200 select-none overscroll-none">
      <div
        ref={viewerRef}
        className="relative w-full sm:max-w-md h-[100dvh] sm:h-[690px] sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-4 sm:p-5 no-scrollbar touch-pan-y select-none overscroll-none"
        style={containerBgStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerCancel}
        onContextMenu={(e) => {
          if (e.target.closest('input, textarea, a')) return;
          e.preventDefault();
          handleNext();
        }}
      >
        {/* Background Image Layer with CSS Adjust Support */}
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
              style={{ background: 'linear-gradient(rgba(0,0,0,0.42), rgba(0,0,0,0.52))' }}
            />
          </div>
        )}
        {/* Top Segmented Progress Bars */}
        <div className="flex items-center space-x-1.5 relative z-[70]">
          {statuses.map((s, idx) => {
            const isCompleted = idx < currentIndex;
            const isCurrent = idx === currentIndex;

            return (
              <div
                key={idx}
                className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width: isCompleted
                      ? '100%'
                      : isCurrent
                        ? `${progress}%`
                        : '0%'
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Header: User Info & Controls */}
        <div className="flex items-center justify-between text-white mt-3 relative z-[70]">
          <div className="flex items-center space-x-2.5">
            <StoryRing
              size="sm"
              hasStatus={true}
              hasUnviewed={true}
              isOfficial={viewerIsOfficial}
            >
              {viewerIsOfficial ? (
                <img
                  src={
                    (activeStatus?.officialAuthorAvatar && !activeStatus.officialAuthorAvatar.includes('1618005182384'))
                      ? activeStatus.officialAuthorAvatar
                      : (statusGroup.user?.avatar && !statusGroup.user.avatar.includes('1618005182384'))
                      ? statusGroup.user.avatar
                      : '/icons/icon-192.png'
                  }
                  alt="PulseChat"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/icons/icon.svg';
                  }}
                />
              ) : (
                <Avatar
                  src={statusGroup.user?.avatar}
                  name={
                    statusGroup.user?.nickname ||
                    statusGroup.user?.username
                  }
                  size="sm"
                  noRing={true}
                />
              )}
            </StoryRing>

            <div>
              <div className="font-bold text-xs flex items-center space-x-1.5">
                <span>
                  {activeStatus?.isAdminStory
                    ? (activeStatus.officialAuthorName || statusGroup.user?.nickname || 'PulseChat')
                    : (statusGroup.user?.nickname || statusGroup.user?.username)}
                </span>
                {(statusGroup.user?.isOfficial || activeStatus?.isAdminStory) && (
                  <span className="px-1.5 py-0.2 rounded-full text-[8px] bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-bold tracking-wider">
                    OFFICIAL
                  </span>
                )}
              </div>

              <div className="text-[10px] text-white/70 flex items-center space-x-1">
                <Clock className="w-2.5 h-2.5" />
                <span>{timeAgo(activeStatus.createdAt)}</span>
              </div>
            </div>
          </div>

          {/* Top-Right Controls: Audio Mute, Auto On/Off, Delete, and Close */}
          <div className="flex items-center space-x-1.5 shrink-0 z-40">
            {activeAudio && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAudioMuted((prev) => {
                    const next = !prev;
                    if (audioRef.current) audioRef.current.muted = next;
                    return next;
                  });
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="p-1.5 rounded-full bg-black/35 hover:bg-black/55 border border-white/20 text-amber-300 transition cursor-pointer"
                title={isAudioMuted ? 'Unmute story audio' : 'Mute story audio'}
              >
                {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            {/* Story Auto-Progression ON/OFF */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAutoAdvance((prev) => !prev);
              }}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold flex items-center space-x-1.5 backdrop-blur-md border transition cursor-pointer active:scale-95 shadow-md ${
                autoAdvance
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-rose-500/20 border-rose-400/40 text-rose-300 hover:bg-rose-500/30'
              }`}
              title={
                autoAdvance
                  ? 'Auto-progression: ON. Stories advance automatically. Click to turn OFF.'
                  : 'Auto-progression: OFF. Current story remains open until manual navigation. Click to turn ON.'
              }
            >
              <span className={`w-1.5 h-1.5 rounded-full ${autoAdvance ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
              <span>Auto {autoAdvance ? 'ON' : 'OFF'}</span>
            </button>

            {isMine && (
              <button
                type="button"
                onClick={handleDelete}
                className="p-1.5 hover:bg-black/20 rounded-full transition cursor-pointer text-rose-300"
                title="Delete this status"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="p-1.5 hover:bg-black/20 rounded-full transition cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Center Display */}
        {(() => {
          const layout = activeStatus.storyLayout || {};
          const layerOrder = Array.isArray(layout.layerOrder) && layout.layerOrder.length > 0
            ? layout.layerOrder
            : ['media', 'text', 'poll'];
          const customLayers = Array.isArray(layout.customLayers) && layout.customLayers.length > 0
            ? layout.customLayers
            : null;
          const itemLayerMap = layout.itemLayerMap || {};
          const getViewerZ = (key) => {
            const subIdx = Math.max(0, layerOrder.indexOf(key));
            if (customLayers) {
              const mappedId = itemLayerMap[key];
              const layerIdx = Math.max(0, customLayers.findIndex((l) => l.id === mappedId));
              return (layerIdx + 1) * 10 + subIdx + 1;
            }
            return subIdx + 1;
          };
          const getViewerOrder = (key) => {
            const idx = layerOrder.indexOf(key);
            return idx >= 0 ? idx : 0;
          };
          const hiddenLayers = Array.isArray(layout.hiddenLayers) ? layout.hiddenLayers : [];
          const isViewerHidden = (key) => {
            if (hiddenLayers.includes(key)) return true;
            if (customLayers) {
              const mappedId = itemLayerMap[key];
              const l = customLayers.find((cl) => cl.id === mappedId) || customLayers[0];
              if (l?.hidden) return true;
            }
            return false;
          };
          const mediaFull = Boolean(layout.mediaFullScreen);
          const mediaPos = layout.positions?.media || { x: 0, y: 0 };
          const textPos = layout.positions?.text || { x: 0, y: 0 };
          const pollPos = layout.positions?.poll || { x: 0, y: 0 };

          return (
        <div
          ref={storySlideRef}
          className={`flex-1 flex flex-col items-center p-3 text-center text-white relative z-10 isolate overflow-y-auto no-scrollbar max-h-[75dvh] ${
            activeStatus.hasPoll && poll ? 'justify-between gap-2' : 'justify-center space-y-3'
          }`}
        >
          {/* Media Display (Full-Screen, Free Multi-Photo, Grid, or Single Card) */}
          {activeStatus.mediaUrl && !isViewerHidden('media') && hasSpriteGrid && activeStatus.spriteGrid?.layoutMode === 'free' ? (
            <>
              {activeStatus.spriteGrid.tiles.map((tile, idx) => {
                const tAdj = tile.adjust || {};
                const hasAdj = tAdj.scale !== 1 || tAdj.x || tAdj.y || tAdj.rotate;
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
                return (
                  <div
                    key={tile.index ?? idx}
                    className={
                      tFull
                        ? 'absolute inset-0 w-full h-full overflow-hidden flex items-center justify-center pointer-events-none'
                        : 'absolute left-1/2 top-1/2 overflow-hidden shadow-2xl flex items-center justify-center pointer-events-none bg-black/30'
                    }
                    style={{
                      width: tFull ? '100%' : `${tWidth}%`,
                      height: tHeight,
                      aspectRatio: tAspect,
                      borderRadius: tFull ? 0 : `${tRadius}px`,
                      zIndex: tFull ? Math.max(1, getViewerZ('media') - 1) : getViewerZ('media') + tZ,
                      transform: tFull
                        ? undefined
                        : `translate3d(calc(-50% + ${tPos.x || 0}px), calc(-50% + ${tPos.y || 0}px), 0)`
                    }}
                  >
                    <div
                      className="relative overflow-hidden shrink-0"
                      style={{
                        aspectRatio: `${tile.sw} / ${tile.sh}`,
                        minWidth: '100%',
                        minHeight: '100%',
                        ...(hasAdj
                          ? {
                              transform: `translate(${tAdj.x || 0}%, ${tAdj.y || 0}%) scale(${tAdj.scale || 1}) rotate(${tAdj.rotate || 0}deg)`,
                              transformOrigin: 'center center'
                            }
                          : {})
                      }}
                    >
                      <img
                        src={parsedFgMedia.cleanUrl || activeStatus.mediaUrl}
                        alt={tile.name || `Story photo ${idx + 1}`}
                        loading="eager"
                        draggable={false}
                        style={getSpriteTileFrameStyle(parsedFgMedia.cleanUrl || activeStatus.mediaUrl, activeStatus.spriteGrid, tile)}
                        onError={(e) => {
                          const fb = getImageFallbackUrl(e.currentTarget.src);
                          if (fb && !e.currentTarget.dataset.retried) {
                            e.currentTarget.dataset.retried = '1';
                            e.currentTarget.src = fb;
                            return;
                          }
                          setMediaError(true);
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </>
          ) : activeStatus.mediaUrl && !isViewerHidden('media') && (
            <div
              className={
                mediaFull
                  ? 'absolute inset-0 w-full h-full flex items-center justify-center pointer-events-none'
                  : 'w-full flex items-center justify-center shrink-0 relative'
              }
              style={{
                zIndex: getViewerZ('media'),
                order: mediaFull ? 0 : getViewerOrder('media'),
                transform: !mediaFull && (mediaPos.x || mediaPos.y)
                  ? `translate3d(${mediaPos.x}px, ${mediaPos.y}px, 0)`
                  : undefined
              }}
            >
              {mediaError ? (
                <div className="px-4 py-3 rounded-2xl bg-black/50 border border-white/20 text-xs text-white/80 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>Media unavailable</span>
                </div>
              ) : isVideoStatus ? (
                <div className="overflow-hidden rounded-2xl shadow-xl max-w-full max-h-[52dvh] sm:max-h-[420px] flex items-center justify-center bg-black/30">
                  <video
                    ref={videoRef}
                    src={activeStatus.mediaUrl}
                    playsInline
                    autoPlay
                    className="max-w-full max-h-[52dvh] sm:max-h-[420px] w-auto h-auto object-contain rounded-2xl pointer-events-none"
                    style={
                      activeStatus.mediaTransform
                        ? {
                            transform: `translate(${activeStatus.mediaTransform.x || 0}%, ${activeStatus.mediaTransform.y || 0}%) scale(${activeStatus.mediaTransform.scale || 1}) rotate(${activeStatus.mediaTransform.rotate || 0}deg)`
                          }
                        : undefined
                    }
                    onTimeUpdate={(e) => {
                      const vid = e.currentTarget;
                      if (vid.duration && Number.isFinite(vid.duration)) {
                        setProgress((vid.currentTime / vid.duration) * 100);
                      }
                    }}
                    onEnded={() => {
                      handleNext();
                    }}
                    onError={() => setMediaError(true)}
                  />
                </div>
              ) : hasSpriteGrid ? (
                <div
                  className={`grid gap-1 w-full max-w-[340px] rounded-2xl overflow-hidden shadow-xl ${
                    activeStatus.spriteGrid.tiles.length >= 5 ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  {activeStatus.spriteGrid.tiles.map((tile, idx) => {
                    const tAdj = tile.adjust || {};
                    const hasAdj = tAdj.scale !== 1 || tAdj.x || tAdj.y || tAdj.rotate;
                    return (
                      <div
                        key={tile.index ?? idx}
                        className="relative overflow-hidden rounded-lg bg-black/30 w-full"
                        style={{ aspectRatio: `${tile.sw} / ${tile.sh}` }}
                      >
                        <div
                          className="w-full h-full relative"
                          style={
                            hasAdj
                              ? {
                                  transform: `translate(${tAdj.x || 0}%, ${tAdj.y || 0}%) scale(${tAdj.scale || 1}) rotate(${tAdj.rotate || 0}deg)`,
                                  transformOrigin: 'center center'
                                }
                              : undefined
                          }
                        >
                          <img
                            src={parsedFgMedia.cleanUrl || activeStatus.mediaUrl}
                            alt={tile.name || `Story photo ${idx + 1}`}
                            loading="eager"
                            draggable={false}
                            style={getSpriteTileFrameStyle(parsedFgMedia.cleanUrl || activeStatus.mediaUrl, activeStatus.spriteGrid, tile)}
                            onError={(e) => {
                              const fb = getImageFallbackUrl(e.currentTarget.src);
                              if (fb && !e.currentTarget.dataset.retried) {
                                e.currentTarget.dataset.retried = '1';
                                e.currentTarget.src = fb;
                                return;
                              }
                              setMediaError(true);
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className={mediaFull ? 'w-full h-full overflow-hidden flex items-center justify-center' : 'overflow-hidden rounded-2xl shadow-xl max-w-full max-h-[52dvh] sm:max-h-[420px] flex items-center justify-center'}>
                  <img
                    src={parsedFgMedia.cleanUrl || activeStatus.mediaUrl}
                    alt="Status media"
                    loading="eager"
                    className={
                      mediaFull
                        ? (layout.mediaFit === 'contain'
                            ? 'max-w-full max-h-full object-contain pointer-events-none'
                            : 'w-full h-full object-cover pointer-events-none')
                        : 'max-w-full max-h-[52dvh] sm:max-h-[420px] w-auto h-auto object-contain rounded-2xl pointer-events-none'
                    }
                    style={
                      activeStatus.mediaTransform
                        ? {
                            transform: `translate(${activeStatus.mediaTransform.x || 0}%, ${activeStatus.mediaTransform.y || 0}%) scale(${activeStatus.mediaTransform.scale || 1}) rotate(${activeStatus.mediaTransform.rotate || 0}deg)`
                          }
                        : parsedFgMedia.style
                    }
                    onError={(e) => {
                      const fb = getImageFallbackUrl(e.currentTarget.src);
                      if (fb && !e.currentTarget.dataset.retried) {
                        e.currentTarget.dataset.retried = '1';
                        e.currentTarget.src = fb;
                        return;
                      }
                      setMediaError(true);
                    }}
                  />
                </div>
              )}
            </div>
          )}
          {activeAudio && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (audioBlocked) {
                  if (activeAudio.sourceType === 'builtin' || activeAudio.url.startsWith('builtin:')) {
                    startBuiltInTrack(activeAudio.url, false);
                  } else if (audioRef.current) {
                    audioRef.current.muted = false;
                    audioRef.current.play().catch(() => {});
                  }
                  setIsAudioMuted(false);
                  setAudioBlocked(false);
                } else {
                  setIsAudioMuted((prev) => !prev);
                }
              }}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full backdrop-blur-md border text-[11px] font-semibold max-w-[260px] shrink-0 relative z-40 cursor-pointer transition ${
                audioBlocked
                  ? 'bg-amber-500/80 border-amber-300 text-slate-950 animate-pulse'
                  : 'bg-black/50 border-white/25 text-amber-200 hover:bg-black/70'
              }`}
              style={{ order: 99 }}
            >
              {isAudioMuted ? <VolumeX className="w-3.5 h-3.5 shrink-0" /> : <Music className="w-3.5 h-3.5 shrink-0 animate-pulse" />}
              <span className="truncate">
                {audioBlocked ? `Tap for sound: ${activeAudio.title || 'Audio'}` : activeAudio.title || 'Story Audio'}
              </span>
              {activeAudio.sourceType === 'youtube' && activeAudio.youtubeId ? (
                <iframe
                  title={activeAudio.title || 'Story music'}
                  src={getYouTubeEmbedUrl(activeAudio.youtubeId, isAudioMuted)}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  width="1"
                  height="1"
                  className="opacity-0 pointer-events-none fixed bottom-0 right-0 border-0"
                />
              ) : activeAudio.sourceType !== 'builtin' && !activeAudio.url.startsWith('builtin:') ? (
                <audio
                  ref={audioRef}
                  src={activeAudio.url}
                  autoPlay
                  loop
                  playsInline
                  muted={isAudioMuted}
                  className="hidden"
                />
              ) : null}
            </button>
          )}
          {activeStatus.text && !isViewerHidden('text') && (() => {
            const plainStoryText = getPlainTextFromHtml(activeStatus.text);
            const isLongText = Boolean(
              plainStoryText.length > (activeStatus.hasPoll ? 60 : 130) ||
              plainStoryText.split('\n').filter(Boolean).length > (activeStatus.hasPoll ? 2 : 3)
            );

            return (
              <div
                className="w-full max-w-sm flex flex-col items-center select-text relative"
                style={{
                  zIndex: getViewerZ('text'),
                  order: getViewerOrder('text'),
                  transform: textPos.x || textPos.y ? `translate3d(${textPos.x}px, ${textPos.y}px, 0)` : undefined
                }}
              >
                <div
                  style={getStoryTextStyle(activeStatus.style)}
                  onClick={(e) => {
                    const anchor = e.target.closest('a');
                    if (anchor) {
                      e.preventDefault();
                      e.stopPropagation();
                      const href = anchor.getAttribute('href');
                      if (href) {
                        window.open(href, '_blank', 'noopener,noreferrer');
                      }
                      return;
                    }
                    if (isTextExpanded) {
                      e.stopPropagation();
                      setIsTextExpanded(false);
                    }
                  }}
                  onMouseDown={(e) => {
                    if (e.target.closest('a')) {
                      e.stopPropagation();
                    }
                  }}
                  onTouchStart={(e) => {
                    if (e.target.closest('a')) {
                      e.stopPropagation();
                    }
                  }}
                  className={`leading-relaxed max-w-sm break-words pointer-events-auto transition-all ${
                    activeStatus.hasPoll ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
                  } ${fontClass} ${
                    activeStatus.style?.bold === true || activeStatus.style?.bold === 'true'
                      ? 'font-bold'
                      : 'font-normal'
                  } ${
                    activeStatus.style?.italic === true || activeStatus.style?.italic === 'true'
                      ? 'italic'
                      : 'not-italic'
                  } ${
                    !isTextExpanded && isLongText
                      ? activeStatus.hasPoll
                        ? 'max-h-16 overflow-hidden line-clamp-2 select-none'
                        : 'max-h-28 sm:max-h-36 overflow-hidden line-clamp-3 sm:line-clamp-4 select-none'
                      : 'select-text'
                  }`}
                  dangerouslySetInnerHTML={{
                    __html: injectMentionCapsulesHtml(
                      autolinkStoryHtml(activeStatus.text),
                      mentionCapsuleConfig,
                      getMentionCapsuleClasses
                    )
                  }}
                />

                {/* Read More / Read Less Toggle */}
                {isLongText && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsTextExpanded((prev) => !prev);
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    className={`mt-2.5 px-4 py-1.5 rounded-full text-xs font-bold flex items-center space-x-1.5 shadow-xl transition transform active:scale-95 z-30 cursor-pointer ${
                      isTextExpanded
                        ? 'bg-white/20 hover:bg-white/30 text-white border border-white/30 backdrop-blur-md'
                        : 'bg-accent bg-accent-hover text-white border border-white/25'
                    }`}
                  >
                    <span>{isTextExpanded ? 'Read Less' : 'Read More'}</span>
                    {isTextExpanded ? <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" /> : <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </button>
                )}
              </div>
            );
          })()}

          {/* Independent Extra Text Layers */}
          {Array.isArray(layout.textLayers) &&
            layout.textLayers
              .filter((l) => l && typeof l.text === 'string' && l.text.trim() && !isViewerHidden(l.id))
              .map((layer) => {
                const fontCls =
                  layer.font === 'serif'
                    ? 'font-serif'
                    : layer.font === 'mono'
                    ? 'font-mono'
                    : 'font-sans';
                const boxCls =
                  layer.boxStyle === 'dark'
                    ? 'bg-black/55 backdrop-blur-md border border-white/15 shadow-xl px-3 py-1.5 rounded-2xl'
                    : layer.boxStyle === 'light'
                    ? 'bg-white/95 shadow-xl px-3 py-1.5 rounded-2xl'
                    : layer.boxStyle === 'accent'
                    ? 'bg-accent/90 shadow-xl px-3 py-1.5 rounded-2xl'
                    : layer.boxStyle === 'outline'
                    ? 'border-2 border-white shadow-lg px-3 py-1.5 rounded-2xl'
                    : 'px-2 py-1';
                const safeLink =
                  layer.linkUrl && /^https?:\/\//i.test(layer.linkUrl.trim())
                    ? layer.linkUrl.trim()
                    : '';
                const hasHtmlTags = /<[a-z][\s\S]*>/i.test(layer.text || '');
                const textInner = (
                  <span
                    style={
                      layer.highlightBg
                        ? { backgroundColor: layer.highlightBg, color: '#0f172a', borderRadius: '6px', padding: '1px 5px' }
                        : undefined
                    }
                  >
                    {hasHtmlTags || (layer.text || '').includes('@') ? (
                      <span
                        dangerouslySetInnerHTML={{
                          __html: injectMentionCapsulesHtml(
                            autolinkStoryHtml(layer.text),
                            mentionCapsuleConfig,
                            getMentionCapsuleClasses
                          )
                        }}
                      />
                    ) : (
                      layer.text
                    )}
                  </span>
                );
                return (
                  <div
                    key={layer.id || layer.text}
                    className={`absolute left-1/2 top-1/2 whitespace-pre-wrap leading-snug break-words [overflow-wrap:anywhere] ${
                      layer.textAlign === 'left'
                        ? 'text-left'
                        : layer.textAlign === 'right'
                        ? 'text-right'
                        : 'text-center'
                    } ${
                      safeLink ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                    } ${boxCls} ${fontCls}`}
                    style={{
                      width: layer.boxWidth ? `${layer.boxWidth}px` : undefined,
                      maxWidth: '90%',
                      zIndex: getViewerZ(layer.id),
                      transform: `translate3d(calc(-50% + ${layer.x || 0}px), calc(-50% + ${layer.y || 0}px), 0)`,
                      fontSize: `${layer.fontSize || 22}px`,
                      backgroundColor: layer.boxBgColor || undefined,
                      borderStyle: layer.boxBorderStyle && layer.boxBorderStyle !== 'none' ? layer.boxBorderStyle : undefined,
                      borderWidth: layer.boxBorderStyle && layer.boxBorderStyle !== 'none' ? '2px' : undefined,
                      borderColor: layer.boxBorderStyle && layer.boxBorderStyle !== 'none' ? (layer.boxBorderColor || '#ffffff') : undefined,
                      ...getStoryTextStyle({
                        textColor: layer.textColor || (layer.boxStyle === 'light' ? '#0f172a' : '#ffffff'),
                        textGradient: layer.textGradient || '',
                        bold: Boolean(layer.bold),
                        italic: Boolean(layer.italic)
                      })
                    }}
                  >
                    {safeLink ? (
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="underline underline-offset-2"
                      >
                        {textInner}
                      </a>
                    ) : (
                      textInner
                    )}
                  </div>
                );
              })}

          {/* Status Poll Widget (freeform absolute positioning matching creator 1:1) */}
          {activeStatus.hasPoll && poll && !isViewerHidden('poll') && (
            <div
              data-no-gesture="true"
              onClick={(e) => e.stopPropagation()}
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              className="absolute left-1/2 top-1/2 w-[90%] max-w-[340px] max-h-[270px] overflow-y-auto no-scrollbar p-3.5 bg-black/75 backdrop-blur-xl border border-white/25 rounded-2xl text-left space-y-2.5 shadow-2xl select-none"
              style={{
                zIndex: getViewerZ('poll'),
                transform: `translate3d(calc(-50% + ${pollPos.x || 0}px), calc(-50% + ${pollPos.y || 0}px), 0)`
              }}
            >
              {/* Poll Header */}
              <div className="flex items-center justify-between text-[11px] font-semibold text-white/80 border-b border-white/15 pb-2">
                <span className="flex items-center space-x-1.5 uppercase tracking-wider text-purple-200">
                  <BarChart3 className="w-3.5 h-3.5 text-purple-300" />
                  <span>Poll · Single Vote</span>
                </span>

                {isPollClosed ? (
                  <span className="flex items-center space-x-1 text-rose-300 bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 rounded-full text-[10px]">
                    <Lock className="w-3 h-3" />
                    <span>Closed</span>
                  </span>
                ) : (
                  <span className="flex items-center space-x-1 text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Active</span>
                  </span>
                )}
              </div>

              {/* Poll Question (HTML tags safely stripped) */}
              <h4 className="text-sm font-bold text-white leading-snug break-words">
                {getPlainTextFromHtml(poll.question) || 'Status Poll'}
              </h4>

              {pollError && (
                <div className="p-2 bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs rounded-xl flex items-center space-x-1.5">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{pollError}</span>
                </div>
              )}

              {/* Poll Options */}
              <div className="space-y-2">
                {pollOptions.map((opt, optIdx) => {
                  // Guard: opt.votes must always be an array – the socket
                  // broadcast for non-owners may omit it or send voteCount only.
                  const votes = Array.isArray(opt.votes) ? opt.votes : [];
                  const voteCount = typeof opt.voteCount === 'number'
                    ? opt.voteCount  // use server-provided count when votes[] was stripped
                    : votes.length;

                  const hasVoted = votes.some(
                    (v) => (v?._id || v)?.toString() === currentUserId
                  );

                  const percentage =
                    totalPollVotes > 0
                      ? Math.round((voteCount / totalPollVotes) * 100)
                      : 0;

                  const isTopOption = pollMaxVotes > 0 && voteCount === pollMaxVotes;

                  return (
                    <div
                      key={optIdx}
                      className={`relative overflow-hidden rounded-xl border transition-[border-color,background-color,box-shadow] duration-100 ${hasVoted
                        ? 'border-accent bg-accent-light text-white font-medium ring-1 ring-white/25'
                        : isTopOption
                        ? 'border-purple-400/60 bg-white/10 text-white'
                        : 'border-white/20 bg-white/10 hover:border-white/40 hover:bg-white/15 text-white/90'
                        }`}
                    >
                      <button
                        type="button"
                        disabled={voting || isPollClosed}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleVotePoll(optIdx);
                        }}
                        className={`w-full text-left p-2.5 relative z-10 transition-colors duration-100 active:scale-[0.99] ${
                          isPollClosed
                            ? 'cursor-default'
                            : 'hover:bg-white/20 cursor-pointer'
                        } ${hasVoted ? 'font-bold' : ''}`}
                      >
                        <div
                          className={`absolute inset-y-0 left-0 rounded-xl transition-[width] duration-500 ease-in-out pointer-events-none ${
                            isTopOption && !isPollDraw
                              ? 'bg-purple-400/25'
                              : hasVoted
                              ? 'bg-indigo-500/35'
                              : 'bg-white/15'
                          }`}
                          style={{ width: `${percentage}%` }}
                        />

                        <div className="relative z-10 flex items-center justify-between text-xs">
                          <div className="flex items-center space-x-2 min-w-0 pr-2">
                            <div className="flex-shrink-0">
                              {hasVoted ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <Circle className="w-4 h-4 text-white/50" />
                              )}
                            </div>

                            <span className="truncate text-white font-medium">
                              {opt.text}
                            </span>

                            {isPollClosed && pollMaxVotes > 0 && isTopOption && (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border shrink-0 ${
                                isPollDraw
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                              }`}>
                                {isPollDraw ? '🤝 Draw' : '🏆 Winner'}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center space-x-1.5 flex-shrink-0 font-mono text-[11px] text-white/80">
                            <span>{percentage}%</span>
                            <span className="text-[10px] text-white/50">
                              ({voteCount})
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Individual Voters - only creator can see voter identities */}
                      {isMine && votes.length > 0 && (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setSheetTab('poll');
                            fetchLiveStatusData();
                          }}
                          className="relative z-10 flex items-center justify-between px-3 pb-2 pt-0 cursor-pointer group/voters"
                          title="Click to view all voters for this option"
                        >
                          <div className="flex items-center space-x-1">
                            {votes.slice(0, 5).map((voter, vIdx) => {
                              const voterObj =
                                typeof voter === 'object' ? voter : null;

                              return (
                                <div
                                  key={vIdx}
                                  className="w-5 h-5 rounded-full overflow-hidden border border-white/60 bg-slate-800 text-[9px] flex items-center justify-center font-bold text-white shadow-xs"
                                  title={
                                    voterObj?.nickname ||
                                    voterObj?.username ||
                                    'Voter'
                                  }
                                >
                                  {voterObj?.avatar ? (
                                    <img
                                      src={voterObj.avatar}
                                      alt="Voter"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    (
                                      voterObj?.nickname ||
                                      voterObj?.username ||
                                      'U'
                                    )[0]?.toUpperCase()
                                  )}
                                </div>
                              );
                            })}

                            {votes.length > 5 && (
                              <span className="text-[10px] text-white/70 font-mono pl-1">
                                +{votes.length - 5}
                              </span>
                            )}
                          </div>

                          <span className="text-[10px] text-purple-300 hover:text-purple-200 underline underline-offset-2 transition opacity-80 group-hover/voters:opacity-100">
                            See voters
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Poll Footer */}
              <div className="flex items-center justify-between text-[11px] text-white/70 pt-1 border-t border-white/10 font-mono flex-wrap gap-1">
                <span>{totalPollVotes} total votes</span>

                {isPollClosed && pollMaxVotes > 0 && (
                  isPollDraw ? (
                    <span className="flex items-center space-x-1 text-amber-300 font-sans font-semibold">
                      <span>🤝</span>
                      <span>Draw — {pollTopOptions.map(o => o.text).join(' & ')}</span>
                    </span>
                  ) : pollTopOptions.length === 1 ? (
                    <span className="flex items-center space-x-1 text-amber-300 font-sans font-semibold">
                      <span>🏆</span>
                      <span>Winner: {pollTopOptions[0].text}</span>
                    </span>
                  ) : null
                )}

                {!isPollClosed && isPollDraw && pollMaxVotes > 0 && (
                  <span className="flex items-center space-x-1 text-amber-300 font-sans font-medium">
                    <span>🤝</span>
                    <span>Tied ({pollMaxVotes}v each)</span>
                  </span>
                )}

                {isMine && !isPollClosed && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClosePoll();
                    }}
                    className="text-rose-300 hover:text-rose-200 font-sans font-medium text-xs underline cursor-pointer"
                  >
                    End Poll
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Reactions Summary - ONLY CREATOR CAN VIEW REACTION BREAKDOWN */}
          {isMine && reactionsList.length > 0 && (
            <div
              data-no-gesture="true"
              onClick={(e) => {
                e.stopPropagation();
                setSheetTab('reactions');
                fetchLiveStatusData();
              }}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-black/45 hover:bg-black/60 backdrop-blur-md rounded-full border border-white/20 text-white text-xs cursor-pointer shadow-lg transition hover:scale-105 active:scale-95"
              title="View reactions breakdown"
            >
              {Object.entries(reactionCounts).map(([em, cnt]) => (
                <span key={em} className="flex items-center space-x-0.5">
                  <span>{em}</span>
                  <span className="text-[10px] font-mono text-white/80">
                    {cnt}
                  </span>
                </span>
              ))}

              <span className="text-[10px] text-white/60 pl-1">
                · View
              </span>
            </div>
          )}
        </div>
          );
        })()}

        {/* Floating Reaction Emojis */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-40">
          {floatingParticles.map((p) => (
            <div
              key={p.id}
              className="absolute bottom-16 animate-status-float select-none filter drop-shadow-md pointer-events-none"
              style={{
                left: `${p.left}%`,
                fontSize: `${p.size}px`,
                animationDuration: `${p.duration}s`,
                animationDelay: `${p.delay}s`
              }}
            >
              {p.emoji}
            </div>
          ))}
        </div>

        {/* Bottom Bar */}
        {isOwnerOrAdmin ? (
          <div data-no-gesture="true" className="relative z-[70] flex items-center justify-center space-x-2">
            <button
              type="button"
              onClick={() => {
                setSheetTab(sheetTab === 'viewers' ? null : 'viewers');
                fetchLiveStatusData();
              }}
              className="flex items-center space-x-2 px-4 py-2 bg-black/50 hover:bg-black/70 backdrop-blur-md rounded-full text-white text-xs font-semibold border border-white/20 transition cursor-pointer active:scale-95 shadow-md"
            >
              <Eye className="w-4 h-4 text-slate-300" />
              <span>{activeStatus.viewers?.length || 0} Viewers</span>
            </button>

            {reactionsList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSheetTab(sheetTab === 'reactions' ? null : 'reactions');
                  fetchLiveStatusData();
                }}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-black/50 hover:bg-black/70 backdrop-blur-md rounded-full text-white text-xs font-semibold border border-white/20 transition cursor-pointer active:scale-95 shadow-md"
              >
                <span>❤️</span>
                <span>{reactionsList.length}</span>
              </button>
            )}

            {repliesList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSheetTab(sheetTab === 'replies' ? null : 'replies');
                  fetchLiveStatusData();
                }}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-black/50 hover:bg-black/70 backdrop-blur-md rounded-full text-white text-xs font-semibold border border-white/20 transition cursor-pointer active:scale-95 shadow-md"
              >
                <MessageCircle className="w-4 h-4 text-sky-400" />
                <span>{repliesList.length}</span>
              </button>
            )}

            {activeStatus.hasPoll && (
              <button
                type="button"
                onClick={() => {
                  setSheetTab(sheetTab === 'poll' ? null : 'poll');
                  fetchLiveStatusData();
                }}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-black/50 hover:bg-black/70 backdrop-blur-md rounded-full text-white text-xs font-semibold border border-white/20 transition cursor-pointer active:scale-95 shadow-md"
              >
                <BarChart3 className="w-4 h-4 text-purple-300" />
                <span>{totalPollVotes}</span>
              </button>
            )}
          </div>
        ) : (
          <div data-no-gesture="true" className="relative z-[70] w-full max-w-sm mx-auto flex flex-col items-center space-y-2.5 px-3">
            {/* Quick emoji reaction bar */}
            <div className="flex items-center justify-center space-x-2 bg-black/50 backdrop-blur-xl border border-white/20 py-1.5 px-3 rounded-full shadow-xl">
              {QUICK_EMOJIS.map((emoji) => {
                const isActive = myReaction?.emoji === emoji;

                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendReaction(emoji)}
                    className={`text-xl p-1 rounded-full transition-all hover:scale-125 active:scale-90 cursor-pointer ${isActive
                      ? 'bg-white/30 scale-120 ring-2 ring-indigo-400 shadow-md'
                      : 'hover:bg-white/15'
                      }`}
                    title={
                      isActive
                        ? `Remove reaction ${emoji}`
                        : `React ${emoji}`
                    }
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>

            {/* Story Reply Input Field */}
            <form
              onSubmit={handleSendReply}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="w-full flex items-center space-x-2 bg-black/60 backdrop-blur-2xl border border-white/25 rounded-full px-4 py-2 shadow-2xl transition-all focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-400/40"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => {
                  setReplyText(e.target.value);
                  setIsReplying(true);
                  setIsPaused(true);
                }}
                onFocus={() => {
                  setIsReplying(true);
                  setIsPaused(true);
                }}
                onBlur={() => {
                  if (!replyText.trim()) {
                    setIsReplying(false);
                    setIsPaused(false);
                  }
                }}
                placeholder={
                  activeStatus.isAdminStory
                    ? `Reply to ${activeStatus.officialAuthorName || 'PulseChat'}...`
                    : `Reply to ${statusGroup.user?.nickname || statusGroup.user?.username || 'story'}...`
                }
                className="flex-1 bg-transparent text-white text-xs placeholder:text-slate-400 focus:outline-none"
              />
              {replySuccess ? (
                <span className="flex items-center space-x-1 text-emerald-400 text-xs font-bold animate-in fade-in">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Sent</span>
                </span>
              ) : (
                <button
                  type="submit"
                  disabled={!replyText.trim() || sendingReply}
                  className="p-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition transform active:scale-90 cursor-pointer shrink-0 shadow-md"
                  title="Send reply"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              )}
            </form>
          </div>
        )}

        {/* Slide-up Sheet - FOR STATUS CREATOR & ADMIN */}
        {isOwnerOrAdmin && sheetTab !== null && (
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 max-h-96 bg-slate-900/95 backdrop-blur-2xl border-t border-slate-700/80 rounded-t-3xl p-5 z-[90] animate-in slide-in-from-bottom duration-200 flex flex-col shadow-2xl"
          >
            {/* Sheet Tabs Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-white">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setSheetTab('viewers')}
                  className={`flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${sheetTab === 'viewers'
                    ? 'bg-accent-light text-accent border border-accent-subtle'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    Viewers ({activeStatus.viewers?.length || 0})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSheetTab('reactions')}
                  className={`flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${sheetTab === 'reactions'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>Reactions ({reactionsList.length})</span>
                </button>

                {activeStatus.hasPoll && (
                  <button
                    type="button"
                    onClick={() => setSheetTab('poll')}
                    className={`flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${sheetTab === 'poll'
                      ? 'bg-accent-light text-accent border border-accent-subtle'
                      : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Poll Votes ({totalPollVotes})</span>
                  </button>
                )}

                {repliesList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSheetTab('replies')}
                    className={`flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${sheetTab === 'replies'
                      ? 'bg-accent-light text-accent border border-accent-subtle'
                      : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Replies ({repliesList.length})</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSheetTab(null)}
                className="p-1 hover:bg-slate-800 rounded-full cursor-pointer text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sheet Content Body */}
            <div className="overflow-y-auto space-y-2 mt-3 flex-1 pr-1 no-scrollbar">
              {/* TAB 1: Live Viewers */}
              {sheetTab === 'viewers' && (
                <>
                  {(activeStatus.viewers || []).length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">
                      No views recorded yet.
                    </div>
                  ) : (
                    activeStatus.viewers.map((v, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between py-1.5 text-xs text-white"
                      >
                        <div className="flex items-center space-x-2.5">
                          <Avatar
                            src={v.user?.avatar}
                            name={
                              v.user?.nickname ||
                              v.user?.username
                            }
                            size="sm"
                          />

                          <span className="font-medium">
                            {v.user?.nickname || v.user?.username}
                          </span>
                        </div>

                        <span className="text-[11px] text-slate-400 font-mono">
                          {timeAgo(v.viewedAt)}
                        </span>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* TAB 2: Reactions */}
              {sheetTab === 'reactions' && (
                <>
                  {reactionsList.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">
                      No reactions yet.
                    </div>
                  ) : (
                    reactionsList.map((r, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between py-1.5 text-xs text-white"
                      >
                        <div className="flex items-center space-x-2.5">
                          <Avatar
                            src={r.user?.avatar}
                            name={
                              r.user?.nickname ||
                              r.user?.username
                            }
                            size="sm"
                          />

                          <span className="font-medium">
                            {r.user?.nickname || r.user?.username}
                          </span>
                        </div>

                        <span className="text-xl">{r.emoji}</span>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* TAB 3: Poll Breakdown & Voters */}
              {sheetTab === 'poll' && (
                <div className="space-y-4 pt-1">
                  {pollOptions.map((opt, optIdx) => {
                    const votes = opt.votes || [];

                    const percentage =
                      totalPollVotes > 0
                        ? Math.round(
                          (votes.length / totalPollVotes) * 100
                        )
                        : 0;

                    return (
                      <div
                        key={optIdx}
                        className="bg-slate-800/60 border border-slate-700/60 rounded-xl p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs text-white">
                          <span className="font-bold flex items-center space-x-2">
                            <span className="w-2 h-2 rounded-full bg-accent" />
                            <span>{opt.text}</span>
                          </span>

                          <span className="font-mono text-slate-400 text-[11px]">
                            {percentage}% ({votes.length} votes)
                          </span>
                        </div>

                        {votes.length === 0 ? (
                          <div className="text-[11px] text-slate-400 pl-4 py-1 italic">
                            No votes for this option yet.
                          </div>
                        ) : (
                          <div className="space-y-1.5 pt-1">
                            {votes.map((voter, vIdx) => {
                              const voterObj =
                                typeof voter === 'object'
                                  ? voter
                                  : null;

                              return (
                                <div
                                  key={vIdx}
                                  className="flex items-center space-x-2 text-xs text-white pl-2"
                                >
                                  <Avatar
                                    src={voterObj?.avatar}
                                    name={
                                      voterObj?.nickname ||
                                      voterObj?.username
                                    }
                                    size="xs"
                                  />

                                  <span className="font-medium text-slate-200">
                                    {voterObj?.nickname ||
                                      voterObj?.username ||
                                      'User'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB 4: Story Replies */}
              {sheetTab === 'replies' && (
                <div className="space-y-2.5 pt-1">
                  {repliesList.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">
                      No replies received yet.
                    </div>
                  ) : (
                    repliesList.map((r, i) => (
                      <div
                        key={r._id || i}
                        className="p-3 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-start space-x-3"
                      >
                        <Avatar
                          src={r.user?.avatar}
                          name={r.user?.nickname || r.user?.username || 'User'}
                          size="sm"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-xs text-white truncate">
                              {r.user?.nickname || r.user?.username || 'User'}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {formatTime(r.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-200 mt-1 break-words leading-relaxed">
                            {r.message}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
