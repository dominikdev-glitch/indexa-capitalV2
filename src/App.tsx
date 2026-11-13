import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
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
import { PublicPagesView, PublicPageId } from './components/PublicPagesView.tsx';
import { AuthPage, AuthMode } from './components/AuthPage.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { Investment } from './types/index.ts';
import { extractReferralCodeFromUrl, savePendingReferralCode } from './utils/referral.ts';

function AppContent() {
  const { loading, firebaseUser } = useAuth();
  const [initialUrlRef] = useState<string>(() => {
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
    if (initialUrlRef) {
      return 'auth';
    }
    return 'landing';
  });
  const [authMode, setAuthMode] = useState<AuthMode>(() => (initialUrlRef ? 'register' : 'login'));
  const [postAuthTab, setPostAuthTab] = useState<string>('dashboard');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [selectedPlanIdToOpen, setSelectedPlanIdToOpen] = useState<string | null>(null);
  const [selectedInvestmentForContract, setSelectedInvestmentForContract] = useState<Investment | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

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
    setAuthMode(mode);
    setActiveTab('auth');
  };

  const handleEnterApp = () => {
    handleOpenAuth('login', 'dashboard');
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
      <div className="h-[100dvh] w-full bg-[#0A0A0B] flex items-center justify-center font-sans text-xs text-[#8E8E93]">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-2 border-[#2E2E34] border-t-white rounded-full animate-spin mx-auto" />
          <p className="text-white text-base font-bold tracking-tight">Indexa Capital</p>
          <p className="text-[#8E8E93] text-[10px]">Multi-Chain Wealth & Term Yield</p>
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

  if (activeTab === 'landing') {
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
      </div>
    );
  }

  if (publicPages.includes(activeTab as PublicPageId)) {
    return (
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
    );
  }

  if (activeTab === 'auth' || !firebaseUser) {
    return (
      <AuthPage
        initialMode={authMode}
        onSuccess={() => setActiveTab(postAuthTab || 'dashboard')}
        onNavigatePage={(tab) => {
          if (tab === 'auth') {
            setActiveTab('auth');
          } else {
            setActiveTab(tab);
          }
        }}
      />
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

      {/* Main Body with Clean Centered Layout (Matching Reference Screenshot) */}
      <div className="flex-1 min-h-0 flex max-w-7xl w-full mx-auto overflow-hidden relative">
        <main ref={mainRef} className="flex-1 min-h-0 min-w-0 overflow-y-auto flex flex-col px-3 sm:px-6 pt-2 sm:pt-4 pb-16 sm:pb-18 w-full">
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

          {activeTab === 'admin' && <AdminView onNavigate={setActiveTab} />}
        </main>
      </div>

      {/* Slideout Sidebar Drawer for Full Operations */}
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

      {/* Below Navigation (Visible on all screens matching Halden reference) */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenDeposit={handleOpenDeposit}
      />

      {/* Floating Notifications Drawer */}
      <NotificationsDrawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
