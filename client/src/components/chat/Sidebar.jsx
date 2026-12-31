import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { STORAGE_KEYS } from '../../constants';
import {
  MessageSquare,
  Image as MediaImageIcon,
  MessageSquarePlus,
  Users,
  Settings,
  SlidersHorizontal,
  Shield,
  History,
  Search,
  Pin,
  Archive,
  VolumeX,
  Lock,
  Sun,
  Moon,
  LogOut,
  UserPlus,
  Smartphone,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneOff,
  PhoneCall,
  Video,
  ArrowUpRight,
  ArrowDownLeft,
  MoreVertical,
  X,
  BellRing,
  Camera,
  Edit3,
  Plus,
  CircleDashed,
  Radio,
  Check,
  CheckCheck,
  Clock,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  User,
  Palette,
  Laptop,
  KeyRound,
  Info,
  Trash2,
  ShieldCheck,
  CheckSquare,
  Globe,
  Heart,
  Grid3x3,
  Briefcase,
  MapPin,
  Code2,
  Keyboard,
  ShoppingBasket,
  Tag,
  ArrowUp,
  ArrowDown,
  LayoutList,
  GripVertical
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useCall } from '../../context/CallContext';
import { useSocket } from '../../context/SocketContext';
import { useTheme } from '../../context/ThemeContext';
import { useStatus } from '../../context/StatusContext';
import { hasAdminAccess, canAccessAppPage, getRestrictedPageMessage } from '../../utils/permissions';
import { PageAccessDenied } from '../common/PageAccessDenied';
import { Avatar } from '../common/Avatar';
import { SidebarSkeleton } from '../common/Skeleton';
import { NewChatModal } from '../modals/NewChatModal';
import { CreateGroupModal } from '../modals/CreateGroupModal';
import { JoinGroupModal } from '../modals/JoinGroupModal';
import { SettingsModal } from '../modals/SettingsModal';
import { SettingsPanel } from '../settings/SettingsPanel';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { StatusRail } from '../status/StatusRail';
import { StatusViewerModal } from '../status/StatusViewerModal';
import { StoryHistorySection } from '../status/StoryHistorySection';
import { CreateStatusModal } from '../status/CreateStatusModal';
import { StoryRing } from '../common/StoryRing';
import { getPlainTextFromHtml } from '../../utils/storyRichText';
import { useFeatureFlags } from '../../context/FeatureFlagsContext';
import { getShortcuts, matchesShortcut, isTypingTarget } from '../../utils/shortcuts';
import {
  getBasket,
  removeFromBasket,
  togglePinInBasket,
  setBasketItemTag,
  moveBasketItem,
  reorderBasketItems,
  getBasketLayout,
  setBasketLayout
} from '../../utils/appBasket';
import {
  getFriendPrefs,
  setFriendNickname,
  setFriendTag,
  reorderFriendList,
  moveFriendItem
} from '../../utils/friendPrefs';

