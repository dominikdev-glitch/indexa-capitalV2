import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  TrendingUp,
  FileCheck2,
  CheckCircle,
  Zap,
  Layers,
} from 'lucide-react';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Investment } from '../types/index.ts';
import {
  claimDailyPayout,
  computeLivePlanTelemetry,
  formatCountdownDuration,
  syncDueUserInvestments,
} from '../services/financialEngine.ts';
import { formatMadridDate, getServerNowMs } from '../utils/serverTime.ts';

interface InvestmentsViewProps {
  onOpenInvest: () => void;
  selectedInvestmentProp?: Investment | null;
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  onOpenInvest,
  selectedInvestmentProp,
}) => {
  const { userProfile, isAdmin } = useAuth();
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'matured'>('all');
  const [selectedInvestment, setSelectedInvestment] = useState<Investment | null>(null);
  const [isClaiming, setIsClaiming] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => getServerNowMs());
  const lastSyncAttemptRef = useRef(0);

  const currentUid = userProfile?.uid;

  useEffect(() => {
    if (selectedInvestmentProp) {
      setSelectedInvestment(selectedInvestmentProp);
    }
  }, [selectedInvestmentProp]);

  useEffect(() => {
    if (!currentUid || !auth.currentUser) {
      setInvestments([]);
      return;
    }

    const invRef = collection(db, 'investments');
    const q = query(invRef, where('userId', '==', currentUid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Investment[] = [];
        snap.forEach((d) => list.push(d.data() as Investment));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setInvestments(list);

        if (selectedInvestment) {
          const updated = list.find((i) => i.investmentId === selectedInvestment.investmentId);
          if (updated) setSelectedInvestment(updated);
        }
      },
      (err) => {
        console.warn('Investments error:', err);
      }
    );

    return () => unsub();
  }, [currentUid, selectedInvestment?.investmentId]);

  const activeInvestments = investments.filter((i) => i.status === 'active');

  useEffect(() => {
    if (activeInvestments.length === 0) return;
    setNowMs(getServerNowMs());
    const timer = window.setInterval(() => {
      setNowMs(getServerNowMs());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeInvestments.length]);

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
          setActionSuccess(
            `+$${res.totalCredited.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} settled automatically to your balance.`
          );
        }
      })
      .catch(() => {});
  }, [currentUid, activeInvestments, nowMs]);

  const filtered = investments.filter((i) => {
    if (statusFilter === 'all') return true;
    return i.status === statusFilter;
  });

  const handleClaimDaily = async (inv: Investment) => {
    if (!isAdmin) return;
    setIsClaiming(inv.investmentId);
    setActionSuccess(null);
    try {
      const res = await claimDailyPayout(inv.investmentId);
      triggerHurrayEffect({
        badge: res.isFullyMatured ? 'Plan Completed!' : 'Daily Yield Settled',
        title: res.isFullyMatured
          ? `${inv.planName} Completed!`
          : `+$${res.paidAmount.toLocaleString()} Credited`,
        subtitle: res.isFullyMatured
          ? `Principal & final ROI (+$${res.paidAmount.toLocaleString()}) credited.`
          : `Cycle ${res.newPayoutsCount}/${inv.cyclesTotal} settled to wallet.`,
        intensity: res.isFullyMatured ? 'grand' : 'standard',
      });
      setActionSuccess(
        res.isFullyMatured
          ? `All ${res.newPayoutsCount} cycles completed! Principal and final ROI (+$${res.paidAmount.toLocaleString()}) credited to balance.`
          : `Daily ${inv.dailyRate || 5}% ROI credited! +$${res.paidAmount.toLocaleString()} added to balance (${res.newPayoutsCount}/${inv.cyclesTotal}).`
      );
    } catch (err: any) {
      console.error(err);
      setActionSuccess(err.message || 'Error settling return');
    } finally {
      setIsClaiming(null);
    }
  };

  const selectedTelemetry = selectedInvestment
    ? computeLivePlanTelemetry(selectedInvestment, nowMs)
    : null;

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 max-w-5xl mx-auto text-[#F4F4F5]">
      {/* Header & Filter Controls */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#8E8E93]">
            <h1 className="text-base sm:text-lg font-semibold text-white tracking-tight">
              Investment Positions
            </h1>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#4ADE80]">
              {activeInvestments.length} Active
            </span>
          </div>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Track live 24-hour cycle accrual, countdowns to next payout, and completed returns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1 bg-[#101012] p-1 rounded-xl border border-[#242428] text-xs">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-[#222226] text-white font-medium'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              All ({investments.length})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                statusFilter === 'active'
                  ? 'bg-[#222226] text-white font-medium'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Active ({activeInvestments.length})
            </button>
            <button
              onClick={() => setStatusFilter('matured')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                statusFilter === 'matured'
                  ? 'bg-[#222226] text-white font-medium'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Matured ({investments.filter((i) => i.status === 'matured').length})
            </button>
          </div>

          <button
            onClick={onOpenInvest}
            className="text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] px-3.5 py-2 rounded-xl font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>New Plan</span>
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3 bg-[#141416] border border-[#234A31] text-[#4ADE80] rounded-xl text-xs flex items-center gap-2 shrink-0">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Positions Grid */}
      {filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#141416] rounded-3xl border border-[#242428] shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-[#1C1C1F] border border-[#2E2E34] flex items-center justify-center mb-3">
            <Layers className="w-6 h-6 text-[#8E8E93]" />
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-white">No Plans Held</h3>
          <p className="text-xs text-[#8E8E93] mt-1 max-w-sm">
            Choose a fixed-term plan (10, 20, 30, or 40 days) to start receiving automated daily returns straight to your balance.
          </p>
          <button
            onClick={onOpenInvest}
            className="mt-4 text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2 rounded-xl transition cursor-pointer"
          >
            Browse Plans
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((inv) => {
            const telemetry = computeLivePlanTelemetry(inv, nowMs);
            const endsLabel = formatMadridDate(telemetry.maturityMs, {
              month: 'short',
              day: 'numeric',
              year: undefined,
            });
            const countdownText = formatCountdownDuration(telemetry.msUntilNextPayout);

            return (
              <div
                key={inv.investmentId}
                onClick={() => setSelectedInvestment(inv)}
                className="bg-[#141416] border border-[#242428] hover:border-[#3A3A42] transition rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 cursor-pointer shadow-md"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                      {inv.planName}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-[#8E8E93] mt-0.5 font-mono tabular-nums">
                      <span>{inv.dailyRate || 5}% Daily</span>
                      <span aria-hidden="true">·</span>
                      <span>{telemetry.cyclesTotal} Days</span>
                      <span aria-hidden="true">·</span>
                      <span>{telemetry.isFinished ? 'Completed' : `Ends ${endsLabel}`}</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-[#71717A] block">
                      {telemetry.isFinished ? 'Status' : telemetry.isDueNow ? 'Status' : 'Next Payout'}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold flex items-center justify-end gap-1 mt-0.5 ${
                        telemetry.isFinished || telemetry.isDueNow ? 'text-[#4ADE80]' : 'text-[#EAEAEA]'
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

                {/* Live Accrual Display */}
                <div className="flex items-baseline justify-between gap-2 pt-3 border-t border-[#1F1F24]">
                  <div>
                    <span className="text-[11px] text-[#71717A] block">
                      {telemetry.isFinished ? 'Total Profit Earned' : 'Live Cycle Accrual'}
                    </span>
                    <span className="text-lg sm:text-xl font-bold text-[#4ADE80] font-mono tabular-nums">
                      {telemetry.isFinished
                        ? `+$${telemetry.settledReturns.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : `+$${telemetry.liveCycleAccrual.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`}
                    </span>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-[11px] text-[#71717A] block">
                      {telemetry.payoutsCompleted}/{telemetry.cyclesTotal} Cycles Paid
                    </span>
                    <span className="text-xs text-[#D4D4D8] font-medium">
                      {telemetry.isFinished
                        ? '100.0% Complete'
                        : `${telemetry.cycleProgressPct.toFixed(1)}% of +$${telemetry.dailyProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </span>
                  </div>
                </div>

                {/* Dual-Layer Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-2 bg-[#1C1C22] rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-[#4ADE80] transition-all duration-300"
                      style={{
                        width: `${(telemetry.payoutsCompleted / telemetry.cyclesTotal) * 100}%`,
                      }}
                    />
                    {!telemetry.isFinished && (
                      <div
                        className="h-full bg-[#4ADE80]/45 transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            0.8,
                            (telemetry.cycleProgressPct / 100 / telemetry.cyclesTotal) * 100
                          )}%`,
                        }}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#71717A] font-mono tabular-nums">
                    <span>Principal ${inv.principal.toLocaleString()}</span>
                    <span>
                      Paid +${telemetry.settledReturns.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span>Maturity ${telemetry.maturityTotal.toLocaleString()}</span>
                  </div>
                </div>

                {/* Bottom Action / Admin Override */}
                {!telemetry.isFinished && isAdmin && (
                  <div onClick={(e) => e.stopPropagation()} className="pt-2 border-t border-[#1F1F24]">
                    <button
                      onClick={() => handleClaimDaily(inv)}
                      disabled={isClaiming === inv.investmentId}
                      className="w-full bg-[#EAEAEA] text-[#111113] hover:bg-white text-xs py-2 rounded-xl font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>
                        {isClaiming === inv.investmentId
                          ? 'Settling...'
                          : `Admin Settle +1 Cycle (${inv.dailyRate || 5}%)`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Contract Detail Inspection Modal */}
      {selectedInvestment && selectedTelemetry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-xl w-full p-6 text-xs animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-[#242428] pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="w-5 h-5 text-[#4ADE80]" />
                <div>
                  <span className="text-[11px] text-[#8E8E93] block">
                    Indexa Capital Allocation Certificate
                  </span>
                  <h3 className="text-base font-bold text-white font-mono">
                    {selectedInvestment.investmentId}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedInvestment(null)}
                className="text-[#8E8E93] hover:text-white text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#101012] border border-[#242428] rounded-xl p-4 space-y-2.5 mb-4 font-mono tabular-nums">
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Plan:</span>
                <span className="text-white font-bold font-sans">{selectedInvestment.planName}</span>
              </div>
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Principal Deposit:</span>
                <span className="text-white font-bold">${selectedInvestment.principal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Daily ROI Rate:</span>
                <span className="text-[#EAEAEA] font-bold">
                  {selectedInvestment.dailyRate || 5}% Daily (+${selectedTelemetry.dailyProfit.toLocaleString()})
                </span>
              </div>
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Cycle Duration:</span>
                <span className="text-white">
                  {selectedInvestment.durationDays} Days ({selectedTelemetry.cyclesTotal} Cycles)
                </span>
              </div>
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Payouts Completed:</span>
                <span className="text-white font-bold">
                  {selectedTelemetry.payoutsCompleted} of {selectedTelemetry.cyclesTotal}
                </span>
              </div>
              {!selectedTelemetry.isFinished && (
                <>
                  <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                    <span className="text-[#8E8E93] font-sans">Next Payout Countdown:</span>
                    <span className="text-[#4ADE80] font-bold">
                      {formatCountdownDuration(selectedTelemetry.msUntilNextPayout)}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                    <span className="text-[#8E8E93] font-sans">Accruing This Cycle:</span>
                    <span className="text-[#4ADE80] font-bold">
                      +${selectedTelemetry.liveCycleAccrual.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Paid Profit So Far:</span>
                <span className="text-[#4ADE80] font-bold">
                  +${selectedTelemetry.settledReturns.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#1F1F24] pb-1.5">
                <span className="text-[#8E8E93] font-sans">Total Expected Profit:</span>
                <span className="text-[#EAEAEA] font-bold">
                  +${selectedTelemetry.expectedReturn.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-1 text-sm">
                <span className="text-[#D4D4D8] font-bold font-sans">Total Maturity Return:</span>
                <span className="text-white font-bold">
                  ${selectedTelemetry.maturityTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedInvestment(null)}
                className="bg-[#1C1C1F] hover:bg-[#27272B] border border-[#2E2E34] text-white px-4 py-2 rounded-xl font-medium transition cursor-pointer"
              >
                Close Certificate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
