import React, { useEffect, useState, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams, useNavigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { FeatureFlagsProvider } from './context/FeatureFlagsContext';
import { MaintenanceProvider, useMaintenance } from './context/MaintenanceContext';
import { ChatProvider, useChat } from './context/ChatContext';
import { CallProvider } from './context/CallContext';
import { StatusProvider } from './context/StatusContext';
import { StoryRingProvider } from './context/StoryRingContext';

const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const ChatDashboard = lazy(() => import('./pages/ChatDashboard').then((m) => ({ default: m.ChatDashboard })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const MyMediaPage = lazy(() => import('./pages/MyMediaPage').then((m) => ({ default: m.MyMediaPage })));
const AccountRecoveryPage = lazy(() => import('./pages/AccountRecoveryPage').then((m) => ({ default: m.AccountRecoveryPage })));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })));
const ConfirmDeletionPage = lazy(() => import('./pages/ConfirmDeletionPage').then((m) => ({ default: m.ConfirmDeletionPage })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const DeletionAppealPage = lazy(() => import('./pages/DeletionAppealPage').then((m) => ({ default: m.DeletionAppealPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
import { hasAdminAccess } from './utils/permissions';
import { DashboardSkeleton, AuthCardSkeleton, AdminDashboardSkeleton } from './components/common/Skeleton';
import { PulseLogo } from './components/common/PulseLogo';
import { IncomingCallModal } from './components/call/IncomingCallModal';
import { ActiveCallModal } from './components/call/ActiveCallModal';
import { IncomingCodeModal } from './components/common/IncomingCodeModal';
import { MaintenanceBanner } from './components/common/MaintenanceBanner';
import { MaintenanceScreen } from './components/common/MaintenanceScreen';
import { CyberSplitscreenLoader } from './components/common/CyberSplitscreenLoader';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Loader2 } from 'lucide-react';

// Protected Route wrapper — unauthenticated users go to landing (replace so /chat never sits in history for guests)
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!isAuthenticated) {
    // replace: true so back-button never loops back through protected routes
    return <Navigate to="/login" replace />;
  }

  return children;
};

// Admin Route wrapper — non-admin users receive 404 so admin routes remain hidden
const AdminRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) {
    return <AdminDashboardSkeleton />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!hasAdminAccess(user)) {
    return <NotFoundPage />;
  }

  return children;
};

// Smart Home Route — authenticated users are forwarded to /chat so "/" never sits
// in their browser history as a "back" destination while they're logged in.
const HomeRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <AuthCardSkeleton />;
  }

  // replace: true means /chat replaces / in history → back from chat exits the app,
  // not loops back to landing while still logged in.
  if (isAuthenticated) {
    return <Navigate to="/chat" replace />;
  }

  return children;
};

// Public Route (redirects authenticated users to /chat — covers /login & /register)
const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <AuthCardSkeleton />;
  }

  if (isAuthenticated) {
    return <Navigate to="/chat" replace />;
  }

  return children;
};

// Handle joining group invite link with smooth status feedback
const JoinGroupHandler = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const { authHeaders, fetchConversations } = useChat();
  const [statusText, setStatusText] = useState('Verifying invitation link...');

  useEffect(() => {
    let active = true;
    const join = async () => {
      try {
        setStatusText('Joining encrypted group...');
        const res = await fetch(`/api/groups/join/${encodeURIComponent(code)}`, {
          method: 'POST',
          headers: authHeaders(),
          credentials: 'include'
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data.success && active) {
            await fetchConversations();
          }
        }
      } catch (err) {
        console.error('Failed to join via invite link', err);
      } finally {
        if (active) {
          navigate('/chat', { replace: true });
        }
      }
    };

    join();
    return () => {
      active = false;
    };
  }, [code, authHeaders, fetchConversations, navigate]);

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center space-y-4 px-4 text-center">
      <PulseLogo size="md" animated={true} />
      <div className="flex items-center space-x-2 text-slate-300 text-xs font-mono">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
        <span>{statusText}</span>
      </div>
    </div>
  );
};

