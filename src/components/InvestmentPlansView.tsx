import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Sparkles,
  Lock,
  Layers,
  Calculator,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { InvestmentPlan } from '../types/index.ts';
import {
  ALL_INVESTMENT_PLANS,
  calculateInvestmentReturn,
  createInvestmentPosition,
  roundCurrency,
} from '../services/financialEngine.ts';

interface InvestmentPlansViewProps {
  onSuccess: () => void;
  selectedPlanIdToOpen?: string | null;
}

export const InvestmentPlansView: React.FC<InvestmentPlansViewProps> = ({
  onSuccess,
  selectedPlanIdToOpen,
}) => {
  const { wallet, userProfile } = useAuth();
  const [plans, setPlans] = useState<InvestmentPlan[]>(ALL_INVESTMENT_PLANS);
  const [planCategory, setPlanCategory] = useState<'all' | 'quantum' | 'daily5'>('all');
  const [selectedPlan, setSelectedPlan] = useState<InvestmentPlan | null>(null);
  const [investmentAmount, setInvestmentAmount] = useState<number>(500);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Load plans from Firestore
  useEffect(() => {
    const plansRef = collection(db, 'investmentPlans');
    const unsub = onSnapshot(
      plansRef,
      (snap) => {
        if (!snap.empty) {
          const loaded: InvestmentPlan[] = [];
          snap.forEach((d) => loaded.push(d.data() as InvestmentPlan));
          setPlans(loaded);
        }
      },
      (err) => {
        console.warn('Error loading plans from firestore:', err);
      }
    );
    return () => unsub();
  }, []);

  // Handle passed initial plan to open
  useEffect(() => {
    if (selectedPlanIdToOpen) {
      const match = plans.find((p) => p.planId === selectedPlanIdToOpen);
      if (match) {
        setSelectedPlan(match);
        setInvestmentAmount(match.minimumAmount);
      }
    }
  }, [selectedPlanIdToOpen, plans]);

  const handleOpenPlanModal = (plan: InvestmentPlan) => {
    setSelectedPlan(plan);
    setInvestmentAmount(plan.minimumAmount);
    setErrorMessage(null);
    setSuccessMessage(null);
    setAgreedToTerms(false);
  };

  const calculated = selectedPlan
    ? calculateInvestmentReturn(investmentAmount, selectedPlan)
    : { dailyProfit: 0, totalProfit: 0, totalMaturityPayout: 0 };

  const availableBal = wallet?.availableBalance ?? 0;
  const isInsufficient = selectedPlan ? investmentAmount > availableBal : false;
  const isBelowMin = selectedPlan ? investmentAmount < selectedPlan.minimumAmount : false;
  const isAboveMax = selectedPlan && !selectedPlan.isUnlimitedMax ? investmentAmount > selectedPlan.maximumAmount : false;

  const handleExecuteInvestment = async () => {
    if (!selectedPlan || !userProfile) return;
    if (isInsufficient) {
      setErrorMessage(`Insufficient balance. You have $${availableBal.toLocaleString()} available. Please deposit funds first.`);
      return;
    }
    if (isBelowMin) {
      setErrorMessage(`Minimum allocation is $${selectedPlan.minimumAmount.toLocaleString()}`);
      return;
    }
    if (isAboveMax) {
      setErrorMessage(`Maximum allocation is $${selectedPlan.maximumAmount.toLocaleString()}`);
      return;
    }
    if (!agreedToTerms) {
      setErrorMessage('Please review and accept the fixed-term allocation terms.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await createInvestmentPosition({
        userId: userProfile.uid,
        plan: selectedPlan,
        amount: investmentAmount,
      });

      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });

      setSuccessMessage(`${selectedPlan.name} activated successfully! Daily 5% returns will start accruing.`);
      setTimeout(() => {
        setSelectedPlan(null);
        onSuccess();
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to activate investment plan');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden gap-2.5 sm:gap-3 animate-in fade-in duration-200">
      {/* Header and Brand Overview */}
      <div className="bg-[#141416] border border-[#242428] rounded-lg p-3 sm:p-4 shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <img
                src="/logo.jpeg"
                alt="Indexa Capital"
                className="w-5 h-5 rounded object-cover border border-[#2E2E34] shrink-0"
                referrerPolicy="no-referrer"
              />
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight ">
                Indexa Capital Investment Plans
              </h1>
              <span className="text-xs  text-[#EAEAEA] bg-[#222226] border border-[#2E2E34] px-2 py-0.5 rounded">
                Indexacapitaltrades.com
              </span>
            </div>
            <p className="text-[11px] text-[#8E8E93]  mt-0.5">
              4 fixed-term investment plans featuring guaranteed 5% daily profits across 10, 20, 30, and 40-day cycles.
            </p>
          </div>

            <div className="flex items-center gap-2 text-xs bg-[#101012] border border-[#242428] px-3 py-1.5 rounded-xl">
            <span className="text-[#8E8E93]">Available Funds:</span>
            <span className="font-bold text-[#EAEAEA] text-sm tabular-nums">
              ${availableBal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Plan Category Filter */}
        <div className="flex items-center gap-2 mt-2.5 pt-2.5 border-t border-[#242428]">
          <button
            onClick={() => setPlanCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              planCategory === 'all'
                ? 'bg-[#EAEAEA] text-[#111113] shadow-sm'
                : 'bg-[#101012] text-[#8E8E93] hover:text-white border border-[#242428]'
            }`}
          >
            All Plans ({plans.length})
          </button>
          <button
            onClick={() => setPlanCategory('daily5')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              planCategory === 'daily5'
                ? 'bg-[#EAEAEA] text-[#111113] shadow-sm'
                : 'bg-[#101012] text-[#8E8E93] hover:text-white border border-[#242428]'
            }`}
          >
            5% Daily Plans (10D - 40D)
          </button>
          <button
            onClick={() => setPlanCategory('quantum')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              planCategory === 'quantum'
                ? 'bg-[#EAEAEA] text-[#111113] shadow-sm'
                : 'bg-[#101012] text-[#8E8E93] hover:text-white border border-[#242428]'
            }`}
          >
            Quantum Yield Plans
          </button>
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 flex-1 min-h-0 overflow-y-auto items-stretch pr-0.5">
        {plans
          .filter((p) => {
            if (planCategory === 'quantum') return p.planId.includes('quantum');
            if (planCategory === 'daily5') return !p.planId.includes('quantum');
            return true;
          })
          .map((plan) => {
          const isVip = plan.isUnlimitedMax || plan.name.includes('VIP');
          const isLite = plan.name.includes('LITE');
          const isStandard = plan.name.includes('STANDARD');
          const isPro = plan.name.includes('PRO');

          return (
            <div
              key={plan.planId}
              onClick={() => handleOpenPlanModal(plan)}
              className={`bg-[#141416] border rounded-xl p-3 sm:p-4 flex flex-col justify-between min-h-[200px] sm:min-h-[220px] transition relative overflow-hidden group cursor-pointer active:scale-[0.98] hover:shadow-lg ${
                isVip
                  ? 'border-amber-500/50 hover:border-amber-400 bg-gradient-to-br from-[#181d2c] via-[#141416] to-[#1a1505]'
                  : isPro
                  ? 'border-purple-500/40 hover:border-purple-400 bg-gradient-to-br from-[#17142b] to-[#141416]'
                  : isStandard
                  ? 'border-blue-500/40 hover:border-blue-400 bg-gradient-to-br from-[#0e1c36] to-[#141416]'
                  : 'border-[#2E2E34] hover:border-sky-400 bg-gradient-to-br from-[#0c221a] to-[#141416]'
              }`}
            >
              {/* VIP / Highlight corner badge */}
              {isVip && (
                <div className="absolute top-0 right-0 bg-amber-500 text-[#101012] font-bold text-[8px] sm:text-[9px]  px-2 py-0.5 rounded-bl uppercase tracking-tight">
                  VIP
                </div>
              )}

              {/* Card Header */}
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <h3 className="text-xs sm:text-sm font-bold text-white  truncate">
                    {plan.name.replace(' PLAN', '')}
                  </h3>
                  <span className="text-[9px] sm:text-[10px]  text-[#8E8E93] bg-[#1C1C1F] px-1.5 py-0.2 rounded shrink-0">
                    {plan.durationDays}D
                  </span>
                </div>
                <span className="text-[9px] sm:text-[10px] text-[#8E8E93]  block truncate">
                  Paid {plan.cyclesTotal}x
                </span>
              </div>

              {/* Center Focal Point: 5% Daily & Total ROI */}
              <div className="text-center my-auto py-1">
                <div className="flex items-baseline justify-center gap-0.5">
                  <span className="text-2xl sm:text-3xl font-black  text-[#EAEAEA] tracking-tight">
                    5%
                  </span>
                  <span className="text-[9px] sm:text-[10px]  text-[#8E8E93] font-semibold uppercase">
                    DAILY
                  </span>
                </div>
                <div className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-sky-500/15 border border-[#2E2E34] text-white  text-[9px] sm:text-[10px] font-bold">
                  +{plan.totalRoiPercent}% ROI
                </div>
              </div>

              {/* Card Footer: Range & Select CTA */}
              <div>
                <div className="text-center text-[10px] sm:text-[11px]  text-[#D4D4D8] mb-1.5 truncate">
                  ${plan.minimumAmount >= 1000 ? `${plan.minimumAmount / 1000}k` : plan.minimumAmount} - {plan.isUnlimitedMax ? '∞' : plan.maximumAmount >= 1000 ? `$${Math.round(plan.maximumAmount / 1000)}k` : `$${plan.maximumAmount}`}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenPlanModal(plan);
                  }}
                  className={`w-full py-1.5 sm:py-2 rounded  text-[10px] sm:text-xs font-bold transition flex items-center justify-center gap-1 shadow-sm ${
                    isVip
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : isPro
                      ? 'bg-purple-600 hover:bg-purple-500 text-white'
                      : isStandard
                      ? 'bg-blue-600 hover:bg-blue-500 text-white'
                      : 'bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white'
                  }`}
                >
                  <span>Select</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Plan Execution & Profit Calculator Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-xl max-w-lg w-full p-4 sm:p-6 text-xs  animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#242428] pb-3 mb-4">
              <div>
                <span className="text-[10px] text-[#EAEAEA]  uppercase">
                  {selectedPlan.durationDays}-Day Cycle • 5% Daily ROI
                </span>
                <h3 className="text-base font-bold text-white ">{selectedPlan.name}</h3>
              </div>
              <button
                onClick={() => setSelectedPlan(null)}
                className="text-[#8E8E93] hover:text-white text-lg p-1"
              >
                ✕
              </button>
            </div>

            {errorMessage && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
            {successMessage && (
              <div className="mb-4 p-3 bg-[#222226] border border-[#2E2E34] text-white rounded flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="space-y-4">
              {/* Input Amount */}
              <div>
                <div className="flex justify-between items-center mb-1 text-[#D4D4D8]">
                  <span>Allocation Amount (USD)</span>
                  <span className="text-[#8E8E93]">
                    Available: ${availableBal.toLocaleString()}
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-[#8E8E93] text-sm">$</span>
                  <input
                    type="number"
                    min={selectedPlan.minimumAmount}
                    max={selectedPlan.isUnlimitedMax ? undefined : selectedPlan.maximumAmount}
                    step={50}
                    value={investmentAmount}
                    onChange={(e) => setInvestmentAmount(Number(e.target.value))}
                    className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded p-2.5 pl-8 text-white text-base  focus:outline-none"
                  />
                </div>
                <div className="flex justify-between text-[10px] text-[#8E8E93] mt-1">
                  <span>Min: ${selectedPlan.minimumAmount.toLocaleString()}</span>
                  <span>
                    Max: {selectedPlan.isUnlimitedMax ? 'Unlimited' : `$${selectedPlan.maximumAmount.toLocaleString()}`}
                  </span>
                </div>
              </div>

              {/* Quick Min / Preset Buttons */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setInvestmentAmount(selectedPlan.minimumAmount)}
                  className="bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] py-1 text-[#D4D4D8] rounded text-center transition text-[10px]"
                >
                  MIN (${selectedPlan.minimumAmount.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInvestmentAmount(
                      Math.max(selectedPlan.minimumAmount, roundCurrency(selectedPlan.minimumAmount * 2))
                    )
                  }
                  className="bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] py-1 text-[#D4D4D8] rounded text-center transition text-[10px]"
                >
                  2x MIN
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInvestmentAmount(
                      Math.max(selectedPlan.minimumAmount, roundCurrency(availableBal * 0.5))
                    )
                  }
                  className="bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] py-1 text-[#D4D4D8] rounded text-center transition text-[10px]"
                >
                  50% BALANCE
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInvestmentAmount(
                      Math.max(
                        selectedPlan.minimumAmount,
                        selectedPlan.isUnlimitedMax
                          ? availableBal
                          : Math.min(selectedPlan.maximumAmount, availableBal)
                      )
                    )
                  }
                  className="bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] py-1 text-[#EAEAEA] rounded text-center transition text-[10px] font-bold"
                >
                  MAX AVAILABLE
                </button>
              </div>

              {/* Live Profit Calculation Breakdown */}
              <div className="bg-[#101012] border border-[#242428] rounded p-3 space-y-2 text-[#D4D4D8]">
                <div className="flex justify-between items-center text-xs font-semibold text-[#8E8E93] border-b border-[#242428] pb-1.5">
                  <span className="flex items-center gap-1 text-[#EAEAEA]">
                    <Calculator className="w-3.5 h-3.5" />
                    Profit Breakdown Engine
                  </span>
                  <span className="text-white">5% Daily ROI</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[#8E8E93]">Daily Return (5%):</span>
                  <span className="font-bold text-[#EAEAEA]">+${calculated.dailyProfit.toLocaleString()} / day</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8E8E93]">Payout Cycles:</span>
                  <span className="text-white">{selectedPlan.cyclesTotal} Times ({selectedPlan.durationDays} Days)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8E8E93]">Total Net Profit ({selectedPlan.totalRoiPercent}%):</span>
                  <span className="font-bold text-[#EAEAEA]">+${calculated.totalProfit.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8E8E93]">Principal Refund:</span>
                  <span className="text-white">${investmentAmount.toLocaleString()} (100% Returned)</span>
                </div>
                <div className="flex justify-between border-t border-[#242428] pt-2 text-sm font-semibold">
                  <span className="text-white">Total Expected Payout:</span>
                  <span className="text-[#EAEAEA] text-base font-bold">
                    ${calculated.totalMaturityPayout.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Agreement */}
              <label className="flex items-start gap-2 cursor-pointer text-[#D4D4D8] text-[11px]">
                <input
                  type="checkbox"
                  checked={agreedToTerms}
                  onChange={(e) => setAgreedToTerms(e.target.checked)}
                  className="mt-0.5 rounded bg-[#101012] border-slate-700 text-sky-500 focus:ring-0"
                />
                <span>
                  I confirm allocation of ${investmentAmount.toLocaleString()} into {selectedPlan.name} on Indexacapitaltrades.com. Daily 5% returns will be distributed for {selectedPlan.cyclesTotal} cycles.
                </span>
              </label>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="w-1/3 bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] text-[#D4D4D8] py-2.5 rounded  transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || isInsufficient || isBelowMin || isAboveMax || !agreedToTerms}
                  onClick={handleExecuteInvestment}
                  className={`w-2/3 py-2.5 rounded  font-semibold transition flex items-center justify-center gap-2 ${
                    isSubmitting || isInsufficient || isBelowMin || isAboveMax || !agreedToTerms
                      ? 'bg-slate-800 text-[#71717A] cursor-not-allowed border border-slate-700'
                      : 'bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white shadow-lg shadow-sky-600/20'
                  }`}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Activating Plan...
                    </span>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Confirm & Activate Plan
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
