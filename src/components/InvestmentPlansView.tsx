import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Lock,
  Layers,
  Calculator,
} from 'lucide-react';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { InvestmentPlan } from '../types/index.ts';
import {
  DEFAULT_PLANS,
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
  const [plans, setPlans] = useState<InvestmentPlan[]>(DEFAULT_PLANS);
  const [selectedPlan, setSelectedPlan] = useState<InvestmentPlan | null>(null);
  const [investmentAmount, setInvestmentAmount] = useState<number>(50);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Load plans from Firestore (filtering out any legacy non-official quantum plans)
  useEffect(() => {
    const plansRef = collection(db, 'investmentPlans');
    const unsub = onSnapshot(
      plansRef,
      (snap) => {
        if (!snap.empty) {
          const loaded: InvestmentPlan[] = [];
          snap.forEach((d) => {
            const data = d.data() as InvestmentPlan;
            if (!data.planId.startsWith('plan-quantum-')) {
              loaded.push(data);
            }
          });
          if (loaded.length > 0) {
            loaded.sort((a, b) => a.minimumAmount - b.minimumAmount);
            setPlans(loaded);
          }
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

      triggerHurrayEffect({
        badge: 'Hurray! Plan Activated',
        title: `${selectedPlan.name} Is Now Live`,
        subtitle: `$${investmentAmount.toLocaleString()} allocated · Earning ${selectedPlan.dailyRate}% daily across ${selectedPlan.cyclesTotal} cycles.`,
        intensity: 'grand',
      });

      setSuccessMessage(`${selectedPlan.name} activated successfully! Daily ${selectedPlan.dailyRate}% returns will start accruing.`);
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
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150">
      {/* Header and Brand Overview */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <img
                src="/logo.jpeg"
                alt="Indexa Capital"
                className="w-5 h-5 rounded object-cover border border-[#2E2E34] shrink-0"
                referrerPolicy="no-referrer"
              />
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Indexa Capital Investment Plans
              </h1>
              <span className="text-[10px] text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-2 py-0.5 rounded-full font-semibold">
                5% Daily ROI
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              Fixed-term investment plans featuring automated 5% daily returns across 10, 20, 30, and 40-day cycles.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs bg-[#101012] border border-[#242428] px-3.5 py-2 rounded-2xl self-start md:self-auto">
            <span className="text-[#8E8E93]">Available Funds:</span>
            <span className="font-bold text-white text-sm tabular-nums">
              ${availableBal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
        {plans.map((plan) => {
          const isVip = plan.isUnlimitedMax || plan.name.includes('VIP');
          const isLite = plan.name.includes('LITE');
          const isStandard = plan.name.includes('STANDARD');
          const isPro = plan.name.includes('PRO');

          return (
            <div
              key={plan.planId}
              onClick={() => handleOpenPlanModal(plan)}
              className={`border rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[220px] transition relative overflow-hidden group cursor-pointer active:scale-[0.98] hover:shadow-lg ${
                isVip
                  ? 'border-[#94651F]/70 hover:border-[#CF9234] bg-gradient-to-br from-[#38250B] via-[#271822] to-[#121218]'
                  : isPro
                  ? 'border-[#5D38A8]/70 hover:border-[#855CE0] bg-gradient-to-br from-[#27154A] via-[#182042] to-[#11131A]'
                  : isStandard
                  ? 'border-[#257369]/65 hover:border-[#3AB0A0] bg-gradient-to-br from-[#0C2C2A] via-[#112238] to-[#11131A]'
                  : isLite
                  ? 'border-[#335CAD]/70 hover:border-[#5687EB] bg-gradient-to-br from-[#0F254E] via-[#1B1D42] to-[#11131D]'
                  : 'border-[#2D4B82]/65 hover:border-[#4975C4] bg-gradient-to-br from-[#12223D] via-[#181A2E] to-[#111318]'
              }`}
            >
              {/* VIP highlight label */}
              {isVip && (
                <div className="absolute top-0 right-0 bg-amber-500 text-[#101012] font-bold text-[9px] px-2.5 py-0.5 rounded-bl-lg uppercase tracking-tight">
                  VIP
                </div>
              )}

              {/* Card Header */}
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <h3 className="text-sm font-bold text-white truncate">
                    {plan.name}
                  </h3>
                  <span className="text-[11px] font-mono text-[#D4D4D8] shrink-0">
                    {plan.durationDays}D
                  </span>
                </div>
                <span className="text-[11px] text-[#A1A1AA] block truncate">
                  Paid {plan.cyclesTotal} times · {plan.dailyRate}% ROI each time
                </span>
              </div>

              {/* Center Focal Point */}
              <div className="text-center my-auto py-3">
                <div className="flex items-baseline justify-center gap-1">
                  <span className="text-3xl font-black font-mono tabular-nums text-white tracking-tight">
                    {plan.dailyRate}%
                  </span>
                  <span className="text-[10px] text-[#A1A1AA] font-semibold uppercase">
                    DAILY
                  </span>
                </div>
                <div className="text-xs font-mono font-semibold text-[#4ADE80] mt-1">
                  +{plan.totalRoiPercent}% Total Net Profit
                </div>
              </div>

              {/* Card Footer: Range & Select CTA */}
              <div>
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#D4D4D8] mb-3 pt-2.5 border-t border-white/10">
                  <span>Min ${plan.minimumAmount.toLocaleString()}</span>
                  <span>
                    Max {plan.isUnlimitedMax ? 'Unlimited' : `$${plan.maximumAmount.toLocaleString()}`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenPlanModal(plan);
                  }}
                  className={`w-full py-2 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer ${
                    isVip
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : isPro
                      ? 'bg-purple-600 hover:bg-purple-500 text-white'
                      : isStandard
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-blue-600 hover:bg-blue-500 text-white'
                  }`}
                >
                  <span>Select Plan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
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
                  {selectedPlan.durationDays}-Day Cycle • {selectedPlan.dailyRate}% Daily ROI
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
                  <span className="text-white">{selectedPlan.dailyRate}% Daily ROI</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-[#8E8E93]">Daily Return ({selectedPlan.dailyRate}%):</span>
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
                  I confirm allocation of ${investmentAmount.toLocaleString()} into {selectedPlan.name} on Indexacapitaltrades.com. Daily {selectedPlan.dailyRate}% returns will be distributed for {selectedPlan.cyclesTotal} cycles.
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
                  className={`w-2/3 py-2.5 rounded-xl font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                    isSubmitting || isInsufficient || isBelowMin || isAboveMax || !agreedToTerms
                      ? 'bg-[#1C1C22] text-[#71717A] cursor-not-allowed border border-[#242428]'
                      : 'bg-[#EAEAEA] hover:bg-white text-[#111113] shadow-lg'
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
