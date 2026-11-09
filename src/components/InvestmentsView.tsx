import React, { useState, useEffect } from 'react';
import {
  PieChart,
  Calendar,
  Clock,
  TrendingUp,
  FileCheck2,
  CheckCircle,
  Sparkles,
  Zap,
  ArrowRight,
  Layers,
  Coins,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Investment } from '../types/index.ts';
import {
  calculateAccruedReturn,
  claimDailyPayout,
  forceMatureInvestment,
  roundCurrency,
} from '../services/financialEngine.ts';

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
    const q = query(invRef, where('userId', '==', currentUid), orderBy('createdAt', 'desc'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Investment[] = [];
        snap.forEach((d) => list.push(d.data() as Investment));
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

  const filtered = investments.filter((i) => {
    if (statusFilter === 'all') return true;
    return i.status === statusFilter;
  });

  const handleClaimDaily = async (invId: string) => {
    setIsClaiming(invId);
    setActionSuccess(null);
    try {
      const res = await claimDailyPayout(invId);
      confetti({
        particleCount: 50,
        spread: 45,
        origin: { y: 0.7 },
      });
      setActionSuccess(
        res.isFullyMatured
          ? `All ${res.newPayoutsCount} cycles completed! Principal and final 5% ROI (+$${res.paidAmount.toLocaleString()}) credited to balance.`
          : `Daily 5% ROI credited! +$${res.paidAmount.toLocaleString()} added to your available balance. (${res.newPayoutsCount} payouts completed).`
      );
    } catch (err: any) {
      console.error(err);
      setActionSuccess(err.message || 'Error claiming return');
    } finally {
      setIsClaiming(null);
    }
  };

  const handleFastForwardMaturity = async (invId: string) => {
    setIsClaiming(invId);
    setActionSuccess(null);
    try {
      await forceMatureInvestment(invId, userProfile?.uid || 'ADMIN_TEST');
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
      });
      setActionSuccess('All remaining daily cycles and principal settlement executed! Funds credited to balance.');
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsClaiming(null);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden gap-2.5 sm:gap-3 animate-in fade-in duration-200">
      {/* Header & Filter Controls */}
      <div className="bg-[#141416] border border-[#242428] rounded-lg p-3 sm:p-4 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-bold text-white tracking-tight ">
              Active Investment Positions
            </h1>
            <span className="text-[10px]  text-[#EAEAEA] bg-[#222226] border border-[#2E2E34] px-1.5 py-0.2 rounded">
              5% Daily Payout Tracker
            </span>
          </div>
          <p className="text-[11px] text-[#8E8E93]  mt-0.5">
            Monitor your daily 5% cycle returns, claimed profits, and upcoming payouts in real time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 bg-[#101012] p-1 rounded border border-[#242428] text-[11px] ">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded transition ${
                statusFilter === 'all'
                  ? 'bg-sky-500/15 text-white border border-[#2E2E34]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              All ({investments.length})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-2.5 py-1 rounded transition ${
                statusFilter === 'active'
                  ? 'bg-sky-500/15 text-white border border-[#2E2E34]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Active ({investments.filter((i) => i.status === 'active').length})
            </button>
            <button
              onClick={() => setStatusFilter('matured')}
              className={`px-2.5 py-1 rounded transition ${
                statusFilter === 'matured'
                  ? 'bg-sky-500/15 text-white border border-[#2E2E34]'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Matured ({investments.filter((i) => i.status === 'matured').length})
            </button>
          </div>

          <button
            onClick={onOpenInvest}
            className="text-xs  bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white px-3 py-1.5 rounded font-semibold transition flex items-center gap-1 shadow-md shadow-sky-600/20"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            New Plan
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-2.5 bg-[#222226] border border-[#2E2E34] text-white rounded text-xs  flex items-center gap-2 shrink-0">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Positions Grid - 2 per row square small cards */}
      {filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#141416] rounded-3xl border border-[#242428] shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-[#1C1C1F] border border-[#2E2E34] flex items-center justify-center mb-3">
            <Layers className="w-6 h-6 text-[#8E8E93]" />
          </div>
          <h3 className="text-base sm:text-lg font-serif font-normal text-white">No Active Plans Held</h3>
          <p className="text-xs text-[#8E8E93] mt-1 max-w-sm">
            Choose a fixed-term plan (10, 20, 30, or 40 days) to start receiving 5% daily returns credited directly to your balance.
          </p>
          <button
            onClick={onOpenInvest}
            className="mt-4 text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2 rounded-xl transition cursor-pointer"
          >
            Browse 5% Daily Plans
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 pr-1">
          {filtered.map((inv) => {
            const completed = inv.payoutsCompleted || 0;
            const total = inv.cyclesTotal || 10;
            const progressPct = Math.min(100, Math.round((completed / total) * 100));
            const dailyProfit = inv.dailyProfit || roundCurrency(inv.principal * 0.05);
            const currentAccrued = inv.accruedReturns || roundCurrency(dailyProfit * completed);
            const isFinished = inv.status === 'matured' || completed >= total;

            return (
              <div
                key={inv.investmentId}
                onClick={() => setSelectedInvestment(inv)}
                className="bg-[#141416] border border-[#242428] hover:border-slate-700 transition rounded-xl p-3 sm:p-4 flex flex-col justify-between aspect-square cursor-pointer active:scale-[0.98] relative overflow-hidden group shadow-md"
              >
                {/* Header */}
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <h3 className="text-xs sm:text-sm font-bold text-white  truncate">
                      {inv.planName.replace(' PLAN', '')}
                    </h3>
                    <span
                      className={`text-[8px] sm:text-[9px] px-1.5 py-0.2 rounded  uppercase font-bold shrink-0 ${
                        isFinished
                          ? 'bg-[#222226] text-[#EAEAEA] border border-[#2E2E34]'
                          : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                      }`}
                    >
                      {isFinished ? 'DONE' : 'ACTIVE'}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between text-[11px] ">
                    <span className="text-[#8E8E93]">Principal:</span>
                    <span className="text-white font-bold">${inv.principal.toLocaleString()}</span>
                  </div>
                </div>

                {/* Center Accrual Telemetry */}
                <div className="my-auto py-1 text-center">
                  <div className="flex items-baseline justify-center gap-0.5">
                    <span className="text-xl sm:text-2xl font-black  text-[#EAEAEA]">
                      +${dailyProfit.toLocaleString()}
                    </span>
                    <span className="text-[9px]  text-[#8E8E93] uppercase">/DAY</span>
                  </div>

                  <div className="text-[9px] sm:text-[10px] text-[#D4D4D8]  mt-0.5 flex justify-between px-1">
                    <span>Paid:</span>
                    <span className="font-bold text-white">{completed}/{total} Cycles</span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                    <div
                      className="h-full bg-sky-500 rounded-full transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <div className="text-[9px] sm:text-[10px] text-white  mt-1 truncate">
                    Earned: +${currentAccrued.toLocaleString()}
                  </div>
                </div>

                {/* Bottom Actions */}
                <div onClick={(e) => e.stopPropagation()}>
                  {!isFinished ? (
                    <button
                      onClick={() => handleClaimDaily(inv.investmentId)}
                      disabled={isClaiming === inv.investmentId}
                      className="w-full bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white  text-[10px] sm:text-xs py-1.5 sm:py-2 rounded font-bold transition flex items-center justify-center gap-1 shadow-sm"
                    >
                      <Zap className="w-3 h-3 fill-white" />
                      <span>{isClaiming === inv.investmentId ? 'Claiming...' : 'Claim 5%'}</span>
                    </button>
                  ) : (
                    <div className="py-1 bg-[#222226] border border-[#2E2E34] rounded text-center text-[9px] sm:text-[10px]  text-[#EAEAEA] font-bold">
                      ✓ Settled 100%
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Contract Detail Inspection Modal */}
      {selectedInvestment && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-lg max-w-xl w-full p-6 text-xs  animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-[#242428] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-[#EAEAEA]" />
                <div>
                  <span className="text-[10px] text-[#8E8E93] block ">
                    INDEXA CAPITAL • INDEXACAPITALTRADES.COM
                  </span>
                  <h3 className="text-base font-bold text-white ">
                    {selectedInvestment.investmentId}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedInvestment(null)}
                className="text-[#8E8E93] hover:text-white text-lg p-1"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#101012] border border-[#242428] rounded p-4 space-y-2.5 mb-4">
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Plan:</span>
                <span className="text-white font-bold">{selectedInvestment.planName}</span>
              </div>
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Principal Deposit:</span>
                <span className="text-white font-bold">${selectedInvestment.principal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Daily ROI Rate:</span>
                <span className="text-[#EAEAEA] font-bold">5.00% Daily</span>
              </div>
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Cycle Duration:</span>
                <span className="text-white">{selectedInvestment.durationDays} Days ({selectedInvestment.cyclesTotal} Times)</span>
              </div>
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Payouts Completed:</span>
                <span className="text-white font-bold">
                  {selectedInvestment.payoutsCompleted || 0} of {selectedInvestment.cyclesTotal}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Profit Accrued:</span>
                <span className="text-[#EAEAEA] font-bold">
                  +${(selectedInvestment.accruedReturns || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#242428] pb-1.5">
                <span className="text-[#8E8E93]">Total Expected Profit:</span>
                <span className="text-[#EAEAEA] font-bold">
                  +${selectedInvestment.expectedReturn.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-1 text-sm">
                <span className="text-[#D4D4D8] font-bold">Total Maturity Return:</span>
                <span className="text-[#EAEAEA] font-bold">
                  ${(selectedInvestment.principal + selectedInvestment.expectedReturn).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedInvestment(null)}
                className="bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] text-[#D4D4D8] px-4 py-2 rounded transition"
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
