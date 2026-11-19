import React, { useState } from 'react';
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
} from 'lucide-react';
import {
  ALL_INVESTMENT_PLANS,
  calculateInvestmentReturn,
  QUANTUM_FAQS,
} from '../services/financialEngine.ts';
import { InvestmentPlan } from '../types/index.ts';
import { useAuth } from '../context/AuthContext.tsx';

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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
          <div
            onClick={() => handleNavClick('landing')}
            className="flex items-center gap-3 cursor-pointer group select-none"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-8 w-auto rounded-lg object-contain border border-[#2E2E34] transition group-hover:border-white/40"
            />
            <div>
              <span className="font-bold text-sm tracking-tight text-white block">
                INDEXA CAPITAL
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[#71717A] block font-medium">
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

          <div className="flex items-center gap-2">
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
              className="text-xs bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-3.5 sm:px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <span>Get Started</span>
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
