import React, { useEffect, useRef, useState } from 'react';
import { useChat } from '../context/ChatContext';
import { useAuth } from '../context/AuthContext';
import { useStatus } from '../context/StatusContext';
import { canAccessAppPage, getRestrictedPageMessage } from '../utils/permissions';
import { PageAccessDenied } from '../components/common/PageAccessDenied';
import { Sidebar } from '../components/chat/Sidebar';
import { ChatArea } from '../components/chat/ChatArea';
import { AnnouncementBanner } from '../components/chat/AnnouncementBanner';
import { FriendMatchTab } from '../components/chat/FriendMatchTab';
import { ExploreAppsTab } from '../components/chat/ExploreAppsTab';
import { BusinessWorkspace } from '../components/business/BusinessWorkspace';
import { BusinessInvoicePreviewModal } from '../components/business/BusinessInvoicePreviewModal';
import { OnboardingGateModal } from '../components/onboarding/OnboardingGateModal';

import { SettingsPanel } from '../components/settings/SettingsPanel';

export const ChatDashboard = () => {
  const { user, token } = useAuth();
  const [sharedInvoiceData, setSharedInvoiceData] = useState(null);
  const {
    activeConversation,
    selectConversation,
    mainTab,
    setMainTab,
    settingsSubTab,
    setSettingsSubTab,
    selectedExploreApp,
    setSelectedExploreApp,
    isLiveAppOpen
  } = useChat();
  const { activeUserId, createModalOpen } = useStatus();
  const convHistoryPushedRef = useRef(false);
  const tabHistoryPushedRef = useRef(false);

  // Push a history entry when opening a conversation or switching away from Chats tab
  // so mobile hardware Back button navigates back inside the app instead of closing it.
  useEffect(() => {
    if (activeConversation && !convHistoryPushedRef.current) {
      convHistoryPushedRef.current = true;
      window.history.pushState({ pulseGuard: 'conversation' }, '');
    } else if (!activeConversation) {
      convHistoryPushedRef.current = false;
    }
  }, [activeConversation]);

  useEffect(() => {
    if (mainTab !== 'chats' && !tabHistoryPushedRef.current) {
      tabHistoryPushedRef.current = true;
      window.history.pushState({ pulseGuard: 'tab' }, '');
    } else if (mainTab === 'chats') {
      tabHistoryPushedRef.current = false;
    }
  }, [mainTab]);

  useEffect(() => {
    const handlePopState = () => {
      // Let status modals close first if open
      if (activeUserId || createModalOpen) return;

      if (activeConversation) {
        convHistoryPushedRef.current = false;
        selectConversation(null);
        return;
      }

      if (mainTab !== 'chats') {
        tabHistoryPushedRef.current = false;
        setMainTab('chats');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeConversation, mainTab, activeUserId, createModalOpen, selectConversation, setMainTab]);

  // Open shared invoice preview right inside the current tab without reload
  useEffect(() => {
    const handleOpenInvoice = async (e) => {
      const invoiceId = e?.detail?.invoiceId;
      if (!invoiceId || !token) return;
      try {
        const res = await fetch(`/api/business/invoices/${encodeURIComponent(invoiceId)}/view`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const d = await res.json();
        if (d.success && d.invoice) {
          setSharedInvoiceData({ invoice: d.invoice, business: d.business });
        } else {
          alert(d.message || 'Unable to open invoice.');
        }
      } catch {
        alert('Network error loading invoice.');
      }
    };
    window.addEventListener('pulse:open-invoice', handleOpenInvoice);
    return () => window.removeEventListener('pulse:open-invoice', handleOpenInvoice);
  }, [token]);

  return (
    <div className="h-screen h-[100dvh] w-full flex flex-col overflow-hidden bg-white dark:bg-slate-950 font-sans">
      {/* Announcement Banner */}
      <AnnouncementBanner />

      <div className="flex-1 w-full flex overflow-hidden min-h-0">
        {/* Sidebar: Visible on desktop (animates closed when Live App is open) or when no chat / discover view is active on mobile */}
        <div
          className={`h-full transition-all duration-300 ease-in-out overflow-hidden shrink-0 ${
            mainTab === 'settings'
              ? 'flex w-full md:w-auto md:opacity-100'
              : mainTab === 'friend-match' || mainTab === 'explore-apps' || mainTab === 'business' || activeConversation
              ? `hidden md:flex ${
                  mainTab === 'explore-apps' && selectedExploreApp && isLiveAppOpen
                    ? 'md:w-0 md:opacity-0 md:pointer-events-none'
                    : 'md:w-auto md:opacity-100'
                }`
              : 'flex w-full md:w-auto md:opacity-100'
          }`}
        >
          <Sidebar />
        </div>

        {/* Main Area: Chat Area, Explore Apps, Friend Match, or Desktop Settings Detail */}
        <div
          className={`h-full flex-1 min-w-0 ${
            mainTab === 'settings'
              ? 'hidden md:flex'
              : mainTab === 'friend-match' || mainTab === 'explore-apps' || mainTab === 'business' || activeConversation
              ? 'flex'
              : 'hidden md:flex'
          }`}
        >
          {mainTab === 'settings' ? (
            !canAccessAppPage(user, 'settings') ? (
              <PageAccessDenied
                pageName="Settings"
                message={getRestrictedPageMessage(user, 'settings')}
                user={user}
                onGoBack={canAccessAppPage(user, 'chats') ? () => setMainTab('chats') : undefined}
              />
            ) : (
            <div className="pulse-adaptive-surface w-full h-full bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col min-w-0 overflow-hidden">
              <SettingsPanel
                isModal={false}
                showNavigation={false}
                activeTab={settingsSubTab}
                setActiveTab={setSettingsSubTab}
              />
            </div>
            )
          ) : mainTab === 'friend-match' ? (
            <div className="w-full h-full bg-[#0B0F19] text-slate-100 flex flex-col min-w-0 overflow-hidden">
              <FriendMatchTab
                onBack={() => setMainTab('chats')}
                onNavigateSettings={(tab) => {
                  setSettingsSubTab(tab);
                  setMainTab('settings');
                }}
              />
            </div>
          ) : mainTab === 'explore-apps' ? (
            <div className="w-full h-full bg-[#0B0F19] text-slate-100 flex flex-col min-w-0 overflow-hidden">
              <ExploreAppsTab
                onBack={() => {
                  if (selectedExploreApp) setSelectedExploreApp(null);
                  else setMainTab('chats');
                }}
              />
            </div>
          ) : mainTab === 'business' ? (
            <div className="w-full h-full bg-[#0B0F19] text-slate-100 flex flex-col min-w-0 overflow-hidden">
              <BusinessWorkspace onBack={() => setMainTab('chats')} />
            </div>
          ) : !canAccessAppPage(user, 'chats') ? (
            <PageAccessDenied
              pageName="Chats"
              message={getRestrictedPageMessage(user, 'chats')}
              user={user}
            />
          ) : (
            <ChatArea onBackToSidebar={() => selectConversation(null)} />
          )}
        </div>
      </div>

      {sharedInvoiceData && (
        <BusinessInvoicePreviewModal
          invoice={sharedInvoiceData.invoice}
          business={sharedInvoiceData.business}
          onClose={() => setSharedInvoiceData(null)}
        />
      )}

      <OnboardingGateModal />
    </div>
  );
};
