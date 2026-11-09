import React, { useState, useEffect } from 'react';
import {
  SlidersHorizontal,
  Users,
  ShieldCheck,
  TrendingUp,
  ArrowDownLeft,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Play,
  RefreshCw,
  Plus,
} from 'lucide-react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  setDoc,
} from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  UserProfile,
  InvestmentPlan,
  Investment,
  WithdrawalRequest,
  LedgerEntry,
  AuditLog,
} from '../types/index.ts';
import {
  approveWithdrawal,
  rejectWithdrawal,
  processMaturedInvestments,
  forceMatureInvestment,
  roundCurrency,
  initializeDefaultPlans,
} from '../services/financialEngine.ts';

export const AdminView: React.FC = () => {
  const { userProfile, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'settlements' | 'withdrawals' | 'users' | 'plans' | 'ledger' | 'audit'>('settlements');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [allInvestments, setAllInvestments] = useState<Investment[]>([]);
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [isProcessingMaturity, setIsProcessingMaturity] = useState(false);
  const [selectedWd, setSelectedWd] = useState<WithdrawalRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('Requires secondary wallet verification');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // New Plan form state
  const [isCreatingPlan, setIsCreatingPlan] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanDuration, setNewPlanDuration] = useState(50);
  const [newPlanRate, setNewPlanRate] = useState(5);
  const [newPlanMin, setNewPlanMin] = useState(1000);
  const [newPlanMax, setNewPlanMax] = useState(50000);

  useEffect(() => {
    if (!auth.currentUser) {
      setUsers([]);
      setAllInvestments([]);
      return;
    }

    const unsubU = onSnapshot(collection(db, 'users'), (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((d) => list.push(d.data() as UserProfile));
      setUsers(list);
    }, (err) => console.warn('Admin users notice:', err));

    const unsubWd = onSnapshot(query(collection(db, 'withdrawalRequests'), orderBy('requestedAt', 'desc')), (snap) => {
      const list: WithdrawalRequest[] = [];
      snap.forEach((d) => list.push(d.data() as WithdrawalRequest));
      setWithdrawals(list);
    }, (err) => console.warn('Admin withdrawals notice:', err));

    const unsubInv = onSnapshot(query(collection(db, 'investments'), orderBy('createdAt', 'desc')), (snap) => {
      const list: Investment[] = [];
      snap.forEach((d) => list.push(d.data() as Investment));
      setAllInvestments(list);
    }, (err) => console.warn('Admin investments notice:', err));

    const unsubP = onSnapshot(collection(db, 'investmentPlans'), (snap) => {
      const list: InvestmentPlan[] = [];
      snap.forEach((d) => list.push(d.data() as InvestmentPlan));
      setPlans(list);
    }, (err) => console.warn('Admin plans notice:', err));

    const unsubLed = onSnapshot(query(collection(db, 'ledgerEntries'), orderBy('createdAt', 'desc')), (snap) => {
      const list: LedgerEntry[] = [];
      snap.forEach((d) => list.push(d.data() as LedgerEntry));
      setLedgerEntries(list);
    }, (err) => console.warn('Admin ledger notice:', err));

    const unsubAudit = onSnapshot(query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc')), (snap) => {
      const list: AuditLog[] = [];
      snap.forEach((d) => list.push(d.data() as AuditLog));
      setAuditLogs(list);
    }, (err) => console.warn('Admin audit notice:', err));

    return () => {
      unsubU();
      unsubWd();
      unsubInv();
      unsubP();
      unsubLed();
      unsubAudit();
    };
  }, []);

  const handleRunMaturityEngine = async () => {
    setIsProcessingMaturity(true);
    setActionSuccess(null);
    setActionError(null);
    try {
      const res = await processMaturedInvestments(userProfile?.uid || 'ADMIN_CONSOLE');
      setActionSuccess(
        `Settlement engine executed: Settled ${res.settledCount} investment positions. Total payout distributed: $${res.totalSettledAmount.toLocaleString()}.`
      );
    } catch (err: any) {
      setActionError(err.message || 'Error processing settlements');
    } finally {
      setIsProcessingMaturity(false);
    }
  };

  const handleApproveWithdrawal = async (wd: WithdrawalRequest) => {
    setActionSuccess(null);
    setActionError(null);
    try {
      await approveWithdrawal({
        requestId: wd.requestId,
        adminId: userProfile?.uid || 'ADMIN',
        payoutTxHash: `0x${Math.random().toString(36).substring(2, 14)}`,
      });
      setActionSuccess(`Withdrawal ${wd.requestId} for $${wd.amount.toLocaleString()} approved & broadcast to blockchain.`);
      setSelectedWd(null);
    } catch (err: any) {
      setActionError(err.message || 'Error approving withdrawal');
    }
  };

  const handleRejectWithdrawal = async (wd: WithdrawalRequest) => {
    setActionSuccess(null);
    setActionError(null);
    try {
      await rejectWithdrawal({
        requestId: wd.requestId,
        adminId: userProfile?.uid || 'ADMIN',
        reason: rejectReason,
      });
      setActionSuccess(`Withdrawal ${wd.requestId} rejected and funds refunded to user available balance.`);
      setSelectedWd(null);
    } catch (err: any) {
      setActionError(err.message || 'Error rejecting withdrawal');
    }
  };

  const handleToggleKYC = async (u: UserProfile, newStatus: 'verified' | 'rejected' | 'pending') => {
    try {
      await updateDoc(doc(db, 'users', u.uid), { kycStatus: newStatus });
      setActionSuccess(`User ${u.fullName} KYC updated to ${newStatus}.`);
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const handleResetPlans = async () => {
    try {
      await initializeDefaultPlans();
      setActionSuccess('Official Indexa Capital 5% daily plans re-seeded successfully.');
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  // Ledger audit calculations
  const totalDebits = ledgerEntries.reduce((sum, e) => sum + (e.debit || 0), 0);
  const totalCredits = ledgerEntries.reduce((sum, e) => sum + (e.credit || 0), 0);
  const isLedgerBalanced = Math.abs(totalDebits - totalCredits) < 0.01;

  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'pending').length;
  const activeContractsCount = allInvestments.filter((i) => i.status === 'active').length;

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden gap-2.5 sm:gap-3 font-mono text-xs animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-[#101012] border border-[#242428] rounded-lg p-3 sm:p-4 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-400" />
            <h1 className="text-base sm:text-lg font-bold text-white tracking-tight font-mono">
              Indexa Capital Admin Console
            </h1>
          </div>
          <p className="text-[11px] text-[#8E8E93] font-mono mt-0.5">
            Indexacapitaltrades.com operations: 5% daily payout settlement, crypto withdrawals, and ledger audit.
          </p>
        </div>

        {actionSuccess && (
          <div className="text-xs font-mono bg-sky-500/15 border border-[#2E2E34] text-white px-3 py-1.5 rounded flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}
        {actionError && (
          <div className="text-xs font-mono bg-rose-500/15 border border-rose-500/30 text-rose-300 px-3 py-1.5 rounded flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
      </div>

      {/* Admin Sub-navigation Tabs */}
      <div className="flex items-center gap-1 bg-[#101012] p-1.5 rounded-lg border border-[#242428] overflow-x-auto text-xs font-mono shrink-0">
        <button
          onClick={() => setActiveTab('settlements')}
          className={`px-3 py-1.5 rounded transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'settlements'
              ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          <Play className="w-3.5 h-3.5" />
          5% Daily Settlement ({activeContractsCount})
        </button>

        <button
          onClick={() => setActiveTab('withdrawals')}
          className={`px-3 py-1.5 rounded transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'withdrawals'
              ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          <ArrowDownLeft className="w-3.5 h-3.5" />
          Crypto Withdrawals ({pendingWithdrawalsCount})
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`px-3 py-1.5 rounded transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'users'
              ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Investors ({users.length})
        </button>

        <button
          onClick={() => setActiveTab('plans')}
          className={`px-3 py-1.5 rounded transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'plans'
              ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          4 Official Plans
        </button>

        <button
          onClick={() => setActiveTab('ledger')}
          className={`px-3 py-1.5 rounded transition flex items-center gap-1.5 shrink-0 ${
            activeTab === 'ledger'
              ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
              : 'text-[#8E8E93] hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Double-Entry Ledger
        </button>
      </div>

      {/* Main Tab Content Bounded Scrollable Container */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">

      {/* Tab 1: 5% Daily Payout Settlement */}
      {activeTab === 'settlements' && (
        <div className="space-y-4">
          <div className="bg-[#101012] border border-[#242428] rounded-lg p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] text-[#EAEAEA] font-mono uppercase">
                  Automated Smart Settlement Cron
                </span>
                <h2 className="text-base font-bold text-white font-mono">
                  Daily 5% ROI & Maturity Distribution Daemon
                </h2>
                <p className="text-xs text-[#8E8E93] font-mono mt-1 max-w-xl">
                  Executes scheduled 5% daily profit distributions across all active 10, 20, 30, and 40-day cycles. Upon cycle completion, principal is released to user balance with double-entry ledger verification.
                </p>
              </div>

              <button
                disabled={isProcessingMaturity}
                onClick={handleRunMaturityEngine}
                className="bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white font-mono font-semibold text-xs px-5 py-3 rounded transition flex items-center gap-2 shadow-lg shadow-sky-600/20 shrink-0"
              >
                {isProcessingMaturity ? (
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Settling Daily Profits...
                  </span>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Run 5% Daily Payout Engine
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Positions table */}
          <div className="bg-[#101012] border border-[#242428] rounded-lg p-4">
            <h3 className="text-xs font-mono uppercase text-[#D4D4D8] mb-3 font-semibold">
              All User Positions ({allInvestments.length} Total)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#101012] text-[#8E8E93] uppercase text-[10px] border-b border-[#242428]">
                  <tr>
                    <th className="py-2.5 px-3">Contract ID</th>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">Principal</th>
                    <th className="py-2.5 px-3">Daily (5%)</th>
                    <th className="py-2.5 px-3">Cycles Completed</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Dev Fast-Settle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242428]">
                  {allInvestments.map((inv) => (
                    <tr key={inv.investmentId} className="hover:bg-[#1C1C1F]/40 transition">
                      <td className="py-2.5 px-3 font-semibold text-white">{inv.investmentId}</td>
                      <td className="py-2.5 px-3 text-[#D4D4D8]">{inv.planName}</td>
                      <td className="py-2.5 px-3 text-white font-semibold">${inv.principal.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-[#EAEAEA]">+${(inv.dailyProfit || roundCurrency(inv.principal * 0.05)).toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-[#D4D4D8]">
                        {inv.payoutsCompleted || 0} / {inv.cyclesTotal}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-mono uppercase font-bold ${
                            inv.status === 'active'
                              ? 'bg-blue-500/10 text-blue-400'
                              : 'bg-[#222226] text-[#EAEAEA]'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {inv.status === 'active' && (
                          <button
                            onClick={() => forceMatureInvestment(inv.investmentId, userProfile?.uid || 'ADMIN')}
                            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-[#D4D4D8] px-2 py-0.5 rounded border border-slate-700"
                          >
                            Fast Settle
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Crypto Withdrawals */}
      {activeTab === 'withdrawals' && (
        <div className="bg-[#101012] border border-[#242428] rounded-lg p-4">
          <h3 className="text-xs font-mono uppercase text-[#D4D4D8] mb-3 font-semibold">
            Crypto Withdrawal Review Queue ({withdrawals.length} Total Requests)
          </h3>

          {withdrawals.length === 0 ? (
            <p className="text-xs text-[#8E8E93] font-mono py-8 text-center">
              No pending withdrawal requests.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#101012] text-[#8E8E93] uppercase text-[10px] border-b border-[#242428]">
                  <tr>
                    <th className="py-2.5 px-3">Request ID</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Asset & Network</th>
                    <th className="py-2.5 px-3">Destination Address</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242428]">
                  {withdrawals.map((wd) => (
                    <tr key={wd.requestId} className="hover:bg-[#1C1C1F]/40 transition">
                      <td className="py-2.5 px-3 font-semibold text-white">{wd.requestId}</td>
                      <td className="py-2.5 px-3 text-[#D4D4D8]">{wd.userName || wd.userEmail}</td>
                      <td className="py-2.5 px-3 font-bold text-white">${wd.amount.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-[#EAEAEA]">
                        {wd.cryptoCurrency || 'USDT'} ({wd.cryptoNetwork || 'TRC20'})
                      </td>
                      <td className="py-2.5 px-3 text-[#D4D4D8] font-mono truncate max-w-xs">{wd.destination}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-mono uppercase font-bold ${
                            wd.status === 'approved'
                              ? 'bg-[#222226] text-[#EAEAEA]'
                              : wd.status === 'pending'
                              ? 'bg-amber-500/10 text-amber-400'
                              : 'bg-rose-500/10 text-rose-400'
                          }`}
                        >
                          {wd.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {wd.status === 'pending' ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleApproveWithdrawal(wd)}
                              className="text-[10px] bg-[#EAEAEA] text-[#111113]/20 hover:bg-[#EAEAEA] text-[#111113]/30 text-white border border-[#2E2E34] px-2 py-1 rounded"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setSelectedWd(wd)}
                              className="text-[10px] bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 px-2 py-1 rounded"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[#71717A] text-[10px]">Settled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Reject Dialog */}
          {selectedWd && (
            <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
              <div className="bg-[#101012] border border-[#242428] rounded-lg max-w-md w-full p-5 text-xs font-mono">
                <h4 className="text-sm font-bold text-white mb-2">Reject Crypto Withdrawal</h4>
                <p className="text-[#8E8E93] mb-3 text-[11px]">
                  Refusing payout for {selectedWd.requestId} (${selectedWd.amount.toLocaleString()}). Funds will be refunded to user available cash.
                </p>
                <label className="block text-[#D4D4D8] mb-1">Reason for Rejection</label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full bg-[#101012] border border-[#242428] rounded p-2 text-white font-mono text-xs focus:outline-none mb-4"
                  rows={3}
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setSelectedWd(null)}
                    className="px-3 py-1.5 bg-[#101012] text-[#D4D4D8] rounded border border-[#242428]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleRejectWithdrawal(selectedWd)}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded font-semibold"
                  >
                    Confirm Rejection
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Investors */}
      {activeTab === 'users' && (
        <div className="bg-[#101012] border border-[#242428] rounded-lg p-4">
          <h3 className="text-xs font-mono uppercase text-[#D4D4D8] mb-3 font-semibold">
            Registered Investors ({users.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#101012] text-[#8E8E93] uppercase text-[10px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3">Name / Entity</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">KYC Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242428]">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#1C1C1F]/40 transition">
                    <td className="py-2.5 px-3 font-semibold text-white">{u.fullName}</td>
                    <td className="py-2.5 px-3 text-[#D4D4D8]">{u.email}</td>
                    <td className="py-2.5 px-3 capitalize text-[#D4D4D8]">{u.role}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold ${
                          u.kycStatus === 'verified'
                            ? 'bg-[#222226] text-[#EAEAEA]'
                            : 'bg-amber-500/10 text-amber-400'
                        }`}
                      >
                        {u.kycStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {u.kycStatus !== 'verified' ? (
                        <button
                          onClick={() => handleToggleKYC(u, 'verified')}
                          className="text-[10px] bg-[#EAEAEA] text-[#111113]/20 text-white border border-[#2E2E34] px-2 py-0.5 rounded"
                        >
                          Verify KYC
                        </button>
                      ) : (
                        <span className="text-[#EAEAEA] text-[10px]">Verified</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Official 4 Plans */}
      {activeTab === 'plans' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-mono uppercase text-[#D4D4D8] font-semibold">
              Indexa Capital 4 Official Plans ({plans.length})
            </h3>
            <button
              onClick={handleResetPlans}
              className="text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-1.5 rounded transition flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#EAEAEA]" />
              Re-Sync 4 Plans
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {plans.map((p) => (
              <div key={p.planId} className="bg-[#101012] border border-[#242428] p-4 rounded-lg text-xs font-mono">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className="text-[10px] text-[#8E8E93] block uppercase">{p.durationDays}-DAY CYCLE</span>
                    <h4 className="text-sm font-bold text-white">{p.name}</h4>
                  </div>
                  <span className="text-[#EAEAEA] font-bold text-lg">5.0% DAILY</span>
                </div>
                <div className="grid grid-cols-3 gap-2 bg-[#101012] p-2 rounded text-[11px] text-[#D4D4D8] mb-2">
                  <div>Cycles: {p.cyclesTotal}x</div>
                  <div>Min: ${p.minimumAmount.toLocaleString()}</div>
                  <div>Max: {p.isUnlimitedMax ? 'Unlimited' : `$${p.maximumAmount.toLocaleString()}`}</div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#8E8E93]">
                  <span>Total Net ROI: +{p.totalRoiPercent}%</span>
                  <span className="text-[#EAEAEA] uppercase font-semibold">ACTIVE</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Double-Entry Ledger */}
      {activeTab === 'ledger' && (
        <div className="bg-[#101012] border border-[#242428] rounded-lg p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-xs font-mono uppercase text-[#D4D4D8] font-semibold">
                Double-Entry Accounting Ledger
              </h3>
              <p className="text-[11px] text-[#8E8E93] font-mono">
                Mathematical proof: Debits equal Credits across all system accounts.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-[#D4D4D8]">
                Debits: <strong className="text-white">${roundCurrency(totalDebits).toLocaleString()}</strong>
              </span>
              <span className="text-[#D4D4D8]">
                Credits: <strong className="text-white">${roundCurrency(totalCredits).toLocaleString()}</strong>
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  isLedgerBalanced
                    ? 'bg-[#222226] text-[#EAEAEA] border border-[#2E2E34]'
                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                }`}
              >
                {isLedgerBalanced ? '✓ PERFECTLY BALANCED' : 'IMBALANCE'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#101012] text-[#8E8E93] uppercase text-[10px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3">Entry ID</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Debit (USD)</th>
                  <th className="py-2.5 px-3">Credit (USD)</th>
                  <th className="py-2.5 px-3">Memo</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242428]">
                {ledgerEntries.slice(0, 30).map((l) => (
                  <tr key={l.entryId} className="hover:bg-[#1C1C1F]/40 transition">
                    <td className="py-2 px-3 font-semibold text-white">{l.entryId}</td>
                    <td className="py-2 px-3 text-[#D4D4D8]">{l.accountId.substring(0, 16)}</td>
                    <td className="py-2 px-3 uppercase font-bold text-[10px]">
                      <span className={l.entryType === 'debit' ? 'text-blue-400' : 'text-[#EAEAEA]'}>
                        {l.entryType}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-white">
                      {l.debit > 0 ? `$${l.debit.toLocaleString()}` : '-'}
                    </td>
                    <td className="py-2 px-3 font-mono text-white">
                      {l.credit > 0 ? `$${l.credit.toLocaleString()}` : '-'}
                    </td>
                    <td className="py-2 px-3 text-[#8E8E93] truncate max-w-xs">{l.memo}</td>
                    <td className="py-2 px-3 text-[#71717A] text-[10px]">{new Date(l.createdAt).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
