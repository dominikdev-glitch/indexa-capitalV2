import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import { roundCurrency } from '../../services/financialEngine.ts';
import { ReferralCommission } from '../../types/index.ts';
import { AdminSharedData } from './adminTypes.ts';
import { formatMadridDate } from '../../utils/serverTime.ts';

interface AdminReferralsPageProps {
  data: AdminSharedData;
  busyId: string | null;
  onApproveCommission: (comm: ReferralCommission) => void;
  onApproveAllCommissions: () => void;
}

export const AdminReferralsPage: React.FC<AdminReferralsPageProps> = ({
  data,
  busyId,
  onApproveCommission,
  onApproveAllCommissions,
}) => {
  const { referrals, referralCommissions, userMap } = data;
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 1 | 2 | 3>('all');

  const pendingReferralCommissions = referralCommissions.filter((c) => c.status === 'pending');

  const qLower = search.trim().toLowerCase();
  const filteredReferrals = referrals.filter((r) => {
    if (tierFilter !== 'all' && r.tier !== tierFilter) return false;
    if (!qLower) return true;
    const referrer = userMap[r.referrerUid];
    const referred = userMap[r.referredUserId];
    return (
      r.referralCodeUsed.toLowerCase().includes(qLower) ||
      r.referredName.toLowerCase().includes(qLower) ||
      r.referredPartnerCode.toLowerCase().includes(qLower) ||
      (referrer?.email || '').toLowerCase().includes(qLower) ||
      (referrer?.fullName || '').toLowerCase().includes(qLower) ||
      (referred?.email || '').toLowerCase().includes(qLower)
    );
  });

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Referrals</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Referral Network &amp; Commission Payouts
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Monitor multi-tier referral conversions and approve pending partner bonus credits.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search partner, code, email..."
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
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Tracked Referrals</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            {referrals.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {referrals.filter((r) => r.tier === 1).length} direct · {referrals.filter((r) => r.tier > 1).length} sub-tier
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Active Conversions</span>
          <span className="text-lg font-bold text-[#4ADE80] font-mono tabular-nums mt-1 block">
            {referrals.filter((r) => r.status === 'active').length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Deposited or invested</span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Credited Payouts</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            $
            {roundCurrency(
              referralCommissions
                .filter((c) => c.status === 'credited')
                .reduce((sum, c) => sum + (c.commissionAmount || 0), 0)
            ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#4ADE80] mt-0.5 block">Paid to partner wallets</span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Pending Commissions</span>
          <span className="text-lg font-bold text-amber-400 font-mono tabular-nums mt-1 block">
            $
            {roundCurrency(
              pendingReferralCommissions.reduce((sum, c) => sum + (c.commissionAmount || 0), 0)
            ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {pendingReferralCommissions.length} awaiting approval
          </span>
        </div>
      </div>

      {/* Pending Partner Commissions Queue */}
      {pendingReferralCommissions.length > 0 && (
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Pending Partner Commissions ({pendingReferralCommissions.length})
              </h2>
              <p className="text-xs text-[#8E8E93]">
                Commissions triggered by referred partner plan activations awaiting treasury credit.
              </p>
            </div>
            <button
              type="button"
              disabled={busyId === 'rcom-all'}
              onClick={onApproveAllCommissions}
              className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] text-xs font-bold transition cursor-pointer self-start"
            >
              {busyId === 'rcom-all' ? 'Crediting...' : 'Approve & Credit All'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Referrer (Earner)</th>
                  <th className="py-2.5 px-3 font-medium">Referred Partner</th>
                  <th className="py-2.5 px-3 font-medium">Tier / Source</th>
                  <th className="py-2.5 px-3 font-medium text-right">Volume</th>
                  <th className="py-2.5 px-3 font-medium text-right">Commission</th>
                  <th className="py-2.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {pendingReferralCommissions.map((comm) => {
                  const earner = userMap[comm.referrerUid];
                  return (
                    <tr key={comm.commissionId} className="hover:bg-[#19191D] transition">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-semibold text-white block">
                          {earner?.fullName || comm.referrerUid.slice(0, 10)}
                        </span>
                        <span className="text-[10px] text-[#71717A]">{earner?.email || comm.referrerUid}</span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-white block">{comm.referredName}</span>
                        <span className="text-[10px] font-mono text-[#71717A]">{comm.sourceId}</span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#D4D4D8] capitalize">
                        Tier {comm.tier} ({comm.ratePercent}%) · {comm.sourceType}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                        ${comm.sourceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#4ADE80] whitespace-nowrap">
                        +${comm.commissionAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === `rcom-${comm.commissionId}`}
                          onClick={() => onApproveCommission(comm)}
                          className="px-3 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                        >
                          {busyId === `rcom-${comm.commissionId}` ? 'Crediting...' : 'Approve & Credit'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Platform Referral Attribution Ledger */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">
              Referral Attribution Ledger ({filteredReferrals.length})
            </h2>
            <p className="text-xs text-[#8E8E93]">
              Every tracked referral relationship, deposit/investment volume, and credited commission.
            </p>
          </div>
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start">
            {(['all', 1, 2, 3] as const).map((tier) => (
              <button
                key={String(tier)}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  tierFilter === tier
                    ? 'bg-white text-[#0A0A0B] font-semibold'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                {tier === 'all' ? 'All Tiers' : `Tier ${tier}`}
              </button>
            ))}
          </div>
        </div>

        {filteredReferrals.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
            No referral attributions recorded for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Referrer</th>
                  <th className="py-2.5 px-3 font-medium">Referred Investor</th>
                  <th className="py-2.5 px-3 font-medium">Tier</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deposited</th>
                  <th className="py-2.5 px-3 font-medium text-right">Invested</th>
                  <th className="py-2.5 px-3 font-medium text-right">Earned</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filteredReferrals.map((r) => {
                  const referrer = userMap[r.referrerUid];
                  const referred = userMap[r.referredUserId];
                  return (
                    <tr key={r.referralId} className="hover:bg-[#19191D] transition">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-semibold text-white block">
                          {referrer?.fullName || r.referrerCode}
                        </span>
                        <span className="text-[10px] text-[#71717A]">
                          {referrer?.email || r.referrerUid.slice(0, 12)} · Code {r.referralCodeUsed}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-medium text-white block">
                          {referred?.fullName || r.referredName}
                        </span>
                        <span className="text-[10px] text-[#71717A]">
                          {referred?.email || r.referredMaskedEmail} ({r.referredPartnerCode})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-[11px] font-mono text-[#D4D4D8]">
                          Tier {r.tier} ({r.commissionRate}%)
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                        ${(r.totalDepositedVolume || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#D4D4D8] whitespace-nowrap">
                        ${(r.totalInvestedVolume || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#4ADE80] whitespace-nowrap">
                        +${(r.commissionEarned || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            r.status === 'active' ? 'text-[#4ADE80]' : 'text-[#A1A1AA]'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                        {formatMadridDate(r.createdAt)}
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
