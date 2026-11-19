import React, { useState } from 'react';
import { Search, X, Copy, Check } from 'lucide-react';
import { roundCurrency } from '../../services/financialEngine.ts';
import { WithdrawalRequest } from '../../types/index.ts';
import { AdminSharedData } from './adminTypes.ts';
import { formatMadridDateTime } from '../../utils/serverTime.ts';

interface AdminWithdrawalsPageProps {
  data: AdminSharedData;
  busyId: string | null;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
  onOpenApprove: (wd: WithdrawalRequest) => void;
  onOpenReject: (wd: WithdrawalRequest) => void;
}

export const AdminWithdrawalsPage: React.FC<AdminWithdrawalsPageProps> = ({
  data,
  busyId,
  copiedKey,
  onCopy,
  onOpenApprove,
  onOpenReject,
}) => {
  const { withdrawals } = data;
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [search, setSearch] = useState('');

  const pendingList = withdrawals.filter((w) => w.status === 'pending');
  const approvedList = withdrawals.filter((w) => w.status === 'approved');
  const rejectedList = withdrawals.filter((w) => w.status === 'rejected');

  const pendingTotal = pendingList.reduce((sum, w) => sum + (w.amount || 0), 0);
  const approvedTotal = approvedList.reduce((sum, w) => sum + (w.amount || 0), 0);

  const qLower = search.trim().toLowerCase();
  const filtered = withdrawals.filter((wd) => {
    if (filter !== 'all' && wd.status !== filter) return false;
    if (!qLower) return true;
    return (
      wd.requestId.toLowerCase().includes(qLower) ||
      wd.destination.toLowerCase().includes(qLower) ||
      (wd.userEmail || '').toLowerCase().includes(qLower) ||
      (wd.userName || '').toLowerCase().includes(qLower)
    );
  });

  return (
    <div className="space-y-5">
      {/* Page Header & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Withdrawals</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Withdrawal &amp; Payout Queue
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Confirm outbound crypto wallet addresses, attach payout TXIDs, or refund declined requests.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search investor, wallet, ID..."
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

      {/* Page KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Queued Payouts</span>
          <span className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-1 block">
            ${roundCurrency(pendingTotal).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {pendingList.length} pending
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Sent All-Time</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#4ADE80] mt-1 block">
            ${roundCurrency(approvedTotal).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {approvedList.length} paid
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Rejected / Refunded</span>
          <span className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-1 block">
            {rejectedList.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Returned to user balance</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Requests</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {withdrawals.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">All-time submissions</span>
        </div>
      </div>

      {/* Main Data Table Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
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
            Showing {filtered.length} request{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl space-y-2">
            <p>No {filter === 'all' ? '' : filter} withdrawal requests found.</p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white text-xs font-medium cursor-pointer"
              >
                Show All Withdrawals
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Request ID</th>
                  <th className="py-2.5 px-3 font-medium">Investor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-3 font-medium">Network</th>
                  <th className="py-2.5 px-3 font-medium">Destination Wallet</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filtered.map((wd) => (
                  <tr key={wd.requestId} className="hover:bg-[#19191D] transition">
                    <td className="py-3 px-3 font-mono font-semibold text-white whitespace-nowrap">
                      {wd.requestId}
                      <span className="block text-[10px] font-normal text-[#71717A]">
                        {formatMadridDateTime(wd.requestedAt, { includeZone: true })}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-medium text-white block">{wd.userName || 'Investor'}</span>
                      <span className="text-[11px] text-[#8E8E93] block">{wd.userEmail}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                      ${wd.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 text-[#D4D4D8] whitespace-nowrap">
                      {wd.cryptoCurrency || 'USDT'} · {wd.cryptoNetwork || 'TRC20'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 max-w-[220px]">
                        <span className="font-mono text-[11px] text-[#D4D4D8] truncate" title={wd.destination}>
                          {wd.destination}
                        </span>
                        <button
                          type="button"
                          onClick={() => onCopy(wd.requestId, wd.destination)}
                          className="p-1 rounded bg-[#1E1E24] hover:bg-[#2A2A32] text-[#A1A1AA] hover:text-white transition shrink-0 cursor-pointer"
                          title="Copy Address"
                        >
                          {copiedKey === wd.requestId ? (
                            <Check className="w-3 h-3 text-[#4ADE80]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold capitalize ${
                          wd.status === 'approved'
                            ? 'text-[#4ADE80]'
                            : wd.status === 'pending'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {wd.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {wd.status === 'pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === wd.requestId}
                            onClick={() => onOpenApprove(wd)}
                            className="px-3 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyId === wd.requestId}
                            onClick={() => onOpenReject(wd)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-mono text-[#71717A]">
                          {wd.payoutTxHash ? `${wd.payoutTxHash.slice(0, 12)}...` : 'Settled'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
