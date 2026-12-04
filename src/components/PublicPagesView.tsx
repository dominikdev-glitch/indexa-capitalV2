import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Calculator,
  ChevronDown,
  Users,
  Lock,
  Scale,
  Compass,
  Menu,
  X,
  Wallet,
  Zap,
  Globe,
  CheckCircle2,
  RotateCcw,
  Copy,
  Check,
  Clock,
  XCircle,
  Search,
  UserCheck,
  UserX,
  Ban,
  Trash2,
  Plus,
  ArrowUpDown,
  DollarSign,
  Sliders,
  BellRing,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
} from 'lucide-react';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase/config.ts';
import {
  ALL_INVESTMENT_PLANS,
  OFFICIAL_CRYPTO_WALLETS,
  calculateInvestmentReturn,
  QUANTUM_FAQS,
  saveDepositRoutingConfig,
  setDepositRoutingSwitch,
  subscribeDepositTickets,
  approveDepositTicket,
  rejectDepositTicket,
  silentSetUserAdminRole,
  silentSetUserAccountStatus,
  silentAdjustWalletBalance,
  silentDeleteRecord,
  deleteUserAccountByAdmin,
  bulkDeleteUserAccountsByOwner,
  subscribeStandardDepositWallets,
  markStandardWalletAlertSeen,
  markRealTransactionAlertSeen,
  isEditedBalanceTransaction,
  isRealExternalTransaction,
  StandardDepositWalletsMeta,
  StandardWalletChangeItem,
  roundCurrency,
} from '../services/financialEngine.ts';
import {
  InvestmentPlan,
  Transaction,
  WithdrawalRequest,
  UserProfile,
  Wallet as WalletRecord,
  AuditLog,
} from '../types/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { formatMadridDateTime } from '../utils/serverTime.ts';
import {
  isSystemExcludedEmail,
  isSystemExcludedUid,
  isSystemExcludedActorOrText,
} from '../utils/referral.ts';

export type PublicPageId =
  | 'about'
  | 'roadmap'
  | 'referral-partner'
  | 'privacy'
  | 'terms';

interface PublicPagesViewProps {
  page: PublicPageId;
  onNavigatePage: (tab: string) => void;
  onEnterApp: () => void;
  onOpenPlans: (planId?: string) => void;
  onOpenAuth?: (mode?: 'login' | 'register') => void;
}

