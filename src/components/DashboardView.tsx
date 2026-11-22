import React, { useState, useEffect, useRef } from 'react';
import {
  Eye,
  EyeOff,
  Users,
  Clock,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  Layers,
  Send,
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Investment } from '../types/index.ts';
import {
  computeLivePlanTelemetry,
  formatCountdownDuration,
  syncDueUserInvestments,
} from '../services/financialEngine.ts';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { UserAvatar } from './AvatarIcons.tsx';
import { formatMadridDate, getServerNowMs, useMadridServerClock } from '../utils/serverTime.ts';

interface DashboardViewProps {
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onOpenInvest: (planId?: string) => void;
  setActiveTab: (tab: string) => void;
  onSelectInvestment: (inv: Investment) => void;
}

interface PlanBlendTheme {
  cardSurface: string;
  barCompleted: string;
  barActive: string;
  divider: string;
  accentText: string;
}

function getPlanBlendTheme(planId?: string, planName?: string): PlanBlendTheme {
  const key = `${planId || ''} ${planName || ''}`.toLowerCase();

  if (key.includes('lite')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#0F254E] via-[#1B1D42] to-[#11131D] border-[#335CAD]/70 hover:border-[#5687EB] shadow-[inset_0_1px_0_rgba(96,165,250,0.22)]',
      barCompleted: 'bg-gradient-to-r from-[#3B82F6] to-[#6366F1]',
      barActive: 'bg-[#60A5FA]/50',
      divider: 'border-[#263C6B]/60',
      accentText: 'text-[#93C5FD]',
    };
  }
  if (key.includes('standard')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#0C2C2A] via-[#112238] to-[#11131A] border-[#257369]/65 hover:border-[#3AB0A0] shadow-[inset_0_1px_0_rgba(52,211,153,0.2)]',
      barCompleted: 'bg-gradient-to-r from-[#10B981] to-[#06B6D4]',
      barActive: 'bg-[#34D399]/45',
      divider: 'border-[#1E4745]/60',
      accentText: 'text-[#6EE7B7]',
    };
  }
  if (key.includes('pro')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#27154A] via-[#182042] to-[#11131A] border-[#5D38A8]/70 hover:border-[#855CE0] shadow-[inset_0_1px_0_rgba(167,139,250,0.22)]',
      barCompleted: 'bg-gradient-to-r from-[#8B5CF6] to-[#3B82F6]',
      barActive: 'bg-[#A78BFA]/50',
      divider: 'border-[#3C296B]/60',
      accentText: 'text-[#C4B5FD]',
    };
  }
  if (key.includes('vip')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#38250B] via-[#271822] to-[#121218] border-[#94651F]/70 hover:border-[#CF9234] shadow-[inset_0_1px_0_rgba(251,191,36,0.22)]',
      barCompleted: 'bg-gradient-to-r from-[#F59E0B] to-[#EC4899]',
      barActive: 'bg-[#FBBF24]/50',
      divider: 'border-[#543A1C]/60',
      accentText: 'text-[#FCD34D]',
    };
  }
  if (key.includes('beginner')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#0D2B47] via-[#14223B] to-[#11131A] border-[#2968A3]/70 hover:border-[#4597E3] shadow-[inset_0_1px_0_rgba(56,189,248,0.22)]',
      barCompleted: 'bg-gradient-to-r from-[#0EA5E9] to-[#6366F1]',
      barActive: 'bg-[#38BDF8]/50',
      divider: 'border-[#204266]/60',
      accentText: 'text-[#7DD3FC]',
    };
  }
  if (key.includes('quantum')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#13224F] via-[#261845] to-[#11131A] border-[#3F55B5]/70 hover:border-[#6A82EB] shadow-[inset_0_1px_0_rgba(129,140,248,0.22)]',
      barCompleted: 'bg-gradient-to-r from-[#3B82F6] to-[#A855F7]',
      barActive: 'bg-[#818CF8]/50',
      divider: 'border-[#2A376E]/60',
      accentText: 'text-[#A5B4FC]',
    };
  }
  if (key.includes('frequency')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#0D2C3D] via-[#13262C] to-[#111318] border-[#256D85]/65 hover:border-[#3BA2C4] shadow-[inset_0_1px_0_rgba(34,211,238,0.2)]',
      barCompleted: 'bg-gradient-to-r from-[#06B6D4] to-[#10B981]',
      barActive: 'bg-[#22D3EE]/45',
      divider: 'border-[#1E4754]/60',
      accentText: 'text-[#67E8F9]',
    };
  }
  if (key.includes('mechanism')) {
    return {
      cardSurface:
        'bg-gradient-to-br from-[#361329] via-[#1C1838] to-[#11131A] border-[#822B5E]/70 hover:border-[#BA4389] shadow-[inset_0_1px_0_rgba(244,114,182,0.2)]',
      barCompleted: 'bg-gradient-to-r from-[#EC4899] to-[#6366F1]',
      barActive: 'bg-[#F472B6]/45',
      divider: 'border-[#4D2242]/60',
      accentText: 'text-[#F9A8D4]',
    };
  }

  return {
    cardSurface:
      'bg-gradient-to-br from-[#12223D] via-[#181A2E] to-[#111318] border-[#2D4B82]/65 hover:border-[#4975C4] shadow-[inset_0_1px_0_rgba(96,165,250,0.18)]',
    barCompleted: 'bg-gradient-to-r from-[#3B82F6] to-[#4ADE80]',
    barActive: 'bg-[#60A5FA]/45',
    divider: 'border-[#243659]/60',
    accentText: 'text-[#93C5FD]',
  };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenDeposit,
  onOpenWithdraw,
  onOpenInvest,
  setActiveTab,
  onSelectInvestment,
}) => {
  const { userProfile, wallet } = useAuth();
  const madridClock = useMadridServerClock();
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [planFilter, setPlanFilter] = useState<'all' | 'active' | 'matured'>('all');
  const [showBalance, setShowBalance] = useState(true);
  const [nowMs, setNowMs] = useState(() => getServerNowMs());
  const lastSyncAttemptRef = useRef(0);

  const currentUid = userProfile?.uid;

  useEffect(() => {
    if (!currentUid || currentUid.startsWith('demo-') || !auth.currentUser) return;

    const invRef = collection(db, 'investments');
    const qInv = query(invRef, where('userId', '==', currentUid));

    const unsubInv = onSnapshot(
      qInv,
      (snap) => {
        const list: Investment[] = [];
        snap.forEach((d) => list.push(d.data() as Investment));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setInvestments(list);
      },
      (err) => {
        console.warn('Investments notice:', err);
      }
    );

    return () => unsubInv();
  }, [currentUid]);

  const activeInvestments = investments.filter((i) => i.status === 'active');
  const completedInvestments = investments.filter((i) => i.status === 'matured');

  // 1-second live telemetry ticker when active plans exist
  useEffect(() => {
    if (activeInvestments.length === 0) return;
    setNowMs(getServerNowMs());
    const timer = window.setInterval(() => {
      setNowMs(getServerNowMs());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeInvestments.length]);

  // Automatically trigger background settlement when a countdown reaches zero
  useEffect(() => {
    if (!currentUid || activeInvestments.length === 0) return;
    const hasDuePlan = activeInvestments.some(
      (inv) => computeLivePlanTelemetry(inv, nowMs).isDueNow
    );
    if (!hasDuePlan) return;

    if (nowMs - lastSyncAttemptRef.current < 10000) return;
    lastSyncAttemptRef.current = nowMs;

    syncDueUserInvestments(currentUid)
      .then((res) => {
        if (res.cyclesSettled > 0) {
          triggerHurrayEffect({
            badge: res.maturedCount > 0 ? 'Plan Completed' : 'Daily Profit Credited',
            title: `+$${res.totalCredited.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Added`,
            subtitle:
              res.maturedCount > 0
                ? `${res.maturedCount} plan${res.maturedCount > 1 ? 's' : ''} finished and returned principal + profit to your balance.`
                : `${res.cyclesSettled} daily plan cycle${res.cyclesSettled > 1 ? 's' : ''} settled automatically.`,
            intensity: res.maturedCount > 0 ? 'grand' : 'standard',
          });
        }
      })
      .catch(() => {});
  }, [currentUid, activeInvestments, nowMs]);

  const usdAvailable = wallet?.availableBalance ?? 0;

  // Order so active plans appear first, followed by completed/other purchased plans (newest first within each group)
  const orderedInvestments = [...investments].sort((a, b) => {
    const aActive = a.status === 'active' ? 0 : 1;
    const bActive = b.status === 'active' ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const visibleInvestments = orderedInvestments.filter((inv) => {
    if (planFilter === 'active') return inv.status === 'active';
    if (planFilter === 'matured') return inv.status === 'matured';
    return true;
  });

  const activeTelemetries = activeInvestments.map((inv) => ({
    inv,
    telemetry: computeLivePlanTelemetry(inv, nowMs),
  }));

  const visibleTelemetries = visibleInvestments.map((inv) => ({
    inv,
    telemetry: computeLivePlanTelemetry(inv, nowMs),
  }));

  const totalLockedPrincipal = activeTelemetries.reduce(
    (sum, item) => sum + item.inv.principal,
    0
  );
  const dailyAccrual = activeTelemetries.reduce(
    (sum, item) => sum + item.telemetry.dailyProfit,
    0
  );
  const liveCycleAccrualTotal = activeTelemetries.reduce(
    (sum, item) => sum + item.telemetry.liveCycleAccrual,
    0
  );
  const settledYieldTotal = investments.reduce(
    (sum, inv) => sum + computeLivePlanTelemetry(inv, nowMs).settledReturns,
    0
  );
  const expectedMaturityTotal = activeTelemetries.reduce(
    (sum, item) => sum + item.telemetry.maturityTotal,
    0
  );
  const overallPortfolioProgress =
    activeTelemetries.length > 0
      ? Math.round(
          (activeTelemetries.reduce((sum, item) => sum + item.telemetry.overallProgressPct, 0) /
            activeTelemetries.length) *
            10
        ) / 10
      : investments.length > 0
        ? 100
        : 0;

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 text-[#F4F4F5]">
      {/* TOP SECTION: Portfolio Value & Available Balance */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            {/* Top Greeting with User Avatar & Madrid Server Time */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2.5">
                <UserAvatar avatarId={userProfile?.avatar} size="sm" />
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm text-[#8E8E93] font-normal">Hi,</span>
                  <span className="text-xs sm:text-sm text-white font-medium capitalize">
                    {userProfile?.fullName || (userProfile?.email ? userProfile.email.split('@')[0] : 'Investor')}
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#8E8E93] inline-flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-[#4ADE80]" />
                <span>Madrid {madridClock.shortTime} {madridClock.zoneAbbr}</span>
              </span>
            </div>

            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] sm:text-xs font-medium text-[#8E8E93] tracking-wider uppercase">
                Available Balance
              </span>
              <button
                onClick={() => setShowBalance(!showBalance)}
                className="text-[#71717A] hover:text-white transition p-0.5 cursor-pointer"
                title={showBalance ? 'Hide balance' : 'Show balance'}
              >
                {showBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight leading-none my-1.5 font-mono tabular-nums break-words sm:break-normal">
              {showBalance ? `$${usdAvailable.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••••••••'}
            </h1>
          </div>

          {/* Quick Action Buttons */}
          <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            <button
              onClick={onOpenDeposit}
              className="bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-3 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm transition shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ArrowUpRight className="w-4 h-4 shrink-0" />
              <span>Deposit</span>
            </button>
            <button
              onClick={onOpenWithdraw}
              className="bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] font-medium px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              <span>Withdraw</span>
            </button>
            <button
              onClick={() => setActiveTab('plans')}
              className="bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] font-medium px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-[#EAEAEA] shrink-0" />
              <span>Plans</span>
            </button>
          </div>
        </div>

        {/* 4 Overview Stat Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-[#1F1F24]">
          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
            <span className="text-[11px] text-[#71717A] block font-medium">Daily Accrual</span>
            <span className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5 block">
              {showBalance ? `+$${dailyAccrual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / day` : '••••••••'}
            </span>
          </div>
          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
            <span className="text-[11px] text-[#71717A] block font-medium">Plans Held</span>
            <span className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5 block">
              {investments.length} Total · {activeInvestments.length} Active
            </span>
          </div>
          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
            <span className="text-[11px] text-[#71717A] block font-medium">Accumulated Yield</span>
            <span className="text-sm font-semibold text-[#4ADE80] font-mono tabular-nums mt-0.5 block">
              {showBalance ? `+$${settledYieldTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••••'}
            </span>
          </div>
          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
            <span className="text-[11px] text-[#71717A] block font-medium">Account Status</span>
            <span
              className={`text-sm font-semibold mt-0.5 block ${
                userProfile?.accountStatus === 'suspended' ? 'text-rose-400' : 'text-[#4ADE80]'
              }`}
            >
              {userProfile?.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
            </span>
          </div>
        </div>
      </div>

      {/* Referral & Telegram Support Action Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          onClick={() => setActiveTab('referral')}
          className="bg-[#141416] hover:bg-[#18181D] border border-[#242428] hover:border-[#38383E] rounded-2xl p-3.5 sm:p-4 shadow-lg cursor-pointer transition flex items-center justify-between gap-3 group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1C1C22] border border-[#2E2E34] flex items-center justify-center text-[#4ADE80] shrink-0 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-semibold text-white">Referral &amp; Partnership</span>
                <span className="text-[11px] text-[#4ADE80] font-medium">· 5% Direct Commission</span>
              </div>
              <span className="text-[11px] text-[#8E8E93] block mt-0.5 truncate">
                Invite investors to earn 5% instant commission credited to your balance
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#71717A] group-hover:text-white transition-colors shrink-0" />
        </div>

        <a
          href="https://t.me/indexacapitaltradessupport"
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#141416] hover:bg-[#18181D] border border-[#242428] hover:border-[#229ED9]/60 rounded-2xl p-3.5 sm:p-4 shadow-lg cursor-pointer transition flex items-center justify-between gap-3 group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#122432] border border-[#229ED9]/40 flex items-center justify-center text-[#38BDF8] shrink-0 group-hover:scale-105 transition-transform">
              <Send className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-semibold text-white">24/7 Support Desk</span>
                <span className="text-[11px] text-[#38BDF8] font-medium">· Telegram Live Chat</span>
              </div>
              <span className="text-[11px] text-[#8E8E93] block mt-0.5 truncate">
                Message Indexa Capital support directly on Telegram for fast assistance
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#71717A] group-hover:text-[#38BDF8] transition-colors shrink-0" />
        </a>
      </div>

      {/* LOWER SECTION: Upgraded Plans Holds Card (Shows Every Bought Plan) */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col gap-4">
        {/* Card Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#8E8E93] flex-wrap">
              <h3 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                Plans Holds
              </h3>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#D4D4D8]">
                {investments.length} Purchased
              </span>
              {activeInvestments.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#4ADE80]">
                    {overallPortfolioProgress.toFixed(1)}% Avg Active Progress
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-[#71717A] mt-0.5">
              Every plan you buy appears here with live 24-hour cycle accrual and automatic payout settlement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            {investments.length > 0 && (
              <div className="flex items-center gap-1 bg-[#101012] p-1 rounded-xl border border-[#242428] text-xs">
                <button
                  onClick={() => setPlanFilter('all')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    planFilter === 'all'
                      ? 'bg-[#222226] text-white font-medium'
                      : 'text-[#8E8E93] hover:text-white'
                  }`}
                >
                  All ({investments.length})
                </button>
                <button
                  onClick={() => setPlanFilter('active')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    planFilter === 'active'
                      ? 'bg-[#222226] text-white font-medium'
                      : 'text-[#8E8E93] hover:text-white'
                  }`}
                >
                  Active ({activeInvestments.length})
                </button>
                <button
                  onClick={() => setPlanFilter('matured')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    planFilter === 'matured'
                      ? 'bg-[#222226] text-white font-medium'
                      : 'text-[#8E8E93] hover:text-white'
                  }`}
                >
                  Completed ({completedInvestments.length})
                </button>
              </div>
            )}

            <button
              onClick={() => setActiveTab('plans')}
              className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] border border-[#2E2E34] text-white px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer font-medium whitespace-nowrap shrink-0"
            >
              <span>Explore Plans</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Summary Strip across active holds */}
        {investments.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 py-3.5 border-y border-[#1F1F24]">
            <div>
              <span className="text-[11px] text-[#71717A] block">Active Locked Capital</span>
              <span className="text-sm sm:text-base font-semibold text-white font-mono tabular-nums mt-0.5 block">
                {showBalance
                  ? `$${totalLockedPrincipal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : '••••••••'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#71717A] block">Daily Payout Rate</span>
              <span className="text-sm sm:text-base font-semibold text-white font-mono tabular-nums mt-0.5 block">
                {showBalance
                  ? `+$${dailyAccrual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / 24h`
                  : '••••••••'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#71717A] block">Accruing This Cycle</span>
              <span className="text-sm sm:text-base font-semibold text-[#4ADE80] font-mono tabular-nums mt-0.5 block">
                {showBalance
                  ? `+$${liveCycleAccrualTotal.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
                  : '••••••••'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#71717A] block">Projected Active Maturity</span>
              <span className="text-sm sm:text-base font-semibold text-white font-mono tabular-nums mt-0.5 block">
                {showBalance
                  ? `$${expectedMaturityTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : '••••••••'}
              </span>
            </div>
          </div>
        )}

        {/* All User Bought Plan Cards with Distinct Blended Colors */}
        {visibleTelemetries.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleTelemetries.map(({ inv, telemetry }) => {
              const theme = getPlanBlendTheme(inv.planId, inv.planName);
              const endsLabel = formatMadridDate(telemetry.maturityMs, {
                month: 'short',
                day: 'numeric',
                year: undefined,
              });
              const countdownText = formatCountdownDuration(telemetry.msUntilNextPayout);

              return (
                <div
                  key={inv.investmentId}
                  onClick={() => onSelectInvestment(inv)}
                  className={`${theme.cardSurface} border p-4 sm:p-5 rounded-2xl flex flex-col gap-3.5 cursor-pointer transition group`}
                >
                  {/* Row 1: Plan Name + Live Countdown / Completed Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-semibold text-white truncate">
                        {inv.planName}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-[#C7CDD9] mt-0.5 font-mono tabular-nums">
                        <span className={theme.accentText}>{inv.dailyRate || 5}% Daily</span>
                        <span aria-hidden="true">·</span>
                        <span>{telemetry.cyclesTotal} Days</span>
                        <span aria-hidden="true">·</span>
                        <span>{telemetry.isFinished ? 'Completed' : `Ends ${endsLabel}`}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[11px] text-[#A1A1AA] block">
                        {telemetry.isFinished ? 'Status' : telemetry.isDueNow ? 'Status' : 'Next Payout'}
                      </span>
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold flex items-center justify-end gap-1 mt-0.5 ${
                          telemetry.isFinished || telemetry.isDueNow ? 'text-[#4ADE80]' : 'text-white'
                        }`}
                      >
                        {!telemetry.isFinished && <Clock className="w-3 h-3 text-[#4ADE80] shrink-0" />}
                        <span>
                          {telemetry.isFinished
                            ? 'Matured 100%'
                            : telemetry.isDueNow
                              ? 'Settling cycle...'
                              : countdownText}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Live Second-by-Second Accrual or Completed Profit Readout */}
                  <div className={`flex items-baseline justify-between gap-2 pt-3 border-t ${theme.divider}`}>
                    <div>
                      <span className="text-[11px] text-[#A1A1AA] block">
                        {telemetry.isFinished ? 'Total Profit Paid' : 'Live Cycle Earnings'}
                      </span>
                      <span className="text-lg sm:text-xl font-bold text-[#4ADE80] font-mono tabular-nums">
                        {showBalance
                          ? telemetry.isFinished
                            ? `+$${telemetry.settledReturns.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : `+$${telemetry.liveCycleAccrual.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
                          : '••••••'}
                      </span>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <span className="text-[11px] text-[#A1A1AA] block">
                        {telemetry.isFinished
                          ? `${telemetry.payoutsCompleted} of ${telemetry.cyclesTotal} Cycles`
                          : `Cycle ${Math.min(telemetry.cyclesTotal, telemetry.payoutsCompleted + 1)} of ${telemetry.cyclesTotal}`}
                      </span>
                      <span className="text-xs text-white font-medium">
                        {telemetry.isFinished
                          ? 'Principal & ROI Settled'
                          : `${telemetry.cycleProgressPct.toFixed(1)}% of +$${telemetry.dailyProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                      </span>
                    </div>
                  </div>

                  {/* Row 3: Dual-Layer Blended Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="w-full h-2 bg-black/35 rounded-full overflow-hidden flex">
                      <div
                        className={`h-full ${theme.barCompleted} transition-all duration-300`}
                        style={{
                          width: `${(telemetry.payoutsCompleted / telemetry.cyclesTotal) * 100}%`,
                        }}
                      />
                      {!telemetry.isFinished && (
                        <div
                          className={`h-full ${theme.barActive} transition-all duration-300`}
                          style={{
                            width: `${Math.max(
                              0.8,
                              (telemetry.cycleProgressPct / 100 / telemetry.cyclesTotal) * 100
                            )}%`,
                          }}
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#B4BAC6] font-mono tabular-nums">
                      <span>
                        {telemetry.payoutsCompleted}/{telemetry.cyclesTotal} Cycles Paid
                      </span>
                      <span>{telemetry.overallProgressPct.toFixed(1)}% Total</span>
                    </div>
                  </div>

                  {/* Row 4: 4-Column Position Breakdown */}
                  <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t ${theme.divider} text-xs font-mono tabular-nums`}>
                    <div>
                      <span className="text-[10px] text-[#A1A1AA] font-sans block">Principal</span>
                      <span className="text-white font-semibold mt-0.5 block">
                        {showBalance ? `$${inv.principal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A1A1AA] font-sans block">Daily Payout</span>
                      <span className="text-white font-semibold mt-0.5 block">
                        {showBalance ? `+$${telemetry.dailyProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A1A1AA] font-sans block">Paid So Far</span>
                      <span className="text-[#4ADE80] font-semibold mt-0.5 block">
                        {showBalance ? `+$${telemetry.settledReturns.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#A1A1AA] font-sans block">Maturity Total</span>
                      <span className="text-white font-semibold mt-0.5 block">
                        {showBalance ? `$${telemetry.maturityTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : investments.length > 0 ? (
          <div className="py-6 text-center bg-[#101012] border border-[#222226] rounded-2xl p-6">
            <p className="text-sm font-medium text-white">No plans match this filter</p>
            <button
              onClick={() => setPlanFilter('all')}
              className="mt-3 bg-[#1C1C1F] hover:bg-[#27272B] border border-[#2E2E34] text-white font-medium px-4 py-2 rounded-xl text-xs transition cursor-pointer"
            >
              Show All {investments.length} Plans
            </button>
          </div>
        ) : (
          <div className="py-8 text-center bg-[#101012] border border-[#222226] rounded-2xl p-6">
            <p className="text-sm font-medium text-white">
              {usdAvailable >= 50
                ? 'Your Available Balance Is Ready to Invest'
                : 'No plans purchased yet'}
            </p>
            <p className="text-xs text-[#71717A] mt-1 mb-4 max-w-md mx-auto">
              {usdAvailable >= 50
                ? `You have $${usdAvailable.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} in Available Balance. Idle funds do not earn yield — activate an Investment Plan to start receiving 5% daily profit every 24 hours.`
                : 'Choose a fixed-term plan to start receiving automated daily returns straight to your balance.'}
            </p>
            <button
              onClick={() => onOpenInvest()}
              className="bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2 rounded-xl text-xs transition cursor-pointer"
            >
              {usdAvailable >= 50 ? 'Activate a Plan Now' : 'View Investment Plans'}
            </button>
          </div>
        )}

        {/* Footer Action */}
        <div className="pt-3.5 border-t border-[#1F1F24] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#71717A]">
          <span>Completed daily cycles credit straight to your Available Balance</span>
          <button
            onClick={() => setActiveTab('investments')}
            className="text-[#EAEAEA] hover:text-white font-medium flex items-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            <span>Manage All Positions</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
