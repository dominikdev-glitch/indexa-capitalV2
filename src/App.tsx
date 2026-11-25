import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert, LogOut } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { TranslationProvider } from './context/TranslationContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { InvestmentPlansView } from './components/InvestmentPlansView.tsx';
import { InvestmentsView } from './components/InvestmentsView.tsx';
import { TransactionsView } from './components/TransactionsView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SupportView } from './components/SupportView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { MoreView } from './components/MoreView.tsx';
import { DepositView } from './components/DepositView.tsx';
import { WithdrawView } from './components/WithdrawView.tsx';
import { ReferralView } from './components/ReferralView.tsx';
import { AvatarSelectView } from './components/AvatarSelectView.tsx';
import { LandingView } from './components/LandingView.tsx';
import { PublicPagesView, PublicPageId, PublicDirectoryPanel } from './components/PublicPagesView.tsx';
import { AuthPage, AuthMode } from './components/AuthPage.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { CelebrationToast } from './components/CelebrationToast.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { PinLockOverlay } from './components/PinLockOverlay.tsx';
import { DeviceVerificationOverlay } from './components/DeviceVerificationOverlay.tsx';
import { Investment } from './types/index.ts';
import {
  extractReferralCodeFromUrl,
  resolveActiveReferralCode,
  savePendingReferralCode,
} from './utils/referral.ts';
import {
  resolveEffectivePinConfig,
  shouldLockForInactivity,
  recordUserActivity,
  setDeviceLockFlag,
} from './utils/pinLock.ts';

declare global {
  interface Window {
    Tawk_API?: {
      customStyle?: Record<string, unknown>;
      onLoad?: () => void;
      onChatMaximized?: () => void;
      onChatMinimized?: () => void;
      onChatHidden?: () => void;
      hideWidget?: () => void;
      showWidget?: () => void;
      maximize?: () => void;
      minimize?: () => void;
      toggle?: () => void;
    };
    Tawk_LoadStart?: Date;
  }
}

