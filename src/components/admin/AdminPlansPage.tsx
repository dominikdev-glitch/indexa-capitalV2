import React from 'react';
import { RefreshCw, Plus } from 'lucide-react';
import { InvestmentPlan } from '../../types/index.ts';
import { AdminSharedData } from './adminTypes.ts';

interface AdminPlansPageProps {
  data: AdminSharedData;
  busyId: string | null;
  onResetPlans: () => void;
  onOpenCreatePlan: () => void;
  onTogglePlanStatus: (plan: InvestmentPlan) => void;
}

export const AdminPlansPage: React.FC<AdminPlansPageProps> = ({
  data,
  busyId,
  onResetPlans,
  onOpenCreatePlan,
  onTogglePlanStatus,
}) => {
  const { plans, allInvestments } = data;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Plans</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Fixed-Term Plans Manager ({plans.length})
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Configure plan terms, daily return percentages, capital limits, and availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyId === 'sync-plans'}
            onClick={onResetPlans}
            className="text-xs bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 font-medium cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'sync-plans' ? 'animate-spin' : ''}`} />
            <span>Re-Sync 4 Official Plans</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreatePlan}
            className="text-xs bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Plan</span>
          </button>
        </div>
      </div>

      {/* Plans Grid */}
      {plans.length === 0 ? (
        <div className="bg-[#141416] border border-dashed border-[#242428] rounded-2xl p-12 text-center space-y-3">
          <p className="text-xs text-[#8E8E93]">No investment plans configured yet.</p>
          <button
            type="button"
            onClick={onResetPlans}
            className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
          >
            Initialize Official Plans
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((p) => {
            const planActiveCount = allInvestments.filter(
              (inv) => inv.planId === p.planId && inv.status === 'active'
            ).length;
            return (
              <div key={p.planId} className="bg-[#141416] border border-[#242428] p-5 rounded-2xl space-y-4">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <span className="text-[11px] font-mono text-[#8E8E93] block">
                      {p.durationDays}-Day Term · {p.cyclesTotal} Payouts · {planActiveCount} active
                    </span>
                    <h3 className="text-base font-bold text-white mt-0.5">{p.name}</h3>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-lg text-[#4ADE80] shrink-0">
                    {p.dailyRate || p.rate}% / day
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 border-y border-[#222226] py-3 text-xs">
                  <div>
                    <span className="text-[10px] text-[#71717A] block">Min Capital</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      ${p.minimumAmount.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#71717A] block">Max Capital</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      {p.isUnlimitedMax ? 'Unlimited' : `$${p.maximumAmount.toLocaleString()}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#71717A] block">Net Return</span>
                    <span className="font-mono tabular-nums text-[#4ADE80] font-semibold">
                      +{p.totalRoiPercent}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className={`font-semibold capitalize ${p.status === 'active' ? 'text-[#4ADE80]' : 'text-amber-400'}`}>
                    Status: {p.status}
                  </span>
                  <button
                    type="button"
                    disabled={busyId === `plan-${p.planId}`}
                    onClick={() => onTogglePlanStatus(p)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-[11px] font-medium transition cursor-pointer"
                  >
                    {p.status === 'active' ? 'Pause Plan' : 'Activate Plan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
