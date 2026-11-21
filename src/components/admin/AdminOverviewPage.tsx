import React, { useState } from 'react';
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
  Share2,
  FileText,
  Search,
  X,
} from 'lucide-react';
import { roundCurrency } from '../../services/financialEngine.ts';
import {
  Transaction,
  WithdrawalRequest,
  ReferralCommission,
  UserProfile,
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
  onOpenAdjustWallet: (user: UserProfile) => void;
  busyId: string | null;
}

export const AdminOverviewPage: React.FC<AdminOverviewPageProps> = ({
  data,
  isProcessingMaturity,
  onRunMaturityEngine,
  onNavigatePage,
  onOpenAdjustWallet,
}) => {
  const {
    users,
    wallets,
    depositTransactions,
    withdrawals,
    allInvestments,
    plans,
    ledgerEntries,
    referralCommissions,
  } = data;

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'admins' | 'suspended'>('all');

  const pendingDeposits = depositTransactions.filter((t) => t.status === 'pending');
  const pendingDepositsTotal = roundCurrency(
    pendingDeposits.reduce((sum, t) => sum + (t.amount || 0), 0)
  );

  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
  const pendingWithdrawalsTotal = roundCurrency(
    pendingWithdrawals.reduce((sum, w) => sum + (w.amount || 0), 0)
  );

  const activeContracts = allInvestments.filter((i) => i.status === 'active');
  const activeAum = roundCurrency(
    activeContracts.reduce((sum, i) => sum + (i.principal || 0), 0)
  );

  const walletList = Object.values(wallets);
  const totalUserAvailable = roundCurrency(
    walletList.reduce((sum, w) => sum + (w.availableBalance || 0), 0)
  );

  const totalDebits = roundCurrency(ledgerEntries.reduce((sum, e) => sum + (e.debit || 0), 0));
  const totalCredits = roundCurrency(ledgerEntries.reduce((sum, e) => sum + (e.credit || 0), 0));
  const ledgerDiff = roundCurrency(Math.abs(totalDebits - totalCredits));
  const isLedgerBalanced = ledgerDiff < 0.01;

  const adminCount = users.filter(
    (u) => u.isAdmin === true || u.isadmin === true || u.role === 'admin'
  ).length;
  const suspendedCount = users.filter((u) => u.accountStatus === 'suspended').length;
  const pendingRefComms = referralCommissions.filter((c) => c.status === 'pending');

  const sectionButtons: Array<{
    id: AdminPageId;
    title: string;
    description: string;
    statusText: string;
    statusTone: 'neutral' | 'amber' | 'green' | 'rose';
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'deposits',
      title: 'Deposits',
      description: 'Review & approve incoming user deposits',
      statusText:
        pendingDeposits.length > 0
          ? `${pendingDeposits.length} waiting ($${pendingDepositsTotal.toLocaleString()})`
          : 'All deposits cleared',
      statusTone: pendingDeposits.length > 0 ? 'amber' : 'green',
      icon: ArrowDownLeft,
    },
    {
      id: 'withdrawals',
      title: 'Withdrawals',
      description: 'Approve or decline payout requests',
      statusText:
        pendingWithdrawals.length > 0
          ? `${pendingWithdrawals.length} waiting ($${pendingWithdrawalsTotal.toLocaleString()})`
          : 'No pending payouts',
      statusTone: pendingWithdrawals.length > 0 ? 'amber' : 'green',
      icon: ArrowUpRight,
    },
    {
      id: 'users',
      title: 'All Users',
      description: 'View profiles, wallets & edit balances',
      statusText: `${users.length} registered users`,
      statusTone: 'neutral',
      icon: Users,
    },
    {
      id: 'wallets',
      title: 'Deposit Wallets',
      description: 'Edit database receiving crypto addresses',
      statusText: '7 coins configured',
      statusTone: 'neutral',
      icon: WalletIcon,
    },
    {
      id: 'settlements',
      title: 'Daily Payouts',
      description: 'Run 5% daily profit cycles & settle plans',
      statusText: `${activeContracts.length} active ($${activeAum.toLocaleString()})`,
      statusTone: activeContracts.length > 0 ? 'green' : 'neutral',
      icon: Play,
    },
    {
      id: 'plans',
      title: 'Investment Plans',
      description: 'Create, edit, or pause investment plans',
      statusText: `${plans.filter((p) => p.status === 'active').length} of ${plans.length} active`,
      statusTone: 'neutral',
      icon: TrendingUp,
    },
    {
      id: 'referrals',
      title: 'Referrals',
      description: 'Track partner invites & pay bonuses',
      statusText:
        pendingRefComms.length > 0
          ? `${pendingRefComms.length} bonuses waiting`
          : 'All bonuses paid',
      statusTone: pendingRefComms.length > 0 ? 'amber' : 'neutral',
      icon: Share2,
    },
    {
      id: 'ledger',
      title: 'Ledger & Audit',
      description: 'Check debit/credit proof & activity log',
      statusText: isLedgerBalanced
        ? `Balanced · ${ledgerEntries.length} entries`
        : `Mismatch · Diff $${ledgerDiff.toLocaleString()}`,
      statusTone: isLedgerBalanced ? 'green' : 'rose',
      icon: FileText,
    },
  ];

  const qLower = userSearch.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    const userIsAdmin = Boolean(
      u.isAdmin === true || u.isadmin === true || u.role === 'admin'
    );
    if (userFilter === 'active' && u.accountStatus === 'suspended') return false;
    if (userFilter === 'admins' && !userIsAdmin) return false;
    if (userFilter === 'suspended' && u.accountStatus !== 'suspended') return false;
    if (!qLower) return true;
    return (
      u.fullName.toLowerCase().includes(qLower) ||
      u.email.toLowerCase().includes(qLower) ||
      u.uid.toLowerCase().includes(qLower) ||
      (u.referralCode || '').toLowerCase().includes(qLower)
    );
  });

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Home</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Admin Control Center
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Select any section below to open its dedicated page, or manage your overall users list directly.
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
          <span>{isProcessingMaturity ? 'Settling Plans...' : 'Run Daily Payouts'}</span>
        </button>
      </div>

      {/* Quick Platform Summary (4 clean metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Overall Users</span>
          <span className="text-xl font-bold text-white font-mono tabular-nums mt-1 block">
            {users.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            {adminCount} admin{adminCount === 1 ? '' : 's'} · {users.length - suspendedCount} active
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">User Cash Balances</span>
          <span className="text-xl font-bold text-white font-mono tabular-nums mt-1 block">
            ${totalUserAvailable.toLocaleString()}
          </span>
          <span className="text-[11px] text-[#71717A] font-mono tabular-nums mt-0.5 block">
            ${activeAum.toLocaleString()} active in plans
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Waiting Approvals</span>
          <span className="text-xl font-bold text-white font-mono tabular-nums mt-1 block">
            {pendingDeposits.length + pendingWithdrawals.length}
          </span>
          <span
            className={`text-[11px] mt-0.5 block ${
              pendingDeposits.length + pendingWithdrawals.length > 0
                ? 'text-amber-400 font-medium'
                : 'text-[#71717A]'
            }`}
          >
            {pendingDeposits.length} deposits · {pendingWithdrawals.length} withdrawals
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Ledger Proof</span>
          <span
            className={`text-xl font-bold mt-1 block ${
              isLedgerBalanced ? 'text-[#4ADE80]' : 'text-rose-400'
            }`}
          >
            {isLedgerBalanced ? 'Balanced' : 'Mismatch'}
          </span>
          <span className="text-[11px] text-[#71717A] font-mono tabular-nums mt-0.5 block">
            {isLedgerBalanced
              ? `${ledgerEntries.length} verified entries`
              : `Diff: $${ledgerDiff.toLocaleString()}`}
          </span>
        </div>
      </div>

      {/* All Admin Buttons — 4 Buttons Per Row, Each Opens Its Own Dedicated Page */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white">Quick Menu</h2>
          <span className="text-xs text-[#71717A]">
            Click any button to open its dedicated page
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {sectionButtons.map((btn) => {
            const Icon = btn.icon;
            const statusClass =
              btn.statusTone === 'amber'
                ? 'text-amber-400'
                : btn.statusTone === 'green'
                ? 'text-[#4ADE80]'
                : btn.statusTone === 'rose'
                ? 'text-rose-400'
                : 'text-[#A1A1AA]';

            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onNavigatePage(btn.id)}
                className="group bg-[#141416] hover:bg-[#1A1A1F] border border-[#242428] hover:border-[#3A3A44] rounded-2xl p-4 text-left transition flex flex-col justify-between gap-4 cursor-pointer min-h-[132px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#0E0E10] border border-[#242428] flex items-center justify-center shrink-0 text-white group-hover:border-[#3E3E48] transition">
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#52525B] group-hover:text-white group-hover:translate-x-0.5 transition shrink-0 mt-1" />
                </div>

                <div>
                  <h3 className="text-sm font-bold text-white">{btn.title}</h3>
                  <p className="text-xs text-[#8E8E93] mt-0.5 leading-snug">
                    {btn.description}
                  </p>
                  <span
                    className={`text-[11px] font-mono tabular-nums font-medium mt-2 block ${statusClass}`}
                  >
                    {btn.statusText}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Overall Users Section Directly on Intro Page */}
      <section className="bg-[#141416] border border-[#242428] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Overall Users ({users.length})
            </h2>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              All registered accounts on the platform with live balances and status.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name or email..."
                className="w-full bg-[#0E0E10] border border-[#242428] focus:border-white rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
              />
              {userSearch && (
                <button
                  type="button"
                  onClick={() => setUserSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white cursor-pointer"
                  aria-label="Clear user search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigatePage('access')}
              className="bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-xs font-semibold px-3.5 py-2 rounded-xl transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admins &amp; Access</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigatePage('users')}
              className="bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-xs font-semibold px-3.5 py-2 rounded-xl transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Full Users Page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start overflow-x-auto max-w-full">
            {[
              { id: 'all' as const, label: `All (${users.length})` },
              { id: 'active' as const, label: `Active (${users.length - suspendedCount})` },
              { id: 'admins' as const, label: `Admins (${adminCount})` },
              {
                id: 'suspended' as const,
                label: `Suspended (${suspendedCount})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setUserFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  userFilter === tab.id
                    ? 'bg-white text-[#0A0A0B] font-semibold'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#71717A] font-mono tabular-nums">
            Showing {filteredUsers.length} of {users.length} users
          </span>
        </div>

        {/* Users Table */}
        {filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl space-y-2">
            <p>No users match your filter.</p>
            {(userFilter !== 'all' || userSearch) && (
              <button
                type="button"
                onClick={() => {
                  setUserFilter('all');
                  setUserSearch('');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white text-xs font-medium cursor-pointer"
              >
                Show All Users
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">User</th>
                  <th className="py-2.5 px-3 font-medium">Role &amp; Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Available</th>
                  <th className="py-2.5 px-3 font-medium text-right">Locked</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deposited</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filteredUsers.map((u) => {
                  const uw = wallets[u.uid];
                  const userIsAdmin = Boolean(
                    u.isAdmin === true || u.isadmin === true || u.role === 'admin'
                  );
                  return (
                    <tr key={u.uid} className="hover:bg-[#19191D] transition">
                      <td className="py-3 px-3">
                        <span className="font-semibold text-white block">{u.fullName}</span>
                        <span className="text-[11px] text-[#8E8E93] block">{u.email}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-[11px] flex items-center gap-1.5">
                          <span
                            className={
                              userIsAdmin
                                ? 'text-[#4ADE80] font-semibold'
                                : 'text-[#D4D4D8]'
                            }
                          >
                            {userIsAdmin ? 'Admin' : 'User'}
                          </span>
                          <span aria-hidden="true" className="text-[#52525B]">·</span>
                          <span
                            className={
                              u.accountStatus === 'suspended'
                                ? 'text-rose-400 font-semibold'
                                : 'text-[#4ADE80]'
                            }
                          >
                            {u.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                        ${roundCurrency(uw?.availableBalance ?? 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#D4D4D8] whitespace-nowrap">
                        ${roundCurrency(uw?.reservedBalance ?? 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#8E8E93] whitespace-nowrap">
                        ${roundCurrency(uw?.totalDeposited ?? 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenAdjustWallet(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <WalletIcon className="w-3 h-3" />
                            <span>Edit Balance</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigatePage('users')}
                            className="px-2.5 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Manage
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
      </section>
    </div>
  );
};