const MaintenanceGate = ({ children }) => {
  const { activeMaintenance, maintenanceLoading } = useMaintenance();
  const { user, loading: authLoading } = useAuth();

  if (maintenanceLoading || authLoading) {
    return (
      <div className="min-h-screen bg-[#090D16] flex flex-col items-center justify-center space-y-3">
        <PulseLogo size="md" animated={true} />
        <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
      </div>
    );
  }

  // During full-system maintenance, non-admins see ONLY the MaintenanceScreen;
  // ChatProvider, CallProvider, StatusProvider, and Routes are NOT mounted at all.
  if (activeMaintenance?.scope === 'full_system' && user?.role !== 'admin') {
    return <MaintenanceScreen />;
  }

  return children;
};

export default function App() {
  useEffect(() => {
    const isEditableOrSelectable = (target) => {
      if (!target || typeof target.closest !== 'function') return false;
      return Boolean(
        target.closest('input, textarea, select, [data-allow-context="true"], code, pre')
      );
    };

    const handleContextMenu = (e) => {
      if (isEditableOrSelectable(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e) => {
      const target = e.target;
      if (target && target.getAttribute && target.getAttribute('draggable') === 'true') return;
      if (target && typeof target.closest === 'function' && target.closest('[draggable="true"]')) return;
      e.preventDefault();
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
    };
  }, []);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <StoryRingProvider>
            <ThemeProvider>
              <FeatureFlagsProvider>
                <MaintenanceProvider>
                  <MaintenanceGate>
                  <ChatProvider>
                    <CallProvider>
                      <BrowserRouter>
                        <StatusProvider>
                        <MaintenanceBanner />
                        <Suspense fallback={<DashboardSkeleton />}>
                        <Routes>
                          {/* Landing — smart home: logged-in users go straight to /chat (replace keeps history clean) */}
                          <Route path="/" element={<HomeRoute><LandingPage /></HomeRoute>} />
                          <Route path="/landing" element={<HomeRoute><LandingPage /></HomeRoute>} />
                          <Route
                            path="/login"
                            element={
                              <PublicRoute>
                                <LoginPage />
                              </PublicRoute>
                            }
                          />
                          <Route
                            path="/register"
                            element={
                              <PublicRoute>
                                <RegisterPage />
                              </PublicRoute>
                            }
                          />
                          <Route
                            path="/chat"
                            element={
                              <ProtectedRoute>
                                <ChatDashboard />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/admin"
                            element={
                              <AdminRoute>
                                <AdminDashboard />
                              </AdminRoute>
                            }
                          />
                          <Route
                            path="/media"
                            element={
                              <ProtectedRoute>
                                <MyMediaPage />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/join/:code"
                            element={
                              <ProtectedRoute>
                                <JoinGroupHandler />
                              </ProtectedRoute>
                            }
                          />
                          <Route
                            path="/account-recovery"
                            element={<AccountRecoveryPage />}
                          />
                          <Route
                            path="/verify-email"
                            element={<VerifyEmailPage />}
                          />
                          <Route
                            path="/confirm-deletion"
                            element={<ConfirmDeletionPage />}
                          />
                          <Route
                            path="/reset-password"
                            element={<ResetPasswordPage />}
                          />
                          <Route
                            path="/deletion-appeal"
                            element={<DeletionAppealPage />}
                          />
                          <Route path="/404" element={<NotFoundPage />} />
                          <Route path="*" element={<NotFoundPage />} />
                        </Routes>
                        </Suspense>

                        {/* WebRTC Audio/Video Call Modals */}
                        <IncomingCallModal />
                        <ActiveCallModal />

                        {/* Manual Admin Verification Code Delivery Modal */}
                        <IncomingCodeModal />

                        {/* Sci-Fi 01 Green Data Cloud Split-Screen Intro Animation */}
                        <CyberSplitscreenLoader />
                      </StatusProvider>
                    </BrowserRouter>
                  </CallProvider>
                </ChatProvider>
                </MaintenanceGate>
              </MaintenanceProvider>
            </FeatureFlagsProvider>
          </ThemeProvider>
        </StoryRingProvider>
      </SocketProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
