import React, { useState } from 'react';
import { Search, X, Copy, Check, Trash2 } from 'lucide-react';
import { roundCurrency } from '../../services/financialEngine.ts';
import { Transaction } from '../../types/index.ts';
import { AdminSharedData } from './adminTypes.ts';
import { formatMadridDateTime } from '../../utils/serverTime.ts';

interface AdminDepositsPageProps {
  data: AdminSharedData;
  busyId: string | null;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
  onOpenApprove: (tx: Transaction) => void;
  onOpenReject: (tx: Transaction) => void;
  onOpenDelete: (tx: Transaction) => void;
}

export const AdminDepositsPage: React.FC<AdminDepositsPageProps> = ({
  data,
  busyId,
  copiedKey,
  onCopy,
  onOpenApprove,
  onOpenReject,
  onOpenDelete,
}) => {
  const { depositTransactions, userMap } = data;
  const [filter, setFilter] = useState<'pending' | 'completed' | 'rejected' | 'all'>('pending');
  const [search, setSearch] = useState('');

  const pendingList = depositTransactions.filter((t) => t.status === 'pending');
  const completedList = depositTransactions.filter((t) => t.status === 'completed');
  const rejectedList = depositTransactions.filter((t) => t.status === 'rejected');

  const pendingTotal = pendingList.reduce((sum, t) => sum + (t.amount || 0), 0);
  const completedTotal = completedList.reduce((sum, t) => sum + (t.amount || 0), 0);

  const qLower = search.trim().toLowerCase();
  const filtered = depositTransactions.filter((tx) => {
    if (filter !== 'all' && tx.status !== filter) return false;
    if (!qLower) return true;
    const owner = userMap[tx.userId];
    return (
      tx.reference.toLowerCase().includes(qLower) ||
      tx.transactionId.toLowerCase().includes(qLower) ||
      (tx.txHash || '').toLowerCase().includes(qLower) ||
      (owner?.email || '').toLowerCase().includes(qLower) ||
      (owner?.fullName || '').toLowerCase().includes(qLower)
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
            <span className="text-[#D4D4D8]">Deposits</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Deposit Verification Queue
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Verify submitted crypto transfers before crediting user balances.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search investor, reference, TXID..."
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
          <span className="text-[11px] text-[#8E8E93] block">Pending Review</span>
          <span className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-1 block">
            ${roundCurrency(pendingTotal).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {pendingList.length} request{pendingList.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Approved Volume</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#4ADE80] mt-1 block">
            ${roundCurrency(completedTotal).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {completedList.length} credited
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Declined</span>
          <span className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-1 block">
            {rejectedList.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Unverified or cancelled</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Submissions</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {depositTransactions.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">All-time records</span>
        </div>
      </div>

      {/* Main Data Table Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start">
            {(['pending', 'completed', 'rejected', 'all'] as const).map((status) => (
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
            Showing {filtered.length} record{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl space-y-2">
            <p>No {filter === 'all' ? '' : filter} deposit requests match your filter.</p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white text-xs font-medium cursor-pointer"
              >
                Show All Deposits
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Reference</th>
                  <th className="py-2.5 px-3 font-medium">Investor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-3 font-medium">Network</th>
                  <th className="py-2.5 px-3 font-medium">TX Hash / Proof</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filtered.map((tx) => {
                  const owner = userMap[tx.userId];
                  const txHashVal = tx.txHash || tx.proofNote || '';
                  return (
                    <tr key={tx.transactionId} className="hover:bg-[#19191D] transition">
                      <td className="py-3 px-3 font-mono font-semibold text-white whitespace-nowrap">
                        {tx.reference}
                        <span className="block text-[10px] font-normal text-[#71717A]">
                          {formatMadridDateTime(tx.createdAt, { includeZone: true })}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-white block">
                          {owner?.fullName || tx.userId.slice(0, 12)}
                        </span>
                        <span className="text-[11px] text-[#8E8E93] block">
                          {owner?.email || tx.userId}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                        ${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-[#D4D4D8] whitespace-nowrap">
                        {tx.cryptoCurrency || 'USD'} · {tx.cryptoNetwork || 'On-Chain'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#A1A1AA] max-w-[220px]">
                        {txHashVal ? (
                          <div className="flex items-center gap-1.5">
                            <span className="truncate" title={txHashVal}>
                              {txHashVal}
                            </span>
                            <button
                              type="button"
                              onClick={() => onCopy(tx.transactionId, txHashVal)}
                              className="p-1 rounded bg-[#1E1E24] hover:bg-[#2A2A32] text-[#A1A1AA] hover:text-white shrink-0 cursor-pointer"
                              title="Copy TX Hash"
                            >
                              {copiedKey === tx.transactionId ? (
                                <Check className="w-3 h-3 text-[#4ADE80]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            tx.status === 'completed'
                              ? 'text-[#4ADE80]'
                              : tx.status === 'pending'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {tx.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === tx.transactionId}
                                onClick={() => onOpenApprove(tx)}
                                className="px-3 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === tx.transactionId}
                                onClick={() => onOpenReject(tx)}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-[#71717A] mr-1">Reviewed</span>
                          )}
                          <button
                            type="button"
                            disabled={busyId === tx.transactionId}
                            onClick={() => onOpenDelete(tx)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-rose-500/20 text-[#A1A1AA] hover:text-rose-300 border border-[#2E2E36] hover:border-rose-500/30 text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer"
                            title="Delete deposit record"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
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