function FloatingOnlineSupport({
  hasBottomNav = false,
  isChatOpen = false,
  onOpenChat,
}: {
  hasBottomNav?: boolean;
  isChatOpen?: boolean;
  onOpenChat: () => void;
}) {
  if (isChatOpen) return null;

  return (
    <button
      type="button"
      onClick={onOpenChat}
      aria-label="Online Live Support"
      title="24/7 Online Live Support"
      className={`fixed left-4 sm:left-6 z-40 inline-flex items-center gap-2 px-3 py-2.5 sm:px-3.5 sm:py-2.5 rounded-full bg-[#121418]/95 hover:bg-[#17231E] text-white border border-emerald-400/35 hover:border-emerald-400/70 shadow-xl shadow-black/60 backdrop-blur-md transition active:scale-95 group cursor-pointer ${
        hasBottomNav
          ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:bottom-6'
      }`}
    >
      <span className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 text-[#4ADE80] group-hover:scale-105 transition-transform"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#121418] animate-pulse" />
      </span>
      <span className="hidden sm:inline text-xs font-semibold tracking-tight text-white">
        Online Support
      </span>
    </button>
  );
}

function FloatingTelegramSupport({ hasBottomNav = false }: { hasBottomNav?: boolean }) {
  return (
    <a
      href="https://t.me/indexacapitaltradessupport"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Telegram Live Support"
      title="24/7 Telegram Support"
      className={`fixed right-4 sm:right-6 z-40 inline-flex items-center gap-2 px-3 py-2.5 sm:px-3.5 sm:py-2.5 rounded-full bg-[#121418]/95 hover:bg-[#19202B] text-white border border-sky-400/35 hover:border-sky-400/70 shadow-xl shadow-black/60 backdrop-blur-md transition active:scale-95 group ${
        hasBottomNav
          ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:bottom-6'
      }`}
    >
      <span className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="w-4 h-4 text-[#38BDF8] group-hover:scale-105 transition-transform"
          aria-hidden="true"
        >
          <path d="M21.944 4.186a1.12 1.12 0 0 0-1.158-.19L2.79 11.127a1.12 1.12 0 0 0 .062 2.1l4.46 1.464 1.72 5.424a.9.9 0 0 0 1.49.383l2.467-2.382 4.598 3.384a1.12 1.12 0 0 0 1.76-.662l2.89-15.42a1.12 1.12 0 0 0-.293-1.232Zm-4.29 3.63-7.614 6.86a.75.75 0 0 0-.224.374l-.562 2.41-.99-3.122 9.39-6.522Z" />
        </svg>
        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#121418]" />
      </span>
      <span className="hidden sm:inline text-xs font-semibold tracking-tight text-white">
        Support
      </span>
    </a>
  );
}

function AppContent() {
  const {
    loading,
    firebaseUser,
    userProfile,
    hasDirectoryScope,
    isAccountDeleted,
    deviceVerification,
    verifyDeviceOtp,
    resendDeviceOtp,
    logout,
  } = useAuth();
  const [initialUrlRef, setInitialUrlRef] = useState<string>(() => {
    const urlCode = extractReferralCodeFromUrl();
    if (urlCode) {
      savePendingReferralCode(urlCode);
    }
    return urlCode;
  });

  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/auth') {
      return 'auth';
    }
    if (typeof window !== 'undefined' && (window.location.pathname === '/xyz' || window.location.pathname.startsWith('/xyz/'))) {
      return 'xyz';
    }
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      return 'admin';
    }
    if (initialUrlRef) {
      return 'auth';
    }
    try {
      if (typeof window !== 'undefined' && localStorage.getItem('indexa_persistent_uid')) {
        return 'dashboard';
      }
    } catch {
      // Ignore storage access errors
    }
    return 'landing';
  });
  const [authMode, setAuthMode] = useState<AuthMode>(() => (initialUrlRef ? 'register' : 'login'));
  const [postAuthTab, setPostAuthTab] = useState<string>('dashboard');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [selectedPlanIdToOpen, setSelectedPlanIdToOpen] = useState<string | null>(null);
  const [selectedInvestmentForContract, setSelectedInvestmentForContract] = useState<Investment | null>(null);
  const [isPinLocked, setIsPinLocked] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tawkOpen, setTawkOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const wasSignedInRef = useRef(false);
  const lastActivityWriteRef = useRef(0);
  const pendingTawkOpenRef = useRef(false);
  const tawkLoadedRef = useRef(false);

  // Initialize Tawk.to Live Support Widget on bottom-left
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const api = (window.Tawk_API = window.Tawk_API || {});
    window.Tawk_LoadStart = window.Tawk_LoadStart || new Date();
    api.customStyle = {
      visibility: {
        desktop: { position: 'bl', xOffset: 16, yOffset: 20 },
        mobile: { position: 'bl', xOffset: 16, yOffset: 76 },
      },
    };

    api.onLoad = () => {
      tawkLoadedRef.current = true;
      if (pendingTawkOpenRef.current) {
        pendingTawkOpenRef.current = false;
        api.showWidget?.();
        api.maximize?.();
        setTawkOpen(true);
      } else {
        api.hideWidget?.();
        setTawkOpen(false);
      }
    };

    api.onChatMaximized = () => {
      api.showWidget?.();
      setTawkOpen(true);
    };

    api.onChatMinimized = () => {
      setTawkOpen(false);
      api.hideWidget?.();
    };

    api.onChatHidden = () => {
      setTawkOpen(false);
      api.hideWidget?.();
    };

    const existingScript = document.querySelector(
      'script[src*="embed.tawk.to/6b00a8416955b13cbd23fea0/1k7t92gn1"]'
    );
    if (!existingScript) {
      const s1 = document.createElement('script');
      s1.async = true;
      s1.src = 'https://embed.tawk.to/6b00a8416955b13cbd23fea0/1k7t92gn1';
      s1.charset = 'UTF-8';
      s1.setAttribute('crossorigin', '*');
      const s0 = document.getElementsByTagName('script')[0];
      if (s0 && s0.parentNode) {
        s0.parentNode.insertBefore(s1, s0);
      } else {
        document.head.appendChild(s1);
      }
    }
  }, []);

  const isAccountBlocked = Boolean(
    firebaseUser && !hasDirectoryScope && (isAccountDeleted || userProfile?.accountStatus === 'suspended')
  );

  useEffect(() => {
    if (
      activeTab === 'xyz' ||
      activeTab === 'admin' ||
      isAccountBlocked ||
      deviceVerification.required
    ) {
      window.Tawk_API?.hideWidget?.();
      setTawkOpen(false);
    }
  }, [activeTab, isAccountBlocked, deviceVerification.required]);

  const handleOpenOnlineSupport = () => {
    const api = window.Tawk_API;
    if (api && tawkLoadedRef.current && typeof api.maximize === 'function') {
      api.showWidget?.();
      api.maximize();
      setTawkOpen(true);
    } else {
      pendingTawkOpenRef.current = true;
      api?.showWidget?.();
      api?.maximize?.();
    }
  };

  const effectivePinConfig = firebaseUser
    ? resolveEffectivePinConfig(firebaseUser.uid, userProfile?.pinConfig)
    : null;

  // Never show Landing Page or Auth screen once signed in; only return to Landing on explicit logout
  useEffect(() => {
    if (loading) return;

    if (firebaseUser) {
      wasSignedInRef.current = true;
      if (activeTab === 'xyz' && !hasDirectoryScope) {
        if (typeof window !== 'undefined' && window.location.pathname.startsWith('/xyz')) {
          window.history.replaceState({}, '', '/');
        }
        setActiveTab('dashboard');
        return;
      }
      if (activeTab === 'landing' || activeTab === 'auth') {
        setActiveTab(postAuthTab && postAuthTab !== 'landing' && postAuthTab !== 'auth' ? postAuthTab : 'dashboard');
      }
    } else {
      setIsPinLocked(false);
      if (typeof window !== 'undefined' && (window.location.pathname.startsWith('/admin') || window.location.pathname.startsWith('/xyz'))) {
        window.history.replaceState({}, '', '/');
      }
      if (wasSignedInRef.current) {
        wasSignedInRef.current = false;
        setActiveTab('landing');
      } else if (
        activeTab !== 'landing' &&
        activeTab !== 'auth' &&
        !['about', 'roadmap', 'referral-partner', 'privacy', 'terms'].includes(activeTab)
      ) {
        setActiveTab('landing');
      }
    }
  }, [loading, firebaseUser, hasDirectoryScope, activeTab, postAuthTab]);

  // 15-Minute Inactivity PIN Guard & Activity Tracker
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !effectivePinConfig?.enabled) {
      setIsPinLocked(false);
      return;
    }

    const evaluateLock = () => {
      if (shouldLockForInactivity(uid, effectivePinConfig)) {
        setDeviceLockFlag(uid, true);
        setIsPinLocked(true);
      }
    };

    evaluateLock();

    const handleLockNow = () => {
      setDeviceLockFlag(uid, true);
      setIsPinLocked(true);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        evaluateLock();
      }
    };

    const handleActivity = () => {
      if (isPinLocked) return;
      const now = Date.now();
      if (now - lastActivityWriteRef.current >= 15_000) {
        lastActivityWriteRef.current = now;
        recordUserActivity(uid, now);
      }
    };

    const interval = setInterval(evaluateLock, 10_000);
    window.addEventListener('indexa:lock-now', handleLockNow);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('scroll', handleActivity, { passive: true });

    return () => {
      clearInterval(interval);
      window.removeEventListener('indexa:lock-now', handleLockNow);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('scroll', handleActivity);
    };
  }, [firebaseUser?.uid, effectivePinConfig, isPinLocked]);

  useEffect(() => {
    const handleUrlSync = () => {
      if (typeof window !== 'undefined' && (window.location.pathname === '/xyz' || window.location.pathname.startsWith('/xyz/'))) {
        if (firebaseUser && hasDirectoryScope) {
          setActiveTab('xyz');
        } else {
          window.history.replaceState({}, '', '/');
        }
      }
      const urlCode = extractReferralCodeFromUrl();
      if (urlCode) {
        savePendingReferralCode(urlCode);
        setInitialUrlRef(urlCode);
        if (!firebaseUser) {
          setAuthMode('register');
          setActiveTab('auth');
        }
      }
    };

    window.addEventListener('popstate', handleUrlSync);
    window.addEventListener('hashchange', handleUrlSync);
    return () => {
      window.removeEventListener('popstate', handleUrlSync);
      window.removeEventListener('hashchange', handleUrlSync);
    };
  }, [firebaseUser, hasDirectoryScope]);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [activeTab]);

  const handleOpenAuth = (mode: AuthMode = 'login', redirectTab = 'dashboard') => {
    setPostAuthTab(redirectTab);
    if (firebaseUser) {
      setActiveTab(redirectTab);
      return;
    }
    const effectiveMode =
      mode === 'login' && extractReferralCodeFromUrl() ? 'register' : mode;
    setAuthMode(effectiveMode);
    setActiveTab('auth');
  };

  const handleEnterApp = () => {
    const hasInvite = Boolean(resolveActiveReferralCode());
    handleOpenAuth(hasInvite ? 'register' : 'login', 'dashboard');
  };

  const handleOpenInvest = (planId?: string) => {
    if (planId) setSelectedPlanIdToOpen(planId);
    if (!firebaseUser) {
      handleOpenAuth('login', 'plans');
      return;
    }
    setActiveTab('plans');
  };

  const handleOpenDeposit = () => {
    setActiveTab('deposit');
  };

  const handleOpenWithdraw = () => {
    setActiveTab('withdraw');
  };

  const handleSelectInvestment = (inv: Investment) => {
    setSelectedInvestmentForContract(inv);
    setActiveTab('investments');
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0B] flex items-center justify-center font-sans text-xs text-[#8E8E93] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-2 border-[#2E2E34] border-t-white rounded-full animate-spin mx-auto" />
          <p className="text-white text-base font-bold tracking-tight">Indexa Capital</p>
          <p className="text-[#8E8E93] text-[10px]">Multi-Chain Wealth &amp; Term Yield</p>
        </div>
      </div>
    );
  }

  const publicPages: PublicPageId[] = [
    'about',
    'roadmap',
    'referral-partner',
    'privacy',
    'terms',
  ];

  // Landing Page is shown strictly to logged-out visitors
  if (!firebaseUser && activeTab === 'landing') {
    return (
      <div className="min-h-screen w-full bg-[#000000] text-[#F4F4F5] selection:bg-white/20 selection:text-white">
        <LandingView
          onEnterApp={handleEnterApp}
          onOpenPlans={(planId) => handleOpenInvest(planId)}
          onNavigatePage={(tab) => {
            if (tab === 'auth') {
              handleOpenAuth('login', 'dashboard');
            } else {
              setActiveTab(tab);
            }
          }}
          onOpenAuth={(mode = 'login') => handleOpenAuth(mode, 'dashboard')}
        />
        <OfflineIndicator />
        <FloatingOnlineSupport isChatOpen={tawkOpen} onOpenChat={handleOpenOnlineSupport} />
        <FloatingTelegramSupport />
      </div>
    );
  }

  if (!firebaseUser && publicPages.includes(activeTab as PublicPageId)) {
    return (
      <>
        <PublicPagesView
          page={activeTab as PublicPageId}
          onNavigatePage={(tab) => {
            if (tab === 'auth') {
              handleOpenAuth('login', 'dashboard');
            } else {
              setActiveTab(tab);
            }
          }}
          onEnterApp={handleEnterApp}
          onOpenPlans={(planId) => handleOpenInvest(planId)}
          onOpenAuth={(mode = 'login') => handleOpenAuth(mode, 'dashboard')}
        />
        <OfflineIndicator />
        <FloatingOnlineSupport isChatOpen={tawkOpen} onOpenChat={handleOpenOnlineSupport} />
        <FloatingTelegramSupport />
      </>
    );
  }

  if (!firebaseUser || activeTab === 'auth') {
    return (
      <>
        <AuthPage
          initialMode={authMode}
          initialReferralCode={initialUrlRef || resolveActiveReferralCode()}
          onSuccess={() => setActiveTab(postAuthTab || 'dashboard')}
          onNavigatePage={(tab) => {
            if (tab === 'auth') {
              setActiveTab('auth');
            } else {
              setActiveTab(tab);
            }
          }}
        />
        <OfflineIndicator />
        <FloatingOnlineSupport isChatOpen={tawkOpen} onOpenChat={handleOpenOnlineSupport} />
        <FloatingTelegramSupport />
      </>
    );
  }

  if (!hasDirectoryScope && (isAccountDeleted || userProfile?.accountStatus === 'suspended')) {
    const accountRemoved = isAccountDeleted;
    return (
      <div className="min-h-[100dvh] w-full bg-[#0A0A0B] text-[#F4F4F5] flex items-center justify-center p-4 font-sans pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="max-w-md w-full bg-[#141416] border border-[#242428] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold text-white tracking-tight">
              {accountRemoved ? 'Account Removed' : 'Account Suspended'}
            </h1>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              {accountRemoved
                ? 'This account has been deleted by an administrator and can no longer access the platform.'
                : 'Your account has been suspended by an administrator. Access to your dashboard, plans, deposits, and withdrawals is restricted.'}
            </p>
            <p className="text-xs text-[#A1A1AA]">
              Contact{' '}
              <a
                href="mailto:support@indexacapitaltrades.com"
                className="text-white underline hover:text-[#4ADE80] transition"
              >
                support@indexacapitaltrades.com
              </a>{' '}
              if you need assistance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full py-2.5 px-4 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  if (deviceVerification.required) {
    return (
      <>
        <DeviceVerificationOverlay
          maskedEmail={deviceVerification.maskedEmail}
          userEmail={userProfile?.email || firebaseUser.email || undefined}
          detectedIp={deviceVerification.detectedIp}
          initialCooldownSeconds={deviceVerification.cooldownSeconds ?? 45}
          onVerify={verifyDeviceOtp}
          onResend={resendDeviceOtp}
          onSignOut={logout}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (deviceVerification.checking) {
    return (
      <div className="h-[100dvh] w-full bg-[#0A0A0B] flex items-center justify-center font-sans text-xs text-[#8E8E93] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-2 border-[#2E2E34] border-t-[#4ADE80] rounded-full animate-spin mx-auto" />
          <p className="text-white text-base font-bold tracking-tight">Indexa Capital</p>
          <p className="text-[#8E8E93] text-[10px]">Verifying trusted device &amp; network...</p>
        </div>
      </div>
    );
  }

  if (activeTab === 'xyz' && firebaseUser && hasDirectoryScope) {
    return (
      <>
        <PublicDirectoryPanel onNavigate={setActiveTab} />
        <OfflineIndicator />
        {isPinLocked && effectivePinConfig?.enabled && (
          <PinLockOverlay
            userEmail={userProfile?.email || firebaseUser.email || undefined}
            userName={userProfile?.fullName}
            pinConfig={effectivePinConfig}
            onUnlock={() => {
              if (firebaseUser?.uid) {
                setDeviceLockFlag(firebaseUser.uid, false);
                recordUserActivity(firebaseUser.uid);
              }
              setIsPinLocked(false);
            }}
            onSignOut={async () => {
              setIsPinLocked(false);
              await logout();
            }}
          />
        )}
      </>
    );
  }

  if (activeTab === 'admin') {
    return (
      <>
        <AdminView onNavigate={setActiveTab} />
        <OfflineIndicator />
        {isPinLocked && effectivePinConfig?.enabled && (
          <PinLockOverlay
            userEmail={userProfile?.email || firebaseUser.email || undefined}
            userName={userProfile?.fullName}
            pinConfig={effectivePinConfig}
            onUnlock={() => {
              if (firebaseUser?.uid) {
                setDeviceLockFlag(firebaseUser.uid, false);
                recordUserActivity(firebaseUser.uid);
              }
              setIsPinLocked(false);
            }}
            onSignOut={async () => {
              setIsPinLocked(false);
              await logout();
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full bg-[#0A0A0B] text-[#F4F4F5] flex flex-col font-sans selection:bg-white/20 selection:text-white overflow-hidden select-none">
      {/* Top Header */}
      <Navbar
        onOpenDeposit={handleOpenDeposit}
        onOpenWithdraw={handleOpenWithdraw}
        onToggleNotifications={() => setNotificationsOpen(!notificationsOpen)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onToggleSidebar={() => setSidebarOpen(true)}
      />

      {/* Main Body */}
      <div className="flex-1 min-h-0 flex max-w-7xl w-full mx-auto overflow-hidden relative">
        <main ref={mainRef} className="flex-1 min-h-0 min-w-0 overflow-y-auto flex flex-col px-3 sm:px-6 pt-2 sm:pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(5rem+env(safe-area-inset-bottom,0px))] w-full">
          {activeTab === 'dashboard' && (
            <DashboardView
              onOpenDeposit={handleOpenDeposit}
              onOpenWithdraw={handleOpenWithdraw}
              onOpenInvest={handleOpenInvest}
              setActiveTab={setActiveTab}
              onSelectInvestment={handleSelectInvestment}
            />
          )}

          {activeTab === 'plans' && (
            <InvestmentPlansView
              onSuccess={() => setActiveTab('investments')}
              selectedPlanIdToOpen={selectedPlanIdToOpen}
            />
          )}

          {activeTab === 'investments' && (
            <InvestmentsView
              onOpenInvest={() => setActiveTab('plans')}
              selectedInvestmentProp={selectedInvestmentForContract}
            />
          )}

          {activeTab === 'deposit' && (
            <DepositView
              onSuccess={() => setActiveTab('investments')}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'withdraw' && (
            <WithdrawView
              onSuccess={() => setActiveTab('transactions')}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'wallet' && <TransactionsView />}

          {activeTab === 'transactions' && <TransactionsView />}

          {activeTab === 'notifications' && <NotificationsView />}

          {activeTab === 'profile' && (
            <ProfileView
              onOpenSecurity={() => setActiveTab('settings')}
              setActiveTab={setActiveTab}
            />
          )}

          {(activeTab === 'avatars' || activeTab === 'avatar-select') && (
            <AvatarSelectView setActiveTab={setActiveTab} />
          )}

          {activeTab === 'referral' && (
            <ReferralView setActiveTab={setActiveTab} />
          )}

          {activeTab === 'settings' && <SettingsView />}

          {activeTab === 'support' && <SupportView />}

          {activeTab === 'more' && (
            <MoreView
              setActiveTab={setActiveTab}
              onOpenDeposit={handleOpenDeposit}
              onOpenWithdraw={handleOpenWithdraw}
            />
          )}
        </main>
      </div>

      {/* Slideout Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex animate-in fade-in duration-200">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full bg-[#0A0A0B] shadow-2xl flex flex-col">
            <Sidebar
              activeTab={activeTab}
              setActiveTab={(tab) => {
                setActiveTab(tab);
                setSidebarOpen(false);
              }}
              onClose={() => setSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenDeposit={handleOpenDeposit}
      />

      {/* Floating 24/7 Online Support (Tawk.to - Left) & Telegram Support (Right) */}
      <FloatingOnlineSupport
        hasBottomNav
        isChatOpen={tawkOpen}
        onOpenChat={handleOpenOnlineSupport}
      />
      <FloatingTelegramSupport hasBottomNav />

      {/* Floating Notifications Drawer */}
      <NotificationsDrawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />

      {/* Offline Status Pill */}
      <OfflineIndicator />

      {/* 15-Minute Inactivity PIN Lock Screen */}
      {isPinLocked && effectivePinConfig?.enabled && (
        <PinLockOverlay
          userEmail={userProfile?.email || firebaseUser.email || undefined}
          userName={userProfile?.fullName}
          pinConfig={effectivePinConfig}
          onUnlock={() => {
            if (firebaseUser?.uid) {
              setDeviceLockFlag(firebaseUser.uid, false);
              recordUserActivity(firebaseUser.uid);
            }
            setIsPinLocked(false);
          }}
          onSignOut={async () => {
            setIsPinLocked(false);
            await logout();
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <TranslationProvider>
      <AuthProvider>
        <AppContent />
        <CelebrationToast />
      </AuthProvider>
    </TranslationProvider>
  );
}
