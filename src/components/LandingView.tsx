import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  Menu,
  X,
  ShieldCheck,
  Clock,
  Layers,
  Users,
  Calculator,
  Check,
  MapPin,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  DEFAULT_PLANS,
  OFFICIAL_CRYPTO_WALLETS,
  calculateInvestmentReturn,
} from '../services/financialEngine.ts';
import heroArchitectureImg from '../assets/images/hero_wealth_architecture.webp';
import custodyHardwareImg from '../assets/images/custody_hardware_vault.webp';
import treasuryDeskImg from '../assets/images/treasury_ledger_desk.webp';
import { useMadridServerClock } from '../utils/serverTime.ts';

interface LandingViewProps {
  onEnterApp: () => void;
  onOpenPlans: (planId?: string) => void;
  onNavigatePage: (tab: string) => void;
  onOpenAuth?: (mode?: 'login' | 'register') => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onEnterApp,
  onOpenPlans,
  onNavigatePage,
  onOpenAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const madridClock = useMadridServerClock();

  // Interactive Yield Calculator State
  const [selectedPlanId, setSelectedPlanId] = useState<string>(DEFAULT_PLANS[0].planId);
  const [calcAmountInput, setCalcAmountInput] = useState<string>('2500');

  const selectedPlan = useMemo(
    () => DEFAULT_PLANS.find((p) => p.planId === selectedPlanId) || DEFAULT_PLANS[0],
    [selectedPlanId]
  );

  const parsedCalcAmount = useMemo(() => {
    const num = Number(calcAmountInput);
    if (!Number.isFinite(num) || num <= 0) return selectedPlan.minimumAmount;
    return num;
  }, [calcAmountInput, selectedPlan.minimumAmount]);

  const calcResult = useMemo(
    () => calculateInvestmentReturn(parsedCalcAmount, selectedPlan),
    [parsedCalcAmount, selectedPlan]
  );

