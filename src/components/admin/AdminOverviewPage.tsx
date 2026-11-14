import React from 'react';
import {
  Play,
  RefreshCw,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  Users,
  Wallet as WalletIcon,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { roundCurrency } from '../../services/financialEngine.ts';
import {
  Transaction,
  WithdrawalRequest,
  ReferralCommission,
} from '../../types/index.ts';
import { AdminPageId, AdminSharedData } from './adminTypes.ts';

interface AdminOverviewPageProps {
  data: AdminSharedData;
  isProcessingMaturity: boolean;
  onRunMaturityEngine: () => void;
  onNavigatePage: (page: AdminPageId) => void;
  onOpenApproveDeposit: (tx: Transaction) => void;
  onOpenRejectDeposit: (tx: Transaction) => void;
  onOpenApproveWithdrawal: (wd: WithdrawalRequest) => void;
  onOpenRejectWithdrawal: (wd: WithdrawalRequest) => void;
  onApproveRefCommission: (comm: ReferralCommission) => void;
  busyId: string | null;
}

export const AdminOverviewPage: React.FC<AdminOverviewPageProps> = ({
  data,
  isProcessingMaturity,
  onRunMaturityEngine,
  onNavigatePage,
  onOpenApproveDeposit,
  onOpenApproveWithdrawal,
  onApproveRefCommission,
  busyId,
}) => {
  const {
    users,
    userMap,
    wallets,
    depositTransactions,
    withdrawals,
    allInvestments,
    plans,
    ledgerEntries,
    referralCommissions,
  } = data;

  const pendingDeposits = depositTransactions.filter((t) => t.status === 'pending');
  const pendingDepositsTotal = pendingDeposits.reduce((sum, t) => sum + (t.amount || 0), 0);

  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
  const pendingWithdrawalsTotal = pendingWithdrawals.reduce((sum, w) => sum + (w.amount || 0), 0);

  const activeContracts = allInvestments.filter((i) => i.status === 'active');
  const activeAum = activeContracts.reduce((sum, i) => sum + (i.principal || 0), 0);
  const dailyYieldLiability = activeContracts.reduce(
    (sum, i) => sum + (i.dailyProfit || roundCurrency(i.principal * ((i.dailyRate || 5) / 100))),
    0
  );

  const walletList = Object.values(wallets);
  const totalUserAvailable = walletList.reduce((sum, w) => sum + (w.availableBalance || 0), 0);
  const totalUserReserved = walletList.reduce((sum, w) => sum + (w.reservedBalance || 0), 0);
  const totalDepositedAllTime = walletList.reduce((sum, w) => sum + (w.totalDeposited || 0), 0);
  const totalWithdrawnAllTime = walletList.reduce((sum, w) => sum + (w.totalWithdrawn || 0), 0);

  const totalDebits = ledgerEntries.reduce((sum, e) => sum + (e.debit || 0), 0);
  const totalCredits = ledgerEntries.reduce((sum, e) => sum + (e.credit || 0), 0);
  const isLedgerBalanced = Math.abs(totalDebits - totalCredits) < 0.01;
  const adminCount = users.filter((u) => u.isAdmin === true || u.isadmin === true || u.role === 'admin').length;
  const pendingRefComms = referralCommissions.filter((c) => c.status === 'pending');

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Overview</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Operations Overview
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Real-time platform balances, pending approval queues, and settlement status.
          </p>
        </div>

        <button
          type="button"
          disabled={isProcessingMaturity}
          onClick={onRunMaturityEngine}
          className="bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          {isProcessingMaturity ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          <span>{isProcessingMaturity ? 'Settling Matured Plans...' : 'Run Settlement Engine'}</span>
        </button>
      </div>

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => onNavigatePage('settlements')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Active AUM</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            ${roundCurrency(activeAum).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] tabular-nums mt-0.5 block">
            {activeContracts.length} active contracts
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('deposits')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Pending Deposits</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            ${roundCurrency(pendingDepositsTotal).toLocaleString()}
          </span>
          <span
            className={`text-[11px] font-medium mt-0.5 block ${
              pendingDeposits.length > 0 ? 'text-amber-400' : 'text-[#71717A]'
            }`}
          >
            {pendingDeposits.length} awaiting review
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('withdrawals')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Pending Payouts</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            ${roundCurrency(pendingWithdrawalsTotal).toLocaleString()}
          </span>
          <span
            className={`text-[11px] font-medium mt-0.5 block ${
              pendingWithdrawals.length > 0 ? 'text-amber-400' : 'text-[#71717A]'
            }`}
          >
            {pendingWithdrawals.length} queued
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('users')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">User Cash Pool</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            ${roundCurrency(totalUserAvailable).toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] font-mono tabular-nums mt-0.5 block">
            ${roundCurrency(totalUserReserved).toLocaleString()} locked
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('users')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Accounts</span>
          <span className="text-lg font-bold text-white font-mono tabular-nums mt-1 block">
            {users.length}
          </span>
          <span className="text-[11px] text-[#4ADE80] font-medium mt-0.5 block">
            {adminCount} admin{adminCount === 1 ? '' : 's'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('ledger')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Ledger Proof</span>
          <span
            className={`text-lg font-bold mt-1 block ${
              isLedgerBalanced ? 'text-[#4ADE80]' : 'text-rose-400'
            }`}
          >
            {isLedgerBalanced ? 'Balanced' : 'Mismatch'}
          </span>
          <span className="text-[11px] text-[#71717A] font-mono tabular-nums mt-0.5 block">
            {ledgerEntries.length} entries
          </span>
        </button>
      </div>

      {/* Action Queues Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Queue 1: Pending Deposits */}
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowDownLeft className="w-4 h-4 text-[#4ADE80]" />
                <span>Pending Deposits ({pendingDeposits.length})</span>
              </h2>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                Incoming crypto transfers awaiting admin verification.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePage('deposits')}
              className="text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingDeposits.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
              All deposit requests have been cleared.
            </div>
          ) : (
            <div className="divide-y divide-[#222226]">
              {pendingDeposits.slice(0, 4).map((tx) => {
                const owner = userMap[tx.userId];
                return (
                  <div key={tx.transactionId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {owner?.fullName || tx.userId.slice(0, 12)}
                      </div>
                      <div className="text-[11px] text-[#8E8E93] truncate">
                        {tx.cryptoCurrency || 'USD'} · {tx.reference}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-mono tabular-nums font-bold text-white">
                        ${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === tx.transactionId}
                        onClick={() => onOpenApproveDeposit(tx)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Queue 2: Pending Withdrawals */}
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowUpRight className="w-4 h-4 text-amber-400" />
                <span>Pending Withdrawals ({pendingWithdrawals.length})</span>
              </h2>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                Payout requests queued for wallet transfer &amp; TXID confirmation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePage('withdrawals')}
              className="text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingWithdrawals.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
              No withdrawal requests waiting in queue.
            </div>
          ) : (
            <div className="divide-y divide-[#222226]">
              {pendingWithdrawals.slice(0, 4).map((wd) => (
                <div key={wd.requestId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {wd.userName || wd.userEmail || 'Investor'}
                    </div>
                    <div className="text-[11px] font-mono text-[#8E8E93] truncate">
                      {wd.cryptoCurrency || 'USDT'} · {wd.destination.slice(0, 18)}...
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-mono tabular-nums font-bold text-white">
                      ${wd.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === wd.requestId}
                      onClick={() => onOpenApproveWithdrawal(wd)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                    >
                      Approve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Summary Grid: Platform Treasury & Quick Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <WalletIcon className="w-4 h-4 text-[#A1A1AA]" />
              <span>Platform Liquidity &amp; Treasury Summary</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePage('ledger')}
              className="text-xs text-[#8E8E93] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View Ledger</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
              <span className="text-[11px] text-[#8E8E93] block">All-Time Deposits</span>
              <span className="text-sm font-bold font-mono tabular-nums text-white mt-1 block">
                ${roundCurrency(totalDepositedAllTime).toLocaleString()}
              </span>
            </div>
            <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
              <span className="text-[11px] text-[#8E8E93] block">All-Time Payouts</span>
              <span className="text-sm font-bold font-mono tabular-nums text-white mt-1 block">
                ${roundCurrency(totalWithdrawnAllTime).toLocaleString()}
              </span>
            </div>
            <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
              <span className="text-[11px] text-[#8E8E93] block">Daily 5% Payout Load</span>
              <span className="text-sm font-bold font-mono tabular-nums text-[#4ADE80] mt-1 block">
                ${roundCurrency(dailyYieldLiability).toLocaleString()} / day
              </span>
            </div>
            <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
              <span className="text-[11px] text-[#8E8E93] block">Active Plans</span>
              <span className="text-sm font-bold font-mono tabular-nums text-white mt-1 block">
                {plans.filter((p) => p.status === 'active').length} / {plans.length}
              </span>
            </div>
          </div>

          {pendingRefComms.length > 0 && (
            <div className="pt-2 border-t border-[#222226] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-[#D4D4D8]">
                <strong className="text-white">{pendingRefComms.length} pending referral commission(s)</strong>{' '}
                totaling{' '}
                <span className="font-mono text-[#4ADE80]">
                  $
                  {roundCurrency(
                    pendingRefComms.reduce((s, c) => s + (c.commissionAmount || 0), 0)
                  ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {pendingRefComms.length === 1 && (
                  <button
                    type="button"
                    disabled={busyId === `rcom-${pendingRefComms[0].commissionId}`}
                    onClick={() => onApproveRefCommission(pendingRefComms[0])}
                    className="px-3 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
                  >
                    Approve &amp; Credit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigatePage('referrals')}
                  className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-xs font-medium cursor-pointer"
                >
                  Open Referrals Page
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Dedicated Pages Quick Directory */}
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
            <span>Admin Directory</span>
          </h2>
          <div className="space-y-1.5">
            {[
              { id: 'users' as AdminPageId, label: 'Investors, Balances & Roles', icon: Users, meta: `${users.length} users` },
              { id: 'settlements' as AdminPageId, label: '5% Daily Yield Positions', icon: Play, meta: `${activeContracts.length} active` },
              { id: 'plans' as AdminPageId, label: 'Fixed-Term Plans Manager', icon: TrendingUp, meta: `${plans.length} plans` },
              { id: 'referrals' as AdminPageId, label: 'Referral Network & Bonuses', icon: ArrowUpRight, meta: `${pendingRefComms.length} pending` },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigatePage(item.id)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#0E0E10] hover:bg-[#1A1A1F] border border-[#222226] text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                    <span className="text-xs font-medium text-white truncate">{item.label}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#8E8E93] shrink-0 ml-2">
                    {item.meta}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