const BasketAppIcon = ({ src, name, compact }) => {
  const [failed, setFailed] = useState(false);
  const sizeClass = compact ? 'w-8 h-8 rounded-lg text-xs' : 'w-11 h-11 rounded-xl text-base';
  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} bg-gradient-to-br from-violet-600/40 to-indigo-600/40 border border-violet-500/30 flex items-center justify-center shrink-0 text-violet-200 font-bold`}
      >
        {name?.[0]?.toUpperCase() || 'A'}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className={`${sizeClass} object-cover shrink-0 bg-violet-900/40 border border-violet-900/30`}
    />
  );
};

export const Sidebar = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const {
    conversations,
    activeConversation,
    selectConversation,
    deleteConversation,
    searchQuery,
    setSearchQuery,
    loadingConversations,
    authHeaders,
    mainTab,
    setMainTab,
    settingsSubTab,
    setSettingsSubTab,
    selectedExploreApp,
    setSelectedExploreApp,
    selectedBusinessId,
    setSelectedBusinessId,
    businessSubTab,
    setBusinessSubTab
  } = useChat();
  const { isFeatureEnabled, featureFlags } = useFeatureFlags();
  const bizColor = featureFlags?.businessAccentColor || '#f97316';
  const staffColor = featureFlags?.staffAccentColor || '#3b82f6';
  const custColor = featureFlags?.customerAccentColor || '#10b981';
  const [sidebarBusinesses, setSidebarBusinesses] = useState([]);
  const [businessStoriesFeed, setBusinessStoriesFeed] = useState([]);
  const [activeBizStoryGroup, setActiveBizStoryGroup] = useState(null);
  const [showStoryHistory, setShowStoryHistory] = useState(false);
  const [reuseStoryData, setReuseStoryData] = useState(null);
  const [reuseStoryOpen, setReuseStoryOpen] = useState(false);
  const { socket, onlineUsers, typingMap } = useSocket();
  const [sidebarApps, setSidebarApps] = useState([]);
  const [loadingSidebarApps, setLoadingSidebarApps] = useState(false);
  const [basketItems, setBasketItems] = useState(() => getBasket(user?._id));
  const [basketTagFilter, setBasketTagFilter] = useState('all');
  const [basketLayoutMode, setBasketLayoutMode] = useState(() => getBasketLayout(user?._id));
  const [editingTagAppId, setEditingTagAppId] = useState(null);
  const [tagDraft, setTagDraft] = useState('');
  const [isEditingBasket, setIsEditingBasket] = useState(false);
  const [draggedBasketAppId, setDraggedBasketAppId] = useState(null);
  const [dragOverBasketAppId, setDragOverBasketAppId] = useState(null);
  const [friendPrefs, setFriendPrefs] = useState(() => getFriendPrefs(user?._id));
  const [chatTagFilter, setChatTagFilter] = useState('all');
  const [isEditingFriends, setIsEditingFriends] = useState(false);
  const [selectedChatIds, setSelectedChatIds] = useState(() => new Set());
  const [isSelectMode, setIsSelectMode] = useState(false);
  const chatLongPressRef = useRef(null);
  const toggleChatSelection = useCallback((convId) => {
    const id = String(convId);
    setSelectedChatIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const clearChatSelection = useCallback(() => {
    setSelectedChatIds(new Set());
    setIsSelectMode(false);
  }, []);
  const [editingFriendId, setEditingFriendId] = useState(null);
  const [friendEditMode, setFriendEditMode] = useState('nickname'); // 'nickname' | 'tag'
  const [friendDraft, setFriendDraft] = useState('');
  const [draggedFriendId, setDraggedFriendId] = useState(null);
  const [dragOverFriendId, setDragOverFriendId] = useState(null);
  const [pendingFriendReqCount, setPendingFriendReqCount] = useState(0);
  const [hideFriendMatchSidebarLoc, setHideFriendMatchSidebarLoc] = useState(() => {
    try {
      return localStorage.getItem('pulse_hide_fm_sidebar_loc') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (mainTab !== 'business' || !user?._id) return;
    let active = true;
    const loadSidebarBusinesses = async () => {
      try {
        const res = await fetch('/api/business/my', {
          headers: authHeaders(),
          credentials: 'include'
        });
        const d = await res.json();
        if (active && d.success) {
          const list = d.businesses || [];
          setSidebarBusinesses(list);
          if (!selectedBusinessId && list[0]?._id) {
            setSelectedBusinessId(list[0]._id);
          }
        }
      } catch {}
    };
    loadSidebarBusinesses();
    window.addEventListener('pulse:businesses-updated', loadSidebarBusinesses);
    socket?.on('business:status_updated', loadSidebarBusinesses);
    return () => {
      active = false;
      window.removeEventListener('pulse:businesses-updated', loadSidebarBusinesses);
      socket?.off('business:status_updated', loadSidebarBusinesses);
    };
  }, [mainTab, user?._id, authHeaders, selectedBusinessId, setSelectedBusinessId, socket]);

  useEffect(() => {
    if (mainTab !== 'updates' || !user?._id || !isFeatureEnabled('businessStoriesEnabled')) return;
    let active = true;
    const loadBusinessStories = () => {
      fetch('/api/business/stories/feed', {
        headers: authHeaders(),
        credentials: 'include'
      })
        .then((r) => r.json())
        .then((d) => {
          if (active && d.success) {
            setBusinessStoriesFeed(d.businessStories || []);
          }
        })
        .catch(() => {});
    };
    loadBusinessStories();

    const onBizStoryDeleted = (payload) => {
      const delId = String(payload?.storyId || payload?.statusId || '');
      if (delId) {
        setBusinessStoriesFeed((prev) =>
          prev
            .map((bg) => ({
              ...bg,
              stories: (bg.stories || []).filter((st) => String(st._id) !== delId)
            }))
            .filter((bg) => (bg.stories || []).length > 0)
        );
      } else {
        loadBusinessStories();
      }
    };
    socket?.on('business:story_deleted', onBizStoryDeleted);
    socket?.on('business:story_created', loadBusinessStories);

    return () => {
      active = false;
      socket?.off('business:story_deleted', onBizStoryDeleted);
      socket?.off('business:story_created', loadBusinessStories);
    };
  }, [mainTab, user?._id, isFeatureEnabled, authHeaders, socket]);

  useEffect(() => {
    const syncPrefs = () => setFriendPrefs(getFriendPrefs(user?._id));
    syncPrefs();
    window.addEventListener('pulse:friend-prefs-updated', syncPrefs);
    return () => window.removeEventListener('pulse:friend-prefs-updated', syncPrefs);
  }, [user?._id]);

  // Live incoming friend request count badge
  useEffect(() => {
    if (!user?._id) return;
    let active = true;

    const loadFriendCounts = async () => {
      try {
        const res = await fetch('/api/friends/requests/counts', {
          headers: authHeaders(),
          credentials: 'include'
        });
        const data = await res.json();
        if (active && data.success) {
          setPendingFriendReqCount(data.incoming || 0);
        }
      } catch {}
    };

    loadFriendCounts();

    const handleCountsEvent = (e) => {
      if (typeof e?.detail?.incoming === 'number') {
        setPendingFriendReqCount(e.detail.incoming);
      } else {
        loadFriendCounts();
      }
    };

    window.addEventListener('pulse:friend-counts-updated', handleCountsEvent);
    if (socket) {
      socket.on('friend:request_received', loadFriendCounts);
      socket.on('friend:request_accepted', loadFriendCounts);
      socket.on('friend:request_cancelled', loadFriendCounts);
    }

    return () => {
      active = false;
      window.removeEventListener('pulse:friend-counts-updated', handleCountsEvent);
      if (socket) {
        socket.off('friend:request_received', loadFriendCounts);
        socket.off('friend:request_accepted', loadFriendCounts);
        socket.off('friend:request_cancelled', loadFriendCounts);
      }
    };
  }, [user?._id, socket, authHeaders]);

  useEffect(() => {
    const syncBasket = () => setBasketItems(getBasket(user?._id));
    syncBasket();
    setBasketLayoutMode(getBasketLayout(user?._id));
    window.addEventListener('pulse:app-basket-updated', syncBasket);
    return () => window.removeEventListener('pulse:app-basket-updated', syncBasket);
  }, [user?._id]);

  // Resizable desktop sidebar width (260px - 640px, persisted)
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('pulse_sidebar_width'));
      if (saved >= 260 && saved <= 640) return saved;
    } catch {}
    return 360;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);

  useEffect(() => {
    if (!isResizingSidebar) return;
    const handleMouseMove = (e) => {
      const clamped = Math.min(640, Math.max(260, e.clientX));
      setSidebarWidth(clamped);
    };
    const handleMouseUp = () => {
      setIsResizingSidebar(false);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizingSidebar]);

  useEffect(() => {
    try {
      localStorage.setItem('pulse_sidebar_width', String(sidebarWidth));
    } catch {}
  }, [sidebarWidth]);
  const { startCall } = useCall();
  const { theme, setTheme } = useTheme();
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const showFriendMatch = isFeatureEnabled('friendMatchEnabled');
  const showExploreApps = isFeatureEnabled('exploreAppsEnabled');
  const showBusiness = isFeatureEnabled('businessManagementEnabled');

  // Status Context for Statuses & Status Rings
  const {
    feed: statusFeed,
    hasActiveStatus,
    hasUnviewedStatus,
    hasPartiallyViewedStatus,
    hasAnyUnviewed,
    setActiveUserId,
    myStatusGroup,
    otherStatusGroups,
    setCreateModalOpen
  } = useStatus();

  // Mobile Settings Slide-over state
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [isCustomizingMenu, setIsCustomizingMenu] = useState(false);
  const [hiddenMenuIds, setHiddenMenuIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SIDEBAR_HIDDEN_MENU_ITEMS) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const toggleMenuItemVisibility = (id) => {
    setHiddenMenuIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(STORAGE_KEYS.SIDEBAR_HIDDEN_MENU_ITEMS, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const resetMenuCustomization = () => {
    setHiddenMenuIds([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.SIDEBAR_HIDDEN_MENU_ITEMS);
    } catch {}
  };

  // Chats Filter Pills State ('all' | 'unread' | 'pinned' | 'groups')
  const [chatFilter, setChatFilter] = useState('all');

  const settingsNavItems = [
    {
      id: 'appearance',
      label: 'Appearance & Sound',
      description: 'Color theme, accent color, text size',
      icon: Palette,
      iconBg: 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
    },
    {
      id: 'profile',
      label: 'Profile',
      description: 'Avatar, display name, bio',
      icon: User,
      iconBg: 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
    },
    {
      id: 'privacy',
      label: 'Privacy & Safety',
      description: 'Last seen, read receipts, blocked users',
      icon: Shield,
      iconBg: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
    },
    {
      id: 'locations',
      label: 'My Locations',
      description: 'Addresses for Friend Match',
      icon: MapPin,
      iconBg: 'bg-violet-500/20 text-violet-400 border border-violet-500/30'
    },
    {
      id: 'developer',
      label: 'Developer Option',
      description: 'Verify developer access & publish apps',
      icon: Code2,
      iconBg: 'bg-fuchsia-500/20 text-fuchsia-400 border border-fuchsia-500/30'
    },
    {
      id: 'shortcuts',
      label: 'Keyboard Shortcuts',
      description: 'Customize Ctrl+A & hotkeys',
      icon: Keyboard,
      iconBg: 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
    },
    {
      id: 'install',
      label: 'Install on Phone',
      description: 'Add to iPhone or Android home screen',
      icon: Smartphone,
      iconBg: 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
    },
    {
      id: 'sessions',
      label: 'Devices & Sessions',
      description: 'Active logins and linked devices',
      icon: Laptop,
      iconBg: 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
    },
    {
      id: 'account',
      label: 'Account & Security',
      description: 'Password, data export, delete account',
      icon: KeyRound,
      iconBg: 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
    }
  ];

  // Modals state
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isJoinGroupOpen, setIsJoinGroupOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState('appearance');

  const openSettingsTo = (tab = 'appearance') => {
    setSettingsInitialTab(tab);
    setIsSettingsOpen(true);
  };
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isModeMenuOpen, setIsModeMenuOpen] = useState(false);
  const [isPushBannerDismissed, setIsPushBannerDismissed] = useState(false);
  const [viewedStatusesExpanded, setViewedStatusesExpanded] = useState(false);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  const { permissionState, requestCallNotifications } = usePushNotifications();

  const handleInstallClick = async () => {
    if (isInstallable) {
      const installed = await promptInstall();
      if (!installed) {
        openSettingsTo('install');
      }
    } else {
      openSettingsTo('install');
    }
  };

  // Close more/mode menu when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsMenuOpen(false);
        setIsModeMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
        setIsModeMenuOpen(false);
      }
    };
    if (isMenuOpen || isModeMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, isModeMenuOpen]);

  // Call History State
  const [callHistory, setCallHistory] = useState([]);
  const [loadingCalls, setLoadingCalls] = useState(false);
  const [isCallSelectMode, setIsCallSelectMode] = useState(false);
  const [selectedCallIds, setSelectedCallIds] = useState([]);
  const [isDeletingCalls, setIsDeletingCalls] = useState(false);

  const fetchCallHistory = useCallback(async () => {
    try {
      setLoadingCalls(true);
      const res = await fetch('/api/messages/calls/history', {
        headers: authHeaders(),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success && data.calls) {
        setCallHistory(data.calls);
      }
    } catch (err) {
      console.error('Failed to load call history:', err);
    } finally {
      setLoadingCalls(false);
    }
  }, [authHeaders]);

  const toggleSelectCall = (callId) => {
    setSelectedCallIds((prev) =>
      prev.includes(callId) ? prev.filter((id) => id !== callId) : [...prev, callId]
    );
  };

  const handleToggleSelectAllCalls = () => {
    if (selectedCallIds.length === filteredCalls.length) {
      setSelectedCallIds([]);
    } else {
      setSelectedCallIds(filteredCalls.map((c) => c._id));
    }
  };

  const handleDeleteSelectedCalls = async () => {
    if (selectedCallIds.length === 0) return;
    try {
      setIsDeletingCalls(true);
      const res = await fetch('/api/messages/calls/history', {
        method: 'DELETE',
        headers: {
          ...authHeaders(),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ callIds: selectedCallIds })
      });
      const data = await res.json();
      if (data.success) {
        setCallHistory((prev) => prev.filter((c) => !selectedCallIds.includes(c._id)));
        setSelectedCallIds([]);
        setIsCallSelectMode(false);
      }
    } catch (err) {
      console.error('Failed to delete selected calls:', err);
    } finally {
      setIsDeletingCalls(false);
    }
  };

  const handleDeleteSingleCall = async (callId, e) => {
    e?.stopPropagation();
    try {
      setCallHistory((prev) => prev.filter((c) => c._id !== callId));
      await fetch('/api/messages/calls/history', {
        method: 'DELETE',
        headers: {
          ...authHeaders(),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ callIds: [callId] })
      });
    } catch (err) {
      console.error('Failed to delete call log:', err);
    }
  };

  const handleClearCallHistory = async () => {
    if (!window.confirm('Are you sure you want to clear your entire call history?')) {
      return;
    }
    try {
      setIsDeletingCalls(true);
      const res = await fetch('/api/messages/calls/history', {
        method: 'DELETE',
        headers: {
          ...authHeaders(),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ clearAll: true })
      });
      const data = await res.json();
      if (data.success) {
        setCallHistory([]);
        setSelectedCallIds([]);
        setIsCallSelectMode(false);
      }
    } catch (err) {
      console.error('Failed to clear call history:', err);
    } finally {
      setIsDeletingCalls(false);
    }
  };

  useEffect(() => {
    if (mainTab === 'calls') {
      fetchCallHistory();
    } else {
      setIsCallSelectMode(false);
      setSelectedCallIds([]);
    }
  }, [mainTab, fetchCallHistory]);

  useEffect(() => {
    if (!socket) return;
    const handleNewMessage = (msg) => {
      if (msg.messageType === 'call') {
        setCallHistory((prev) => [msg, ...prev.filter((c) => c._id !== msg._id)]);
      }
    };
    socket.on('message:new', handleNewMessage);
    return () => socket.off('message:new', handleNewMessage);
  }, [socket]);

  useEffect(() => {
    if (mainTab !== 'explore-apps' || !showExploreApps) return;
    let active = true;
    setLoadingSidebarApps(true);
    fetch('/api/explore-apps')
      .then((r) => r.json())
      .then((d) => {
        if (active && d.success) setSidebarApps(d.apps || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSidebarApps(false);
      });
    return () => { active = false; };
  }, [mainTab, showExploreApps]);

  // Filter & sort conversations (supports existing pin/archive/unread + custom nickname, tag, & order)
  const filteredConversations = useMemo(() => {
    const filtered = conversations.filter((c) => {
      const pref = friendPrefs[c._id] || {};
      if (chatFilter === 'pinned' && !c.isPinned) return false;
      if (chatFilter === 'groups' && c.type !== 'group') return false;
      if (chatFilter === 'unread' && (!c.unreadCount || c.unreadCount <= 0)) return false;
      if (chatFilter === 'all' && c.isArchived) return false;
      if (chatFilter === 'archived' && !c.isArchived) return false;
      if (chatTagFilter !== 'all' && pref.customTag !== chatTagFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (pref.customNickname?.toLowerCase().includes(q) || pref.customTag?.toLowerCase().includes(q)) {
          return true;
        }
        if (c.type === 'group') {
          return c.groupDetails?.name?.toLowerCase().includes(q);
        }
        return (
          c.otherUser?.nickname?.toLowerCase().includes(q) ||
          c.otherUser?.username?.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
      const ordA = friendPrefs[a._id]?.order;
      const ordB = friendPrefs[b._id]?.order;
      if (ordA !== undefined && ordB !== undefined) return ordA - ordB;
      if (ordA !== undefined) return -1;
      if (ordB !== undefined) return 1;
      return 0;
    });
  }, [conversations, chatFilter, chatTagFilter, searchQuery, friendPrefs]);

  // Count unread conversations for bottom navigation badge
  const totalUnreadChats = useMemo(() => {
    return conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  }, [conversations]);

  // Count archived chats
  const archivedCount = useMemo(() => {
    return conversations.filter((c) => c.isArchived).length;
  }, [conversations]);

  // Filter call history
  const filteredCalls = useMemo(() => {
    return callHistory.filter((call) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const isGroup = call.conversation?.type === 'group' || call.conversation?.isGroup;
      if (isGroup) {
        return call.conversation?.groupDetails?.name?.toLowerCase().includes(q);
      }
      const otherUser = call.conversation?.participants?.find(
        (p) => (p._id || p)?.toString() !== user?._id?.toString()
      );
      return (
        otherUser?.nickname?.toLowerCase().includes(q) ||
        otherUser?.username?.toLowerCase().includes(q) ||
        call.sender?.nickname?.toLowerCase().includes(q) ||
        call.sender?.username?.toLowerCase().includes(q)
      );
    });
  }, [callHistory, searchQuery, user?._id]);

  // Global & customizable keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      const shortcuts = getShortcuts();

      if (matchesShortcut(e, shortcuts.focusSearch)) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (isTypingTarget(e.target)) return;

      if (matchesShortcut(e, shortcuts.selectAll) && mainTab === 'calls') {
        e.preventDefault();
        setIsCallSelectMode(true);
        const allIds = filteredCalls.map((c) => c._id);
        if (allIds.length > 0 && selectedCallIds.length === allIds.length) {
          setSelectedCallIds([]);
        } else {
          setSelectedCallIds(allIds);
        }
        return;
      }

      if (matchesShortcut(e, shortcuts.clearSelection)) {
        if (isCallSelectMode) {
          setIsCallSelectMode(false);
          setSelectedCallIds([]);
        }
        if (isEditingBasket) {
          setIsEditingBasket(false);
          setEditingTagAppId(null);
        }
        setIsMenuOpen(false);
        return;
      }

      if (matchesShortcut(e, shortcuts.toggleBasketEdit) && showExploreApps) {
        e.preventDefault();
        if (mainTab !== 'explore-apps') setMainTab('explore-apps');
        setIsEditingBasket((v) => !v);
        return;
      }

      if (matchesShortcut(e, shortcuts.openChats) && canAccessAppPage(user, 'chats')) {
        e.preventDefault();
        setMainTab('chats');
      } else if (matchesShortcut(e, shortcuts.openStories) && canAccessAppPage(user, 'updates')) {
        e.preventDefault();
        setMainTab('updates');
      } else if (matchesShortcut(e, shortcuts.openCalls) && canAccessAppPage(user, 'calls')) {
        e.preventDefault();
        setMainTab('calls');
      } else if (matchesShortcut(e, shortcuts.openCommunities) && canAccessAppPage(user, 'communities')) {
        e.preventDefault();
        setMainTab('communities');
      } else if (matchesShortcut(e, shortcuts.openFriendMatch) && showFriendMatch) {
        e.preventDefault();
        selectConversation(null);
        setMainTab('friend-match');
      } else if (matchesShortcut(e, shortcuts.openExploreApps) && showExploreApps) {
        e.preventDefault();
        selectConversation(null);
        setMainTab('explore-apps');
      } else if (matchesShortcut(e, shortcuts.openSettings) && canAccessAppPage(user, 'settings')) {
        e.preventDefault();
        setMainTab('settings');
      } else if (matchesShortcut(e, shortcuts.toggleTheme)) {
        e.preventDefault();
        setTheme(theme === 'dark' ? 'light' : 'dark');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    mainTab,
    filteredCalls,
    selectedCallIds.length,
    isCallSelectMode,
    user,
    showFriendMatch,
    showExploreApps,
    theme,
    setMainTab,
    selectConversation,
    setTheme
  ]);

  // Communities / Groups list
  const groupConversations = useMemo(() => {
    return conversations.filter((c) => c.type === 'group');
  }, [conversations]);

  // Format timestamp helper
  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    const isYesterday = new Date(now.setDate(now.getDate() - 1)).toDateString() === date.toDateString();
    if (isYesterday) return 'Yesterday';
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <>
      <aside
        style={{ '--sidebar-w': `${sidebarWidth}px` }}
        className="w-full md:w-[var(--sidebar-w)] h-full flex flex-col bg-white dark:bg-slate-950 border-r border-slate-200/80 dark:border-slate-800/80 select-none relative overflow-hidden"
      >
        {/* ============================================================ */}
        {/* 1. TOP HEADER - WHATSAPP STYLE                                */}
        {/* ============================================================ */}
        <div className="pt-3 px-4 pb-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-900 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md relative z-40 flex-shrink-0">
          {/* Main Title based on active tab */}
          <div className="flex items-center space-x-2 min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white capitalize truncate">
              {mainTab === 'chats'
                ? 'Chats'
                : mainTab === 'updates'
                  ? 'Pulse Stories'
                  : mainTab === 'calls'
                    ? 'Calls'
                    : mainTab === 'communities'
                      ? 'Communities'
                      : mainTab === 'friend-match'
                        ? 'Friend Match'
                        : mainTab === 'explore-apps'
                          ? 'Explore Apps'
                          : mainTab === 'business'
                            ? 'Business'
                            : 'Settings'}
            </h1>
          </div>

          {/* Action icons at top right */}
          <div className="flex items-center gap-1.5 shrink-0" ref={menuRef}>
            {(showFriendMatch || showExploreApps || showBusiness) && (
              <>
                {/* Compact single round button for small screens / narrow sidebars */}
                <div className={`relative ${sidebarWidth >= 370 ? 'sm:hidden' : ''}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsModeMenuOpen((v) => !v);
                    }}
                    title="Switch Workspace Mode"
                    style={
                      mainTab === 'business'
                        ? { backgroundColor: `${bizColor}33`, color: bizColor, borderColor: `${bizColor}66` }
                        : undefined
                    }
                    className={`relative w-8 h-8 rounded-full border flex items-center justify-center transition active:scale-95 cursor-pointer ${
                      mainTab === 'business'
                        ? ''
                        : mainTab === 'friend-match' || mainTab === 'explore-apps'
                          ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-400'
                          : 'bg-slate-100/80 dark:bg-slate-900/90 border-slate-200/70 dark:border-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-white'
                    }`}
                  >
                    {mainTab === 'friend-match' ? (
                      <Heart className="w-4 h-4 stroke-[2]" />
                    ) : mainTab === 'explore-apps' ? (
                      <Grid3x3 className="w-4 h-4 stroke-[2]" />
                    ) : mainTab === 'business' ? (
                      <Briefcase className="w-4 h-4 stroke-[2]" />
                    ) : (
                      <Grid3x3 className="w-4 h-4 stroke-[1.85]" />
                    )}
                    {pendingFriendReqCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-slate-950" />
                    )}
                  </button>

                  {isModeMenuOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl py-1.5 z-50 text-xs text-slate-800 dark:text-slate-200">
                      {showFriendMatch && (
                        <button
                          type="button"
                          onClick={() => {
                            selectConversation(null);
                            setMainTab(mainTab === 'friend-match' ? 'chats' : 'friend-match');
                            setIsModeMenuOpen(false);
                          }}
                          className={`w-full px-3.5 py-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer ${
                            mainTab === 'friend-match' ? 'text-indigo-400 font-semibold' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Heart className="w-4 h-4 text-rose-400" />
                            <span>Friend Match</span>
                          </span>
                          {pendingFriendReqCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                              {pendingFriendReqCount}
                            </span>
                          )}
                        </button>
                      )}
                      {showExploreApps && (
                        <button
                          type="button"
                          onClick={() => {
                            selectConversation(null);
                            setMainTab(mainTab === 'explore-apps' ? 'chats' : 'explore-apps');
                            setIsModeMenuOpen(false);
                          }}
                          className={`w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer ${
                            mainTab === 'explore-apps' ? 'text-indigo-400 font-semibold' : ''
                          }`}
                        >
                          <Grid3x3 className="w-4 h-4 text-indigo-400" />
                          <span>Explore Apps</span>
                        </button>
                      )}
                      {showBusiness && (
                        <button
                          type="button"
                          onClick={() => {
                            selectConversation(null);
                            setMainTab(mainTab === 'business' ? 'chats' : 'business');
                            setIsModeMenuOpen(false);
                          }}
                          style={mainTab === 'business' ? { color: bizColor } : undefined}
                          className={`w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer ${
                            mainTab === 'business' ? 'font-semibold' : ''
                          }`}
                        >
                          <Briefcase className="w-4 h-4" style={{ color: bizColor }} />
                          <span>Business</span>
                        </button>
                      )}
                      {['friend-match', 'explore-apps', 'business'].includes(mainTab) && (
                        <>
                          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                          <button
                            type="button"
                            onClick={() => {
                              setMainTab('chats');
                              setIsModeMenuOpen(false);
                            }}
                            className="w-full px-3.5 py-2 flex items-center gap-2.5 text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer font-medium"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>Back to Chats</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Expanded 3-icon pill for wider sidebars */}
                <div className={`${sidebarWidth >= 370 ? 'hidden sm:flex' : 'hidden'} items-center gap-0.5 p-0.5 rounded-full bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800/80`}>
                  {showFriendMatch && (
                    <button
                      type="button"
                      onClick={() => {
                        selectConversation(null);
                        setMainTab(mainTab === 'friend-match' ? 'chats' : 'friend-match');
                      }}
                      title={pendingFriendReqCount > 0 ? `Friend Match (${pendingFriendReqCount} pending)` : 'Friend Match'}
                      className={`relative p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                        mainTab === 'friend-match'
                          ? 'bg-indigo-500/20 text-indigo-400'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Heart className="w-[18px] h-[18px] stroke-[1.85]" />
                      {pendingFriendReqCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-none flex items-center justify-center shadow">
                          {pendingFriendReqCount > 99 ? '99+' : pendingFriendReqCount}
                        </span>
                      )}
                    </button>
                  )}

                  {showExploreApps && (
                    <button
                      type="button"
                      onClick={() => {
                        selectConversation(null);
                        setMainTab(mainTab === 'explore-apps' ? 'chats' : 'explore-apps');
                      }}
                      title="Explore Apps"
                      className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                        mainTab === 'explore-apps'
                          ? 'bg-indigo-500/20 text-indigo-400'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Grid3x3 className="w-[18px] h-[18px] stroke-[1.85]" />
                    </button>
                  )}

                  {showBusiness && (
                    <button
                      type="button"
                      onClick={() => {
                        selectConversation(null);
                        setMainTab(mainTab === 'business' ? 'chats' : 'business');
                      }}
                      title="Business Management"
                      style={
                        mainTab === 'business'
                          ? { backgroundColor: `${bizColor}33`, color: bizColor }
                          : undefined
                      }
                      className={`p-1.5 rounded-full transition active:scale-95 cursor-pointer ${
                        mainTab === 'business'
                          ? ''
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Briefcase className="w-[18px] h-[18px] stroke-[1.85]" />
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Main Action (+) Button */}
            {mainTab === 'chats' && canAccessAppPage(user, 'chats') ? (
              <button
                type="button"
                onClick={() => setIsNewChatOpen(true)}
                title="New Chat"
                className="p-2 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full transition active:scale-95 cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </div>
              </button>
            ) : mainTab === 'updates' ? (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                title="Post Pulse Story"
                className="p-2 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full transition active:scale-95 cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                  <Edit3 className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
              </button>
            ) : mainTab === 'calls' ? (
              <button
                type="button"
                onClick={() => setIsNewChatOpen(true)}
                title="Start a Call"
                className="p-2 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full transition active:scale-95 cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                  <PhoneCall className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
              </button>
            ) : mainTab === 'communities' ? (
              <button
                type="button"
                onClick={() => setIsCreateGroupOpen(true)}
                title="New Group"
                className="p-2 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full transition active:scale-95 cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </div>
              </button>
            ) : null}

            {/* Triple Dots Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                title="Options"
                className={`p-2 rounded-full transition active:scale-95 cursor-pointer ${isMenuOpen
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
              >
                <MoreVertical className="w-5 h-5 stroke-[2]" />
              </button>

              {/* Floating Menu */}
              {isMenuOpen && (() => {
                const menuCategories = [
                  {
                    title: 'Create & Connect',
                    items: [
                      canAccessAppPage(user, 'chats') && {
                        id: 'new-chat',
                        label: 'New Direct Chat',
                        icon: MessageSquarePlus,
                        iconCls: 'bg-emerald-500/15 text-emerald-400',
                        onClick: () => { setIsMenuOpen(false); setIsNewChatOpen(true); }
                      },
                      canAccessAppPage(user, 'communities') && {
                        id: 'new-group',
                        label: 'New Group',
                        icon: Users,
                        iconCls: 'bg-sky-500/15 text-sky-400',
                        onClick: () => { setIsMenuOpen(false); setIsCreateGroupOpen(true); }
                      },
                      canAccessAppPage(user, 'communities') && {
                        id: 'join-group',
                        label: 'Join Group with Code',
                        icon: UserPlus,
                        iconCls: 'bg-indigo-500/15 text-indigo-400',
                        onClick: () => { setIsMenuOpen(false); setIsJoinGroupOpen(true); }
                      },
                      canAccessAppPage(user, 'updates') && {
                        id: 'post-story',
                        label: 'Post Pulse Story',
                        icon: Radio,
                        iconCls: 'bg-purple-500/15 text-purple-400',
                        onClick: () => { setIsMenuOpen(false); setCreateModalOpen(true); }
                      }
                    ].filter(Boolean)
                  },
                  {
                    title: 'Workspace & Media',
                    items: [
                      showFriendMatch && {
                        id: 'friend-match',
                        label: 'Friend Match',
                        icon: Heart,
                        iconCls: 'bg-fuchsia-500/15 text-fuchsia-400',
                        badge: pendingFriendReqCount > 0 ? (pendingFriendReqCount > 99 ? '99+' : pendingFriendReqCount) : null,
                        onClick: () => { setIsMenuOpen(false); selectConversation(null); setMainTab('friend-match'); }
                      },
                      showExploreApps && {
                        id: 'explore-apps',
                        label: 'Explore Apps',
                        icon: Grid3x3,
                        iconCls: 'bg-indigo-500/15 text-indigo-400',
                        onClick: () => { setIsMenuOpen(false); selectConversation(null); setMainTab('explore-apps'); }
                      },
                      showBusiness && {
                        id: 'business',
                        label: 'Business Management',
                        icon: Briefcase,
                        iconCls: 'bg-orange-500/15 text-orange-400',
                        onClick: () => { setIsMenuOpen(false); selectConversation(null); setMainTab('business'); }
                      },
                      {
                        id: 'my-media',
                        label: 'My Media & Images',
                        icon: MediaImageIcon,
                        iconCls: 'bg-violet-500/15 text-violet-400',
                        onClick: () => { setIsMenuOpen(false); navigate('/media'); }
                      }
                    ].filter(Boolean)
                  },
                  {
                    title: 'Account & System',
                    items: [
                      {
                        id: 'story-privacy',
                        label: 'Pulse Story Privacy',
                        icon: Shield,
                        iconCls: 'bg-emerald-500/15 text-emerald-400',
                        onClick: () => { setIsMenuOpen(false); openSettingsTo('privacy'); }
                      },
                      hasAdminAccess(user) && {
                        id: 'admin-dashboard',
                        label: 'Admin Dashboard',
                        icon: Shield,
                        iconCls: 'bg-rose-500/15 text-rose-400',
                        labelCls: 'text-rose-500 dark:text-rose-400',
                        onClick: () => { setIsMenuOpen(false); navigate('/admin'); }
                      },
                      {
                        id: 'landing-page',
                        label: 'Landing Page',
                        icon: Globe,
                        iconCls: 'bg-cyan-500/15 text-cyan-400',
                        onClick: () => { setIsMenuOpen(false); navigate('/'); }
                      },
                      {
                        id: 'theme-toggle',
                        label: theme === 'dark' ? 'Light Mode' : 'Dark Mode',
                        icon: theme === 'dark' ? Sun : Moon,
                        iconCls: theme === 'dark' ? 'bg-amber-500/15 text-amber-400' : 'bg-indigo-500/15 text-indigo-400',
                        rightText: theme,
                        onClick: () => { setIsMenuOpen(false); setTheme(theme === 'dark' ? 'light' : 'dark'); }
                      },
                      {
                        id: 'settings',
                        label: 'Settings',
                        icon: Settings,
                        iconCls: 'bg-purple-500/15 text-purple-400',
                        onClick: () => { setIsMenuOpen(false); setMainTab('settings'); selectConversation(null); setMobileSettingsOpen(false); }
                      }
                    ].filter(Boolean)
                  }
                ];

                return (
                  <div className="animate-in fade-in zoom-in-95 slide-in-from-top-2 absolute right-0 top-full mt-2 w-64 max-h-[75vh] overflow-y-auto bg-white/95 dark:bg-[#111625]/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-2 z-50 text-xs text-slate-800 dark:text-slate-200 space-y-2">
                    <div className="sticky top-0 z-10 -mx-2 -mt-2 px-3 py-2 bg-white/95 dark:bg-[#111625]/95 backdrop-blur-xl border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 rounded-t-2xl">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {isCustomizingMenu ? 'Select items to show' : 'Quick Menu'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {hiddenMenuIds.length > 0 && (
                          <button
                            type="button"
                            onClick={resetMenuCustomization}
                            className="text-[11px] text-violet-400 hover:text-violet-300 font-medium cursor-pointer px-1.5 py-0.5"
                          >
                            Show All
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsCustomizingMenu((v) => !v)}
                          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                            isCustomizingMenu
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-white hover:bg-violet-600/80'
                          }`}
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>{isCustomizingMenu ? 'Done' : 'Customize'}</span>
                        </button>
                      </div>
                    </div>

                    {mainTab === 'calls' && (
                      <div className="space-y-1 pb-1.5 border-b border-slate-100 dark:border-slate-800/80">
                        <div className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Calls
                        </div>
                        <button
                          onClick={() => {
                            setIsMenuOpen(false);
                            setIsCallSelectMode(true);
                            setSelectedCallIds([]);
                          }}
                          className="w-full px-2 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 flex items-center gap-2.5 transition text-left cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                            <CheckSquare className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-medium">Select Calls</span>
                        </button>
                        <button
                          onClick={() => {
                            setIsMenuOpen(false);
                            handleClearCallHistory();
                          }}
                          className="w-full px-2 py-1.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-2.5 transition text-left cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0">
                            <Trash2 className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-medium">Clear Call History</span>
                        </button>
                      </div>
                    )}

                    {menuCategories.map((cat) => {
                      const visibleItems = isCustomizingMenu
                        ? cat.items
                        : cat.items.filter((it) => !hiddenMenuIds.includes(it.id));
                      if (visibleItems.length === 0) return null;
                      return (
                        <div key={cat.title} className="space-y-0.5">
                          <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400/90">
                            {cat.title}
                          </div>
                          {visibleItems.map((item) => {
                            const Icon = item.icon;
                            const isEnabled = !hiddenMenuIds.includes(item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (isCustomizingMenu) {
                                    toggleMenuItemVisibility(item.id);
                                  } else {
                                    item.onClick();
                                  }
                                }}
                                className={`w-full px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 transition text-left cursor-pointer ${
                                  isCustomizingMenu && !isEnabled
                                    ? 'opacity-45 hover:opacity-80 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconCls}`}>
                                    <Icon className="w-3.5 h-3.5" />
                                  </span>
                                  <span className={`font-medium truncate ${item.labelCls || ''}`}>{item.label}</span>
                                </span>
                                {isCustomizingMenu ? (
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                      isEnabled
                                        ? 'bg-violet-600 border-violet-500 text-white'
                                        : 'border-slate-500 text-transparent'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" />
                                  </span>
                                ) : item.badge ? (
                                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none shrink-0">
                                    {item.badge}
                                  </span>
                                ) : item.rightText ? (
                                  <span className="text-[10px] text-slate-400 capitalize shrink-0">{item.rightText}</span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 2. SEARCH BAR (only shown on chats + communities tabs)        */}
        {/* ============================================================ */}
        {mainTab !== 'settings' && mainTab !== 'updates' && mainTab !== 'calls' && (
          <div className="px-4 py-2 flex-shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800/80 rounded-2xl text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 3. FILTER PILLS (All | Unread | Favourites | Groups | Edit)  */}
        {/* ============================================================ */}
        {mainTab === 'chats' && !searchQuery && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2.5 border-b border-slate-100 dark:border-slate-900 text-xs flex-shrink-0">
            {[
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread' },
              { id: 'pinned', label: 'Favourites' },
              { id: 'groups', label: 'Groups' }
            ].map((item) => {
              const isActive = chatFilter === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setChatFilter(item.id)}
                  className={`px-2.5 py-1 rounded-full font-semibold transition flex-shrink-0 active:scale-95 text-[11px] cursor-pointer ${isActive
                    ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-bold border border-emerald-500/30'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}

            {/* Custom Friend Tag Pills */}
            {Array.from(
              new Set(
                Object.values(friendPrefs)
                  .map((p) => p?.customTag)
                  .filter(Boolean)
              )
            ).map((tag) => (
              <button
                key={tag}
                onClick={() => setChatTagFilter(chatTagFilter === tag ? 'all' : tag)}
                className={`px-2.5 py-1 rounded-full font-semibold transition flex-shrink-0 active:scale-95 text-[11px] cursor-pointer flex items-center gap-1 ${
                  chatTagFilter === tag
                    ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-white'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span>{tag}</span>
              </button>
            ))}

            {/* Arrange / Edit Friends Toggle */}
            <button
              type="button"
              onClick={() => {
                setIsEditingFriends((v) => !v);
                setEditingFriendId(null);
                if (isSelectMode) clearChatSelection();
              }}
              className={`px-2.5 py-1 rounded-full font-semibold transition flex-shrink-0 text-[11px] cursor-pointer flex items-center gap-1 ${
                isEditingFriends
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Set friend nicknames, custom tags, or rearrange order"
            >
              {isEditingFriends ? <Check className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
              <span>{isEditingFriends ? 'Done' : 'Edit'}</span>
            </button>
          </div>
        )}

        {/* Compact Incoming Call Ringing Banner */}
        {permissionState !== 'granted' && !isPushBannerDismissed && mainTab === 'chats' && (
          <div className="mx-4 mt-2 mb-1 px-3 py-2 bg-indigo-950/50 border border-indigo-500/25 rounded-xl flex items-center justify-between gap-2.5 flex-shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-indigo-600/90 text-white flex items-center justify-center flex-shrink-0">
                <BellRing className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white truncate">Enable Call Ringing</div>
                <div className="text-[10px] text-slate-400 truncate">Ring even when screen is locked</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={requestCallNotifications}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold cursor-pointer"
              >
                Turn On
              </button>
              <button
                type="button"
                onClick={() => setIsPushBannerDismissed(true)}
                className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 4. MAIN SCROLLABLE CONTENT AREA BY ACTIVE TAB                 */}
        {/* ============================================================ */}
        <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-100/60 dark:divide-slate-900">
          {!canAccessAppPage(user, mainTab) ? (
            <PageAccessDenied
              pageName={
                mainTab === 'updates'
                  ? 'Stories'
                  : mainTab === 'calls'
                  ? 'Calls'
                  : mainTab === 'communities'
                  ? 'Communities'
                  : mainTab === 'settings'
                  ? 'Settings'
                  : 'Chats'
              }
              message={getRestrictedPageMessage(user, mainTab)}
              user={user}
              onGoBack={
                mainTab !== 'chats' && canAccessAppPage(user, 'chats')
                  ? () => setMainTab('chats')
                  : undefined
              }
            />
          ) : (
          <>
          {/* TAB: CHATS */}
          {mainTab === 'chats' && (
            <>
              {/* Optional 24h Status Rail */}
              {!searchQuery && chatFilter === 'all' && <StatusRail />}

              {/* Archived Row (Matching Image 2) */}
              {archivedCount > 0 && !searchQuery && chatFilter === 'all' && (
                <div
                  onClick={() => setChatFilter('archived')}
                  className="px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-900/60 cursor-pointer transition text-xs font-medium border-b border-slate-100 dark:border-slate-900"
                >
                  <div className="flex items-center space-x-3 text-slate-700 dark:text-slate-300">
                    <Archive className="w-4 h-4 text-slate-400" />
                    <span>Archived</span>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                    {archivedCount}
                  </span>
                </div>
              )}

              {/* Back to All filter button if inside archived */}
              {chatFilter === 'archived' && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">Archived Chats</span>
                  <button
                    onClick={() => setChatFilter('all')}
                    className="text-emerald-600 font-bold hover:underline cursor-pointer"
                  >
                    Back to All
                  </button>
                </div>
              )}

              {/* Multi-Select Action Bar */}
              {isSelectMode && (
                <div className="px-3.5 py-2 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 text-xs sticky top-0 z-20">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={clearChatSelection}
                      className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer shrink-0"
                      title="Cancel selection"
                      aria-label="Cancel selection"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedChatIds.size === filteredConversations.length && filteredConversations.length > 0) {
                          setSelectedChatIds(new Set());
                        } else {
                          setSelectedChatIds(new Set(filteredConversations.map((c) => String(c._id))));
                        }
                      }}
                      className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0"
                    >
                      {selectedChatIds.size === filteredConversations.length && filteredConversations.length > 0
                        ? 'Clear'
                        : 'Select All'}
                    </button>
                    <span className="text-[11px] text-slate-300 font-semibold truncate">
                      {selectedChatIds.size} selected
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedChatIds.size === 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = Array.from(selectedChatIds)[0];
                          setIsSelectMode(false);
                          setIsEditingFriends(true);
                          setEditingFriendId(targetId);
                          setFriendEditMode('nickname');
                          const pref = friendPrefs[targetId] || {};
                          setFriendDraft(pref.customNickname || '');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-violet-600/90 hover:bg-violet-500 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                        title="Edit selected chat"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                    {selectedChatIds.size > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ids = Array.from(selectedChatIds);
                          const msg = ids.length === 1
                            ? 'Delete this conversation? This will remove the chat history for you.'
                            : `Delete ${ids.length} selected conversations? This will remove their chat history for you.`;
                          if (!window.confirm(msg)) return;
                          for (const id of ids) {
                            await deleteConversation(id);
                          }
                          clearChatSelection();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                        title="Delete selected chat(s)"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete{selectedChatIds.size > 1 ? ` (${selectedChatIds.size})` : ''}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Chat list */}
              {loadingConversations ? (
                <SidebarSkeleton count={6} />
              ) : filteredConversations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center text-slate-400 px-6">
                  <MessageSquare className="w-10 h-10 stroke-1 mb-2 text-slate-300 dark:text-slate-700" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No chats found</p>
                  <p className="text-[11px] mt-1 text-slate-400">
                    {searchQuery ? 'Try another search term' : 'Start a chat by tapping + above'}
                  </p>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isGroup = conv.type === 'group';
                  const pref = friendPrefs[conv._id] || {};
                  const realTitle = isGroup
                    ? conv.groupDetails?.name || 'Group'
                    : conv.otherUser?.nickname || conv.otherUser?.username || 'User';
                  const title = pref.customNickname || realTitle;
                  const avatarUrl = isGroup ? conv.groupDetails?.avatar : conv.otherUser?.avatar;
                  const otherUserId = conv.otherUser?._id?.toString();
                  const isOnline = !isGroup && Boolean(otherUserId && onlineUsers.has(otherUserId));

                  const hasStatus = !isGroup && hasActiveStatus(otherUserId);
                  const hasUnviewed = !isGroup && hasUnviewedStatus(otherUserId);
                  const isPartiallyViewed = !isGroup && hasPartiallyViewedStatus(otherUserId);
                  const convStatusGroup = hasStatus
                    ? otherStatusGroups.find((g) => g.user?._id?.toString() === otherUserId)
                    : null;

                  const rawTypers = typingMap[conv._id] || [];
                  const isTyping = rawTypers.length > 0;

                  const isSelected = activeConversation?._id === conv._id;
                  const lastMsg = conv.lastMessage;
                  const unread = conv.unreadCount || 0;
                  const orderedIds = filteredConversations.map((c) => c._id);
                  const isEditingThis = editingFriendId === conv._id;
                  const isDragOver = dragOverFriendId === conv._id && draggedFriendId !== conv._id;

                  return (
                    <div
                      key={conv._id}
                      tabIndex={isEditingFriends ? 0 : undefined}
                      draggable={isEditingFriends && !isEditingThis}
                      onDragStart={(e) => {
                        if (!isEditingFriends) return;
                        setDraggedFriendId(conv._id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (!isEditingFriends) return;
                        e.preventDefault();
                        if (dragOverFriendId !== conv._id) setDragOverFriendId(conv._id);
                      }}
                      onDragLeave={() => {
                        if (dragOverFriendId === conv._id) setDragOverFriendId(null);
                      }}
                      onDrop={(e) => {
                        if (!isEditingFriends) return;
                        e.preventDefault();
                        if (draggedFriendId && draggedFriendId !== conv._id) {
                          reorderFriendList(user?._id, orderedIds, draggedFriendId, conv._id);
                        }
                        setDraggedFriendId(null);
                        setDragOverFriendId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedFriendId(null);
                        setDragOverFriendId(null);
                      }}
                      onKeyDown={(e) => {
                        if (!isEditingFriends || isEditingThis) return;
                        if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          moveFriendItem(user?._id, orderedIds, conv._id, 'up');
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          moveFriendItem(user?._id, orderedIds, conv._id, 'down');
                        }
                      }}
                      onPointerDown={(e) => {
                        if (isEditingFriends || isSelectMode) return;
                        if (e.button !== undefined && e.button !== 0) return;
                        if (e.target?.closest?.('button, input, a')) return;
                        if (chatLongPressRef.current) clearTimeout(chatLongPressRef.current);
                        chatLongPressRef.current = setTimeout(() => {
                          chatLongPressRef.current = null;
                          if (navigator?.vibrate) {
                            try { navigator.vibrate(18); } catch {}
                          }
                          setIsSelectMode(true);
                          setSelectedChatIds((prev) => {
                            const next = new Set(prev);
                            next.add(String(conv._id));
                            return next;
                          });
                        }, 450);
                      }}
                      onPointerUp={() => {
                        if (chatLongPressRef.current) {
                          clearTimeout(chatLongPressRef.current);
                          chatLongPressRef.current = null;
                        }
                      }}
                      onPointerLeave={() => {
                        if (chatLongPressRef.current) {
                          clearTimeout(chatLongPressRef.current);
                          chatLongPressRef.current = null;
                        }
                      }}
                      onPointerCancel={() => {
                        if (chatLongPressRef.current) {
                          clearTimeout(chatLongPressRef.current);
                          chatLongPressRef.current = null;
                        }
                      }}
                      onTouchMove={() => {
                        if (chatLongPressRef.current) {
                          clearTimeout(chatLongPressRef.current);
                          chatLongPressRef.current = null;
                        }
                      }}
                      onContextMenu={(e) => {
                        if (isEditingFriends) return;
                        e.preventDefault();
                        setIsSelectMode(true);
                        toggleChatSelection(conv._id);
                      }}
                      onClick={(e) => {
                        if (isEditingFriends) return;
                        if (e.ctrlKey || e.metaKey) {
                          e.preventDefault();
                          setIsSelectMode(true);
                          toggleChatSelection(conv._id);
                          return;
                        }
                        if (isSelectMode) {
                          toggleChatSelection(conv._id);
                          return;
                        }
                        selectConversation(conv);
                      }}
                      className={`px-4 py-3 flex flex-col transition relative group ${
                        isEditingFriends ? 'cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-violet-500/50' : 'cursor-pointer'
                      } ${
                        isDragOver
                          ? 'bg-violet-500/20 ring-1 ring-violet-400'
                          : isSelectMode && selectedChatIds.has(String(conv._id))
                          ? 'bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/40'
                          : isSelected
                          ? 'bg-emerald-500/10 dark:bg-emerald-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                        }`}
                    >
                      <div className="flex items-center space-x-3 w-full">
                        {isSelectMode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleChatSelection(conv._id);
                            }}
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                              selectedChatIds.has(String(conv._id))
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-slate-400/60 dark:border-slate-600 bg-transparent'
                            }`}
                            aria-label="Select chat"
                          >
                            {selectedChatIds.has(String(conv._id)) && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>
                        )}
                        {isEditingFriends && (
                          <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      {/* Avatar with Dynamic Story Ring */}
                      <div className="relative flex-shrink-0">
                        <StoryRing
                          size="md"
                          hasStatus={hasStatus}
                          hasUnviewed={hasUnviewed}
                          isPartiallyViewed={isPartiallyViewed}
                          segmentCount={Array.isArray(convStatusGroup?.statuses) ? convStatusGroup.statuses.length : 1}
                          segments={Array.isArray(convStatusGroup?.statuses) ? convStatusGroup.statuses.map((s) => Boolean(s?.hasViewed)) : null}
                          isOfficial={Boolean(conv.otherUser?.isOfficial || (title || '').toLowerCase().includes('pulsechat'))}
                          onClick={hasStatus ? (e) => {
                            e.stopPropagation();
                            setActiveUserId(otherUserId?.toString());
                          } : undefined}
                          title={hasStatus ? 'View Status Update' : ''}
                        >
                          <Avatar
                            src={avatarUrl}
                            name={title}
                            size="md"
                            noRing={hasStatus}
                            isOnline={isOnline}
                            showOnlineStatus={!hasStatus}
                          />
                        </StoryRing>
                      </div>

                      {/* Chat details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center space-x-1.5 truncate min-w-0">
                            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {title}
                            </h3>
                            {friendPrefs[conv._id]?.customTag && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 truncate max-w-[80px]">
                                {friendPrefs[conv._id].customTag}
                              </span>
                            )}
                            {conv.isOfficial && (
                              <span className="inline-flex items-center space-x-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shrink-0 shadow-xs uppercase tracking-wider">
                                <ShieldCheck className="w-2.5 h-2.5 mr-0.5" />
                                Official
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] sm:text-[11px] font-mono text-slate-400 flex-shrink-0 ml-1">
                            {formatTime(lastMsg?.createdAt || conv.updatedAt)}
                          </span>
                        </div>

                        {/* Last message preview with WhatsApp icons */}
                        <div className="flex items-center justify-between">
                          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate flex items-center space-x-1">
                            {isTyping ? (
                              <span className="text-emerald-500 font-medium italic animate-pulse">
                                {isGroup ? `${rawTypers[0]?.name || 'Someone'} is typing...` : 'typing...'}
                              </span>
                            ) : (
                              <>
                                {/* Checkmarks if sender is me: single=sent, double gray=delivered, double blue=read */}
                                {lastMsg && (lastMsg.sender?._id || lastMsg.sender)?.toString() === user?._id?.toString() && (() => {
                                  const myId = user?._id?.toString();
                                  const isLastRead = Array.isArray(lastMsg.readBy) && lastMsg.readBy.some((r) => (r.user?._id || r.user || r)?.toString() !== myId);
                                  const isLastDelivered = Array.isArray(lastMsg.deliveredTo) && lastMsg.deliveredTo.some((d) => (d.user?._id || d.user || d)?.toString() !== myId);
                                  if (isLastRead) {
                                    return <CheckCheck className="w-3.5 h-3.5 text-sky-400 flex-shrink-0 inline animate-tick-pop" title="Read" />;
                                  }
                                  if (isLastDelivered) {
                                    return <CheckCheck className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 inline" title="Delivered" />;
                                  }
                                  return <Check className="w-3.5 h-3.5 text-slate-400/80 flex-shrink-0 inline" title="Sent" />;
                                })()}
                                <span className="truncate">
                                  {lastMsg?.messageType === 'poll'
                                    ? `📊 ${lastMsg.poll?.question || 'Poll'}`
                                    : lastMsg?.messageType === 'call'
                                      ? `📞 Call`
                                      : lastMsg?.content
                                        ? getPlainTextFromHtml(lastMsg.content)
                                        : 'No messages yet'}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Actions: Pin & Unread only (Edit/Delete only appear after hold-to-select) */}
                          <div className="flex items-center space-x-1.5 flex-shrink-0 ml-2">
                            {conv.isPinned && (
                              <Pin className="w-3 h-3 text-slate-400 fill-slate-400 rotate-45" />
                            )}
                            {unread > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white font-bold text-[10px] leading-none flex items-center justify-center shadow-xs">
                                {unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      </div>

                      {isEditingFriends && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-col space-y-2 w-full"
                        >
                          {editingFriendId === conv._id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (friendEditMode === 'nickname') {
                                  setFriendNickname(user?._id, conv._id, friendDraft);
                                } else if (friendEditMode === 'tag') {
                                  setFriendTag(user?._id, conv._id, friendDraft);
                                }
                                setEditingFriendId(null);
                                setFriendEditMode(null);
                                setFriendDraft('');
                              }}
                              className="flex items-center space-x-1.5 w-full"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={friendDraft}
                                onChange={(e) => setFriendDraft(e.target.value)}
                                placeholder={friendEditMode === 'nickname' ? 'Custom nickname (blank to reset)' : 'Tag name (e.g. Bestie, Work)'}
                                maxLength={friendEditMode === 'nickname' ? 32 : 20}
                                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                              <button
                                type="submit"
                                className="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-semibold flex items-center space-x-1 cursor-pointer shrink-0"
                                title="Save"
                              >
                                <Check className="w-3 h-3" />
                                <span>Save</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFriendId(null);
                                  setFriendEditMode(null);
                                  setFriendDraft('');
                                }}
                                className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between w-full">
                              <div className="flex items-center space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFriendId(conv._id);
                                    setFriendEditMode('nickname');
                                    setFriendDraft(friendPrefs[conv._id]?.customNickname || '');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium flex items-center space-x-1 cursor-pointer transition"
                                  title="Set custom nickname"
                                >
                                  <Edit3 className="w-3 h-3 text-emerald-500" />
                                  <span>{friendPrefs[conv._id]?.customNickname ? 'Edit Name' : 'Nickname'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFriendId(conv._id);
                                    setFriendEditMode('tag');
                                    setFriendDraft(friendPrefs[conv._id]?.customTag || '');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium flex items-center space-x-1 cursor-pointer transition"
                                  title="Set tag"
                                >
                                  <Tag className="w-3 h-3 text-violet-500" />
                                  <span>{friendPrefs[conv._id]?.customTag ? 'Edit Tag' : 'Tag'}</span>
                                </button>
                              </div>
                              <div className="flex items-center space-x-1">
                                <button
                                  type="button"
                                  onClick={() => moveFriendItem(user?._id, filteredConversations.map((c) => c._id), conv._id, 'up')}
                                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition"
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveFriendItem(user?._id, filteredConversations.map((c) => c._id), conv._id, 'down')}
                                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition"
                                  title="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}

          {/* TAB: UPDATES (WHATSAPP STATUS TAB) */}
          {mainTab === 'updates' && (
            <div className="flex flex-col h-full overflow-y-auto">
              <div className="p-4 space-y-4">

                {/* ── My Pulse Story (WhatsApp Style) ── */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">My Pulse Story</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowStoryHistory((v) => !v)}
                        className={`text-[11px] font-semibold hover:underline cursor-pointer flex items-center space-x-1 ${
                          showStoryHistory ? 'text-accent' : 'text-slate-500 dark:text-slate-300'
                        }`}
                      >
                        <History className="w-3 h-3" />
                        <span>{showStoryHistory ? 'Hide History' : 'History'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openSettingsTo('privacy')}
                        className="text-emerald-500 dark:text-emerald-400 text-[11px] font-semibold hover:underline cursor-pointer flex items-center space-x-1"
                      >
                        <Shield className="w-3 h-3" />
                        <span>Story Privacy</span>
                      </button>
                    </div>
                  </div>

                  <div
                    onClick={() => {
                      if (myStatusGroup) {
                        setActiveUserId(user?._id?.toString());
                      } else {
                        setCreateModalOpen(true);
                      }
                    }}
                    className="flex items-center space-x-3 p-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-900/70 cursor-pointer transition-colors active:scale-[0.98]"
                  >
                    <div className="relative flex-shrink-0">
                      <StoryRing
                        size="md"
                        hasStatus={Boolean(myStatusGroup)}
                        hasUnviewed={Boolean(myStatusGroup && !myStatusGroup.allViewed)}
                        isPartiallyViewed={Boolean(
                          myStatusGroup?.statuses?.length > 1 &&
                          myStatusGroup.statuses.some((s) => s.hasViewed) &&
                          myStatusGroup.statuses.some((s) => !s.hasViewed)
                        )}
                        segmentCount={Array.isArray(myStatusGroup?.statuses) ? myStatusGroup.statuses.length : 1}
                        segments={Array.isArray(myStatusGroup?.statuses) ? myStatusGroup.statuses.map((s) => Boolean(s?.hasViewed)) : null}
                        isOwn={true}
                        showAddBadge={true}
                        onAddClick={(e) => {
                          e.stopPropagation();
                          setCreateModalOpen(true);
                        }}
                        onClick={() => {
                          if (myStatusGroup) {
                            setActiveUserId(user?._id?.toString());
                          } else {
                            setCreateModalOpen(true);
                          }
                        }}
                        title={myStatusGroup ? 'View your story' : 'Add a Pulse Story'}
                      >
                        <Avatar
                          src={user?.avatar}
                          name={user?.nickname || user?.username}
                          size="md"
                          noRing={true}
                        />
                      </StoryRing>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">My Story</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {myStatusGroup
                          ? `${myStatusGroup.statuses?.length} active ${myStatusGroup.statuses?.length === 1 ? 'story' : 'stories'} · Tap to view`
                          : 'Tap to add a Pulse Story · 24h'}
                      </div>
                    </div>
                  </div>
                  {showStoryHistory && (
                    <div className="mt-2">
                      <StoryHistorySection
                        mode="user"
                        title="Story History"
                        onReuse={(st) => {
                          setReuseStoryData(st);
                          setReuseStoryOpen(true);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* ── Recent Stories (Unviewed) ── */}
                {otherStatusGroups.filter((g) => !g.allViewed).length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                      Recent Stories
                    </div>
                    <div className="space-y-0.5">
                      {otherStatusGroups
                        .filter((g) => !g.allViewed)
                        .map((group) => {
                          const displayName = group.user?.nickname || group.user?.username || 'User';
                          const latestStatus = group.statuses?.[group.statuses.length - 1];

                          return (
                            <div
                              key={group.user?._id}
                              onClick={() => setActiveUserId(group.user?._id?.toString())}
                              className="flex items-center space-x-3 p-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-900/70 cursor-pointer transition-colors active:scale-[0.98]"
                            >
                              <div className="relative flex-shrink-0">
                                <StoryRing
                                  size="md"
                                  hasStatus={true}
                                  hasUnviewed={true}
                                  isPartiallyViewed={Boolean(
                                    group.statuses?.length > 1 &&
                                    group.statuses.some((s) => s.hasViewed) &&
                                    group.statuses.some((s) => !s.hasViewed)
                                  )}
                                  segmentCount={Array.isArray(group.statuses) ? group.statuses.length : 1}
                                  segments={Array.isArray(group.statuses) ? group.statuses.map((s) => Boolean(s?.hasViewed)) : null}
                                  isOfficial={Boolean(group.isOfficial)}
                                  onClick={() => setActiveUserId(group.user?._id?.toString())}
                                  title={`View ${displayName}'s story`}
                                >
                                  <Avatar
                                    src={group.user?.avatar}
                                    name={displayName}
                                    size="md"
                                    noRing={true}
                                  />
                                </StoryRing>
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">{displayName}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {formatTime(latestStatus?.createdAt || group.latestCreatedAt)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* ── Business Stories (Separate from Personal & Official Stories) ── */}
                {isFeatureEnabled('businessStoriesEnabled') && businessStoriesFeed.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: bizColor }}>
                        Business Stories
                      </span>
                      <span className="text-[10px] text-slate-400">{businessStoriesFeed.length} active</span>
                    </div>
                    <div className="space-y-0.5">
                      {businessStoriesFeed.map((bg) => {
                        const biz = bg.business || {};
                        return (
                          <div
                            key={biz._id}
                            onClick={() => {
                              setActiveBizStoryGroup({
                                isBusiness: true,
                                businessId: biz._id,
                                user: {
                                  _id: biz._id,
                                  username: biz.businessCode,
                                  nickname: biz.name,
                                  avatar: biz.logoUrl
                                },
                                statuses: (bg.stories || []).map((st) => ({
                                  _id: st._id,
                                  type: st.mediaUrl ? 'media' : 'text',
                                  mediaType: st.mediaType || '',
                                  mediaUrl: st.mediaUrl || '',
                                  backgroundImageUrl: st.backgroundImageUrl || '',
                                  spriteGrid: st.spriteGrid || null,
                                  mediaTransform: st.mediaTransform || null,
                                  storyLayout: st.storyLayout || null,
                                  audio: st.audio || null,
                                  hasPoll: Boolean(st.hasPoll),
                                  poll: st.poll || null,
                                  offerBadge: st.offerBadge || '',
                                  text: st.richText || st.text || '',
                                  style: st.style || { background: st.backgroundColor || '#1e1b4b' },
                                  createdAt: st.createdAt,
                                  expiresAt: st.expiresAt,
                                  hasViewed: Boolean(st.hasViewed),
                                  viewersCount: st.views?.length || 0
                                }))
                              });
                            }}
                            className="flex items-center space-x-3 p-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-900/70 cursor-pointer transition-colors active:scale-[0.98]"
                          >
                            <div className="relative flex-shrink-0">
                              <StoryRing
                                size="md"
                                hasStatus={true}
                                hasUnviewed={Boolean(bg.hasUnviewed)}
                                segmentCount={Array.isArray(bg.stories) ? bg.stories.length : (bg.count || 1)}
                                segments={Array.isArray(bg.stories) ? bg.stories.map((s) => Boolean(s?.hasViewed)) : null}
                                isBusiness={true}
                                title={`View ${biz.name}'s stories`}
                              >
                                <Avatar
                                  src={biz.logoUrl}
                                  name={biz.name || 'Business'}
                                  size="md"
                                  noRing={true}
                                />
                              </StoryRing>
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-sm text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{biz.name}</span>
                                <span
                                  style={{ backgroundColor: `${bizColor}26`, color: bizColor }}
                                  className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0"
                                >
                                  Business
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {bg.stories?.length || 0} {(bg.stories?.length || 0) === 1 ? 'story' : 'stories'} · {formatTime(bg.latestCreatedAt)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ── Viewed Updates ── */}
                {otherStatusGroups.filter((g) => g.allViewed).length > 0 && (
                  <div>
                    <button
                      onClick={() => setViewedStatusesExpanded(!viewedStatusesExpanded)}
                      className="flex items-center justify-between w-full text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest py-1 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
                    >
                      <span>Viewed Updates</span>
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform duration-200 ${viewedStatusesExpanded ? 'rotate-90' : ''}`} />
                    </button>

                    {viewedStatusesExpanded && (
                      <div className="space-y-0.5 mt-1">
                        {otherStatusGroups
                          .filter((g) => g.allViewed)
                          .map((group) => {
                            const displayName = group.user?.nickname || group.user?.username || 'User';
                            return (
                              <div
                                key={group.user?._id}
                                onClick={() => setActiveUserId(group.user?._id?.toString())}
                                className="flex items-center space-x-3 p-2.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-900/70 cursor-pointer transition-colors opacity-70 hover:opacity-100 active:scale-[0.98]"
                              >
                                <div className="relative flex-shrink-0">
                                  <StoryRing
                                    size="md"
                                    hasStatus={true}
                                    hasUnviewed={false}
                                    segmentCount={Array.isArray(group.statuses) ? group.statuses.length : 1}
                                    segments={Array.isArray(group.statuses) ? group.statuses.map(() => true) : null}
                                    isOfficial={Boolean(group.isOfficial)}
                                    onClick={() => setActiveUserId(group.user?._id?.toString())}
                                    title={`View ${displayName}'s story`}
                                  >
                                    <Avatar
                                      src={group.user?.avatar}
                                      name={displayName}
                                      size="md"
                                      noRing={true}
                                    />
                                  </StoryRing>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium text-sm text-slate-700 dark:text-slate-300 truncate">{displayName}</div>
                                  <div className="text-[11px] text-slate-400">
                                    {formatTime(group.latestCreatedAt)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Empty state when no contacts have statuses ── */}
                {otherStatusGroups.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-12 text-center px-4 select-none">
                    <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center mb-3">
                      <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <circle cx="12" cy="12" r="10" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01" />
                      </svg>
                    </div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No updates yet</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-[200px]">
                      When your contacts post status updates, they'll appear here.
                    </p>
                  </div>
                )}

              </div>
            </div>
          )}

          {/* TAB: CALLS */}
          {mainTab === 'calls' && (
            <div className="flex flex-col">
              {/* Call History Subheader / Selection Action Bar */}
              {filteredCalls.length > 0 && (
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-xs sticky top-0 z-10 backdrop-blur-sm">
                  {isCallSelectMode ? (
                    <>
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCallSelectMode(false);
                            setSelectedCallIds([]);
                          }}
                          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                          title="Cancel selection"
                        >
                          <X className="w-4 h-4" />
                        </button>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {selectedCallIds.length} Selected
                        </span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={handleToggleSelectAllCalls}
                          className="px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                        >
                          {selectedCallIds.length === filteredCalls.length ? 'Deselect' : 'Select All'}
                        </button>
                        <button
                          type="button"
                          disabled={selectedCallIds.length === 0 || isDeletingCalls}
                          onClick={handleDeleteSelectedCalls}
                          className="px-3 py-1 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm shadow-rose-600/30 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete{selectedCallIds.length > 0 ? ` (${selectedCallIds.length})` : ''}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                        Recent Calls
                      </span>
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCallSelectMode(true);
                            setSelectedCallIds([]);
                          }}
                          className="px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition cursor-pointer flex items-center space-x-1"
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                          <span>Select</span>
                        </button>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <button
                          type="button"
                          onClick={handleClearCallHistory}
                          className="px-2 py-0.5 text-xs font-medium text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                        >
                          Clear All
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-900">
                {loadingCalls ? (
                  <SidebarSkeleton count={6} />
                ) : filteredCalls.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center text-slate-400 px-6">
                    <PhoneMissed className="w-10 h-10 stroke-1 mb-2 text-slate-300 dark:text-slate-700" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No calls yet</p>
                    <p className="text-[11px] mt-1 text-slate-400">Recent calls will be shown here</p>
                  </div>
                ) : (
                  filteredCalls.map((call) => {
                    const isGroup = call.conversation?.type === 'group' || call.conversation?.isGroup;
                    const otherUser = isGroup
                      ? null
                      : call.conversation?.participants?.find(
                        (p) => (p._id || p)?.toString() !== user?._id?.toString()
                      ) || call.sender;
                    const title = isGroup
                      ? call.conversation?.groupDetails?.name || 'Group Call'
                      : otherUser?.nickname || otherUser?.username || 'User';
                    const avatarUrl = isGroup ? call.conversation?.groupDetails?.avatar : otherUser?.avatar;

                    const callMeta = call.callMetadata || {};
                    const isVideo = callMeta.callType === 'video';
                    const status = callMeta.status || 'completed';
                    const isMe = (call.sender?._id || call.sender)?.toString() === user?._id?.toString();
                    const isMissed = !isMe && (status === 'missed' || status === 'busy');
                    const isSelected = selectedCallIds.includes(call._id);

                    return (
                      <div
                        key={call._id}
                        onClick={() => {
                          if (isCallSelectMode) {
                            toggleSelectCall(call._id);
                          }
                        }}
                        className={`px-4 py-3 flex items-center justify-between transition cursor-pointer select-none group ${isSelected
                          ? 'bg-purple-500/10 dark:bg-purple-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                          }`}
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          {/* Selection Checkbox */}
                          {isCallSelectMode && (
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all flex-shrink-0 ${isSelected
                                ? 'bg-purple-600 border-purple-500 text-white shadow-xs'
                                : 'border-slate-400 dark:border-slate-600 bg-transparent'
                                }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </div>
                          )}

                          <Avatar src={avatarUrl} name={title} size="md" />
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {title}
                            </h4>
                            <div className="flex items-center space-x-1.5 text-[11px] text-slate-500">
                              {isMissed ? (
                                <PhoneMissed className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
                              ) : isMe ? (
                                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                              ) : (
                                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                              )}
                              <span className={isMissed ? 'text-rose-500 font-medium' : ''}>
                                {isMissed ? 'Missed' : isMe ? 'Outgoing' : 'Incoming'}
                              </span>
                              <span>·</span>
                              <span>{formatTime(call.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        {/* Actions (when not in select mode) */}
                        {!isCallSelectMode && (
                          <div className="flex items-center space-x-1">
                            {/* Quick Delete Single Call */}
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSingleCall(call._id, e)}
                              className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-full transition cursor-pointer opacity-40 group-hover:opacity-100"
                              title="Delete this call log"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>

                            {/* Quick Call Back Button */}
                            {!isGroup && otherUser && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startCall(call.conversation?._id, isVideo ? 'video' : 'audio', otherUser);
                                }}
                                className="p-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full transition cursor-pointer"
                                title={`Call back ${title}`}
                              >
                                {isVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB: COMMUNITIES / GROUPS */}
          {mainTab === 'communities' && (
            <div className="p-4 space-y-4">
              {/* New Community / Group button */}
              <div
                onClick={() => setIsCreateGroupOpen(true)}
                className="flex items-center space-x-3 p-3 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/20 rounded-2xl cursor-pointer transition"
              >
                <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    New Community / Group
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Create groups and invite contacts
                  </div>
                </div>
              </div>

              {/* Group Conversations List */}
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Your Groups ({groupConversations.length})
                </div>

                {groupConversations.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    You have not joined any groups yet.
                  </div>
                ) : (
                  groupConversations.map((conv) => (
                    <div
                      key={conv._id}
                      onClick={() => selectConversation(conv)}
                      className="flex items-center space-x-3 p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer transition"
                    >
                      <Avatar
                        src={conv.groupDetails?.avatar}
                        name={conv.groupDetails?.name || 'Group'}
                        size="md"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                          {conv.groupDetails?.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {conv.participants?.length || 0} members · {formatTime(conv.updatedAt)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: FRIEND MATCH SIDEBAR SUMMARY */}
          {mainTab === 'friend-match' && (
            <div className="p-3 space-y-3">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">Friend Requests</span>
                  {pendingFriendReqCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                      {pendingFriendReqCount > 99 ? '99+' : pendingFriendReqCount} pending
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {pendingFriendReqCount > 0
                    ? `You have ${pendingFriendReqCount} incoming friend ${pendingFriendReqCount === 1 ? 'request' : 'requests'} waiting in the Requests tab.`
                    : 'Discover nearby people or manage your incoming and sent friend requests on the right.'}
                </p>
                {!hideFriendMatchSidebarLoc && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openSettingsTo('locations')}
                      className="flex-1 py-2 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center space-x-1.5 cursor-pointer transition"
                    >
                      <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Manage My Locations</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHideFriendMatchSidebarLoc(true);
                        try {
                          localStorage.setItem('pulse_hide_fm_sidebar_loc', '1');
                        } catch {}
                      }}
                      title="Remove from sidebar"
                      className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-500/15 hover:text-rose-400 border border-slate-200 dark:border-slate-700 text-slate-400 cursor-pointer transition shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: MY APP BASKET (Saved useful apps from Explore Apps) */}
          {/* TAB: BUSINESS MANAGEMENT SIDEBAR */}
          {mainTab === 'business' && (() => {
            const q = searchQuery.trim().toLowerCase();
            const filteredBiz = q
              ? sidebarBusinesses.filter(
                  (b) =>
                    b.name?.toLowerCase().includes(q) ||
                    b.businessCode?.toLowerCase().includes(q) ||
                    b.category?.toLowerCase().includes(q)
                )
              : sidebarBusinesses;
            const currentBiz = sidebarBusinesses.find((b) => b._id === selectedBusinessId) || sidebarBusinesses[0] || null;
            const isOwner = currentBiz?.myRole === 'owner';
            const isStaff = currentBiz?.myRole === 'staff';
            const isCust = currentBiz?.myRole === 'customer';
            const perms = currentBiz?.myPermissions || {};
            const canSec = (k) => {
              if (!currentBiz) return false;
              if (isOwner) return true;
              if (isCust) return k === 'customer-portal' || k === 'comms';
              return Boolean(perms[k]);
            };
            const navSecs = [
              { id: 'customer-portal', label: 'My Dashboard & Invoices', show: isCust },
              { id: 'dashboard', label: 'Dashboard', show: !isCust && canSec('dashboard') },
              { id: 'billing', label: 'Billing & POS', show: canSec('billing') && isFeatureEnabled('businessBillingEnabled') },
              { id: 'invoices', label: 'Invoices', show: canSec('invoices') && isFeatureEnabled('businessBillingEnabled') },
              { id: 'automation', label: 'Automation & Tracker', show: (canSec('billing') || canSec('invoices')) && isFeatureEnabled('businessBillingEnabled') },
              { id: 'customers', label: 'Customers (CRM)', show: canSec('customers') && isFeatureEnabled('businessCustomersEnabled') },
              { id: 'products', label: 'Products & Stock', show: canSec('products') && isFeatureEnabled('businessProductsEnabled') },
              { id: 'comms', label: 'Announcements & Stories', show: canSec('announcements') || canSec('stories') || isCust },
              { id: 'staff', label: 'Staff & Permissions', show: canSec('staff') && isFeatureEnabled('businessStaffEnabled') },
              { id: 'reports', label: 'Reports & Export', show: canSec('reports') },
              { id: 'settings', label: 'Business Settings', show: canSec('settings') }
            ].filter((s) => s.show);

            return (
              <div className="p-3 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      My Businesses ({filteredBiz.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('pulse:open-create-business'))}
                      style={{ backgroundColor: bizColor }}
                      className="px-2 py-1 rounded-lg hover:opacity-90 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New</span>
                    </button>
                  </div>

                  {filteredBiz.length === 0 ? (
                    <div className="p-3 rounded-xl border border-slate-800 bg-slate-900/40 text-[11px] text-slate-400 text-center">
                      No Business Rooms yet. Click + New to create one.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredBiz.map((b) => {
                        const active = currentBiz?._id === b._id;
                        const isBizCustomer = b.myRole === 'customer';
                        const isBizStaff = b.myRole === 'staff';
                        const accent = isBizCustomer ? custColor : isBizStaff ? staffColor : bizColor;
                        return (
                          <button
                            key={b._id}
                            type="button"
                            onClick={() => {
                              setSelectedBusinessId(b._id);
                              setBusinessSubTab(isBizCustomer ? 'customer-portal' : 'dashboard');
                            }}
                            style={
                              active
                                ? { backgroundColor: `${accent}26`, borderColor: accent }
                                : undefined
                            }
                            className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                              active
                                ? 'text-white'
                                : 'bg-slate-900/50 border-slate-800/80 text-slate-300 hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{b.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">{b.businessCode} · {b.category}</div>
                            </div>
                            <span
                              style={{
                                backgroundColor: `${accent}26`,
                                color: accent,
                                borderColor: `${accent}55`
                              }}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border"
                            >
                              {b.myRole}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {currentBiz && navSecs.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                    <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Workspace Sections
                    </div>
                    {navSecs.map((sec) => {
                      const activeAccent = isCust ? custColor : isStaff ? staffColor : bizColor;
                      const isSecActive = businessSubTab === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setBusinessSubTab(sec.id)}
                          style={isSecActive ? { backgroundColor: activeAccent } : undefined}
                          className={`w-full px-3 py-2 rounded-xl text-xs font-medium text-left transition cursor-pointer flex items-center justify-between ${
                            isSecActive
                              ? 'text-white shadow-xs'
                              : 'text-slate-300 hover:bg-slate-800/70'
                          }`}
                        >
                          <span>{sec.label}</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {mainTab === 'explore-apps' && (
            <div className="p-3 space-y-2.5">
              {!showExploreApps ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Explore Apps is disabled by the administrator.
                </div>
              ) : (
                <>
                  {/* Basket Header Toolbar */}
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-violet-200">
                      <ShoppingBasket className="w-4 h-4 text-violet-400" />
                      <span>My App Basket ({basketItems.length})</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {basketItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingBasket((v) => !v);
                            setEditingTagAppId(null);
                          }}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition ${
                            isEditingBasket
                              ? 'bg-violet-600 border-violet-500 text-white'
                              : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-violet-500/50'
                          }`}
                          title="Edit / Reorder basket (Alt+B)"
                        >
                          {isEditingBasket ? <Check className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
                          <span>{isEditingBasket ? 'Done' : 'Edit'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = basketLayoutMode === 'compact' ? 'detailed' : 'compact';
                          setBasketLayoutMode(next);
                          setBasketLayout(user?._id, next);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-300 hover:text-violet-400 border border-slate-200 dark:border-slate-800 cursor-pointer"
                        title={basketLayoutMode === 'compact' ? 'Switch to Detailed View' : 'Switch to Compact View'}
                      >
                        <LayoutList className="w-3.5 h-3.5" />
                      </button>
                      {selectedExploreApp && (
                        <button
                          type="button"
                          onClick={() => setSelectedExploreApp(null)}
                          className="px-2 py-1 rounded-lg bg-violet-600/20 text-violet-300 border border-violet-500/30 text-[11px] font-semibold hover:bg-violet-600/30 cursor-pointer"
                        >
                          Browse All
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditingBasket && basketItems.length > 0 && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-violet-950/30 border border-violet-700/30 text-[10px] text-violet-300 flex items-center justify-between gap-2">
                      <span>Drag items, use ↑↓ buttons, or press Arrow Up/Down keys</span>
                    </div>
                  )}

                  {/* Custom Tag & Pin Filter Pills */}
                  {(() => {
                    const customTags = Array.from(
                      new Set(basketItems.map((b) => b.customTag).filter(Boolean))
                    );
                    const hasPinned = basketItems.some((b) => b.pinned);
                    if (!hasPinned && customTags.length === 0) return null;
                    return (
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        <button
                          type="button"
                          onClick={() => setBasketTagFilter('all')}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 cursor-pointer ${
                            basketTagFilter === 'all'
                              ? 'bg-violet-600 border-violet-500 text-white'
                              : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          All
                        </button>
                        {hasPinned && (
                          <button
                            type="button"
                            onClick={() => setBasketTagFilter('pinned')}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 flex items-center gap-1 cursor-pointer ${
                              basketTagFilter === 'pinned'
                                ? 'bg-amber-600 border-amber-500 text-white'
                                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <Pin className="w-2.5 h-2.5" /> Pinned
                          </button>
                        )}
                        {customTags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setBasketTagFilter(t)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 flex items-center gap-1 cursor-pointer ${
                              basketTagFilter === t
                                ? 'bg-indigo-600 border-indigo-500 text-white'
                                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <Tag className="w-2.5 h-2.5" /> {t}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  {loadingSidebarApps ? (
                    <div className="py-10 text-center text-xs text-slate-400">Loading basket...</div>
                  ) : (
                    (() => {
                      const appMap = new Map(sidebarApps.map((a) => [a._id, a]));
                      const q = searchQuery.trim().toLowerCase();
                      const sorted = [...basketItems]
                        .map((entry) => ({ entry, app: appMap.get(entry.appId) }))
                        .filter(({ app }) => Boolean(app))
                        .sort((a, b) => {
                          if (a.entry.pinned !== b.entry.pinned) return a.entry.pinned ? -1 : 1;
                          return (a.entry.order || 0) - (b.entry.order || 0);
                        })
                        .filter(({ entry, app }) => {
                          if (basketTagFilter === 'pinned' && !entry.pinned) return false;
                          if (basketTagFilter !== 'all' && basketTagFilter !== 'pinned' && entry.customTag !== basketTagFilter) {
                            return false;
                          }
                          if (!q) return true;
                          return (
                            app.name?.toLowerCase().includes(q) ||
                            app.category?.toLowerCase().includes(q) ||
                            entry.customTag?.toLowerCase().includes(q) ||
                            app.createdBy?.username?.toLowerCase().includes(q)
                          );
                        });

                      if (basketItems.length === 0) {
                        return (
                          <div className="py-10 px-4 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                            <ShoppingBasket className="w-8 h-8 text-violet-400/70 mx-auto" />
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Your App Basket is empty
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                              Explore apps on the right and click <span className="text-violet-400 font-semibold">+ Basket</span> on any useful app to pin, tag, and organize it here.
                            </p>
                          </div>
                        );
                      }

                      if (sorted.length === 0) {
                        return (
                          <div className="py-10 text-center text-xs text-slate-400">
                            No basket apps match your filter.
                          </div>
                        );
                      }

                      const isCompact = basketLayoutMode === 'compact';

                      return sorted.map(({ entry, app }) => {
                        const isSelected = selectedExploreApp?._id === app._id;
                        const publisher = app.createdBy?.username ? `@${app.createdBy.username}` : 'Official';
                        const isEditingTag = editingTagAppId === app._id;
                        const isDragOver = dragOverBasketAppId === app._id && draggedBasketAppId !== app._id;

                        return (
                          <div
                            key={app._id}
                            tabIndex={isEditingBasket ? 0 : undefined}
                            draggable={isEditingBasket && !isEditingTag}
                            onDragStart={(e) => {
                              if (!isEditingBasket) return;
                              setDraggedBasketAppId(app._id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={(e) => {
                              if (!isEditingBasket) return;
                              e.preventDefault();
                              if (dragOverBasketAppId !== app._id) setDragOverBasketAppId(app._id);
                            }}
                            onDragLeave={() => {
                              if (dragOverBasketAppId === app._id) setDragOverBasketAppId(null);
                            }}
                            onDrop={(e) => {
                              if (!isEditingBasket) return;
                              e.preventDefault();
                              if (draggedBasketAppId && draggedBasketAppId !== app._id) {
                                reorderBasketItems(user?._id, draggedBasketAppId, app._id);
                              }
                              setDraggedBasketAppId(null);
                              setDragOverBasketAppId(null);
                            }}
                            onDragEnd={() => {
                              setDraggedBasketAppId(null);
                              setDragOverBasketAppId(null);
                            }}
                            onKeyDown={(e) => {
                              if (!isEditingBasket || isEditingTag) return;
                              if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                moveBasketItem(user?._id, app._id, 'up');
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                moveBasketItem(user?._id, app._id, 'down');
                              }
                            }}
                            onClick={() => {
                              if (!isEditingBasket) setSelectedExploreApp(app);
                            }}
                            className={`rounded-2xl transition border ${
                              isEditingBasket ? 'cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-violet-500/60' : 'cursor-pointer'
                            } ${
                              isCompact ? 'p-2' : 'p-2.5'
                            } ${
                              isDragOver
                                ? 'border-violet-400 bg-violet-600/25 ring-2 ring-violet-500/40'
                                : isSelected
                                ? 'bg-violet-600/20 border-violet-500/50'
                                : 'bg-slate-50/50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-900 border-slate-200/60 dark:border-slate-800/80'
                            }`}
                          >
                            <div className="flex items-center space-x-2.5">
                              {isEditingBasket && (
                                <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <BasketAppIcon src={app.iconUrl} name={app.name} compact={isCompact} />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {entry.pinned && <Pin className="w-3 h-3 text-amber-400 shrink-0 fill-amber-400" />}
                                  <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                                    {app.name}
                                  </span>
                                </div>
                                {!isCompact && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {app.category || 'App'} · {publisher}
                                  </div>
                                )}
                                {entry.customTag && (
                                  <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                                    <Tag className="w-2.5 h-2.5" /> {entry.customTag}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Arrange / Pin / Custom Tag / Remove Controls — ONLY visible when Edit mode is ON */}
                            {isEditingBasket && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="mt-2 pt-1.5 border-t border-slate-200/50 dark:border-slate-800/80 flex items-center justify-between gap-1"
                              >
                                {isEditingTag ? (
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      setBasketItemTag(user?._id, app._id, tagDraft);
                                      setEditingTagAppId(null);
                                    }}
                                    className="flex items-center gap-1 flex-1"
                                  >
                                    <input
                                      value={tagDraft}
                                      onChange={(e) => setTagDraft(e.target.value)}
                                      placeholder="Custom tag (e.g. Work)"
                                      maxLength={24}
                                      autoFocus
                                      className="flex-1 min-w-0 bg-white dark:bg-slate-950 border border-violet-500/50 rounded-lg px-2 py-0.5 text-[11px] text-slate-900 dark:text-white focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      className="px-2 py-0.5 rounded-lg bg-violet-600 text-white text-[10px] font-semibold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                  </form>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => togglePinInBasket(user?._id, app._id)}
                                        className={`p-1 rounded-lg transition cursor-pointer ${
                                          entry.pinned
                                            ? 'text-amber-400 bg-amber-500/15'
                                            : 'text-slate-400 hover:text-amber-400 hover:bg-slate-800/40'
                                        }`}
                                        title={entry.pinned ? 'Unpin' : 'Pin to top'}
                                      >
                                        <Pin className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingTagAppId(app._id);
                                          setTagDraft(entry.customTag || '');
                                        }}
                                        className="p-1 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800/40 cursor-pointer"
                                        title="Set custom tag"
                                      >
                                        <Tag className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => moveBasketItem(user?._id, app._id, 'up')}
                                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer"
                                        title="Move up (or press Arrow Up)"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => moveBasketItem(user?._id, app._id, 'down')}
                                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer"
                                        title="Move down (or press Arrow Down)"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => removeFromBasket(user?._id, app._id)}
                                      className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                      title="Remove from basket"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB: SETTINGS (AUTHENTIC WHATSAPP SETTINGS LIST) */}
          {mainTab === 'settings' && (
            <div className="p-3.5 space-y-3.5 overflow-y-auto no-scrollbar">
              {/* Profile Card Header */}
              <div
                onClick={() => {
                  setSettingsSubTab('profile');
                  setMobileSettingsOpen(true);
                }}
                className={`flex items-center space-x-3.5 p-3.5 rounded-2xl cursor-pointer transition ${settingsSubTab === 'profile'
                  ? 'bg-purple-500/15 border border-purple-500/40 shadow-sm'
                  : 'bg-slate-50 dark:bg-[#0E1422] hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800/80'
                  }`}
              >
                <Avatar src={user?.avatar} name={user?.nickname || user?.username} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate">
                      {user?.nickname || user?.username || 'FATTY'}
                    </span>
                    {user?.role === 'admin' && (
                      <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-[#311119] text-[#F43F5E] border border-[#881337] rounded-md flex-shrink-0">
                        ADMIN
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                    @{user?.username || 'user'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
              </div>

              {/* Grouped Settings Items */}
              <div className="bg-slate-50 dark:bg-[#0E1422] border border-slate-200/60 dark:border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-200/60 dark:divide-slate-800/60 shadow-xs">
                {settingsNavItems.map((item) => {
                  const Icon = item.icon;
                  const isSelected = settingsSubTab === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSettingsSubTab(item.id);
                        setMobileSettingsOpen(true);
                      }}
                      className={`flex items-center justify-between p-3.5 cursor-pointer transition ${isSelected
                        ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                        : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                        }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${item.iconBg}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs truncate text-slate-800 dark:text-white">{item.label}</div>
                          <div className="text-[10px] text-slate-400 truncate">{item.description}</div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    </div>
                  );
                })}
              </div>

              {/* Bottom Actions */}
              <div className="pt-2 space-y-2">
                <button
                  onClick={() => navigate('/media')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl text-xs font-semibold text-violet-300 bg-violet-950/30 hover:bg-violet-900/40 border border-violet-700/40 transition cursor-pointer shadow-xs"
                >
                  <div className="flex items-center space-x-2.5">
                    <MediaImageIcon className="w-4 h-4 text-violet-400" />
                    <span>My Media &amp; Images</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-violet-400" />
                </button>

                {hasAdminAccess(user) && (
                  <button
                    onClick={() => navigate('/admin')}
                    className="w-full flex items-center justify-between p-3.5 rounded-2xl text-xs font-semibold text-[#F43F5E] bg-[#1F101A] hover:bg-[#2C1424] border border-[#641A2D] transition cursor-pointer shadow-xs"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Shield className="w-4 h-4 text-[#F43F5E]" />
                      <span>Admin Dashboard</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#F43F5E]" />
                  </button>
                )}

                <button
                  onClick={async () => { await logout(); navigate('/'); }}
                  className="w-full flex items-center space-x-2.5 p-3 rounded-2xl text-xs font-semibold text-[#F43F5E] hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          {/* Mobile Detail Slide-Over */}
          {mobileSettingsOpen && mainTab === 'settings' && canAccessAppPage(user, 'settings') && (
            <div className="absolute inset-0 z-50 bg-[#0B0F19] flex flex-col md:hidden animate-in slide-in-from-right duration-200">
              <div className="flex items-center space-x-2 px-4 py-3.5 border-b border-slate-800 bg-[#080C14] flex-shrink-0">
                <button
                  onClick={() => setMobileSettingsOpen(false)}
                  className="flex items-center space-x-1.5 text-xs font-bold text-purple-400 hover:text-purple-300 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Settings</span>
                </button>
                <div className="flex-1 text-center font-bold text-xs text-white truncate pr-6">
                  {settingsNavItems.find((n) => n.id === settingsSubTab)?.label}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto no-scrollbar">
                <SettingsPanel
                  isModal={false}
                  showNavigation={false}
                  activeTab={settingsSubTab}
                  setActiveTab={setSettingsSubTab}
                />
              </div>
            </div>
          )}
          </>
          )}
        </div>

        {/* ============================================================ */}
        {/* 5. BOTTOM NAVIGATION BAR - AUTHENTIC WHATSAPP (Image 1)      */}
        {/* ============================================================ */}
        <div className="h-16 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl flex items-center justify-around px-2 z-30 flex-shrink-0 shadow-lg">
          {/* 1. Updates (Status) */}
          {canAccessAppPage(user, 'updates') && (
            <button
              type="button"
              onClick={() => setMainTab('updates')}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer relative ${mainTab === 'updates'
                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <div className="relative">
                <CircleDashed className={`w-5 h-5 stroke-[2] ${mainTab === 'updates' ? 'stroke-[2.5]' : ''}`} />
                {hasAnyUnviewed && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-950" />
                )}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight font-medium">Pulse Story</span>
            </button>
          )}

          {/* 2. Calls */}
          {canAccessAppPage(user, 'calls') && (
            <button
              type="button"
              onClick={() => setMainTab('calls')}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer relative ${mainTab === 'calls'
                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <Phone className={`w-5 h-5 stroke-[2] ${mainTab === 'calls' ? 'stroke-[2.5]' : ''}`} />
              <span className="text-[10px] mt-0.5 tracking-tight font-medium">Calls</span>
            </button>
          )}

          {/* 3. Communities (Groups) */}
          {canAccessAppPage(user, 'communities') && (
            <button
              type="button"
              onClick={() => setMainTab('communities')}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer relative ${mainTab === 'communities'
                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <Users className={`w-5 h-5 stroke-[2] ${mainTab === 'communities' ? 'stroke-[2.5]' : ''}`} />
              <span className="text-[10px] mt-0.5 tracking-tight font-medium">Communities</span>
            </button>
          )}

          {/* 4. Chats (Main) */}
          {canAccessAppPage(user, 'chats') && (
            <button
              type="button"
              onClick={() => setMainTab('chats')}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer relative ${mainTab === 'chats'
                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <div className="relative">
                <MessageSquare className={`w-5 h-5 stroke-[2] ${mainTab === 'chats' ? 'fill-emerald-600/10 stroke-[2.5]' : ''}`} />
                {totalUnreadChats > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-white font-bold text-[9px] leading-none flex items-center justify-center shadow-xs">
                    {totalUnreadChats}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight font-medium">Chats</span>
            </button>
          )}

          {/* 5. Settings */}
          {canAccessAppPage(user, 'settings') && (
            <button
              type="button"
              onClick={() => {
                setMainTab('settings');
                setMobileSettingsOpen(false);
              }}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-all cursor-pointer relative ${mainTab === 'settings'
                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <Settings className={`w-5 h-5 stroke-[2] ${mainTab === 'settings' ? 'stroke-[2.5]' : ''}`} />
              <span className="text-[10px] mt-0.5 tracking-tight font-medium">Settings</span>
            </button>
          )}
        </div>

        {/* Desktop Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize sidebar (double-click to reset)"
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizingSidebar(true);
          }}
          onDoubleClick={() => setSidebarWidth(360)}
          className={`hidden md:block absolute top-0 right-0 w-1.5 h-full z-40 cursor-col-resize transition-colors ${
            isResizingSidebar
              ? 'bg-violet-500/70'
              : 'hover:bg-violet-500/40 bg-transparent'
          }`}
        />
      </aside>

      {/* Modals */}
      <NewChatModal isOpen={isNewChatOpen} onClose={() => setIsNewChatOpen(false)} />
      <CreateGroupModal isOpen={isCreateGroupOpen} onClose={() => setIsCreateGroupOpen(false)} />
      <JoinGroupModal isOpen={isJoinGroupOpen} onClose={() => setIsJoinGroupOpen(false)} />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={settingsInitialTab}
      />

      <StatusViewerModal
        isOpen={Boolean(activeBizStoryGroup)}
        onClose={() => setActiveBizStoryGroup(null)}
        statusGroup={activeBizStoryGroup}
      />

      <CreateStatusModal
        isOpen={reuseStoryOpen}
        onClose={() => {
          setReuseStoryOpen(false);
          setReuseStoryData(null);
        }}
        initialData={reuseStoryData}
      />
    </>
  );
};