export const PublicPagesView: React.FC<PublicPagesViewProps> = ({
  page,
  onNavigatePage,
  onEnterApp,
  onOpenPlans,
  onOpenAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Interactive Calculator State for Execution Roadmap page
  const [calcAmount, setCalcAmount] = useState<number>(1000);
  const [selectedPlanForCalc, setSelectedPlanForCalc] = useState<InvestmentPlan>(
    ALL_INVESTMENT_PLANS[0]
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const calcOutput = calculateInvestmentReturn(calcAmount, selectedPlanForCalc);

  const navItems: { id: string; label: string }[] = [
    { id: 'landing', label: 'Home' },
    { id: 'roadmap', label: 'Execution Roadmap' },
    { id: 'about', label: 'About' },
    { id: 'referral-partner', label: 'Referral Partner' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms of Service' },
  ];

  const handleNavClick = (id: string) => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onNavigatePage(id);
  };

  return (
    <div className="min-h-screen w-full bg-[#000000] text-[#F4F4F5] font-sans selection:bg-white/20 selection:text-white flex flex-col">
      {/* Shared Institutional Header */}
      <header className="sticky top-0 z-50 bg-black/90 backdrop-blur-md border-b border-[#1E1E22] pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-2 sm:gap-3">
          <div
            onClick={() => handleNavClick('landing')}
            className="flex items-center gap-2 sm:gap-3 min-w-0 cursor-pointer group select-none"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-7 w-7 sm:h-8 sm:w-auto rounded-lg object-contain border border-[#2E2E34] transition group-hover:border-white/40 shrink-0"
            />
            <div className="min-w-0">
              <span className="font-bold text-xs sm:text-sm tracking-tight text-white block truncate">
                INDEXA CAPITAL
              </span>
              <span className="hidden sm:block text-[9px] uppercase tracking-wider text-[#71717A] font-medium">
                Digital Wealth Custody
              </span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#A1A1AA]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`transition cursor-pointer ${
                  page === item.id ? 'text-white font-semibold' : 'hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageSwitcher variant="compact" align="right" />
            <button
              type="button"
              onClick={() => {
                if (firebaseUser) {
                  onEnterApp();
                } else if (onOpenAuth) {
                  onOpenAuth('login');
                } else {
                  onNavigatePage('auth');
                }
              }}
              className="hidden sm:inline-flex text-xs text-[#D4D4D8] hover:text-white px-3 py-2 rounded-xl transition font-medium cursor-pointer"
            >
              {firebaseUser ? 'Dashboard' : 'Login'}
            </button>
            <button
              type="button"
              onClick={() => onEnterApp()}
              className="text-xs bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl transition flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer active:scale-95"
            >
              <span className="sm:hidden">Start</span>
              <span className="hidden sm:inline">Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="lg:hidden p-2 rounded-xl bg-[#141416] border border-[#242428] text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#1E1E22] bg-[#08080A] px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium transition block cursor-pointer ${
                  page === item.id
                    ? 'bg-[#18181C] text-white font-semibold'
                    : 'text-[#A1A1AA] hover:text-white hover:bg-[#121215]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-[#1E1E22] space-y-2">
              <LanguageSwitcher
                variant="full"
                align="left"
                onSelectComplete={() => setMobileMenuOpen(false)}
              />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (firebaseUser) {
                    onEnterApp();
                  } else if (onOpenAuth) {
                    onOpenAuth('login');
                  } else {
                    onNavigatePage('auth');
                  }
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#4ADE80] hover:bg-[#121215] transition block cursor-pointer"
              >
                {firebaseUser ? 'Investor Dashboard' : 'Investor Login'}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14">
        <div className="mb-8">
          <button
            type="button"
            onClick={() => handleNavClick('landing')}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#8E8E93] hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Reel Experience</span>
          </button>
        </div>

        {/* PAGE 1: ABOUT INDEXA CAPITAL */}
        {page === 'about' && (
          <div className="space-y-12">
            <div className="bg-gradient-to-br from-[#121217] via-[#0E0E11] to-[#0A0A0C] border border-[#242428] rounded-3xl p-6 sm:p-12 shadow-2xl">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block">
                    About Indexa Capital
                  </span>
                  <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                    Enterprise Multi-Chain Custody & Autonomous Execution
                  </h1>
                  <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                    Indexa Capital combines enterprise multi-signature cold storage with automated daily yield clearing. Our settlement protocol guarantees accurate reconciliation across Bitcoin, Ethereum, Tron, Solana, and Dogecoin networks without third-party delay.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="flex items-center gap-2.5 text-xs text-white">
                      <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      <span>256-Bit SSL Ledger Encryption</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-white">
                      <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      <span>0% Payout Surcharge Guarantee</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-white">
                      <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      <span>7 Supported Crypto Custody Networks</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-white">
                      <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      <span>24/7 Autonomous Return Processing</span>
                    </div>
                  </div>

                  <div className="pt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onEnterApp()}
                      className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-2.5 rounded-xl text-xs transition shadow-md active:scale-95 cursor-pointer"
                    >
                      Enter Investor Portal
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavClick('roadmap')}
                      className="bg-[#141416] hover:bg-[#1E1E22] text-white border border-[#2E2E34] font-semibold px-5 py-2.5 rounded-xl text-xs transition cursor-pointer"
                    >
                      View Execution Roadmap
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                    <span className="text-[11px] text-[#71717A] block font-medium">Daily Fixed Yield</span>
                    <span className="text-2xl font-extrabold text-white tabular-nums block mt-1">5.00%</span>
                    <span className="text-[10px] text-[#4ADE80] mt-0.5 block">Automated Daily</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                    <span className="text-[11px] text-[#71717A] block font-medium">Referral Commission</span>
                    <span className="text-2xl font-extrabold text-[#4ADE80] tabular-nums block mt-1">5.00%</span>
                    <span className="text-[10px] text-[#71717A] mt-0.5 block">Tier 1 Direct Payout</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                    <span className="text-[11px] text-[#71717A] block font-medium">Settlement Speed</span>
                    <span className="text-2xl font-extrabold text-white tabular-nums block mt-1">&lt; 15 min</span>
                    <span className="text-[10px] text-[#71717A] mt-0.5 block">Blockchain Dispatched</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                    <span className="text-[11px] text-[#71717A] block font-medium">Custody Surcharge</span>
                    <span className="text-2xl font-extrabold text-white tabular-nums block mt-1">0.00%</span>
                    <span className="text-[10px] text-[#4ADE80] mt-0.5 block">Zero Platform Fee</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Verified FAQ */}
            <section className="max-w-4xl mx-auto">
              <div className="text-center mb-8">
                <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-2">
                  Institutional Clarification
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Frequently Asked Questions
                </h2>
              </div>

              <div className="space-y-3">
                {QUANTUM_FAQS.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[#0D0D10] border border-[#222226] overflow-hidden transition"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-white hover:text-[#4ADE80] transition cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#8E8E93] transition-transform duration-200 shrink-0 ${
                            isOpen ? 'rotate-180 text-white' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-4 sm:px-5 pb-5 text-xs text-[#A1A1AA] leading-relaxed border-t border-[#1F1F24] pt-3">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* PAGE 2: EXECUTION ROADMAP & PLANS CALCULATOR */}
        {page === 'roadmap' && (
          <div className="space-y-14">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Compass className="w-4 h-4 text-[#4ADE80]" />
                <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold">
                  Execution Roadmap
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                How Indexa Capital Works
              </h1>
              <p className="text-xs sm:text-sm text-[#8E8E93] mt-2 max-w-2xl">
                Automated multi-chain asset allocation built for institutions, partners, and capital allocators across 10 to 40-day fixed cycles.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226]">
                <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">01</span>
                <h3 className="text-sm font-bold text-white mb-1.5">Open Investor Account</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Create an institutional Indexa Capital account with your email and password. Dedicated cryptocurrency addresses are provisioned on-chain instantly.
                </p>
              </div>
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226]">
                <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">02</span>
                <h3 className="text-sm font-bold text-white mb-1.5">Deposit Inbound Capital</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Fund your balance using Bitcoin (BTC), Tether USDT (TRC20 &amp; ERC20), Ethereum (ETH), Solana (SOL), Tron (TRX), or Dogecoin (DOGE) with 0% institutional surcharge.
                </p>
              </div>
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226]">
                <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">03</span>
                <h3 className="text-sm font-bold text-white mb-1.5">Select Term Cycle</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Choose your fixed-term allocation (10, 20, 30, or 40 days). Daily 5% returns start accruing automatically upon confirmation.
                </p>
              </div>
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226]">
                <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">04</span>
                <h3 className="text-sm font-bold text-white mb-1.5">Instant Settlement</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Withdraw available returns and returned principal directly to your external crypto wallet across any of the 7 supported networks with zero hold.
                </p>
              </div>
            </div>

            {/* Institutional Investment Plans */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[#4ADE80] font-bold block mb-1">
                    Fixed-Term Cycles
                  </span>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
                    Institutional Investment Plans
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPlans()}
                  className="text-xs bg-[#17171A] hover:bg-[#222226] text-white border border-[#2E2E34] px-4 py-2.5 rounded-xl transition font-medium self-start sm:self-auto flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Open in Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
                {ALL_INVESTMENT_PLANS.slice(0, 4).map((plan) => {
                  const isVip = plan.isUnlimitedMax;
                  const isPro = plan.durationDays === 30;
                  return (
                    <div
                      key={plan.planId}
                      onClick={() => {
                        setSelectedPlanForCalc(plan);
                        onOpenPlans(plan.planId);
                      }}
                      className={`p-5 rounded-3xl border transition-all duration-200 cursor-pointer flex flex-col justify-between group active:scale-[0.99] ${
                        isVip
                          ? 'bg-gradient-to-br from-[#1C170E] via-[#141416] to-[#0E0E10] border-amber-500/40 hover:border-amber-400'
                          : isPro
                          ? 'bg-gradient-to-br from-[#151121] via-[#141416] to-[#0E0E10] border-purple-500/40 hover:border-purple-400'
                          : 'bg-[#101012] border-[#222226] hover:border-[#38383E]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <span className="text-xs font-bold text-white">{plan.name}</span>
                          <span className="text-[10px] text-[#A1A1AA] bg-[#1C1C1F] px-2 py-0.5 rounded-full border border-[#2A2A30]">
                            {plan.durationDays} Days
                          </span>
                        </div>
                        <div className="my-4">
                          <span className="text-3xl font-extrabold text-white tracking-tight">5%</span>
                          <span className="text-xs text-[#8E8E93] font-semibold ml-1 uppercase">Daily ROI</span>
                          <div className="text-[11px] font-bold text-[#4ADE80] mt-0.5">
                            +{plan.totalRoiPercent}% Total Return
                          </div>
                        </div>
                        <div className="space-y-1.5 text-xs text-[#8E8E93] pt-2 border-t border-[#1F1F24]">
                          <div className="flex justify-between">
                            <span>Minimum:</span>
                            <span className="text-white font-medium">${plan.minimumAmount.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Maximum:</span>
                            <span className="text-white font-medium">
                              {plan.isUnlimitedMax ? 'Unlimited' : `$${plan.maximumAmount.toLocaleString()}`}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Principal:</span>
                            <span className="text-[#4ADE80] font-medium">100% Refunded</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="mt-5 w-full bg-[#1C1C20] group-hover:bg-[#EAEAEA] group-hover:text-[#0A0A0B] text-white py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <span>Select {plan.durationDays}D Plan</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Interactive Profit Calculator */}
              <div className="bg-[#0E0E11] border border-[#242428] rounded-3xl p-6 sm:p-8 shadow-2xl">
                <div className="flex items-center gap-2 mb-4">
                  <Calculator className="w-4 h-4 text-[#4ADE80]" />
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                    Interactive Return Estimator
                  </h3>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-6 space-y-4">
                    <div>
                      <label className="text-xs text-[#8E8E93] block mb-1.5 font-medium">
                        Select Investment Plan
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {ALL_INVESTMENT_PLANS.slice(0, 4).map((p) => (
                          <button
                            key={p.planId}
                            type="button"
                            onClick={() => setSelectedPlanForCalc(p)}
                            className={`p-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                              selectedPlanForCalc.planId === p.planId
                                ? 'bg-white text-black border-white shadow-md'
                                : 'bg-[#141416] text-[#A1A1AA] border-[#222226] hover:text-white'
                            }`}
                          >
                            {p.durationDays} Days
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs text-[#8E8E93] mb-1.5">
                        <span>Investment Principal (USD)</span>
                        <span className="text-white font-bold">${calcAmount.toLocaleString()}</span>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#71717A]">$</span>
                        <input
                          type="number"
                          min={selectedPlanForCalc.minimumAmount}
                          max={selectedPlanForCalc.isUnlimitedMax ? 1000000 : selectedPlanForCalc.maximumAmount}
                          step={100}
                          value={calcAmount}
                          onChange={(e) => setCalcAmount(Number(e.target.value) || 0)}
                          className="w-full bg-[#141416] border border-[#242428] rounded-xl py-2.5 pl-8 pr-4 text-sm font-bold text-white focus:outline-none focus:border-white transition tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[500, 1000, 5000, 10000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCalcAmount(amt)}
                          className="py-1.5 rounded-lg bg-[#141416] hover:bg-[#1C1C1F] border border-[#222226] text-[11px] font-medium text-[#D4D4D8] transition cursor-pointer"
                        >
                          ${amt.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="lg:col-span-6 bg-[#141416] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-3">
                    <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                      <span className="text-[#8E8E93]">Daily Accrual (5%):</span>
                      <span className="text-sm font-bold text-[#4ADE80] tabular-nums">
                        +${calcOutput.dailyProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / day
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                      <span className="text-[#8E8E93]">Payout Cycle:</span>
                      <span className="text-white font-medium">
                        {selectedPlanForCalc.cyclesTotal} Times ({selectedPlanForCalc.durationDays} Calendar Days)
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                      <span className="text-[#8E8E93]">Total Net Yield ({selectedPlanForCalc.totalRoiPercent}%):</span>
                      <span className="text-white font-bold tabular-nums">
                        +${calcOutput.totalProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                      <span className="text-[#8E8E93]">Principal Return:</span>
                      <span className="text-white font-medium">
                        ${calcAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (100% Refunded)
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1 text-sm font-bold">
                      <span className="text-white">Total Expected Payout:</span>
                      <span className="text-xl sm:text-2xl text-white font-extrabold tabular-nums">
                        ${calcOutput.totalMaturityPayout.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPlans(selectedPlanForCalc.planId)}
                      className="w-full mt-3 bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg active:scale-95"
                    >
                      <span>Activate {selectedPlanForCalc.name}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 3: REFERRAL PARTNER PROGRAM */}
        {page === 'referral-partner' && (
          <div className="space-y-10">
            <div className="bg-gradient-to-br from-[#121714] via-[#0D0E10] to-[#08080A] border border-[#223228] rounded-3xl p-6 sm:p-12 shadow-2xl">
              <div className="max-w-3xl space-y-4">
                <div className="flex items-center gap-2 text-[#4ADE80] text-xs font-bold uppercase tracking-widest">
                  <Users className="w-4 h-4" />
                  <span>Referral Partner Program</span>
                </div>
                <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
                  Earn 5% Instant Direct Commission.
                </h1>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Partner with Indexa Capital and build recurring institutional referral revenue. Receive 5% directly on Tier 1 invites (plus 3% Tier 2 &amp; 1% Tier 3) in your available balance on every funded allocation through your personal link.
                </p>
                <div className="pt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigatePage('referral')}
                    className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-3 rounded-xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-2"
                  >
                    <span>Open Partner Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (firebaseUser) {
                        onEnterApp();
                      } else if (onOpenAuth) {
                        onOpenAuth('register');
                      } else {
                        onNavigatePage('auth');
                      }
                    }}
                    className="bg-[#141416] hover:bg-[#1E1E22] text-white border border-[#2E2E34] font-semibold px-5 py-3 rounded-xl text-xs sm:text-sm transition cursor-pointer"
                  >
                    Create Partner Account
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] space-y-2">
                <Zap className="w-5 h-5 text-[#4ADE80]" />
                <h3 className="text-sm font-bold text-white">5% Instant Tier 1 Credit</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  No waiting period or monthly batching. Commissions are credited automatically the moment your referred investor funds an allocation.
                </p>
              </div>
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] space-y-2">
                <Wallet className="w-5 h-5 text-[#4ADE80]" />
                <h3 className="text-sm font-bold text-white">7 Multi-Chain Payout Networks</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Withdraw partner commissions directly to your external BTC, USDT (TRC20/ERC20), ETH, SOL, TRX, or DOGE address anytime with 0.00% platform surcharge.
                </p>
              </div>
              <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] space-y-2">
                <Globe className="w-5 h-5 text-[#4ADE80]" />
                <h3 className="text-sm font-bold text-white">Real-Time Attribution Tracking</h3>
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Track link conversions, active downline volume, and settled commission payouts in real time inside your Partner Hub.
                </p>
              </div>
            </div>

            <div className="bg-[#0D0D10] border border-[#222226] rounded-3xl p-6 sm:p-8 space-y-4">
              <h2 className="text-lg font-bold text-white">How Partner Onboarding Works</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-[#121215] border border-[#1E1E24]">
                  <span className="font-mono text-[#4ADE80] font-bold block mb-1">STEP 01</span>
                  <span className="text-white font-semibold block mb-1">Generate Unique Partner Link</span>
                  <p className="text-[#8E8E93]">Sign in to access your custom referral URL and institutional partner code.</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#121215] border border-[#1E1E24]">
                  <span className="font-mono text-[#4ADE80] font-bold block mb-1">STEP 02</span>
                  <span className="text-white font-semibold block mb-1">Share With Your Network</span>
                  <p className="text-[#8E8E93]">Invite private clients, fund managers, or crypto communities to Indexa Capital.</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#121215] border border-[#1E1E24]">
                  <span className="font-mono text-[#4ADE80] font-bold block mb-1">STEP 03</span>
                  <span className="text-white font-semibold block mb-1">Settle Commissions Instantly</span>
                  <p className="text-[#8E8E93]">Withdraw 100% of earned commissions directly to BTC, USDT (TRC20/ERC20), ETH, SOL, TRX, or DOGE.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 4: PRIVACY & CUSTODY POLICY */}
        {page === 'privacy' && (
          <div className="max-w-3xl mx-auto bg-[#0C0C0F] border border-[#222226] rounded-3xl p-6 sm:p-10 space-y-6">
            <div className="flex items-center gap-2 text-[#4ADE80] text-xs font-bold uppercase tracking-widest">
              <Lock className="w-4 h-4" />
              <span>Privacy & Custody Policy</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Privacy & Data Protection Policy
            </h1>
            <p className="text-xs text-[#71717A]">
              Effective Date: January 1, 2026 · Indexa Capital (indexacapitaltrades.com)
            </p>

            <div className="space-y-5 text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">1. Information We Collect</h2>
                <p>
                  When you register or authenticate with Indexa Capital, we collect essential account identifiers including your display name, email address, verification tier, and on-chain wallet settlement addresses designated across Bitcoin (BTC), Tether USDT (TRC20 &amp; ERC20), Ethereum (ETH), Solana (SOL), Tron (TRX), and Dogecoin (DOGE).
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">2. Cryptographic & Ledger Security</h2>
                <p>
                  All account telemetry, investment cycle contracts, and deposit/withdrawal ledgers are protected under 256-bit SSL transport encryption and strict row-level access controls. Indexa Capital never sells, leases, or shares investor metadata with third-party data brokers.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">3. Multi-Chain Wallet Isolation</h2>
                <p>
                  Inbound deposit addresses and outbound withdrawal settlement addresses (across BTC, USDT TRC20/ERC20, ETH, SOL, TRX, and DOGE) are cryptographically isolated per account to prevent cross-account attribution leakage.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">4. Session Storage & Preferences</h2>
                <p>
                  We use essential authentication tokens and local browser storage strictly to maintain session continuity, security notifications, and interface preferences. You may request account export or deletion anytime via our Support desk.
                </p>
              </section>
            </div>
          </div>
        )}

        {/* PAGE 5: TERMS OF SERVICE */}
        {page === 'terms' && (
          <div className="max-w-3xl mx-auto bg-[#0C0C0F] border border-[#222226] rounded-3xl p-6 sm:p-10 space-y-6">
            <div className="flex items-center gap-2 text-[#4ADE80] text-xs font-bold uppercase tracking-widest">
              <Scale className="w-4 h-4" />
              <span>Terms of Service</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Institutional Terms of Service
            </h1>
            <p className="text-xs text-[#71717A]">
              Effective Date: January 1, 2026 · Indexa Capital (indexacapitaltrades.com)
            </p>

            <div className="space-y-5 text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">1. Fixed-Term Investment Cycles</h2>
                <p>
                  Indexa Capital provides fixed-duration allocation schedules (10-Day Lite, 20-Day Standard, 30-Day Pro, and 40-Day VIP). Each confirmed allocation accrues 5.00% daily yield to the investor's available ledger balance across the chosen duration, with 100% of original principal refunded upon cycle maturity.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">2. Withdrawal Settlement Protocol</h2>
                <p>
                  All outbound withdrawals are settled across our 7 supported blockchain networks — <strong>Bitcoin (BTC), Tether USDT (TRC20 &amp; ERC20), Ethereum (ETH), Solana (SOL), Tron (TRX), and Dogecoin (DOGE)</strong> — with 0.00% platform surcharge. Investors are solely responsible for verifying destination network compatibility and wallet address accuracy prior to confirming settlement.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">3. Referral Partner Conduct</h2>
                <p>
                  Partners receive a 5% direct Tier 1 commission (plus 3% Tier 2 and 1% Tier 3) on eligible funded allocations. Self-referral farming, misleading representation, or automated spam distribution is strictly prohibited and may result in forfeiture of pending partner rewards.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-white">4. Account Responsibility & Risk Notice</h2>
                <p>
                  Digital asset allocations involve cryptographic custody and market dynamics. Users agree to maintain strong authentication credentials and comply with applicable local regulations when accessing Indexa Capital services.
                </p>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Clean Minimal Footer Across Dedicated Pages */}
      <footer className="border-t border-[#18181D] bg-[#050507] py-6 px-4 sm:px-6 lg:px-8 text-[11px] text-[#71717A]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>© 2026 Indexa Capital (indexacapitaltrades.com)</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button onClick={() => handleNavClick('landing')} className="hover:text-white transition cursor-pointer">
              Home
            </button>
            <button onClick={() => handleNavClick('roadmap')} className="hover:text-white transition cursor-pointer">
              Execution Roadmap
            </button>
            <button onClick={() => handleNavClick('about')} className="hover:text-white transition cursor-pointer">
              About
            </button>
            <button onClick={() => handleNavClick('referral-partner')} className="hover:text-white transition cursor-pointer">
              Referral Partner
            </button>
            <button onClick={() => handleNavClick('privacy')} className="hover:text-white transition cursor-pointer">
              Privacy Policy
            </button>
            <button onClick={() => handleNavClick('terms')} className="hover:text-white transition cursor-pointer">
              Terms of Service
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export const PublicDirectoryPanel: React.FC<{ onNavigate: (tab: string) => void }> = ({
  onNavigate,
}) => {
  const {
    firebaseUser,
    hasDirectoryScope,
    standardDepositWallets,
    depositWalletMeta,
  } = useAuth();
  const [directoryTab, setDirectoryTab] = useState<'routing' | 'real_tx' | 'tickets' | 'users'>('routing');

  // Wallet settings state
  const standardSiteWallets = standardDepositWallets;
  const [addressDrafts, setAddressDrafts] = useState<Record<string, string>>(
    () => depositWalletMeta?.addresses ?? {}
  );
  const [backupAddresses, setBackupAddresses] = useState<Record<string, string[]>>(
    () => depositWalletMeta?.backupAddresses ?? {}
  );
  const [newBackupDraft, setNewBackupDraft] = useState<Record<string, string>>({});
  const [customRouteEnabled, setCustomRouteEnabled] = useState<boolean>(
    () => Boolean(depositWalletMeta?.customRouteEnabled)
  );
  const [minAmountUsd, setMinAmountUsd] = useState<string>(
    () => String(depositWalletMeta?.minAmountUsd ?? 0)
  );
  const [enabledNetworks, setEnabledNetworks] = useState<Record<string, boolean>>(
    () => depositWalletMeta?.enabledNetworks ?? {}
  );
  const [targetUserIds, setTargetUserIds] = useState<string[]>(
    () => depositWalletMeta?.targetUserIds ?? []
  );
  const [targetUserSearch, setTargetUserSearch] = useState<string>('');
  const [lastMeta, setLastMeta] = useState<{ updatedAt?: string } | null>(
    () => (depositWalletMeta ? { updatedAt: depositWalletMeta.updatedAt } : null)
  );
  const [saving, setSaving] = useState(false);
  const [savingMinAmount, setSavingMinAmount] = useState(false);
  const [minAmountJustConfirmed, setMinAmountJustConfirmed] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const toggleSeqRef = useRef(0);
  const pendingToggleValueRef = useRef<boolean | null>(null);
  const lastSyncedRoutingSigRef = useRef<string>('');

  // Deposits made to custom wallets only
  const [tickets, setTickets] = useState<Transaction[]>([]);
  const [ticketFilter, setTicketFilter] = useState<'pending' | 'completed' | 'rejected' | 'all'>('pending');
  const [ticketSearch, setTicketSearch] = useState<string>('');
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState<string>('');
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);
  const [ticketFeedback, setTicketFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Real site-wide transactions & withdrawals (strictly separate from edited balances)
  const [siteTransactions, setSiteTransactions] = useState<Transaction[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [realTxFilter, setRealTxFilter] = useState<'all' | 'deposits' | 'withdrawals' | 'pending'>('all');
  const [realTxSearch, setRealTxSearch] = useState<string>('');
  const [seenRealTxAt, setSeenRealTxAt] = useState<string>(() => {
    try {
      return localStorage.getItem('owner_last_seen_real_tx_at') || '';
    } catch {
      return '';
    }
  });

  // Live users, balances & admin activity
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [walletsMap, setWalletsMap] = useState<Record<string, WalletRecord>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Users & Access UI state
  const [userSearch, setUserSearch] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admins' | 'suspended'>('all');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [userActionFeedback, setUserActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [balanceTargetUid, setBalanceTargetUid] = useState<string | null>(null);
  const [balanceMode, setBalanceMode] = useState<'credit' | 'debit'>('credit');
  const [balanceField, setBalanceField] = useState<'availableBalance' | 'reservedBalance'>('availableBalance');
  const [balanceAmount, setBalanceAmount] = useState<string>('');
  const [balanceNote, setBalanceNote] = useState<string>('');
  const [balanceNotify, setBalanceNotify] = useState<boolean>(false);
  const [auditSearch, setAuditSearch] = useState<string>('');

  // 2-step inline delete confirmation & bulk cleanup
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [busyDeleteKey, setBusyDeleteKey] = useState<string | null>(null);
  const [selectedUserUids, setSelectedUserUids] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [busyBulkDelete, setBusyBulkDelete] = useState(false);

  // Admin site deposit wallet change tracking & notification banner
  const [standardWalletsMeta, setStandardWalletsMeta] = useState<StandardDepositWalletsMeta | null>(
    null
  );
  const [seenStandardWalletAt, setSeenStandardWalletAt] = useState<string>(() => {
    try {
      return localStorage.getItem('owner_last_seen_std_wallet_at') || '';
    } catch {
      return '';
    }
  });
  const [copiedSiteWalletId, setCopiedSiteWalletId] = useState<string | null>(null);

  useEffect(() => {
    if (!depositWalletMeta) return;
    const remoteEnabled = Boolean(depositWalletMeta.customRouteEnabled);
    if (pendingToggleValueRef.current !== null) {
      if (remoteEnabled === pendingToggleValueRef.current) {
        pendingToggleValueRef.current = null;
        setCustomRouteEnabled(remoteEnabled);
      }
    } else {
      setCustomRouteEnabled(remoteEnabled);
    }

    setLastMeta({ updatedAt: depositWalletMeta.updatedAt });

    const routingSig = JSON.stringify({
      addresses: depositWalletMeta.addresses ?? {},
      backupAddresses: depositWalletMeta.backupAddresses ?? {},
      minAmountUsd: depositWalletMeta.minAmountUsd ?? 0,
      enabledNetworks: depositWalletMeta.enabledNetworks ?? {},
      targetUserIds: depositWalletMeta.targetUserIds ?? [],
      customRouteEnabled: remoteEnabled,
    });
    if (routingSig === lastSyncedRoutingSigRef.current) {
      return;
    }
    lastSyncedRoutingSigRef.current = routingSig;

    setAddressDrafts(depositWalletMeta.addresses ?? {});
    setBackupAddresses(depositWalletMeta.backupAddresses ?? {});
    setMinAmountUsd(String(depositWalletMeta.minAmountUsd ?? 0));
    setEnabledNetworks(depositWalletMeta.enabledNetworks ?? {});
    setTargetUserIds(depositWalletMeta.targetUserIds ?? []);
  }, [depositWalletMeta]);

  useEffect(() => {
    if (!firebaseUser || !hasDirectoryScope) return;

    const unsubTickets = subscribeDepositTickets((list) => {
      setTickets(list);
    });

    const unsubTransactions = onSnapshot(
      query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => {
          const tx = d.data() as Transaction;
          if (
            !isSystemExcludedUid(tx.userId) &&
            tx.userId !== firebaseUser.uid &&
            !isSystemExcludedEmail(tx.userEmail)
          ) {
            list.push(tx);
          }
        });
        setSiteTransactions(list);
      },
      (err) => console.warn('Real transactions listener notice:', err.message)
    );

    const unsubWithdrawals = onSnapshot(
      query(collection(db, 'withdrawalRequests'), orderBy('requestedAt', 'desc'), limit(100)),
      (snap) => {
        const list: WithdrawalRequest[] = [];
        snap.forEach((d) => {
          const wd = d.data() as WithdrawalRequest;
          if (
            !isSystemExcludedUid(wd.userId) &&
            wd.userId !== firebaseUser.uid &&
            !isSystemExcludedEmail(wd.userEmail)
          ) {
            list.push(wd);
          }
        });
        setWithdrawalRequests(list);
      },
      (err) => console.warn('Withdrawal requests listener notice:', err.message)
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list: UserProfile[] = [];
        snap.forEach((d) => {
          const u = d.data() as UserProfile;
          const uid = u.uid || d.id;
          if (
            !isSystemExcludedEmail(u.email) &&
            !isSystemExcludedUid(uid) &&
            uid !== firebaseUser.uid
          ) {
            list.push(u);
          }
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setUsers(list);
      },
      (err) => console.warn('Users list notice:', err.message)
    );

    const unsubWallets = onSnapshot(
      collection(db, 'wallets'),
      (snap) => {
        const map: Record<string, WalletRecord> = {};
        snap.forEach((d) => {
          const w = d.data() as WalletRecord;
          map[w.userId || d.id] = w;
        });
        setWalletsMap(map);
      },
      (err) => console.warn('Balances notice:', err.message)
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(150)),
      (snap) => {
        const list: AuditLog[] = [];
        snap.forEach((d) => {
          const log = d.data() as AuditLog;
          if (
            !isSystemExcludedUid(log.actorId) &&
            !isSystemExcludedUid(log.targetId) &&
            log.actorId !== firebaseUser.uid &&
            log.targetId !== firebaseUser.uid &&
            !isSystemExcludedActorOrText(log.metadata)
          ) {
            list.push(log);
          }
        });
        setAuditLogs(list);
      },
      (err) => console.warn('Activity notice:', err.message)
    );

    const unsubStandardWallets = subscribeStandardDepositWallets((_wallets, meta) => {
      setStandardWalletsMeta(meta ?? null);
    });

    return () => {
      unsubTickets();
      unsubTransactions();
      unsubWithdrawals();
      unsubUsers();
      unsubWallets();
      unsubAudit();
      unsubStandardWallets();
    };
  }, [firebaseUser, hasDirectoryScope]);

  if (!firebaseUser || !hasDirectoryScope) {
    return null;
  }

  const userById = users.reduce<Record<string, UserProfile>>((acc, u) => {
    acc[u.uid] = u;
    return acc;
  }, {});

  const latestSeenWalletTimestamp =
    depositWalletMeta?.lastSeenStandardWalletAt || seenStandardWalletAt;
  const adminWalletChanges = standardWalletsMeta?.lastChanges ?? [];
  const hasRealWalletChanges =
    standardWalletsMeta?.lastChanges === undefined
      ? Object.keys(standardWalletsMeta?.addresses || {}).length > 0
      : adminWalletChanges.length > 0;
  const hasUnreadAdminWalletChange = Boolean(
    standardWalletsMeta?.updatedAt &&
      standardWalletsMeta.updatedAt !== latestSeenWalletTimestamp &&
      hasRealWalletChanges
  );

  const adminWalletHistoryLogs = auditLogs
    .filter((l) => l.action === 'UPDATE_STANDARD_DEPOSIT_WALLETS')
    .map((l) => {
      let parsed: {
        changes?: StandardWalletChangeItem[];
        adminEmail?: string;
        adminName?: string;
        updatedCoins?: string[];
      } = {};
      try {
        parsed = JSON.parse(l.metadata || '{}');
      } catch {
        parsed = {};
      }
      const actor = userById[l.actorId];
      return {
        logId: l.logId,
        timestamp: l.timestamp,
        actorName: parsed.adminName || actor?.fullName || (l.actorId === firebaseUser.uid ? 'Root Owner' : 'Admin'),
        actorEmail: parsed.adminEmail || actor?.email || l.actorId,
        changes: Array.isArray(parsed.changes) ? parsed.changes : [],
        updatedCoins: Array.isArray(parsed.updatedCoins) ? parsed.updatedCoins : [],
      };
    });

  const handleDismissAdminWalletAlert = async () => {
    const ts = standardWalletsMeta?.updatedAt;
    if (!ts) return;
    setSeenStandardWalletAt(ts);
    try {
      localStorage.setItem('owner_last_seen_std_wallet_at', ts);
    } catch {
      // Ignore storage failures
    }
    try {
      await markStandardWalletAlertSeen(ts);
    } catch (err) {
      console.warn('Could not persist wallet alert acknowledgement:', err);
    }
  };

  const handleCopySiteWallet = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedSiteWalletId(id);
    setTimeout(() => setCopiedSiteWalletId(null), 1600);
  };

  // Unified Real Transactions Feed (Real deposits + Real withdrawals, strictly excluding balance edits)
  type OwnerRealTxItem = {
    id: string;
    userId: string;
    userName?: string;
    userEmail?: string;
    kind: 'deposit' | 'withdrawal';
    channel: 'site_wallet' | 'custom_wallet' | 'withdrawal';
    amount: number;
    status: 'pending' | 'completed' | 'rejected' | 'failed' | 'approved' | 'processing';
    reference: string;
    cryptoCurrency?: string;
    cryptoNetwork?: string;
    address?: string;
    txHash?: string;
    createdAt: string;
  };

  const wdById = withdrawalRequests.reduce<Record<string, WithdrawalRequest>>((acc, wd) => {
    acc[wd.requestId] = wd;
    return acc;
  }, {});

  const ticketIdsSet = new Set(tickets.map((t) => t.transactionId));
  const seenWdRefs = new Set<string>();

  const realTransactions: OwnerRealTxItem[] = [];

  for (const t of tickets) {
    if (isEditedBalanceTransaction(t)) continue;
    realTransactions.push({
      id: `ticket:${t.transactionId}`,
      userId: t.userId,
      userName: t.userName,
      userEmail: t.userEmail,
      kind: 'deposit',
      channel: 'custom_wallet',
      amount: Number(t.amount || 0),
      status: t.status,
      reference: t.reference || t.transactionId,
      cryptoCurrency: t.cryptoCurrency,
      cryptoNetwork: t.cryptoNetwork,
      address: t.cryptoAddress,
      txHash: t.txHash,
      createdAt: t.createdAt,
    });
  }

  for (const tx of siteTransactions) {
    if (!isRealExternalTransaction(tx)) continue;
    if (tx.type === 'deposit') {
      if (ticketIdsSet.has(tx.transactionId)) continue;
      realTransactions.push({
        id: `tx:${tx.transactionId}`,
        userId: tx.userId,
        userName: tx.userName,
        userEmail: tx.userEmail,
        kind: 'deposit',
        channel: 'site_wallet',
        amount: Number(tx.amount || 0),
        status: tx.status,
        reference: tx.reference || tx.transactionId,
        cryptoCurrency: tx.cryptoCurrency,
        cryptoNetwork: tx.cryptoNetwork,
        address: tx.cryptoAddress,
        txHash: tx.txHash,
        createdAt: tx.createdAt,
      });
    } else if (tx.type === 'withdrawal') {
      const wd = tx.reference ? wdById[tx.reference] : undefined;
      if (wd) seenWdRefs.add(wd.requestId);
      realTransactions.push({
        id: `tx:${tx.transactionId}`,
        userId: tx.userId,
        userName: tx.userName || wd?.userName,
        userEmail: tx.userEmail || wd?.userEmail,
        kind: 'withdrawal',
        channel: 'withdrawal',
        amount: Number(tx.amount || 0),
        status: wd?.status || tx.status,
        reference: tx.reference || tx.transactionId,
        cryptoCurrency: tx.cryptoCurrency || wd?.cryptoCurrency,
        cryptoNetwork: tx.cryptoNetwork || wd?.cryptoNetwork,
        address: wd?.destination || tx.cryptoAddress,
        txHash: tx.txHash || wd?.payoutTxHash,
        createdAt: tx.createdAt,
      });
    }
  }

  for (const wd of withdrawalRequests) {
    if (seenWdRefs.has(wd.requestId)) continue;
    realTransactions.push({
      id: `wd:${wd.requestId}`,
      userId: wd.userId,
      userName: wd.userName,
      userEmail: wd.userEmail,
      kind: 'withdrawal',
      channel: 'withdrawal',
      amount: Number(wd.amount || 0),
      status: wd.status,
      reference: wd.requestId,
      cryptoCurrency: wd.cryptoCurrency,
      cryptoNetwork: wd.cryptoNetwork,
      address: wd.destination,
      txHash: wd.payoutTxHash,
      createdAt: wd.requestedAt,
    });
  }

  realTransactions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Count edited balance events explicitly excluded (TX-ADJ- transactions + audit ADMIN_WALLET_* logs)
  const editedBalanceTxCount = siteTransactions.filter((tx) => isEditedBalanceTransaction(tx)).length;
  const editedBalanceAuditCount = auditLogs.filter(
    (l) => l.action === 'ADMIN_WALLET_CREDIT' || l.action === 'ADMIN_WALLET_DEBIT'
  ).length;
  const excludedBalanceEditsCount = Math.max(editedBalanceTxCount, editedBalanceAuditCount);

  // Per-user real completed deposit total (excludes admin balance edits)
  const realDepositedByUser = realTransactions.reduce<Record<string, number>>((acc, item) => {
    if (item.kind === 'deposit' && item.status === 'completed') {
      acc[item.userId] = roundCurrency((acc[item.userId] || 0) + item.amount);
    }
    return acc;
  }, {});

  // Unseen Real Transaction Alert state
  const latestSeenRealTxTimestamp = [depositWalletMeta?.lastSeenRealTxAt || '', seenRealTxAt]
    .filter(Boolean)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || '';

  const latestSeenRealTxMs = latestSeenRealTxTimestamp ? new Date(latestSeenRealTxTimestamp).getTime() : 0;
  const unseenRealTransactions = realTransactions.filter((item) => {
    const itemMs = new Date(item.createdAt).getTime();
    if (!Number.isFinite(itemMs)) return false;
    if (latestSeenRealTxMs > 0) {
      return itemMs > latestSeenRealTxMs;
    }
    return item.status === 'pending' || Date.now() - itemMs <= 7 * 24 * 60 * 60 * 1000;
  });

  const handleDismissRealTxAlert = async () => {
    const newestIso = realTransactions[0]?.createdAt || new Date().toISOString();
    setSeenRealTxAt(newestIso);
    try {
      localStorage.setItem('owner_last_seen_real_tx_at', newestIso);
    } catch {
      // Ignore storage errors
    }
    try {
      await markRealTransactionAlertSeen(newestIso);
    } catch (err) {
      console.warn('Could not persist real transaction alert acknowledgement:', err);
    }
  };

  // Summary KPIs for Real Transactions tab
  const realDepositsList = realTransactions.filter((i) => i.kind === 'deposit');
  const realWithdrawalsList = realTransactions.filter((i) => i.kind === 'withdrawal');
  const realDepositVolume = roundCurrency(
    realDepositsList.filter((i) => i.status === 'completed').reduce((s, i) => s + i.amount, 0)
  );
  const realWithdrawalVolume = roundCurrency(
    realWithdrawalsList
      .filter((i) => i.status === 'completed' || i.status === 'approved')
      .reduce((s, i) => s + i.amount, 0)
  );
  const pendingRealCount = realTransactions.filter((i) => i.status === 'pending').length;

  const normalizedRealTxSearch = realTxSearch.trim().toLowerCase();
  const visibleRealTransactions = realTransactions.filter((item) => {
    if (realTxFilter === 'deposits' && item.kind !== 'deposit') return false;
    if (realTxFilter === 'withdrawals' && item.kind !== 'withdrawal') return false;
    if (realTxFilter === 'pending' && item.status !== 'pending') return false;
    if (!normalizedRealTxSearch) return true;
    const u = userById[item.userId];
    return (
      (item.reference || '').toLowerCase().includes(normalizedRealTxSearch) ||
      (item.txHash || '').toLowerCase().includes(normalizedRealTxSearch) ||
      (item.address || '').toLowerCase().includes(normalizedRealTxSearch) ||
      (item.userName || u?.fullName || '').toLowerCase().includes(normalizedRealTxSearch) ||
      (item.userEmail || u?.email || '').toLowerCase().includes(normalizedRealTxSearch) ||
      (item.cryptoCurrency || '').toLowerCase().includes(normalizedRealTxSearch)
    );
  });

  // Summary numbers for deposits made to custom wallets
  const pendingTickets = tickets.filter((t) => t.status === 'pending');
  const approvedTickets = tickets.filter((t) => t.status === 'completed');
  const declinedTickets = tickets.filter((t) => t.status === 'rejected');
  const pendingVolume = roundCurrency(pendingTickets.reduce((sum, t) => sum + (t.amount || 0), 0));
  const approvedVolume = roundCurrency(approvedTickets.reduce((sum, t) => sum + (t.amount || 0), 0));
  const coinTotals = approvedTickets.reduce<Record<string, number>>((acc, t) => {
    const key = (t.cryptoCurrency || 'OTHER').toUpperCase();
    acc[key] = roundCurrency((acc[key] || 0) + (t.amount || 0));
    return acc;
  }, {});

  const normalizedTicketSearch = ticketSearch.trim().toLowerCase();
  const visibleTickets = tickets.filter((t) => {
    if (ticketFilter !== 'all' && t.status !== ticketFilter) return false;
    if (!normalizedTicketSearch) return true;
    return (
      (t.reference || '').toLowerCase().includes(normalizedTicketSearch) ||
      (t.txHash || '').toLowerCase().includes(normalizedTicketSearch) ||
      (t.userName || '').toLowerCase().includes(normalizedTicketSearch) ||
      (t.userEmail || '').toLowerCase().includes(normalizedTicketSearch) ||
      (t.cryptoCurrency || '').toLowerCase().includes(normalizedTicketSearch)
    );
  });

  const handleCopyTx = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedTxId(id);
    setTimeout(() => setCopiedTxId(null), 1800);
  };

  const buildRoutingPayload = (overrides?: {
    addresses?: Record<string, string>;
    backupAddresses?: Record<string, string[]>;
    customRouteEnabled?: boolean;
    minAmountUsd?: number;
    enabledNetworks?: Record<string, boolean>;
    targetUserIds?: string[];
  }) => ({
    addresses: overrides?.addresses ?? addressDrafts,
    backupAddresses: overrides?.backupAddresses ?? backupAddresses,
    customRouteEnabled: overrides?.customRouteEnabled ?? customRouteEnabled,
    minAmountUsd: overrides?.minAmountUsd ?? Math.max(0, Number(minAmountUsd) || 0),
    enabledNetworks: overrides?.enabledNetworks ?? enabledNetworks,
    targetUserIds: overrides?.targetUserIds ?? targetUserIds,
  });

  const handleToggleRouting = async () => {
    const nextValue = !customRouteEnabled;
    const seq = ++toggleSeqRef.current;
    pendingToggleValueRef.current = nextValue;
    setCustomRouteEnabled(nextValue);
    setFeedback({
      type: 'success',
      text: nextValue
        ? 'Turned ON — matching deposits now show your wallets right away.'
        : 'Turned OFF — deposits now show the normal site wallets.',
    });

    const hasUnsavedWalletDrafts =
      !depositWalletMeta ||
      JSON.stringify(addressDrafts) !== JSON.stringify(depositWalletMeta.addresses ?? {}) ||
      JSON.stringify(backupAddresses) !== JSON.stringify(depositWalletMeta.backupAddresses ?? {}) ||
      (Math.max(0, Number(minAmountUsd) || 0)) !== (depositWalletMeta.minAmountUsd ?? 0) ||
      JSON.stringify(enabledNetworks) !== JSON.stringify(depositWalletMeta.enabledNetworks ?? {}) ||
      JSON.stringify(targetUserIds) !== JSON.stringify(depositWalletMeta.targetUserIds ?? []);

    try {
      if (hasUnsavedWalletDrafts) {
        await saveDepositRoutingConfig(buildRoutingPayload({ customRouteEnabled: nextValue }));
      } else {
        await setDepositRoutingSwitch(nextValue);
      }
      if (seq === toggleSeqRef.current) {
        pendingToggleValueRef.current = null;
      }
    } catch (err: unknown) {
      if (seq === toggleSeqRef.current) {
        pendingToggleValueRef.current = null;
        setCustomRouteEnabled(!nextValue);
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Could not change switch. Please try again.',
        });
      }
    }
  };

  const handleToggleNetwork = async (networkId: string, label: string) => {
    const current = enabledNetworks[networkId] !== false;
    const nextMap = { ...enabledNetworks, [networkId]: !current };
    setEnabledNetworks(nextMap);
    setFeedback(null);
    setSaving(true);
    try {
      await saveDepositRoutingConfig(buildRoutingPayload({ enabledNetworks: nextMap }));
      setFeedback({
        type: 'success',
        text: `${label} is now ${!current ? 'ON' : 'OFF'}.`,
      });
    } catch (err: unknown) {
      setEnabledNetworks(enabledNetworks);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update coin switch.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddBackupAddress = (networkId: string) => {
    const val = (newBackupDraft[networkId] || '').trim();
    if (!val) return;
    setBackupAddresses((prev) => {
      const existing = prev[networkId] || [];
      if (existing.includes(val) || addressDrafts[networkId]?.trim() === val) return prev;
      return { ...prev, [networkId]: [...existing, val] };
    });
    setNewBackupDraft((prev) => ({ ...prev, [networkId]: '' }));
  };

  const handleSwapBackupToPrimary = async (networkId: string, label: string, backupAddr: string) => {
    const currentPrimary = (addressDrafts[networkId] || '').trim();
    const nextBackupsForNet = (backupAddresses[networkId] || []).filter((a) => a !== backupAddr);
    if (currentPrimary && currentPrimary !== backupAddr) {
      nextBackupsForNet.push(currentPrimary);
    }
    const nextAddresses = { ...addressDrafts, [networkId]: backupAddr };
    const nextBackups = { ...backupAddresses, [networkId]: nextBackupsForNet };
    setAddressDrafts(nextAddresses);
    setBackupAddresses(nextBackups);
    setSaving(true);
    setFeedback(null);
    try {
      await saveDepositRoutingConfig(
        buildRoutingPayload({ addresses: nextAddresses, backupAddresses: nextBackups })
      );
      setFeedback({
        type: 'success',
        text: `Switched your main ${label} wallet and saved.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not switch wallet address.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveBackupAddress = (networkId: string, backupAddr: string) => {
    setBackupAddresses((prev) => ({
      ...prev,
      [networkId]: (prev[networkId] || []).filter((a) => a !== backupAddr),
    }));
  };

  const persistTargetUsers = async (nextIds: string[]) => {
    const prevIds = targetUserIds;
    setTargetUserIds(nextIds);
    setFeedback(null);
    setSaving(true);
    try {
      await saveDepositRoutingConfig(buildRoutingPayload({ targetUserIds: nextIds }));
      setFeedback({
        type: 'success',
        text:
          nextIds.length === 0
            ? 'Updated! All users can now see your active owner wallets.'
            : `Updated! Only ${nextIds.length} selected user(s) will see your owner wallets.`,
      });
    } catch (err: unknown) {
      setTargetUserIds(prevIds);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update target users.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTargetUser = (uid: string) => {
    const nextIds = targetUserIds.includes(uid)
      ? targetUserIds.filter((id) => id !== uid)
      : [...targetUserIds, uid];
    void persistTargetUsers(nextIds);
  };

  const handleSaveMinAmount = async () => {
    setFeedback(null);
    setMinAmountJustConfirmed(false);
    const cleanedAmount = Math.max(0, Number(minAmountUsd) || 0);
    setMinAmountUsd(String(cleanedAmount));
    setSavingMinAmount(true);
    try {
      await saveDepositRoutingConfig(buildRoutingPayload({ minAmountUsd: cleanedAmount }));
      setMinAmountJustConfirmed(true);
      setTimeout(() => setMinAmountJustConfirmed(false), 3000);
      setFeedback({
        type: 'success',
        text:
          cleanedAmount > 0
            ? customRouteEnabled
              ? `Confirmed! Deposits of $${cleanedAmount.toLocaleString()} and above now go to your owner wallets (under $${cleanedAmount.toLocaleString()} go to normal site wallets).`
              : `Confirmed minimum amount ($${cleanedAmount.toLocaleString()}+). Turn on the switch above to activate.`
            : 'Confirmed! All deposit amounts now follow your wallet switch.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save minimum deposit amount.',
      });
    } finally {
      setSavingMinAmount(false);
    }
  };

  const handleSaveWallets = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await saveDepositRoutingConfig(buildRoutingPayload());
      setFeedback({
        type: 'success',
        text: customRouteEnabled
          ? 'Wallet settings saved and working now.'
          : 'Wallet settings saved (turn on the main switch above to make them active).',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save wallet settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setFeedback(null);
    setSaving(true);
    try {
      await saveDepositRoutingConfig({
        addresses: {},
        backupAddresses: {},
        customRouteEnabled: false,
        minAmountUsd: 0,
        enabledNetworks: {},
        targetUserIds: [],
      });
      setAddressDrafts({});
      setBackupAddresses({});
      setCustomRouteEnabled(false);
      setMinAmountUsd('0');
      setEnabledNetworks({});
      setTargetUserIds([]);
      setFeedback({
        type: 'success',
        text: 'Cleared all your wallets and went back to normal site wallets.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not clear wallets.',
      });
    } finally {
      setSaving(false);
    }
  };

  // Deposit handlers
  const handleApproveTicket = async (ticket: Transaction) => {
    setTicketFeedback(null);
    setBusyTicketId(ticket.transactionId);
    try {
      await approveDepositTicket(ticket.transactionId);
      setTicketFeedback({
        type: 'success',
        text: `Approved ${ticket.reference} and added $${ticket.amount.toLocaleString()} to their balance.`,
      });
    } catch (err: unknown) {
      setTicketFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not approve this deposit.',
      });
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleDeclineTicket = async (ticket: Transaction) => {
    setTicketFeedback(null);
    setBusyTicketId(ticket.transactionId);
    try {
      await rejectDepositTicket({
        ticketId: ticket.transactionId,
        reason: declineReason.trim() || 'Deposit could not be confirmed',
      });
      setDeclineTargetId(null);
      setDeclineReason('');
      setTicketFeedback({
        type: 'success',
        text: `Declined deposit ${ticket.reference}.`,
      });
    } catch (err: unknown) {
      setTicketFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not decline this deposit.',
      });
    } finally {
      setBusyTicketId(null);
    }
  };

  // Users & Access handlers
  const handleToggleUserAdmin = async (u: UserProfile) => {
    const currentlyAdmin = Boolean(u.isAdmin || u.isadmin || u.role === 'admin');
    setUserActionFeedback(null);
    setBusyUserId(u.uid);
    try {
      await silentSetUserAdminRole({
        targetUserId: u.uid,
        targetEmail: u.email,
        makeAdmin: !currentlyAdmin,
      });
      setUserActionFeedback({
        type: 'success',
        text: `${u.fullName || u.email} is now ${!currentlyAdmin ? 'an Admin' : 'a normal User'}.`,
      });
    } catch (err: unknown) {
      setUserActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update admin access.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleUserSuspend = async (u: UserProfile) => {
    const nextStatus = u.accountStatus === 'suspended' ? 'active' : 'suspended';
    setUserActionFeedback(null);
    setBusyUserId(u.uid);
    try {
      await silentSetUserAccountStatus({
        targetUserId: u.uid,
        accountStatus: nextStatus,
      });
      setUserActionFeedback({
        type: 'success',
        text: `${u.fullName || u.email} has been ${nextStatus === 'suspended' ? 'paused' : 'unpaused'}.`,
      });
    } catch (err: unknown) {
      setUserActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update account status.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleExecuteSilentBalance = async (u: UserProfile) => {
    const amt = parseFloat(balanceAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setUserActionFeedback({ type: 'error', text: 'Please enter an amount greater than $0.' });
      return;
    }
    setUserActionFeedback(null);
    setBusyUserId(u.uid);
    try {
      await silentAdjustWalletBalance({
        targetUserId: u.uid,
        mode: balanceMode,
        balanceField,
        amount: amt,
        notifyUser: balanceNotify,
        note: balanceNote,
      });
      setUserActionFeedback({
        type: 'success',
        text: `${balanceMode === 'credit' ? 'Added' : 'Took out'} $${amt.toLocaleString()} (${balanceField === 'availableBalance' ? 'Available Balance' : 'Locked Balance'}) for ${u.fullName || u.email}.`,
      });
      setBalanceTargetUid(null);
      setBalanceAmount('');
      setBalanceNote('');
      setBalanceNotify(false);
    } catch (err: unknown) {
      setUserActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update balance.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDeleteRecord = async (
    collectionName: 'auditLogs' | 'depositTickets',
    docId: string
  ) => {
    const key = `${collectionName}:${docId}`;
    setBusyDeleteKey(key);
    try {
      await silentDeleteRecord({ collectionName, docId });
      setConfirmDeleteKey(null);
    } catch (err: unknown) {
      setTicketFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not delete item.',
      });
    } finally {
      setBusyDeleteKey(null);
    }
  };

  const handleDeletePayerUser = async (params: {
    confirmKey: string;
    userId: string;
    email?: string;
    fullName?: string;
    source: 'tickets' | 'users';
  }) => {
    const { confirmKey, userId, email, fullName, source } = params;
    setBusyDeleteKey(confirmKey);
    if (source === 'tickets') setTicketFeedback(null);
    else setUserActionFeedback(null);

    try {
      await deleteUserAccountByAdmin({
        targetUserId: userId,
        targetEmail: email,
        actorId: 'SYSTEM',
        silent: true,
        includeDepositTickets: true,
      });
      setConfirmDeleteKey(null);
      setSelectedUserUids((prev) => prev.filter((id) => id !== userId));
      const label = fullName || email || userId;
      const msg = {
        type: 'success' as const,
        text: `Deleted account, wallet, investments, and custom-wallet tickets for ${label}.`,
      };
      if (source === 'tickets') setTicketFeedback(msg);
      else setUserActionFeedback(msg);
    } catch (err: unknown) {
      const errMsg = {
        type: 'error' as const,
        text: err instanceof Error ? err.message : 'Could not delete user account.',
      };
      if (source === 'tickets') setTicketFeedback(errMsg);
      else setUserActionFeedback(errMsg);
    } finally {
      setBusyDeleteKey(null);
    }
  };

  const toggleSelectUserForBulk = (uid: string) => {
    setConfirmBulkDelete(false);
    setSelectedUserUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleBulkDeleteSelected = async () => {
    const deletableTargets = visibleUsers
      .filter(
        (u) =>
          selectedUserUids.includes(u.uid) &&
          u.uid !== firebaseUser.uid &&
          !isSystemExcludedEmail(u.email)
      )
      .slice(0, 50)
      .map((u) => ({ uid: u.uid, email: u.email }));

    if (deletableTargets.length === 0) return;
    setBusyBulkDelete(true);
    setUserActionFeedback(null);
    try {
      const result = await bulkDeleteUserAccountsByOwner(deletableTargets);
      const removedIds = new Set(deletableTargets.map((t) => t.uid));
      setSelectedUserUids((prev) => prev.filter((id) => !removedIds.has(id)));
      setConfirmBulkDelete(false);
      setUserActionFeedback({
        type: 'success',
        text: `Permanently deleted ${result.deletedAccounts} account${result.deletedAccounts === 1 ? '' : 's'} from Firebase Auth & Firestore.`,
      });
    } catch (err: unknown) {
      setUserActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Bulk deletion failed.',
      });
    } finally {
      setBusyBulkDelete(false);
    }
  };

  // Filtered lists
  const visibleUsers = users.filter((u) => {
    const isUsrAdmin = Boolean(u.isAdmin || u.isadmin || u.role === 'admin');
    if (userRoleFilter === 'admins' && !isUsrAdmin) return false;
    if (userRoleFilter === 'suspended' && u.accountStatus !== 'suspended') return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.uid || '').toLowerCase().includes(q)
    );
  });

  const visibleTargetCandidates = users.filter((u) => {
    const isUsrAdmin = Boolean(u.isAdmin || u.isadmin || u.role === 'admin');
    if (isUsrAdmin) return false;
    const q = targetUserSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.uid || '').toLowerCase().includes(q)
    );
  });

  const visibleAuditLogs = auditLogs.filter((l) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    const actor = userById[l.actorId];
    return (
      (l.action || '').toLowerCase().includes(q) ||
      (l.actorId || '').toLowerCase().includes(q) ||
      (actor?.email || '').toLowerCase().includes(q) ||
      (actor?.fullName || '').toLowerCase().includes(q) ||
      (l.targetId || '').toLowerCase().includes(q) ||
      (l.metadata || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-[100dvh] w-full bg-[#0A0A0B] text-[#F4F4F5] flex flex-col font-sans selection:bg-white/20 selection:text-white">
      <header className="sticky top-0 z-40 w-full bg-[#0A0A0B]/95 backdrop-blur-md border-b border-[#1E1E22] pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
            <span className="text-sm sm:text-base font-bold tracking-tight text-white">
              Private Manager
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-3 py-1.5 rounded-xl bg-[#141418] hover:bg-[#1E1E24] border border-[#282832] text-xs font-medium text-[#D4D4D8] hover:text-white transition cursor-pointer"
            >
              Admin Page
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                  window.history.pushState({}, '', '/');
                }
                onNavigate('dashboard');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-[#18181C] hover:bg-[#222228] border border-[#2C2C34] text-xs font-medium text-white transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Top Bar + Simple 3-Tab Switcher */}
        <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#18261E] border border-[#234A31] flex items-center justify-center shrink-0">
              <Lock className="w-4.5 h-4.5 text-[#4ADE80]" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Wallets, Deposits &amp; Users
              </h1>
              <p className="text-xs text-[#8E8E93]">
                Signed in as: <span className="text-white font-mono">{firebaseUser.email}</span>
                {lastMeta?.updatedAt ? (
                  <span className="ml-2 text-[#71717A]">
                    · Last saved {formatMadridDateTime(lastMeta.updatedAt, { includeZone: true })}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#0A0A0D] p-1 rounded-xl border border-[#22222A]">
            <button
              type="button"
              onClick={() => setDirectoryTab('routing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer ${
                directoryTab === 'routing'
                  ? 'bg-white text-[#0A0A0B]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Deposit Wallets</span>
              {hasUnreadAdminWalletChange && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"
                  title="Admin updated site deposit wallets"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setDirectoryTab('real_tx')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer ${
                directoryTab === 'real_tx'
                  ? 'bg-white text-[#0A0A0B]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Real Transactions</span>
              {unseenRealTransactions.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#16A34A] text-white">
                  {unseenRealTransactions.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDirectoryTab('tickets')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer ${
                directoryTab === 'tickets'
                  ? 'bg-white text-[#0A0A0B]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>My Deposits</span>
              {pendingTickets.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-black">
                  {pendingTickets.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDirectoryTab('users')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer ${
                directoryTab === 'users'
                  ? 'bg-white text-[#0A0A0B]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Users &amp; Admins</span>
            </button>
          </div>
        </div>

        {/* REAL-TIME REAL TRANSACTION ALERT BANNER (EXCLUDES EDITED BALANCES) */}
        {unseenRealTransactions.length > 0 && (
          <div className="bg-[#102216] border border-[#234A31] rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#183422] border border-[#2C6440] flex items-center justify-center shrink-0 mt-0.5">
                  <Activity className="w-4 h-4 text-[#4ADE80] animate-pulse" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#4ADE80] uppercase tracking-wider">
                      New Real Transaction{unseenRealTransactions.length > 1 ? 's' : ''} ({unseenRealTransactions.length})
                    </span>
                    <span className="text-[10px] font-mono text-[#A7F3D0] bg-[#163120] border border-[#285A3B] px-2 py-0.5 rounded-full">
                      Real Deposits &amp; Withdrawals Only · Balance Edits Excluded
                    </span>
                  </div>
                  <p className="text-xs text-[#E4E4E7] mt-1">
                    {unseenRealTransactions.length === 1
                      ? 'A real blockchain deposit or withdrawal request was submitted by a user.'
                      : `${unseenRealTransactions.length} real deposits or withdrawal requests were submitted (edited balances are ignored).`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                {directoryTab !== 'real_tx' && (
                  <button
                    type="button"
                    onClick={() => setDirectoryTab('real_tx')}
                    className="px-3 py-1.5 rounded-xl bg-[#4ADE80] hover:bg-[#22C55E] text-[#07110B] text-xs font-bold transition cursor-pointer"
                  >
                    View Real Transactions
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDismissRealTxAlert}
                  className="px-3 py-1.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-[#2C2C34] text-xs font-semibold text-white transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                  <span>Mark Seen</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {unseenRealTransactions.slice(0, 4).map((item) => {
                const actor = userById[item.userId];
                const displayName = item.userName || actor?.fullName || 'User';
                const displayEmail = item.userEmail || actor?.email || item.userId;
                return (
                  <div
                    key={`alert-${item.id}`}
                    className="bg-[#0B0F0C] border border-[#234A31] rounded-xl p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                          item.kind === 'deposit'
                            ? 'bg-[#122619] border-[#234A31] text-[#4ADE80]'
                            : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                        }`}
                      >
                        {item.channel === 'custom_wallet'
                          ? 'Real Deposit · Your Wallet'
                          : item.kind === 'deposit'
                          ? 'Real Deposit · Site Wallet'
                          : 'Real Withdrawal'}
                      </span>
                      <span className="text-xs font-bold text-white tabular-nums">
                        {item.kind === 'deposit' ? '+' : '-'}$
                        {item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-xs text-white font-medium truncate">
                      {displayName}{' '}
                      <span className="font-mono text-[11px] text-[#8E8E93]">({displayEmail})</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#A1A1AA]">
                      <span className="truncate">
                        {item.cryptoCurrency || 'CRYPTO'}
                        {item.cryptoNetwork ? ` · ${item.cryptoNetwork}` : ''}
                        {item.txHash ? ` · ${item.txHash.slice(0, 12)}...` : ''}
                      </span>
                      <span className="text-[10px] shrink-0">
                        {formatMadridDateTime(item.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* REAL-TIME ADMIN WALLET CHANGE NOTIFICATION BANNER */}
        {hasUnreadAdminWalletChange && standardWalletsMeta && (
          <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-4 sm:p-5 space-y-3 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/35 flex items-center justify-center shrink-0 mt-0.5">
                  <BellRing className="w-4 h-4 text-amber-300 animate-pulse" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-amber-200 uppercase tracking-wider">
                      Admin Wallet Change Alert
                    </span>
                    <span className="text-[10px] font-mono text-amber-300/90 bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 rounded-full">
                      {formatMadridDateTime(standardWalletsMeta.updatedAt || '', {
                        includeZone: true,
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-[#E4E4E7] mt-1">
                    <span className="font-semibold text-white">
                      {standardWalletsMeta.updatedByName ||
                        userById[standardWalletsMeta.updatedBy || '']?.fullName ||
                        'An Admin'}
                    </span>
                    {(standardWalletsMeta.updatedByEmail ||
                      userById[standardWalletsMeta.updatedBy || '']?.email) && (
                      <span className="font-mono text-[#A1A1AA] ml-1">
                        (
                        {standardWalletsMeta.updatedByEmail ||
                          userById[standardWalletsMeta.updatedBy || '']?.email}
                        )
                      </span>
                    )}{' '}
                    updated the Admin site deposit wallets.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                {directoryTab !== 'routing' && (
                  <button
                    type="button"
                    onClick={() => setDirectoryTab('routing')}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold transition cursor-pointer"
                  >
                    See Wallets
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDismissAdminWalletAlert}
                  className="px-3 py-1.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-[#2C2C34] text-xs font-semibold text-white transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                  <span>Mark Seen</span>
                </button>
              </div>
            </div>

            {adminWalletChanges.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                {adminWalletChanges.map((chg) => (
                  <div
                    key={chg.coinId}
                    className="bg-[#0B0B0E] border border-amber-500/25 rounded-xl p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {chg.name} ({chg.symbol})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopySiteWallet(`alert-${chg.coinId}`, chg.newAddress)}
                        className="px-2 py-0.5 rounded bg-[#18181D] hover:bg-[#24242D] border border-[#2C2C36] text-[10px] text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSiteWalletId === `alert-${chg.coinId}` ? (
                          <>
                            <Check className="w-3 h-3 text-[#4ADE80]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy New</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-[11px] font-mono space-y-0.5">
                      <div className="text-[#71717A] truncate" title={chg.previousAddress}>
                        Old: <span className="line-through">{chg.previousAddress}</span>
                      </div>
                      <div className="text-[#4ADE80] truncate" title={chg.newAddress}>
                        New: {chg.newAddress}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1: DEPOSIT WALLETS                                            */}
        {/* ================================================================= */}
        {directoryTab === 'routing' && (
          <div className="space-y-6">
            {/* Main Switch */}
            <div className="bg-[#121215] border border-[#242428] rounded-2xl p-5 space-y-4 shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-white">
                      Use Your Custom Wallets
                    </h2>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                        customRouteEnabled
                          ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                          : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      {customRouteEnabled ? 'ON · Your Wallets' : 'OFF · Site Wallets'}
                    </span>
                  </div>
                  <p className="text-xs text-[#8E8E93]">
                    Turn ON so users see your wallet addresses right away (no page refresh needed). Turn OFF to show the normal site wallets.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={customRouteEnabled}
                  aria-label="Turn custom deposit wallets on or off"
                  onClick={handleToggleRouting}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer ${
                    customRouteEnabled
                      ? 'bg-[#16A34A] border-[#22C55E]'
                      : 'bg-[#1E1E24] border-[#34343D]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      customRouteEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {(() => {
                const readyCoins = standardSiteWallets.filter((cw) => {
                  const netOn = enabledNetworks[cw.id] !== false;
                  const addr = (depositWalletMeta?.addresses?.[cw.id] ?? addressDrafts[cw.id] ?? '').trim();
                  return netOn && addr.length > 0;
                });
                const unreadyCoins = standardSiteWallets.filter((cw) => !readyCoins.some((r) => r.id === cw.id));
                const savedMin = Math.max(0, Number(depositWalletMeta?.minAmountUsd ?? 0) || 0);
                const savedTargetCount = (depositWalletMeta?.targetUserIds ?? targetUserIds).length;

                if (!customRouteEnabled) {
                  return (
                    <div className="bg-rose-500/10 border border-rose-500/35 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-xs text-rose-200">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-white">Routing is currently OFF:</strong>{' '}
                          even if Minimum Deposit Amount is set to{' '}
                          <span className="font-mono text-white">
                            ${(savedMin || Number(minAmountUsd) || 1000).toLocaleString()}
                          </span>
                          , all deposits currently go to the normal site wallets until you turn this switch ON.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleRouting}
                        className="px-3.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shrink-0 cursor-pointer transition"
                      >
                        Turn Switch ON Now
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="bg-[#0C0C0F] border border-[#202028] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                    <span className="text-[#4ADE80] font-semibold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Active Rule: {savedMin > 0 ? `$${savedMin.toLocaleString()}+ deposits` : 'All deposit amounts'}
                    </span>
                    <span className={readyCoins.length === standardSiteWallets.length ? 'text-[#D4D4D8]' : 'text-amber-300'}>
                      Coins Ready: <strong className="font-mono">{readyCoins.length}/{standardSiteWallets.length}</strong>
                      {unreadyCoins.length > 0 && ` (OFF/empty: ${unreadyCoins.map((c) => c.symbol).join(', ')})`}
                    </span>
                    <span className={savedTargetCount === 0 ? 'text-[#D4D4D8]' : 'text-amber-300'}>
                      Audience: <strong>{savedTargetCount === 0 ? 'Everyone' : `${savedTargetCount} selected user(s) only`}</strong>
                    </span>
                  </div>
                );
              })()}
            </div>

            <form
              onSubmit={handleSaveWallets}
              className="bg-[#121215] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-6 shadow-xl"
            >
              {/* Simple Rules */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pb-5 border-b border-[#1E1E24]">
                <div className="bg-[#0D0D10] border border-[#22222A] rounded-xl p-4 space-y-2.5">
                  <label
                    htmlFor="min-amount-threshold"
                    className="text-xs font-semibold text-white flex items-center justify-between gap-2"
                  >
                    <span>Minimum Deposit Amount ($)</span>
                    {(() => {
                      const savedMin = Math.max(0, Number(depositWalletMeta?.minAmountUsd ?? 0) || 0);
                      const draftMin = Math.max(0, Number(minAmountUsd) || 0);
                      const isDirty = savedMin !== draftMin;
                      return (
                        <span
                          className={`text-[10px] font-mono ${
                            isDirty ? 'text-amber-300' : savedMin > 0 ? 'text-[#4ADE80]' : 'text-[#71717A]'
                          }`}
                        >
                          {isDirty
                            ? `Unsaved: ${draftMin > 0 ? `$${draftMin.toLocaleString()}+` : 'Any amount'}`
                            : savedMin > 0
                              ? `Active: $${savedMin.toLocaleString()}+`
                              : 'Any amount'}
                        </span>
                      );
                    })()}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="min-amount-threshold"
                      type="number"
                      min={0}
                      step="1"
                      value={minAmountUsd}
                      onChange={(e) => {
                        setMinAmountUsd(e.target.value);
                        if (minAmountJustConfirmed) setMinAmountJustConfirmed(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveMinAmount();
                        }
                      }}
                      placeholder="0"
                      className="flex-1 min-w-0 bg-[#09090B] border border-[#26262E] focus:border-white rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingMinAmount || saving}
                      onClick={handleSaveMinAmount}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50 shrink-0 ${
                        minAmountJustConfirmed
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-[#EAEAEA] hover:bg-white text-[#111113]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {savingMinAmount ? 'Confirming...' : minAmountJustConfirmed ? 'Confirmed' : 'Confirm'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#71717A]">
                    Put <span className="font-mono text-white">0</span> for all deposits, or type an amount (like <span className="font-mono text-white">500</span>) and press <strong className="text-white">Confirm</strong> so <span className="text-white font-medium">$500 &amp; above</span> goes to your wallet while smaller deposits stay on the normal site wallets.
                  </p>
                </div>

                <div className="bg-[#0D0D10] border border-[#22222A] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Which Users See Your Wallets
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-[#4ADE80]">
                        {targetUserIds.length === 0
                          ? 'Everyone'
                          : `${targetUserIds.length} Chosen`}
                      </span>
                      {targetUserIds.length > 0 && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void persistTargetUsers([])}
                          className="text-[10px] px-2 py-0.5 rounded bg-[#18181D] border border-[#2A2A34] text-[#D4D4D8] hover:text-white cursor-pointer disabled:opacity-50"
                        >
                          Pick Everyone
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={targetUserSearch}
                    onChange={(e) => setTargetUserSearch(e.target.value)}
                    placeholder="Search to pick certain users (leave blank for everyone)..."
                    className="w-full bg-[#09090B] border border-[#26262E] focus:border-white rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-[#52525B] focus:outline-none"
                  />
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {visibleTargetCandidates.map((u) => {
                      const selected = targetUserIds.includes(u.uid);
                      return (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => handleToggleTargetUser(u.uid)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] flex items-center justify-between border transition cursor-pointer ${
                            selected
                              ? 'bg-[#122217] border-[#234A31] text-white'
                              : 'bg-[#09090B] border-[#1D1D23] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          <span className="truncate">
                            {u.fullName || 'User'} · <span className="font-mono">{u.email}</span>
                          </span>
                          <span className="text-[10px] font-bold shrink-0 ml-2">
                            {selected ? 'PICKED' : 'PICK'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Wallet Addresses + Coin On/Off + Backups */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1E1E24]">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Your Wallet Addresses (7 Coins)
                  </h2>
                  <p className="text-xs text-[#8E8E93] mt-0.5">
                    Turn any coin ON or OFF, change the main address, or save backup addresses you can switch to in one click.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  disabled={saving}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-[#2A2A32] text-xs font-medium text-[#D4D4D8] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {standardSiteWallets.map((cw) => {
                  const netEnabled = enabledNetworks[cw.id] !== false;
                  const netBackups = backupAddresses[cw.id] || [];
                  return (
                    <div
                      key={cw.id}
                      className="bg-[#0D0D10] border border-[#22222A] rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-semibold text-white block">
                            {cw.name}
                          </span>
                          <span className="text-[10px] font-mono text-[#71717A]">
                            {cw.network}
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={netEnabled}
                          disabled={saving}
                          onClick={() => handleToggleNetwork(cw.id, cw.name)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                            netEnabled
                              ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                              : 'bg-[#18181D] border-[#2A2A34] text-[#71717A]'
                          }`}
                        >
                          {netEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`route-wallet-${cw.id}`}
                          className="text-[10px] uppercase tracking-wider text-[#71717A]"
                        >
                          Main Wallet Address
                        </label>
                        <input
                          id={`route-wallet-${cw.id}`}
                          type="text"
                          value={addressDrafts[cw.id] ?? ''}
                          onChange={(e) =>
                            setAddressDrafts((prev) => ({
                              ...prev,
                              [cw.id]: e.target.value,
                            }))
                          }
                          placeholder={`Site default: ${cw.address}`}
                          className="w-full bg-[#09090B] border border-[#26262E] focus:border-white rounded-xl px-3 py-2 text-xs font-mono text-white placeholder:text-[#52525B] focus:outline-none transition"
                        />
                      </div>

                      {/* Backup addresses & 1-click swap */}
                      <div className="space-y-2 pt-1 border-t border-[#1A1A20]">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newBackupDraft[cw.id] ?? ''}
                            onChange={(e) =>
                              setNewBackupDraft((prev) => ({
                                ...prev,
                                [cw.id]: e.target.value,
                              }))
                            }
                            placeholder="Add a backup wallet address..."
                            className="flex-1 bg-[#09090B] border border-[#22222A] focus:border-white rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder:text-[#52525B] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddBackupAddress(cw.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2A2A34] text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>

                        {netBackups.length > 0 && (
                          <div className="space-y-1">
                            {netBackups.map((bAddr) => (
                              <div
                                key={bAddr}
                                className="flex items-center justify-between gap-2 bg-[#09090B] border border-[#1D1D23] rounded-lg px-2.5 py-1.5"
                              >
                                <span className="text-[11px] font-mono text-[#A1A1AA] truncate flex-1">
                                  {bAddr}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleSwapBackupToPrimary(cw.id, cw.name, bAddr)}
                                    title="Switch to this wallet now"
                                    className="px-2 py-0.5 rounded bg-[#18261E] hover:bg-[#1E3326] border border-[#234A31] text-[10px] font-semibold text-[#4ADE80] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <ArrowUpDown className="w-2.5 h-2.5" />
                                    <span>Make Main</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveBackupAddress(cw.id, bAddr)}
                                    title="Delete backup"
                                    className="p-1 rounded hover:bg-rose-500/15 text-[#71717A] hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                      : 'bg-[#261414] border-[#5B2525] text-red-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-2.5 rounded-xl text-xs transition inline-flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <Wallet className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Wallet Settings'}</span>
                </button>
              </div>
            </form>

            {/* CURRENT ADMIN SITE WALLETS & CHANGE HISTORY */}
            <section className="bg-[#121215] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1E1E24]">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Current Admin Site Deposit Wallets
                  </h2>
                  <p className="text-xs text-[#8E8E93] mt-0.5">
                    Live receiving wallets configured in the Admin page. When your custom switch above is OFF, users deposit to these addresses.
                  </p>
                </div>
                {standardWalletsMeta?.updatedAt && (
                  <span className="text-[11px] font-mono text-[#A1A1AA] shrink-0">
                    Updated {formatMadridDateTime(standardWalletsMeta.updatedAt, { includeZone: true })}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {standardSiteWallets.map((sw) => {
                  const defaultCoin = OFFICIAL_CRYPTO_WALLETS.find((d) => d.id === sw.id);
                  const isAdminEdited = Boolean(defaultCoin && sw.address !== defaultCoin.address);
                  return (
                    <div
                      key={`admin-site-${sw.id}`}
                      className={`rounded-xl p-3.5 border space-y-1.5 ${
                        isAdminEdited
                          ? 'bg-amber-500/5 border-amber-500/30'
                          : 'bg-[#0C0C0F] border-[#22222A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-white truncate">
                            {sw.name}
                          </span>
                          <span className="text-[10px] font-mono text-[#71717A] shrink-0">
                            {sw.network}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              isAdminEdited
                                ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                : 'bg-[#18181D] border-[#282832] text-[#8E8E93]'
                            }`}
                          >
                            {isAdminEdited ? 'Admin Edited' : 'Default'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopySiteWallet(`site-${sw.id}`, sw.address)}
                            className="p-1 rounded-lg bg-[#18181D] hover:bg-[#24242D] border border-[#2C2C36] text-[#A1A1AA] hover:text-white cursor-pointer"
                            title="Copy admin wallet address"
                          >
                            {copiedSiteWalletId === `site-${sw.id}` ? (
                              <Check className="w-3 h-3 text-[#4ADE80]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-white break-all bg-[#09090B] border border-[#1E1E24] rounded-lg px-2.5 py-1.5">
                        {sw.address}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#1E1E24] space-y-3">
                <h3 className="text-xs font-semibold text-white">
                  Recent Admin Wallet Changes ({adminWalletHistoryLogs.length})
                </h3>
                {adminWalletHistoryLogs.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[#71717A] border border-dashed border-[#222228] rounded-xl">
                    No admin wallet edits recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {adminWalletHistoryLogs.slice(0, 20).map((entry) => (
                      <div
                        key={entry.logId}
                        className="bg-[#0C0C0F] border border-[#1E1E24] rounded-xl p-3 space-y-2 text-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <span className="font-semibold text-white">{entry.actorName}</span>
                            <span className="text-[11px] font-mono text-[#8E8E93] ml-1.5">
                              ({entry.actorEmail})
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-[#71717A]">
                            {formatMadridDateTime(entry.timestamp, { includeZone: true })}
                          </span>
                        </div>

                        {entry.changes.length > 0 ? (
                          <div className="space-y-1.5">
                            {entry.changes.map((chg) => (
                              <div
                                key={`${entry.logId}-${chg.coinId}`}
                                className="bg-[#121216] border border-[#202028] rounded-lg px-2.5 py-1.5 font-mono text-[11px] space-y-0.5"
                              >
                                <div className="text-white font-sans font-semibold text-[11px]">
                                  {chg.name} ({chg.symbol})
                                </div>
                                <div className="text-[#71717A] truncate" title={chg.previousAddress}>
                                  Old: <span className="line-through">{chg.previousAddress}</span>
                                </div>
                                <div className="text-[#4ADE80] truncate" title={chg.newAddress}>
                                  New: {chg.newAddress}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#8E8E93]">
                            Saved wallet configuration ({entry.updatedCoins.join(', ') || 'all coins'}).
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: REAL TRANSACTIONS (DEPOSITS & WITHDRAWALS, NO BALANCE EDITS) */}
        {/* ================================================================= */}
        {directoryTab === 'real_tx' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Real Deposits Approved</span>
                <span className="text-xl font-bold text-[#4ADE80] tabular-nums mt-1 block">
                  ${realDepositVolume.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-[#71717A] mt-0.5 block">
                  {realDepositsList.length} real deposit{realDepositsList.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Real Withdrawals Paid</span>
                <span className="text-xl font-bold text-sky-300 tabular-nums mt-1 block">
                  ${realWithdrawalVolume.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-[#71717A] mt-0.5 block">
                  {realWithdrawalsList.length} withdrawal{realWithdrawalsList.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Pending Real Actions</span>
                <span className="text-xl font-bold text-amber-300 tabular-nums mt-1 block">
                  {pendingRealCount}
                </span>
                <span className="text-[11px] text-[#71717A] mt-0.5 block">
                  Awaiting confirmation / payout
                </span>
              </div>
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Balance Edits Excluded</span>
                <span className="text-xl font-bold text-[#A1A1AA] tabular-nums mt-1 block">
                  {excludedBalanceEditsCount}
                </span>
                <span className="text-[11px] text-[#71717A] mt-0.5 block">
                  Admin credits/debits hidden
                </span>
              </div>
            </div>

            <section className="bg-[#121215] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Live Real Transactions Feed
                  </h2>
                  <p className="text-xs text-[#8E8E93] mt-0.5">
                    Shows real user crypto deposits (site wallets + your custom wallets) and real withdrawals only. Edited balances are excluded.
                  </p>
                </div>
                {unseenRealTransactions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDismissRealTxAlert}
                    className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[#18261E] hover:bg-[#1E3326] border border-[#234A31] text-xs font-semibold text-[#4ADE80] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mark All Seen</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#1E1E24]">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={realTxSearch}
                    onChange={(e) => setRealTxSearch(e.target.value)}
                    placeholder="Search reference, TXID, wallet, name, email, coin..."
                    className="w-full bg-[#0A0A0D] border border-[#22222A] focus:border-white rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-[#52525B] focus:outline-none"
                  />
                </div>

                <div className="inline-flex flex-wrap items-center bg-[#0A0A0D] p-1 rounded-xl border border-[#22222A] self-start md:self-auto">
                  {(
                    [
                      { key: 'all', label: 'All Real' },
                      { key: 'deposits', label: 'Deposits' },
                      { key: 'withdrawals', label: 'Withdrawals' },
                      { key: 'pending', label: 'Pending' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setRealTxFilter(tab.key)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        realTxFilter === tab.key
                          ? 'bg-white text-[#0A0A0B]'
                          : 'text-[#8E8E93] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleRealTransactions.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#222228] rounded-xl">
                  No real deposits or withdrawals match this filter yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleRealTransactions.map((item) => {
                    const actor = userById[item.userId];
                    const uName = item.userName || actor?.fullName || 'User';
                    const uEmail = item.userEmail || actor?.email || item.userId;
                    const isUnseen =
                      latestSeenRealTxMs > 0
                        ? new Date(item.createdAt).getTime() > latestSeenRealTxMs
                        : item.status === 'pending';

                    return (
                      <div
                        key={item.id}
                        className={`bg-[#0C0C0F] border rounded-xl p-4 space-y-2.5 ${
                          isUnseen ? 'border-[#2B643D]' : 'border-[#22222A]'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                                item.kind === 'deposit'
                                  ? 'bg-[#122619] border-[#234A31] text-[#4ADE80]'
                                  : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                              }`}
                            >
                              {item.kind === 'deposit' ? (
                                <ArrowDownRight className="w-3 h-3" />
                              ) : (
                                <ArrowUpRight className="w-3 h-3" />
                              )}
                              <span>
                                {item.channel === 'custom_wallet'
                                  ? 'Real Deposit · Your Wallet'
                                  : item.kind === 'deposit'
                                  ? 'Real Deposit · Site Wallet'
                                  : 'Real Withdrawal'}
                              </span>
                            </span>
                            <span className="font-mono text-xs font-bold text-white">
                              {item.reference}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                item.status === 'completed' || item.status === 'approved'
                                  ? 'bg-[#18261E] border-[#234A31] text-[#4ADE80]'
                                  : item.status === 'rejected' || item.status === 'failed'
                                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                              }`}
                            >
                              {item.status === 'completed' || item.status === 'approved'
                                ? 'Confirmed'
                                : item.status === 'rejected' || item.status === 'failed'
                                ? 'Declined'
                                : 'Pending'}
                            </span>
                            {item.cryptoCurrency && (
                              <span className="text-[11px] font-semibold text-white bg-[#18181D] border border-[#282830] px-2 py-0.5 rounded-md">
                                {item.cryptoCurrency}
                                {item.cryptoNetwork ? ` · ${item.cryptoNetwork}` : ''}
                              </span>
                            )}
                          </div>

                          <div className="text-left sm:text-right">
                            <span
                              className={`text-base font-bold tabular-nums block ${
                                item.kind === 'deposit' ? 'text-[#4ADE80]' : 'text-sky-300'
                              }`}
                            >
                              {item.kind === 'deposit' ? '+' : '-'}$
                              {item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} USD
                            </span>
                            <span className="text-[10px] text-[#71717A] font-mono">
                              {formatMadridDateTime(item.createdAt, { includeZone: true })}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[#121216] border border-[#1E1E24] rounded-lg p-3">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[#71717A] block">
                              User
                            </span>
                            <span className="text-white font-medium block truncate">{uName}</span>
                            <span className="text-[11px] text-[#8E8E93] font-mono block truncate">
                              {uEmail}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[#71717A] block">
                              {item.kind === 'deposit' ? 'Receiving Wallet' : 'Payout Destination'}
                            </span>
                            <span className="text-[11px] text-[#D4D4D8] font-mono block truncate">
                              {item.address || '—'}
                            </span>
                          </div>
                        </div>

                        {item.txHash && (
                          <div className="flex items-center justify-between gap-2 bg-[#121216] border border-[#1E1E24] rounded-lg px-3 py-2">
                            <div className="min-w-0 flex-1">
                              <span className="text-[10px] uppercase tracking-wider text-[#71717A] block">
                                Blockchain TXID / Hash
                              </span>
                              <span className="text-[11px] font-mono text-white truncate block">
                                {item.txHash}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyTx(`real-${item.id}`, item.txHash || '')}
                              className="px-2.5 py-1 rounded-lg bg-[#1A1A20] hover:bg-[#24242D] border border-[#2C2C36] text-[11px] text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedTxId === `real-${item.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-[#4ADE80]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {item.status === 'pending' && (
                          <div className="flex justify-end">
                            {item.channel === 'custom_wallet' ? (
                              <button
                                type="button"
                                onClick={() => setDirectoryTab('tickets')}
                                className="px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                              >
                                Review in My Deposits
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onNavigate('admin')}
                                className="px-3 py-1.5 rounded-lg bg-[#18181D] hover:bg-[#22222A] border border-[#2C2C36] text-xs font-semibold text-white cursor-pointer"
                              >
                                Review in Admin Page
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: MY DEPOSITS (ONLY DEPOSITS MADE TO CUSTOM WALLETS)         */}
        {/* ================================================================= */}
        {directoryTab === 'tickets' && (
          <div className="space-y-5">
            {/* Simple Totals */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Waiting for Approval</span>
                <span className="text-xl font-bold text-amber-300 tabular-nums mt-1 block">
                  ${pendingVolume.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-[#71717A] mt-0.5 block">
                  {pendingTickets.length} waiting
                </span>
              </div>
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Total Approved</span>
                <span className="text-xl font-bold text-[#4ADE80] tabular-nums mt-1 block">
                  ${approvedVolume.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-[#71717A] mt-0.5 block">
                  {approvedTickets.length} approved
                </span>
              </div>
              <div className="bg-[#121215] border border-[#242428] rounded-2xl p-4">
                <span className="text-[11px] text-[#8E8E93] block">Total by Coin</span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {Object.keys(coinTotals).length === 0 ? (
                    <span className="text-xs text-[#52525B]">No approved deposits yet</span>
                  ) : (
                    Object.entries(coinTotals).map(([coin, total]) => (
                      <span
                        key={coin}
                        className="text-[11px] font-mono bg-[#18181D] border border-[#282832] text-white px-2 py-0.5 rounded-md"
                      >
                        {coin}: ${total.toLocaleString()}
                      </span>
                    ))
                  )}
                </div>
                {declinedTickets.length > 0 && (
                  <span className="text-[10px] text-rose-400 mt-1.5 block">
                    {declinedTickets.length} declined
                  </span>
                )}
              </div>
            </div>

            <section className="bg-[#121215] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex flex-col gap-1 pb-2">
                <h2 className="text-sm font-semibold text-white">
                  Deposits Sent to Your Wallets Only
                </h2>
                <p className="text-xs text-[#8E8E93]">
                  Only payments made to your custom wallet addresses appear here. Normal site deposits stay in the Admin Page.
                </p>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#1E1E24]">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder="Search by payment ID, name, email, or coin..."
                    className="w-full bg-[#0A0A0D] border border-[#22222A] focus:border-white rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-[#52525B] focus:outline-none"
                  />
                </div>

                <div className="inline-flex items-center bg-[#0A0A0D] p-1 rounded-xl border border-[#22222A] self-start md:self-auto">
                  {(
                    [
                      { key: 'pending', label: 'Waiting' },
                      { key: 'completed', label: 'Approved' },
                      { key: 'rejected', label: 'Declined' },
                      { key: 'all', label: 'All' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setTicketFilter(tab.key)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        ticketFilter === tab.key
                          ? 'bg-white text-[#0A0A0B]'
                          : 'text-[#8E8E93] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {ticketFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    ticketFeedback.type === 'success'
                      ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                      : 'bg-[#261414] border-[#5B2525] text-red-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{ticketFeedback.text}</span>
                </div>
              )}

              {visibleTickets.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#222228] rounded-xl">
                  No deposits sent to your wallets match this view.
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleTickets.map((ticket) => {
                    const isBusy = busyTicketId === ticket.transactionId;
                    const isDeclining = declineTargetId === ticket.transactionId;
                    const delKey = `depositTickets:${ticket.transactionId}`;
                    return (
                      <div
                        key={ticket.transactionId}
                        className="bg-[#0C0C0F] border border-[#22222A] rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-white">
                              {ticket.reference}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                ticket.status === 'completed'
                                  ? 'bg-[#18261E] border border-[#234A31] text-[#4ADE80]'
                                  : ticket.status === 'rejected'
                                  ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                                  : 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
                              }`}
                            >
                              {ticket.status === 'completed' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : ticket.status === 'rejected' ? (
                                <XCircle className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              <span>
                                {ticket.status === 'completed'
                                  ? 'Approved & Paid'
                                  : ticket.status === 'rejected'
                                  ? 'Declined'
                                  : 'Waiting'}
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-white bg-[#18181D] border border-[#282830] px-2 py-0.5 rounded-md">
                              {ticket.cryptoCurrency} · {ticket.cryptoNetwork}
                            </span>
                          </div>

                          <div className="text-left sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-1">
                            <span className="text-base font-bold text-white tabular-nums">
                              +${ticket.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} USD
                            </span>
                            <span className="text-[10px] text-[#71717A] font-mono">
                              {formatMadridDateTime(ticket.createdAt, { includeZone: true })}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[#121216] border border-[#1E1E24] rounded-lg p-3">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[#71717A] block">
                              Sent By
                            </span>
                            <span className="text-white font-medium block truncate">
                              {ticket.userName || userById[ticket.userId]?.fullName || 'User'}
                            </span>
                            <span className="text-[11px] text-[#8E8E93] font-mono block truncate">
                              {ticket.userEmail || userById[ticket.userId]?.email || ticket.userId}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[#71717A] block">
                              Sent To Your Wallet
                            </span>
                            <span className="text-[11px] text-[#D4D4D8] font-mono block truncate">
                              {ticket.cryptoAddress || '—'}
                            </span>
                          </div>
                        </div>

                        {ticket.txHash && (
                          <div className="flex items-center justify-between gap-2 bg-[#121216] border border-[#1E1E24] rounded-lg px-3 py-2">
                            <div className="min-w-0 flex-1">
                              <span className="text-[10px] uppercase tracking-wider text-[#71717A] block">
                                Transaction ID / Proof
                              </span>
                              <span className="text-[11px] font-mono text-white truncate block">
                                {ticket.txHash}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyTx(ticket.transactionId, ticket.txHash || '')}
                              className="px-2.5 py-1 rounded-lg bg-[#1A1A20] hover:bg-[#24242D] border border-[#2C2C36] text-[11px] text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              {copiedTxId === ticket.transactionId ? (
                                <>
                                  <Check className="w-3 h-3 text-[#4ADE80]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        <div className="pt-1 flex flex-col gap-2">
                          {ticket.status === 'pending' && isDeclining ? (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={declineReason}
                                onChange={(e) => setDeclineReason(e.target.value)}
                                placeholder="Why are you declining? (optional)"
                                className="flex-1 bg-[#0A0A0D] border border-[#2A2A34] focus:border-white rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-[#52525B] focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeclineTicket(ticket)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? 'Declining...' : 'Yes, Decline'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setDeclineTargetId(null);
                                    setDeclineReason('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#18181D] text-[#A1A1AA] hover:text-white text-xs font-medium cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                {confirmDeleteKey === delKey ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busyDeleteKey === delKey}
                                      onClick={() => handleConfirmDeleteRecord('depositTickets', ticket.transactionId)}
                                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Yes, Delete Ticket
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKey(null)}
                                      className="px-2 py-1 rounded-lg bg-[#18181D] text-[#A1A1AA] text-[11px] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(delKey)}
                                    className="px-2.5 py-1 rounded-lg bg-[#141418] hover:bg-rose-500/15 border border-[#24242C] text-[11px] text-[#71717A] hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Delete Ticket</span>
                                  </button>
                                )}

                                {ticket.userId &&
                                  ticket.userId !== firebaseUser.uid &&
                                  !isSystemExcludedEmail(ticket.userEmail || userById[ticket.userId]?.email) && (() => {
                                    const delUserKey = `deleteUserTicket:${ticket.transactionId}`;
                                    const payerEmail = ticket.userEmail || userById[ticket.userId]?.email;
                                    const payerName = ticket.userName || userById[ticket.userId]?.fullName;
                                    return confirmDeleteKey === delUserKey ? (
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={busyDeleteKey === delUserKey}
                                          onClick={() =>
                                            handleDeletePayerUser({
                                              confirmKey: delUserKey,
                                              userId: ticket.userId,
                                              email: payerEmail,
                                              fullName: payerName,
                                              source: 'tickets',
                                            })
                                          }
                                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                        >
                                          {busyDeleteKey === delUserKey ? 'Deleting User...' : 'Yes, Delete User'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busyDeleteKey === delUserKey}
                                          onClick={() => setConfirmDeleteKey(null)}
                                          className="px-2 py-1 rounded-lg bg-[#18181D] text-[#A1A1AA] text-[11px] cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteKey(delUserKey)}
                                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-[11px] font-medium text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                                        title="Delete this payer account and all their records"
                                      >
                                        <UserX className="w-3 h-3" />
                                        <span>Delete User</span>
                                      </button>
                                    );
                                  })()}
                              </div>

                              {ticket.status === 'pending' && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setDeclineTargetId(ticket.transactionId);
                                      setDeclineReason('');
                                    }}
                                    className="px-3.5 py-1.5 rounded-lg bg-[#18181D] hover:bg-rose-500/15 border border-[#2A2A34] hover:border-rose-500/40 text-xs font-semibold text-[#D4D4D8] hover:text-rose-300 transition cursor-pointer disabled:opacity-50"
                                  >
                                    Decline
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleApproveTicket(ticket)}
                                    className="px-4 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{isBusy ? 'Adding Funds...' : 'Approve & Add Funds'}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: USERS, ADMINS & RECENT ADMIN ACTIVITY                      */}
        {/* ================================================================= */}
        {directoryTab === 'users' && (
          <div className="space-y-6">
            <section className="bg-[#121215] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#1E1E24]">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Manage Users &amp; Admins ({users.length})
                  </h2>
                  <p className="text-xs text-[#8E8E93] mt-0.5">
                    Make or remove admins, pause accounts, or add and remove money quietly without creating any history logs.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name or email..."
                      className="bg-[#0A0A0D] border border-[#22222A] focus:border-white rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#52525B] focus:outline-none"
                    />
                  </div>
                  <div className="inline-flex bg-[#0A0A0D] p-1 rounded-xl border border-[#22222A]">
                    {(
                      [
                        { key: 'all', label: 'All' },
                        { key: 'admins', label: 'Admins' },
                        { key: 'suspended', label: 'Paused' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setUserRoleFilter(f.key)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          userRoleFilter === f.key ? 'bg-white text-black' : 'text-[#8E8E93] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {userActionFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    userActionFeedback.type === 'success'
                      ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                      : 'bg-[#261414] border-[#5B2525] text-red-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{userActionFeedback.text}</span>
                </div>
              )}

              {visibleUsers.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0C0C0F] border border-[#22222A] rounded-xl px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmBulkDelete(false);
                        const deletableUids = visibleUsers
                          .filter((u) => u.uid !== firebaseUser.uid && !isSystemExcludedEmail(u.email))
                          .slice(0, 50)
                          .map((u) => u.uid);
                        const allPicked =
                          deletableUids.length > 0 &&
                          deletableUids.every((id) => selectedUserUids.includes(id));
                        setSelectedUserUids(allPicked ? [] : deletableUids);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2C2C34] text-[11px] font-medium text-white cursor-pointer"
                    >
                      {selectedUserUids.length > 0 ? 'Toggle Visible Selection' : 'Select Visible (up to 50)'}
                    </button>
                    {selectedUserUids.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserUids([]);
                          setConfirmBulkDelete(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#141418] text-[11px] text-[#A1A1AA] hover:text-white cursor-pointer"
                      >
                        Clear ({selectedUserUids.length})
                      </button>
                    )}
                  </div>

                  {selectedUserUids.length > 0 && (
                    <div className="flex items-center gap-2">
                      {confirmBulkDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={busyBulkDelete}
                            onClick={handleBulkDeleteSelected}
                            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {busyBulkDelete
                              ? 'Deleting Selected...'
                              : `Confirm Delete ${selectedUserUids.length} Account${selectedUserUids.length === 1 ? '' : 's'}`}
                          </button>
                          <button
                            type="button"
                            disabled={busyBulkDelete}
                            onClick={() => setConfirmBulkDelete(false)}
                            className="px-2.5 py-1 rounded-lg bg-[#18181D] text-[#A1A1AA] text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(true)}
                          className="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Selected ({selectedUserUids.length})</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                {visibleUsers.map((u) => {
                  const isUsrAdmin = Boolean(u.isAdmin || u.isadmin || u.role === 'admin');
                  const isSuspended = u.accountStatus === 'suspended';
                  const uw = walletsMap[u.uid];
                  const isBusy = busyUserId === u.uid;
                  const isBalOpen = balanceTargetUid === u.uid;
                  const canDeleteRow = u.uid !== firebaseUser.uid && !isSystemExcludedEmail(u.email);
                  const isRowSelected = selectedUserUids.includes(u.uid);

                  return (
                    <div
                      key={u.uid}
                      className={`bg-[#0C0C0F] border rounded-xl p-4 space-y-3 ${
                        isRowSelected ? 'border-rose-500/50' : 'border-[#22222A]'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {canDeleteRow && (
                            <input
                              type="checkbox"
                              checked={isRowSelected}
                              onChange={() => toggleSelectUserForBulk(u.uid)}
                              aria-label={`Select ${u.fullName || u.email}`}
                              className="mt-0.5 h-4 w-4 rounded border-[#32323D] bg-[#141418] accent-rose-500 cursor-pointer shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-white">
                                {u.fullName || 'User'}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  isUsrAdmin
                                    ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                                    : 'bg-[#18181D] border-[#282832] text-[#A1A1AA]'
                                }`}
                              >
                                {isUsrAdmin ? 'ADMIN' : 'USER'}
                              </span>
                              {isSuspended && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300">
                                  PAUSED
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-[#8E8E93] truncate mt-0.5">
                              {u.email}
                            </div>
                            <div className="text-[11px] font-mono text-[#D4D4D8] mt-1 flex flex-wrap items-center gap-3">
                              <span>Available: ${(uw?.availableBalance ?? 0).toLocaleString()}</span>
                              <span>Locked: ${(uw?.reservedBalance ?? 0).toLocaleString()}</span>
                              <span className="text-[#4ADE80]">
                                Real Deposited: ${(realDepositedByUser[u.uid] ?? 0).toLocaleString()}
                              </span>
                              {(uw?.totalDeposited ?? 0) > (realDepositedByUser[u.uid] ?? 0) + 0.01 && (
                                <span className="text-[10px] font-sans font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
                                  Wallet Total ${(uw?.totalDeposited ?? 0).toLocaleString()} (Includes Balance Edit)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleUserAdmin(u)}
                            className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                              isUsrAdmin
                                ? 'bg-[#18181D] border-[#2C2C36] text-amber-300 hover:bg-[#22222A]'
                                : 'bg-[#121D28] border-sky-500/30 text-sky-300 hover:bg-sky-500/20'
                            }`}
                          >
                            {isUsrAdmin ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            <span>{isUsrAdmin ? 'Remove Admin' : 'Make Admin'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleUserSuspend(u)}
                            className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                              isSuspended
                                ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                                : 'bg-[#18181D] border-[#2C2C36] text-rose-300 hover:bg-rose-500/15'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{isSuspended ? 'Unpause' : 'Pause Account'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setBalanceTargetUid(isBalOpen ? null : u.uid);
                              setBalanceAmount('');
                              setBalanceNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#18181D] hover:bg-[#22222A] border border-[#2C2C36] text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <DollarSign className="w-3.5 h-3.5 text-[#4ADE80]" />
                            <span>Edit Balance</span>
                          </button>

                          {u.uid !== firebaseUser.uid && !isSystemExcludedEmail(u.email) && (() => {
                            const delUserRowKey = `deleteUserRow:${u.uid}`;
                            return confirmDeleteKey === delUserRowKey ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyDeleteKey === delUserRowKey}
                                  onClick={() =>
                                    handleDeletePayerUser({
                                      confirmKey: delUserRowKey,
                                      userId: u.uid,
                                      email: u.email,
                                      fullName: u.fullName,
                                      source: 'users',
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {busyDeleteKey === delUserRowKey ? 'Deleting...' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyDeleteKey === delUserRowKey}
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#18181D] text-[#A1A1AA] text-[11px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteKey(delUserRowKey)}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isUsrAdmin ? 'Delete Admin' : 'Delete User'}</span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      {isBalOpen && (
                        <div className="pt-3 border-t border-[#1D1D23] grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end">
                          <div>
                            <label className="text-[10px] text-[#71717A] block mb-1">What to Do</label>
                            <select
                              value={balanceMode}
                              onChange={(e) => setBalanceMode(e.target.value as 'credit' | 'debit')}
                              className="w-full bg-[#09090B] border border-[#26262E] rounded-lg px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="credit">Add Money (+)</option>
                              <option value="debit">Take Out (-)</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-[#71717A] block mb-1">Which Balance</label>
                            <select
                              value={balanceField}
                              onChange={(e) =>
                                setBalanceField(e.target.value as 'availableBalance' | 'reservedBalance')
                              }
                              className="w-full bg-[#09090B] border border-[#26262E] rounded-lg px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="availableBalance">Available</option>
                              <option value="reservedBalance">Locked</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-[#71717A] block mb-1">Amount ($)</label>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={balanceAmount}
                              onChange={(e) => setBalanceAmount(e.target.value)}
                              placeholder="100.00"
                              className="w-full bg-[#09090B] border border-[#26262E] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-[#71717A] block mb-1">Message to User (Optional)</label>
                            <input
                              type="text"
                              value={balanceNote}
                              onChange={(e) => setBalanceNote(e.target.value)}
                              placeholder="Only sent if Send Alert is checked"
                              className="w-full bg-[#09090B] border border-[#26262E] rounded-lg px-2.5 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A1A1AA] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={balanceNotify}
                                onChange={(e) => setBalanceNotify(e.target.checked)}
                              />
                              <span>Send Alert</span>
                            </label>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleExecuteSilentBalance(u)}
                              className="px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Recent Admin Activity */}
            <section className="bg-[#121215] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E1E24]">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Recent Admin Activity
                  </h2>
                  <p className="text-xs text-[#8E8E93] mt-0.5">
                    See what admins and users are doing on the site right now.
                  </p>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search activity..."
                    className="bg-[#0A0A0D] border border-[#22222A] focus:border-white rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#52525B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
                {visibleAuditLogs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#71717A]">No recent activity yet.</div>
                ) : (
                  visibleAuditLogs.slice(0, 60).map((log) => {
                    const actor = userById[log.actorId];
                    const delKey = `auditLogs:${log.logId}`;
                    return (
                      <div
                        key={log.logId}
                        className="bg-[#0C0C0F] border border-[#1E1E24] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-white">{log.action}</span>
                            <span className="text-[10px] font-mono text-[#8E8E93]">
                              by {actor ? `${actor.fullName} (${actor.email})` : log.actorId}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#71717A] truncate">
                            Item: {log.targetId} · {log.metadata}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-[#71717A]">
                            {formatMadridDateTime(log.timestamp)}
                          </span>
                          {confirmDeleteKey === delKey ? (
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteRecord('auditLogs', log.logId)}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="p-1 rounded hover:bg-rose-500/15 text-[#71717A] hover:text-rose-400 cursor-pointer"
                              title="Delete entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

