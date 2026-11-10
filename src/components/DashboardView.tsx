import React, { useState, useEffect } from 'react';
import {
  Wallet,
  ShieldCheck,
  Eye,
  EyeOff,
  Users,
  DollarSign,
  Clock,
  ChevronRight,
  TrendingUp,
  ArrowUpRight,
  ArrowDownLeft,
  Layers,
  Activity,
  Lock,
} from 'lucide-react';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Investment } from '../types/index.ts';
import { UserAvatar } from './AvatarIcons.tsx';

interface DashboardViewProps {
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onOpenInvest: (planId?: string) => void;
  setActiveTab: (tab: string) => void;
  onSelectInvestment: (inv: Investment) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenDeposit,
  onOpenWithdraw,
  onOpenInvest,
  setActiveTab,
  onSelectInvestment,
}) => {
  const { userProfile, wallet } = useAuth();
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [showBalance, setShowBalance] = useState(true);

  const currentUid = userProfile?.uid;

  useEffect(() => {
    if (!currentUid || currentUid.startsWith('demo-') || !auth.currentUser) return;

    const invRef = collection(db, 'investments');
    const qInv = query(
      invRef,
      where('userId', '==', currentUid),
      orderBy('createdAt', 'desc')
    );

    const unsubInv = onSnapshot(
      qInv,
      (snap) => {
        const list: Investment[] = [];
        snap.forEach((d) => list.push(d.data() as Investment));
        setInvestments(list);
      },
      (err) => {
        console.warn('Investments notice:', err);
      }
    );

    return () => unsubInv();
  }, [currentUid]);

  const activeInvestments = investments.filter((i) => i.status === 'active');
  const usdAvailable = wallet?.availableBalance ?? 0;
  const dailyAccrual = activeInvestments.reduce(
    (sum, inv) => sum + (inv.principal * (inv.dailyRate / 100)),
    0
  );
  const accumulatedYield = activeInvestments.reduce(
    (sum, inv) => sum + (inv.accruedReturns || 0),
    0
  );

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 text-[#F4F4F5]">
        {/* TOP SECTION: Portfolio Value & Available Balance */}
        <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              {/* Top Greeting with User Avatar */}
              <div className="flex items-center gap-2.5 mb-1.5">
                <UserAvatar avatarId={userProfile?.avatar} size="sm" />
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm text-[#8E8E93] font-normal">Hi,</span>
                  <span className="text-xs sm:text-sm text-white font-medium capitalize">
                    {userProfile?.fullName || (userProfile?.email ? userProfile.email.split('@')[0] : 'Investor')}
                  </span>
                </div>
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

              {/* Classical Luxury Serif Headline - scaled down */}
              <h1 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-normal text-white tracking-tight leading-none my-1 break-words sm:break-normal">
                {showBalance ? `$${usdAvailable.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••••••••'}
              </h1>
            </div>

            {/* Quick Action Pill Buttons */}
            <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
              <button
                onClick={onOpenDeposit}
                className="bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-3 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm transition shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-4 h-4 shrink-0" />
                <span>Deposit</span>
              </button>
              <button
                onClick={onOpenWithdraw}
                className="bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] font-medium px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <ArrowDownLeft className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                <span>Withdraw</span>
              </button>
              <button
                onClick={() => setActiveTab('plans')}
                className="bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] font-medium px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Layers className="w-4 h-4 text-[#EAEAEA] shrink-0" />
                <span>Plans</span>
              </button>
            </div>
          </div>

          {/* 3 Overview Stat Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-[#1F1F24]">
            <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
              <span className="text-[11px] text-[#71717A] block font-medium">Daily Accrual</span>
              <span className="text-sm font-semibold text-white tabular-nums mt-0.5 block">
                {showBalance ? `+$${dailyAccrual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / day` : '••••••••'}
              </span>
            </div>
            <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
              <span className="text-[11px] text-[#71717A] block font-medium">Active Contracts</span>
              <span className="text-sm font-semibold text-white tabular-nums mt-0.5 block">
                {activeInvestments.length} Active
              </span>
            </div>
            <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
              <span className="text-[11px] text-[#71717A] block font-medium">Accumulated Yield</span>
              <span className="text-sm font-semibold text-[#4ADE80] tabular-nums mt-0.5 block">
                {showBalance ? `+$${accumulatedYield.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '••••••••'}
              </span>
            </div>
            <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl">
              <span className="text-[11px] text-[#71717A] block font-medium">Account Status</span>
              <span className="text-sm font-semibold text-[#4ADE80] mt-0.5 block">
                Active & Verified
              </span>
            </div>
          </div>
        </div>

        {/* Referral & Partnership Banner */}
        <div
          onClick={() => setActiveTab('referral')}
          className="bg-[#141416] hover:bg-[#18181D] border border-[#242428] hover:border-[#38383E] rounded-2xl p-3.5 sm:p-4 shadow-lg cursor-pointer transition flex items-center justify-between gap-3 group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1C1C22] border border-[#2E2E34] flex items-center justify-center text-[#4ADE80] shrink-0 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-semibold text-white">Referral & Partnership Program</span>
                <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] font-semibold px-2 py-0.5 rounded-full">
                  10% Direct
                </span>
              </div>
              <span className="text-[11px] text-[#8E8E93] block mt-0.5">
                Invite investors to earn 10% instant commission credited to your balance
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#71717A] group-hover:text-white transition-colors shrink-0" />
        </div>

        {/* LOWER SECTION: Plans Holds (Single full-width card) */}
        <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
              <h3 className="text-sm sm:text-base font-semibold text-white tracking-wide">
                Plans Holds
              </h3>
              <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] px-2.5 py-0.5 rounded-full font-medium">
                {activeInvestments.length} Active
              </span>
            </div>
            <button
              onClick={() => setActiveTab('plans')}
              className="text-xs text-[#EAEAEA] hover:text-white transition flex items-center gap-1 cursor-pointer font-medium"
            >
              <span>Explore Plans</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeInvestments.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeInvestments.map((inv) => (
                <div
                  key={inv.investmentId}
                  onClick={() => onSelectInvestment(inv)}
                  className="bg-[#101012] border border-[#222226] hover:border-[#38383E] p-4 rounded-2xl flex items-center justify-between cursor-pointer transition"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-base font-semibold text-white">
                        {inv.planName}
                      </span>
                      <span className="text-[10px] bg-[#27272B] text-white px-2 py-0.5 rounded-md font-medium">
                        {inv.dailyRate}% Daily
                      </span>
                    </div>
                    <span className="text-xs text-[#71717A] mt-1 block">
                      Principal: ${inv.principal.toLocaleString()} • {inv.durationDays} Days Cycle
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-semibold text-[#4ADE80] tabular-nums">
                      +${((inv.principal * inv.dailyRate) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}/d
                    </span>
                    <span className="text-[11px] text-[#A1A1AA] block capitalize">{inv.status}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center bg-[#101012] border border-[#222226] rounded-2xl p-6">
              <p className="text-sm font-medium text-white">No active plans held yet</p>
              <p className="text-xs text-[#71717A] mt-1 mb-4">Choose a fixed-term plan to start receiving 5% daily returns</p>
              <button
                onClick={() => setActiveTab('plans')}
                className="bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2 rounded-xl text-xs transition cursor-pointer"
              >
                View Investment Plans
              </button>
            </div>
          )}

          <div className="mt-4 pt-3.5 border-t border-[#1F1F24] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#71717A]">
            <span>Automated 5% daily returns credited directly to your balance</span>
            <button
              onClick={() => setActiveTab('investments')}
              className="text-[#EAEAEA] hover:text-white font-medium flex items-center gap-1 cursor-pointer self-start sm:self-auto"
            >
              <span>Manage Positions</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

    </div>
  );
};