  const handlePrimaryAuth = (mode: 'login' | 'register' = 'register') => {
    setMobileMenuOpen(false);
    if (firebaseUser) {
      onEnterApp();
    } else if (onOpenAuth) {
      onOpenAuth(mode);
    } else {
      onNavigatePage('auth');
    }
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0A0B] text-[#F4F4F5] font-sans selection:bg-white/20 selection:text-white">
      {/* Three-Zone Institutional Top Bar */}
      <header className="sticky top-0 z-50 w-full bg-[#0A0A0B]/92 backdrop-blur-md border-b border-[#1E1E22] pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Lockup */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
          >
            <img
              src="/logo-thumb.webp"
              alt="Indexa Capital"
              width={32}
              height={32}
              decoding="async"
              className="h-8 w-8 rounded-lg object-cover border border-[#2A2A32]"
            />
            <span className="font-bold text-sm tracking-tight text-white">
              INDEXA CAPITAL
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#A1A1AA]">
            <button
              type="button"
              onClick={() => scrollToSection('plans')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Plans
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('calculator')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Yield Calculator
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('custody')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Custody
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('roadmap')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Roadmap
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('referral-partner')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Partners
            </button>
          </nav>

          {/* Zone 3: Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handlePrimaryAuth(firebaseUser ? 'login' : 'login')}
              className="hidden sm:inline-flex text-xs font-medium text-[#D4D4D8] hover:text-white px-2.5 py-2 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {firebaseUser ? 'Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => (firebaseUser ? onEnterApp() : handlePrimaryAuth('register'))}
              className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-semibold px-4 py-2 rounded-xl text-xs transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-95"
            >
              <span>{firebaseUser ? 'Open Vault' : 'Get Started'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="md:hidden p-2 rounded-xl bg-[#141418] border border-[#24242A] text-white hover:bg-[#1C1C22] transition cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#1E1E22] bg-[#0A0A0B] px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => scrollToSection('plans')}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition cursor-pointer"
            >
              Investment Plans
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('calculator')}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition cursor-pointer"
            >
              Yield Calculator
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('custody')}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition cursor-pointer"
            >
              Custody &amp; Security
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigatePage('roadmap');
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition cursor-pointer"
            >
              Execution Roadmap
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigatePage('about');
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition cursor-pointer"
            >
              About Indexa Capital
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigatePage('referral-partner');
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition cursor-pointer"
            >
              Referral Partner
            </button>
            <div className="pt-2 border-t border-[#1E1E22] flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePrimaryAuth('login')}
                className="flex-1 text-center py-2.5 rounded-xl border border-[#282830] text-xs font-semibold text-white hover:bg-[#141418] transition cursor-pointer"
              >
                {firebaseUser ? 'Dashboard' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => handlePrimaryAuth('register')}
                className="flex-1 text-center py-2.5 rounded-xl bg-[#EAEAEA] text-[#0A0A0B] text-xs font-bold hover:bg-white transition cursor-pointer"
              >
                Create Account
              </button>
            </div>
          </div>
        )}
      </header>

      {/* HERO SECTION: INSTITUTIONAL DIGITAL ASSET TREASURY */}
      <section className="relative overflow-hidden border-b border-[#1E1E22] bg-[#0A0A0B]">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left Editorial Proposition */}
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#A1A1AA]">
                <span className="text-[#4ADE80] font-semibold">Indexa Capital</span>
                <span aria-hidden="true">·</span>
                <span>Fixed-Term Crypto Custody</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#E4E4E7]">5% Daily Yield</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-white tracking-tight leading-[1.06] [text-wrap:balance]">
                Institutional Crypto Yield Built for Fixed-Term Precision.
              </h1>

              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed max-w-xl">
                Allocate digital assets into structured 10, 20, 30, or 40-day contracts earning 5% daily returns. Fund directly across 7 verified blockchain networks with automated 24-hour settlement and zero withdrawal surcharges.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenPlans()}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-3 rounded-xl text-xs sm:text-sm transition inline-flex items-center gap-2 shadow-lg cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  <span>Start Investing</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('calculator')}
                  className="bg-[#131317] hover:bg-[#1B1B21] text-white border border-[#27272F] font-semibold px-5 py-3 rounded-xl text-xs sm:text-sm transition inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Calculator className="w-4 h-4 text-[#A1A1AA]" />
                  <span>Calculate Returns</span>
                </button>
              </div>
            </div>

            {/* Right Architectural Visual Anchor */}
            <div className="lg:col-span-6 flex">
              <div className="relative w-full min-h-[260px] sm:min-h-[340px] lg:h-full rounded-2xl overflow-hidden border border-[#222228] bg-[#111114] shadow-2xl">
                <img
                  src={heroArchitectureImg}
                  alt="Indexa Capital headquarters digital wealth office in Madrid"
                  width={1080}
                  height={603}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B]/95 via-[#0A0A0B]/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#A1A1AA]">
                      Treasury Settlement Desk · Madrid HQ
                    </p>
                    <p className="text-sm sm:text-base font-semibold text-white mt-0.5">
                      Automated 24-Hour Cycle Accounting
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] mt-1 inline-flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-[#4ADE80] shrink-0" />
                      <span>Calle Serrano 213, 1°, B1, Madrid, Madrid 28016, ES</span>
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <span className="text-xs font-mono tabular-nums text-[#4ADE80] block">
                      5.00% Daily · Multi-Chain
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA] block mt-0.5">
                      Server Time: {madridClock.time} {madridClock.zoneAbbr}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Institutional Key Metrics Strip */}
          <div className="mt-10 lg:mt-14 pt-8 border-t border-[#1E1E22] grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums">
                5.00%
              </p>
              <p className="text-xs text-[#8E8E93] mt-1">
                Daily return rate credited every 24 hours
              </p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums">
                10 – 40 Days
              </p>
              <p className="text-xs text-[#8E8E93] mt-1">
                Four structured fixed-term plan durations
              </p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums">
                7 Networks
              </p>
              <p className="text-xs text-[#8E8E93] mt-1">
                BTC, ETH, USDT (TRC20/ERC20), SOL, TRX, DOGE
              </p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-bold text-[#4ADE80] font-mono tabular-nums">
                5% / 3% / 1%
              </p>
              <p className="text-xs text-[#8E8E93] mt-1">
                Multi-tier referral &amp; partner commissions
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* OFFICIAL INVESTMENT PLANS */}
      <section id="plans" className="py-16 lg:py-24 border-b border-[#1E1E22] bg-[#0C0C0E]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#4ADE80] tracking-wide">
                01. Fixed-Term Plans
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight [text-wrap:balance]">
                Transparent Capital Tiers From $50 to Unlimited.
              </h2>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Every plan generates 5% daily profit on your allocated principal, paid automatically each cycle until maturity when full capital returns to your balance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPlans()}
              className="text-xs font-semibold text-white hover:text-[#4ADE80] transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Compare All Plans</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {DEFAULT_PLANS.map((plan, index) => {
              const totalReturnPercent = 100 + plan.totalRoiPercent;
              const isUnlimited = plan.maximumAmount >= 10000000;
              return (
                <div
                  key={plan.planId}
                  className="bg-[#121215] border border-[#222228] hover:border-[#3A3A44] rounded-2xl p-6 flex flex-col justify-between transition"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#8E8E93] mb-3">
                      <span className="font-mono tabular-nums">0{index + 1}</span>
                      <span>{plan.durationDays} Days · {plan.cyclesTotal} Payouts</span>
                    </div>

                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {plan.name}
                    </h3>

                    <div className="mt-4 pb-4 border-b border-[#1E1E24] flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-[#4ADE80] font-mono tabular-nums">
                        {plan.dailyRate}%
                      </span>
                      <span className="text-xs text-[#A1A1AA]">daily for {plan.cyclesTotal} times</span>
                    </div>

                    <dl className="mt-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#8E8E93]">Minimum</dt>
                        <dd className="font-mono tabular-nums font-semibold text-white">
                          ${plan.minimumAmount.toLocaleString()}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#8E8E93]">Maximum</dt>
                        <dd className="font-mono tabular-nums font-semibold text-white">
                          {isUnlimited ? 'Unlimited' : `$${plan.maximumAmount.toLocaleString()}`}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#8E8E93]">Net Profit</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#4ADE80]">
                          +{plan.totalRoiPercent}%
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[#8E8E93]">Total Payout</dt>
                        <dd className="font-mono tabular-nums font-semibold text-white">
                          {totalReturnPercent}%
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenPlans(plan.planId)}
                    className="mt-6 w-full py-2.5 px-4 rounded-xl bg-[#1A1A20] hover:bg-[#EAEAEA] text-white hover:text-[#0A0A0B] border border-[#2C2C35] text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Choose {plan.name}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* INTERACTIVE YIELD CALCULATOR */}
      <section id="calculator" className="py-16 lg:py-24 border-b border-[#1E1E22] bg-[#0A0A0B]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold text-[#4ADE80] tracking-wide">
                02. Return Projection
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight [text-wrap:balance]">
                Preview Exact Daily &amp; Maturity Returns Before Depositing.
              </h2>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Select a fixed-term plan and enter your deposit amount to calculate your exact 24-hour payouts, net earnings, and capital returned upon completion.
              </p>

              <div className="pt-2 space-y-2.5 text-xs text-[#D4D4D8]">
                <div className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>Daily 5% profit unlocks directly to your withdrawable balance</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>Full initial principal released cleanly at contract maturity</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>Zero platform management or withdrawal surcharges</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#121215] border border-[#222228] rounded-2xl p-6 sm:p-8 space-y-6">
              {/* Plan Selector Tabs */}
              <div>
                <span className="text-xs text-[#8E8E93] block mb-2.5 font-medium">
                  Select Plan Cycle
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DEFAULT_PLANS.map((plan) => {
                    const active = plan.planId === selectedPlan.planId;
                    return (
                      <button
                        key={plan.planId}
                        type="button"
                        onClick={() => {
                          setSelectedPlanId(plan.planId);
                          if (parsedCalcAmount < plan.minimumAmount) {
                            setCalcAmountInput(String(plan.minimumAmount));
                          }
                        }}
                        className={`px-3 py-2.5 rounded-xl text-xs font-semibold transition border cursor-pointer text-left ${
                          active
                            ? 'bg-[#EAEAEA] text-[#0A0A0B] border-[#EAEAEA]'
                            : 'bg-[#17171B] text-[#A1A1AA] hover:text-white border-[#26262E]'
                        }`}
                      >
                        <span className="block truncate">{plan.name}</span>
                        <span
                          className={`text-[11px] font-mono tabular-nums block mt-0.5 ${
                            active ? 'text-[#0A0A0B]/75' : 'text-[#71717A]'
                          }`}
                        >
                          {plan.durationDays} Days
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Principal Input */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="landing-calc-amount" className="text-[#D4D4D8] font-medium">
                    Allocation Amount (USD)
                  </label>
                  <span className="text-[#8E8E93] font-mono tabular-nums">
                    Min ${selectedPlan.minimumAmount.toLocaleString()}
                    {selectedPlan.maximumAmount < 10000000
                      ? ` · Max $${selectedPlan.maximumAmount.toLocaleString()}`
                      : ' · Unlimited Max'}
                  </span>
                </div>
                <input
                  id="landing-calc-amount"
                  type="number"
                  min={selectedPlan.minimumAmount}
                  step="50"
                  value={calcAmountInput}
                  onChange={(e) => setCalcAmountInput(e.target.value)}
                  className="w-full min-h-[48px] bg-[#0B0B0D] border border-[#282830] focus:border-white rounded-xl px-4 py-3 text-base font-mono font-bold text-white focus:outline-none transition tabular-nums"
                />
              </div>

              {/* Computed Output Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#1E1E24]">
                <div className="bg-[#0D0D10] border border-[#1E1E24] rounded-xl p-4">
                  <p className="text-xs text-[#8E8E93]">Daily Profit (5%)</p>
                  <p className="text-xl font-bold text-white font-mono tabular-nums mt-1">
                    ${calcResult.dailyProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="bg-[#0D0D10] border border-[#1E1E24] rounded-xl p-4">
                  <p className="text-xs text-[#8E8E93]">
                    Net Profit ({selectedPlan.durationDays}d)
                  </p>
                  <p className="text-xl font-bold text-[#4ADE80] font-mono tabular-nums mt-1">
                    +${calcResult.totalProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="bg-[#0D0D10] border border-[#1E1E24] rounded-xl p-4">
                  <p className="text-xs text-[#8E8E93]">Total Maturity Return</p>
                  <p className="text-xl font-bold text-white font-mono tabular-nums mt-1">
                    ${calcResult.totalMaturityPayout.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenPlans(selectedPlan.planId)}
                className="w-full py-3 px-5 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                <span>Allocate Under {selectedPlan.name}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* CUSTODY & INFRASTRUCTURE SECTION (EDITORIAL SPLIT + PHOTOGRAPHY) */}
      <section id="custody" className="py-16 lg:py-24 border-b border-[#1E1E22] bg-[#0C0C0E]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 lg:space-y-24">
          {/* Split 1: Hardware Custody & Deposit Verification */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex">
              <div className="w-full min-h-[260px] lg:h-full rounded-2xl overflow-hidden border border-[#222228] bg-[#121215]">
                <img
                  src={custodyHardwareImg}
                  alt="Titanium cryptographic custody module on dark slate surface"
                  width={920}
                  height={687}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold text-[#4ADE80] tracking-wide">
                03. Security &amp; Custody
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight [text-wrap:balance]">
                Zero-Trust Deposit Verification &amp; Multi-Chain Wallets.
              </h2>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Every inbound deposit requires cryptographic transaction hash (TXID) submission and confirmation before funds are credited. Accounts remain protected with private device PIN locking after 15 minutes of inactivity.
              </p>

              <div className="border-t border-[#1E1E24] divide-y divide-[#1E1E24]">
                <div className="py-3.5 flex items-start gap-3.5">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-white">
                      Confirmed On-Chain Funding
                    </h3>
                    <p className="text-xs text-[#8E8E93] mt-0.5">
                      Supports Bitcoin, Ethereum, USDT (TRC20 &amp; ERC20), Solana, Tron, and Dogecoin.
                    </p>
                  </div>
                </div>
                <div className="py-3.5 flex items-start gap-3.5">
                  <Clock className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-semibold text-white">
                      24-Hour Automated Payout Engine
                    </h3>
                    <p className="text-xs text-[#8E8E93] mt-0.5">
                      Each active plan tracks daily payout windows independently and credits yields on schedule.
                    </p>
                  </div>
                </div>
              </div>

              {/* Clean Supported Networks Strip (Unboxed Typography) */}
              <div className="pt-1">
                <p className="text-[11px] text-[#71717A] mb-2">Supported Custody Networks</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-[#D4D4D8]">
                  {OFFICIAL_CRYPTO_WALLETS.map((w) => (
                    <span key={w.id} className="whitespace-nowrap">
                      {w.symbol}
                      <span className="text-[#71717A] font-sans ml-1">
                        ({w.id === 'usdt_trc20' ? 'TRC20' : w.id === 'usdt_erc20' ? 'ERC20' : w.name})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Split 2: Quantitative Treasury Desk & Partner Network */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold text-[#4ADE80] tracking-wide">
                04. Partner Network
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight [text-wrap:balance]">
                3-Tier Referral Commissions Paid on Approved Allocations.
              </h2>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Grow your partner network with your dedicated referral link. Earn 5% on direct Tier 1 invites, 3% on Tier 2 partners, and 1% on Tier 3 volume directly inside your portfolio ledger.
              </p>

              <div className="grid grid-cols-3 gap-4 pt-2 border-t border-[#1E1E24]">
                <div>
                  <p className="text-2xl font-bold text-[#4ADE80] font-mono tabular-nums">5%</p>
                  <p className="text-xs text-[#8E8E93] mt-0.5">Tier 1 Direct</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-white font-mono tabular-nums">3%</p>
                  <p className="text-xs text-[#8E8E93] mt-0.5">Tier 2 Network</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-white font-mono tabular-nums">1%</p>
                  <p className="text-xs text-[#8E8E93] mt-0.5">Tier 3 Extended</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigatePage('referral-partner')}
                  className="bg-[#18181D] hover:bg-[#222229] text-white border border-[#2A2A34] font-semibold px-5 py-2.5 rounded-xl text-xs transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#4ADE80]" />
                  <span>Explore Partner Program</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('about')}
                  className="text-xs font-semibold text-[#A1A1AA] hover:text-white transition inline-flex items-center gap-1.5 cursor-pointer px-2 py-2"
                >
                  <span>About Indexa Capital</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 flex">
              <div className="w-full min-h-[260px] lg:h-full rounded-2xl overflow-hidden border border-[#222228] bg-[#121215]">
                <img
                  src={treasuryDeskImg}
                  alt="Quantitative market analysis desk at Indexa Capital"
                  width={920}
                  height={687}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CONVERSION BAND */}
      <section className="py-16 lg:py-20 bg-[#0A0A0B] border-b border-[#1E1E22]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#8E8E93]">
            <Layers className="w-4 h-4 text-[#4ADE80]" />
            <span>Indexa Capital · Persistent Mobile &amp; Desktop Vault</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight [text-wrap:balance]">
            Open Your Account in Under a Minute.
          </h2>
          <p className="text-sm sm:text-base text-[#A1A1AA] max-w-xl mx-auto leading-relaxed">
            Access live plan settlements, instant deposit tracking, and direct crypto withdrawals from your browser or installed mobile app.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => handlePrimaryAuth('register')}
              className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-3 rounded-xl text-xs sm:text-sm transition inline-flex items-center gap-2 shadow-xl cursor-pointer active:scale-95"
            >
              <span>Create Free Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handlePrimaryAuth('login')}
              className="bg-[#141418] hover:bg-[#1C1C22] text-white border border-[#282830] font-semibold px-6 py-3 rounded-xl text-xs sm:text-sm transition cursor-pointer"
            >
              Sign In
            </button>
          </div>
          <div className="pt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[#8E8E93]">
            <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
              <Mail className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>Official Desk Email:</span>
            </span>
            <a
              href="mailto:support@indexacapitaltrades.com"
              className="text-white hover:text-[#4ADE80] font-medium transition underline-offset-4 hover:underline"
            >
              support@indexacapitaltrades.com
            </a>
            <span className="text-[#2A2A32]" aria-hidden="true">·</span>
            <a
              href="mailto:info@indexacapitaltrades.com"
              className="text-white hover:text-[#4ADE80] font-medium transition underline-offset-4 hover:underline"
            >
              info@indexacapitaltrades.com
            </a>
          </div>
        </div>
      </section>

      {/* QUIET INSTITUTIONAL FOOTER */}
      <footer className="bg-[#070709] py-8 px-4 sm:px-6 lg:px-8 text-xs text-[#71717A] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(4rem+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-7xl mx-auto flex flex-col gap-5">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
              <span className="whitespace-nowrap">
                © 2026 Indexa Capital · indexacapitaltrades.com
              </span>
              <span className="hidden sm:inline text-[#2A2A32]" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                <MapPin className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                <span>Headquarters: Calle Serrano 213, 1°, B1, Madrid, Madrid 28016, ES</span>
              </span>
              <span className="hidden sm:inline text-[#2A2A32]" aria-hidden="true">|</span>
              <span className="font-mono tabular-nums text-[#8E8E93]">
                Madrid Time: {madridClock.shortTime} {madridClock.zoneAbbr}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => scrollToSection('plans')}
              className="hover:text-white transition cursor-pointer"
            >
              Plans
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('roadmap')}
              className="hover:text-white transition cursor-pointer"
            >
              Execution Roadmap
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('about')}
              className="hover:text-white transition cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('referral-partner')}
              className="hover:text-white transition cursor-pointer"
            >
              Referral Partner
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('privacy')}
              className="hover:text-white transition cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('terms')}
              className="hover:text-white transition cursor-pointer"
            >
              Terms of Service
            </button>
          </div>
          </div>
          <div className="pt-4 border-t border-[#16161B] flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-[11px] text-[#A1A1AA]">
            <a
              href="mailto:support@indexacapitaltrades.com"
              className="inline-flex items-center gap-1.5 hover:text-white transition"
            >
              <Mail className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>Support: support@indexacapitaltrades.com</span>
            </a>
            <a
              href="mailto:info@indexacapitaltrades.com"
              className="inline-flex items-center gap-1.5 hover:text-white transition"
            >
              <Mail className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>General Inquiries: info@indexacapitaltrades.com</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
