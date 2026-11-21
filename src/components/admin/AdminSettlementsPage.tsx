import React, { useState, useEffect } from 'react';
import { Search, X, Play, RefreshCw } from 'lucide-react';
import {
  roundCurrency,
  computeLivePlanTelemetry,
  formatCountdownDuration,
} from '../../services/financialEngine.ts';
import { Investment } from '../../types/index.ts';
import { AdminSharedData } from './adminTypes.ts';
import { formatMadridDateTime, getServerNowMs } from '../../utils/serverTime.ts';

interface AdminSettlementsPageProps {
  data: AdminSharedData;
  busyId: string | null;
  isProcessingMaturity: boolean;
  onRunMaturityEngine: () => void;
  onStepDailyPayout: (inv: Investment) => void;
  onFastSettle: (inv: Investment) => void;
}

export const AdminSettlementsPage: React.FC<AdminSettlementsPageProps> = ({
  data,
  busyId,
  isProcessingMaturity,
  onRunMaturityEngine,
  onStepDailyPayout,
  onFastSettle,
}) => {
  const { allInvestments, userMap } = data;
  const [filter, setFilter] = useState<'active' | 'matured' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => getServerNowMs());

  const activeList = allInvestments.filter((i) => i.status === 'active');
  const maturedList = allInvestments.filter((i) => i.status === 'matured');

  useEffect(() => {
    if (activeList.length === 0) return;
    setNowMs(getServerNowMs());
    const id = window.setInterval(() => {
      setNowMs(getServerNowMs());
    }, 10000);
    return () => window.clearInterval(id);
  }, [activeList.length]);
  const activePrincipal = activeList.reduce((sum, i) => sum + (i.principal || 0), 0);
  const dailyLiability = activeList.reduce(
    (sum, i) => sum + (i.dailyProfit || roundCurrency(i.principal * ((i.dailyRate || 5) / 100))),
    0
  );
  const accruedTotal = allInvestments.reduce((sum, i) => sum + (i.accruedReturns || 0), 0);

  const qLower = search.trim().toLowerCase();
  const filtered = allInvestments.filter((inv) => {
    if (filter !== 'all' && inv.status !== filter) return false;
    if (!qLower) return true;
    const owner = userMap[inv.userId];
    return (
      inv.investmentId.toLowerCase().includes(qLower) ||
      inv.planName.toLowerCase().includes(qLower) ||
      (owner?.email || '').toLowerCase().includes(qLower) ||
      (owner?.fullName || '').toLowerCase().includes(qLower)
    );
  });

  return (
    <div className="space-y-5">
      {/* Page Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Settlements</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            5% Daily Yield &amp; Plan Positions
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Credit individual daily cycles or run full maturity settlement across open investor plans.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plan, investor, ID..."
              className="w-full bg-[#141416] border border-[#242428] focus:border-white rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isProcessingMaturity}
            onClick={onRunMaturityEngine}
            className="bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] font-bold text-xs px-4 py-2 rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isProcessingMaturity ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{isProcessingMaturity ? 'Settling...' : 'Run Settlement Engine'}</span>
          </button>
        </div>
      </div>

      {/* Page KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Active Principal</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            ${roundCurrency(activePrincipal).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {activeList.length} open contract{activeList.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Daily Payout Obligation</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#4ADE80] mt-1 block">
            ${roundCurrency(dailyLiability).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Per 24h cycle</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Returns Credited</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            ${roundCurrency(accruedTotal).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Across all contracts</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Completed Cycles</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#D4D4D8] mt-1 block">
            {maturedList.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Matured &amp; settled</span>
        </div>
      </div>

      {/* Positions Table */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start">
            {(['active', 'matured', 'all'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition cursor-pointer whitespace-nowrap ${
                  filter === status
                    ? 'bg-white text-[#0A0A0B] font-semibold'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#71717A] font-mono tabular-nums">
            Showing {filtered.length} position{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl space-y-2">
            <p>No {filter === 'all' ? '' : filter} investment contracts found.</p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white text-xs font-medium cursor-pointer"
              >
                Show All Contracts
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Contract</th>
                  <th className="py-2.5 px-3 font-medium">Investor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Principal</th>
                  <th className="py-2.5 px-3 font-medium text-right">Daily Return</th>
                  <th className="py-2.5 px-3 font-medium">Cycle Progress</th>
                  <th className="py-2.5 px-3 font-medium">Next Cycle</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filtered.map((inv) => {
                  const owner = userMap[inv.userId];
                  const completed = inv.payoutsCompleted || 0;
                  const pct = Math.min(100, Math.round((completed / Math.max(1, inv.cyclesTotal)) * 100));
                  const dailyAmt = inv.dailyProfit || roundCurrency(inv.principal * ((inv.dailyRate || 5) / 100));
                  const telemetry = computeLivePlanTelemetry(inv, nowMs);
                  return (
                    <tr key={inv.investmentId} className="hover:bg-[#19191D] transition">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-white block">{inv.investmentId}</span>
                        <span className="text-[11px] text-[#8E8E93] block">{inv.planName}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-white font-medium block">
                          {owner?.fullName || inv.userId.slice(0, 12)}
                        </span>
                        <span className="text-[11px] text-[#8E8E93] block">{owner?.email || '—'}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                        ${inv.principal.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4ADE80] whitespace-nowrap">
                        +${dailyAmt.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 min-w-[140px]">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#D4D4D8] mb-1">
                          <span>{completed} / {inv.cyclesTotal}</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-[#222228] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#4ADE80] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums">
                        {inv.status !== 'active' ? (
                          <span className="text-[11px] text-[#71717A]">Matured</span>
                        ) : telemetry.isDueNow ? (
                          <div>
                            <span className="text-[11px] font-semibold text-amber-400 block">
                              Due now
                            </span>
                            <span className="text-[10px] text-[#71717A] block">
                              Ready to credit
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="text-[11px] font-semibold text-white block">
                              {formatCountdownDuration(telemetry.msUntilNextPayout)}
                            </span>
                            <span className="text-[10px] text-[#71717A] block">
                              {formatMadridDateTime(telemetry.nextPayoutMs, { includeZone: false })}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            inv.status === 'active' ? 'text-[#4ADE80]' : 'text-[#A1A1AA]'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {inv.status === 'active' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === inv.investmentId}
                              onClick={() => onStepDailyPayout(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#1F1F26] hover:bg-[#2A2A34] text-white border border-[#32323C] text-[11px] font-medium transition cursor-pointer"
                            >
                              +1 Cycle
                            </button>
                            <button
                              type="button"
                              disabled={busyId === inv.investmentId}
                              onClick={() => onFastSettle(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                            >
                              Mature All
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#71717A]">Completed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
