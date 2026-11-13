import React, { useState, useEffect, useMemo } from 'react';
import {
  SlidersHorizontal,
  Users,
  ShieldCheck,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Play,
  RefreshCw,
  Plus,
  Search,
  Copy,
  Check,
  Wallet as WalletIcon,
  Lock,
  X,
  ArrowLeft,
  Share2,
} from 'lucide-react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  UserProfile,
  Wallet,
  InvestmentPlan,
  Investment,
  Transaction,
  WithdrawalRequest,
  LedgerEntry,
  AuditLog,
  PlanStatus,
  ReferralRecord,
  ReferralCommission,
} from '../types/index.ts';
import {
  approveWithdrawal,
  rejectWithdrawal,
  settleDepositWebhook,
  rejectCryptoDeposit,
  claimDailyPayout,
  processMaturedInvestments,
  forceMatureInvestment,
  adjustUserWalletBalance,
  setUserAdminStatus,
  saveInvestmentPlan,
  updatePlanStatus,
  approveReferralCommission,
  roundCurrency,
  initializeDefaultPlans,
} from '../services/financialEngine.ts';

type AdminTab = 'deposits' | 'withdrawals' | 'settlements' | 'users' | 'referrals' | 'plans' | 'ledger';

interface AdminViewProps {
  onNavigate?: (tab: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ onNavigate }) => {
  const { firebaseUser, userProfile, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('deposits');

  // Real-time Firestore collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [wallets, setWallets] = useState<Record<string, Wallet>>({});
  const [depositTransactions, setDepositTransactions] = useState<Transaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [allInvestments, setAllInvestments] = useState<Investment[]>([]);
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [referralCommissions, setReferralCommissions] = useState<ReferralCommission[]>([]);

  // Filtering & search
  const [searchQuery, setSearchQuery] = useState('');
  const [depositFilter, setDepositFilter] = useState<'all' | 'pending' | 'completed' | 'rejected'>('pending');
  const [wdFilter, setWdFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [contractFilter, setContractFilter] = useState<'all' | 'active' | 'matured'>('active');
  const [userFilter, setUserFilter] = useState<'all' | 'admins' | 'suspended'>('all');
  const [ledgerSubTab, setLedgerSubTab] = useState<'entries' | 'audit'>('entries');

  // Action feedback
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isProcessingMaturity, setIsProcessingMaturity] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modals
  const [approveDepModal, setApproveDepModal] = useState<Transaction | null>(null);
  const [depTxHashInput, setDepTxHashInput] = useState('');
  const [rejectDepModal, setRejectDepModal] = useState<Transaction | null>(null);
  const [depRejectReason, setDepRejectReason] = useState('Unverified on-chain transaction hash');

  const [approveWdModal, setApproveWdModal] = useState<WithdrawalRequest | null>(null);
  const [wdTxHashInput, setWdTxHashInput] = useState('');
  const [rejectWdModal, setRejectWdModal] = useState<WithdrawalRequest | null>(null);
  const [wdRejectReason, setWdRejectReason] = useState('Requires secondary wallet verification');

  const [adjustWalletUser, setAdjustWalletUser] = useState<UserProfile | null>(null);
  const [adjustMode, setAdjustMode] = useState<'credit' | 'debit'>('credit');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('Treasury balance adjustment');

  const [showCreatePlan, setShowCreatePlan] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanDuration, setNewPlanDuration] = useState(15);
  const [newPlanRate, setNewPlanRate] = useState(5);
  const [newPlanMin, setNewPlanMin] = useState(1000);
  const [newPlanMax, setNewPlanMax] = useState(50000);
  const [newPlanAssetClass, setNewPlanAssetClass] = useState('Quantitative Algorithmic Yield');

  useEffect(() => {
    if (!firebaseUser || !isAdmin) {
      setUsers([]);
      setWallets({});
      setDepositTransactions([]);
      setWithdrawals([]);
      setAllInvestments([]);
      setPlans([]);
      setLedgerEntries([]);
      setAuditLogs([]);
      setReferrals([]);
      setReferralCommissions([]);
      return;
    }

    const unsubU = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list: UserProfile[] = [];
        snap.forEach((d) => list.push(d.data() as UserProfile));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setUsers(list);
      },
      (err) => console.warn('Admin users notice:', err.message)
    );

    const unsubW = onSnapshot(
      collection(db, 'wallets'),
      (snap) => {
        const map: Record<string, Wallet> = {};
        snap.forEach((d) => {
          const w = d.data() as Wallet;
          map[w.userId || d.id] = w;
        });
        setWallets(map);
      },
      (err) => console.warn('Admin wallets notice:', err.message)
    );

    const unsubDep = onSnapshot(
      query(collection(db, 'transactions'), where('type', '==', 'deposit')),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => list.push(d.data() as Transaction));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setDepositTransactions(list);
      },
      (err) => console.warn('Admin deposits notice:', err.message)
    );

    const unsubWd = onSnapshot(
      query(collection(db, 'withdrawalRequests'), orderBy('requestedAt', 'desc')),
      (snap) => {
        const list: WithdrawalRequest[] = [];
        snap.forEach((d) => list.push(d.data() as WithdrawalRequest));
        setWithdrawals(list);
      },
      (err) => console.warn('Admin withdrawals notice:', err.message)
    );

    const unsubInv = onSnapshot(
      query(collection(db, 'investments'), orderBy('createdAt', 'desc')),
      (snap) => {
        const list: Investment[] = [];
        snap.forEach((d) => list.push(d.data() as Investment));
        setAllInvestments(list);
      },
      (err) => console.warn('Admin investments notice:', err.message)
    );

    const unsubP = onSnapshot(
      collection(db, 'investmentPlans'),
      (snap) => {
        const list: InvestmentPlan[] = [];
        snap.forEach((d) => list.push(d.data() as InvestmentPlan));
        list.sort((a, b) => a.durationDays - b.durationDays);
        setPlans(list);
      },
      (err) => console.warn('Admin plans notice:', err.message)
    );

    const unsubLed = onSnapshot(
      query(collection(db, 'ledgerEntries'), orderBy('createdAt', 'desc')),
      (snap) => {
        const list: LedgerEntry[] = [];
        snap.forEach((d) => list.push(d.data() as LedgerEntry));
        setLedgerEntries(list);
      },
      (err) => console.warn('Admin ledger notice:', err.message)
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc')),
      (snap) => {
        const list: AuditLog[] = [];
        snap.forEach((d) => list.push(d.data() as AuditLog));
        setAuditLogs(list);
      },
      (err) => console.warn('Admin audit notice:', err.message)
    );

    const unsubReferrals = onSnapshot(
      collection(db, 'referrals'),
      (snap) => {
        const list: ReferralRecord[] = [];
        snap.forEach((d) => list.push(d.data() as ReferralRecord));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setReferrals(list);
      },
      (err) => console.warn('Admin referrals notice:', err.message)
    );

    const unsubRefComms = onSnapshot(
      collection(db, 'referralCommissions'),
      (snap) => {
        const list: ReferralCommission[] = [];
        snap.forEach((d) => list.push(d.data() as ReferralCommission));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setReferralCommissions(list);
      },
      (err) => console.warn('Admin referral commissions notice:', err.message)
    );

    return () => {
      unsubU();
      unsubW();
      unsubDep();
      unsubWd();
      unsubInv();
      unsubP();
      unsubLed();
      unsubAudit();
      unsubReferrals();
      unsubRefComms();
    };
  }, [firebaseUser, isAdmin]);

  const userMap = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    users.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  const notify = (successMsg: string | null, errorMsg: string | null) => {
    setActionSuccess(successMsg);
    setActionError(errorMsg);
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  // Restricted Access Guard when user does not have `isAdmin` in Firestore
  if (!isAdmin) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#141416] border border-[#242428] rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-rose-400" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-white tracking-tight">
              Administrator Access Required
            </h1>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              This console is restricted to accounts with <span className="font-mono text-[#D4D4D8]">isAdmin: true</span> enabled on their administrator profile.
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Dashboard</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Computed KPI metrics
  const pendingDeposits = depositTransactions.filter((t) => t.status === 'pending');
  const pendingDepositsTotal = pendingDeposits.reduce((sum, t) => sum + (t.amount || 0), 0);

  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
  const pendingWithdrawalsTotal = pendingWithdrawals.reduce((sum, w) => sum + (w.amount || 0), 0);

  const activeContracts = allInvestments.filter((i) => i.status === 'active');
  const activeAum = activeContracts.reduce((sum, i) => sum + (i.principal || 0), 0);

  const totalUserAvailable = Object.values(wallets).reduce((sum, w) => sum + (w.availableBalance || 0), 0);
  const totalUserReserved = Object.values(wallets).reduce((sum, w) => sum + (w.reservedBalance || 0), 0);

  const totalDebits = ledgerEntries.reduce((sum, e) => sum + (e.debit || 0), 0);
  const totalCredits = ledgerEntries.reduce((sum, e) => sum + (e.credit || 0), 0);
  const isLedgerBalanced = Math.abs(totalDebits - totalCredits) < 0.01;
  const adminCount = users.filter((u) => u.isAdmin === true || u.isadmin === true || u.role === 'admin').length;

  // Filtered datasets
  const qLower = searchQuery.trim().toLowerCase();

  const filteredDeposits = depositTransactions.filter((tx) => {
    if (depositFilter !== 'all' && tx.status !== depositFilter) return false;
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

  const filteredWithdrawals = withdrawals.filter((wd) => {
    if (wdFilter !== 'all' && wd.status !== wdFilter) return false;
    if (!qLower) return true;
    return (
      wd.requestId.toLowerCase().includes(qLower) ||
      wd.destination.toLowerCase().includes(qLower) ||
      (wd.userEmail || '').toLowerCase().includes(qLower) ||
      (wd.userName || '').toLowerCase().includes(qLower)
    );
  });

  const filteredInvestments = allInvestments.filter((inv) => {
    if (contractFilter !== 'all' && inv.status !== contractFilter) return false;
    if (!qLower) return true;
    const owner = userMap[inv.userId];
    return (
      inv.investmentId.toLowerCase().includes(qLower) ||
      inv.planName.toLowerCase().includes(qLower) ||
      (owner?.email || '').toLowerCase().includes(qLower) ||
      (owner?.fullName || '').toLowerCase().includes(qLower)
    );
  });

  const filteredUsers = users.filter((u) => {
    const userIsAdmin = Boolean(u.isAdmin === true || u.isadmin === true || u.role === 'admin');
    if (userFilter === 'admins' && !userIsAdmin) return false;
    if (userFilter === 'suspended' && u.accountStatus !== 'suspended') return false;
    if (!qLower) return true;
    return (
      u.fullName.toLowerCase().includes(qLower) ||
      u.email.toLowerCase().includes(qLower) ||
      u.uid.toLowerCase().includes(qLower)
    );
  });

  const filteredLedger = ledgerEntries.filter((entry) => {
    if (!qLower) return true;
    return (
      entry.entryId.toLowerCase().includes(qLower) ||
      entry.accountId.toLowerCase().includes(qLower) ||
      (entry.memo || '').toLowerCase().includes(qLower)
    );
  });

  const filteredAudit = auditLogs.filter((log) => {
    if (!qLower) return true;
    return (
      log.action.toLowerCase().includes(qLower) ||
      log.actorId.toLowerCase().includes(qLower) ||
      log.targetId.toLowerCase().includes(qLower) ||
      (log.metadata || '').toLowerCase().includes(qLower)
    );
  });

  const pendingReferralCommissions = referralCommissions.filter((c) => c.status === 'pending');

  const filteredReferrals = referrals.filter((r) => {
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

  // Action Handlers
  const handleConfirmApproveDeposit = async () => {
    if (!approveDepModal) return;
    setBusyId(approveDepModal.transactionId);
    notify(null, null);
    try {
      await settleDepositWebhook(
        approveDepModal.transactionId,
        depTxHashInput.trim() || undefined,
        userProfile?.uid || firebaseUser?.uid
      );
      notify(
        `Deposit ${approveDepModal.reference} ($${approveDepModal.amount.toLocaleString()}) credited to investor wallet.`,
        null
      );
      setApproveDepModal(null);
      setDepTxHashInput('');
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to approve deposit');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRejectDeposit = async () => {
    if (!rejectDepModal) return;
    setBusyId(rejectDepModal.transactionId);
    notify(null, null);
    try {
      await rejectCryptoDeposit({
        transactionId: rejectDepModal.transactionId,
        adminId: userProfile?.uid || firebaseUser?.uid || 'ADMIN',
        reason: depRejectReason.trim() || 'Declined by operations',
      });
      notify(`Deposit ${rejectDepModal.reference} declined.`, null);
      setRejectDepModal(null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to reject deposit');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmApproveWithdrawal = async () => {
    if (!approveWdModal) return;
    setBusyId(approveWdModal.requestId);
    notify(null, null);
    try {
      await approveWithdrawal({
        requestId: approveWdModal.requestId,
        adminId: userProfile?.uid || firebaseUser?.uid || 'ADMIN',
        payoutTxHash: wdTxHashInput.trim() || undefined,
      });
      notify(
        `Withdrawal ${approveWdModal.requestId} ($${approveWdModal.amount.toLocaleString()}) marked approved.`,
        null
      );
      setApproveWdModal(null);
      setWdTxHashInput('');
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Error approving withdrawal');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRejectWithdrawal = async () => {
    if (!rejectWdModal) return;
    setBusyId(rejectWdModal.requestId);
    notify(null, null);
    try {
      await rejectWithdrawal({
        requestId: rejectWdModal.requestId,
        adminId: userProfile?.uid || firebaseUser?.uid || 'ADMIN',
        reason: wdRejectReason.trim() || 'Rejected by compliance',
      });
      notify(
        `Withdrawal ${rejectWdModal.requestId} rejected and $${rejectWdModal.amount.toLocaleString()} refunded to balance.`,
        null
      );
      setRejectWdModal(null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Error rejecting withdrawal');
    } finally {
      setBusyId(null);
    }
  };

  const handleRunMaturityEngine = async () => {
    setIsProcessingMaturity(true);
    notify(null, null);
    try {
      const res = await processMaturedInvestments(userProfile?.uid || firebaseUser?.uid || 'ADMIN');
      notify(
        `Settlement complete: ${res.settledCount} position(s) settled for $${res.totalSettledAmount.toLocaleString()}.`,
        null
      );
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Error running settlement engine');
    } finally {
      setIsProcessingMaturity(false);
    }
  };

  const handleStepDailyPayout = async (inv: Investment) => {
    setBusyId(inv.investmentId);
    notify(null, null);
    try {
      const res = await claimDailyPayout(inv.investmentId);
      notify(
        `Cycle ${res.newPayoutsCount}/${inv.cyclesTotal} credited ($${res.paidAmount.toLocaleString()}) for ${inv.investmentId}.`,
        null
      );
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to credit daily cycle');
    } finally {
      setBusyId(null);
    }
  };

  const handleFastSettle = async (inv: Investment) => {
    setBusyId(inv.investmentId);
    notify(null, null);
    try {
      await forceMatureInvestment(inv.investmentId, userProfile?.uid || firebaseUser?.uid || 'ADMIN');
      notify(`Contract ${inv.investmentId} matured and settled to user balance.`, null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to fast-settle contract');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAdmin = async (u: UserProfile) => {
    const currentlyAdmin = Boolean(u.isAdmin === true || u.isadmin === true || u.role === 'admin');
    if (u.uid === firebaseUser?.uid && currentlyAdmin) {
      notify(null, 'You cannot revoke your own administrator privileges while signed in.');
      return;
    }
    setBusyId(`admin-${u.uid}`);
    notify(null, null);
    try {
      await setUserAdminStatus({
        targetUserId: u.uid,
        targetEmail: u.email,
        makeAdmin: !currentlyAdmin,
        actorId: firebaseUser?.uid || 'ADMIN',
      });
      notify(
        `${u.fullName} ${!currentlyAdmin ? 'granted' : 'revoked'} Administrator access.`,
        null
      );
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to update admin status');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAccountStatus = async (u: UserProfile) => {
    if (u.uid === firebaseUser?.uid) {
      notify(null, 'Cannot suspend the currently active admin session.');
      return;
    }
    const nextStatus = u.accountStatus === 'suspended' ? 'active' : 'suspended';
    setBusyId(`status-${u.uid}`);
    notify(null, null);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        accountStatus: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      notify(`${u.fullName} account marked ${nextStatus}.`, null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to update account status');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleKYC = async (u: UserProfile, status: 'verified' | 'rejected') => {
    setBusyId(`kyc-${u.uid}`);
    notify(null, null);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        kycStatus: status,
        updatedAt: new Date().toISOString(),
      });
      notify(`${u.fullName} KYC status updated to ${status}.`, null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to update KYC');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustWalletUser) return;
    const numericAmount = Number(adjustAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      notify(null, 'Enter a valid positive USD amount.');
      return;
    }
    setBusyId(`wallet-${adjustWalletUser.uid}`);
    notify(null, null);
    try {
      await adjustUserWalletBalance({
        targetUserId: adjustWalletUser.uid,
        adminId: firebaseUser?.uid || 'ADMIN',
        mode: adjustMode,
        amount: numericAmount,
        reason: adjustReason.trim() || 'Treasury adjustment',
      });
      notify(
        `${adjustMode === 'credit' ? 'Credited' : 'Debited'} $${roundCurrency(numericAmount).toLocaleString()} ${adjustMode === 'credit' ? 'to' : 'from'} ${adjustWalletUser.fullName}.`,
        null
      );
      setAdjustWalletUser(null);
      setAdjustAmount('');
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Wallet adjustment failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCustomPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanName.trim()) {
      notify(null, 'Plan name is required.');
      return;
    }
    const slug = newPlanName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const planId = `plan-${slug}-${Date.now().toString().slice(-4)}`;
    const totalRoiPercent = roundCurrency(newPlanRate * newPlanDuration);

    const plan: InvestmentPlan = {
      planId,
      name: newPlanName.trim().toUpperCase(),
      tagline: `${newPlanRate}% Daily for ${newPlanDuration} Times • ${newPlanDuration}-Day Cycle`,
      description: `Custom fixed-term institutional allocation paying ${newPlanRate}% daily over ${newPlanDuration} cycles.`,
      minimumAmount: Number(newPlanMin),
      maximumAmount: Number(newPlanMax),
      durationDays: Number(newPlanDuration),
      cyclesTotal: Number(newPlanDuration),
      dailyRate: Number(newPlanRate),
      rate: Number(newPlanRate),
      totalRoiPercent,
      calculationMethod: 'daily_fixed_roi',
      payoutFrequency: 'daily',
      earlyWithdrawalAllowed: true,
      earlyWithdrawalPenaltyPercent: 5,
      riskLevel: 'moderate',
      status: 'active',
      assetClass: newPlanAssetClass.trim() || 'Quantitative Yield',
    };

    setBusyId('create-plan');
    notify(null, null);
    try {
      await saveInvestmentPlan(plan, firebaseUser?.uid || 'ADMIN');
      notify(`Created plan ${plan.name}.`, null);
      setShowCreatePlan(false);
      setNewPlanName('');
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to create plan');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePlanStatus = async (plan: InvestmentPlan) => {
    const nextStatus: PlanStatus = plan.status === 'active' ? 'paused' : 'active';
    setBusyId(`plan-${plan.planId}`);
    notify(null, null);
    try {
      await updatePlanStatus(plan.planId, nextStatus, firebaseUser?.uid || 'ADMIN');
      notify(`${plan.name} set to ${nextStatus}.`, null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to update plan status');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPlans = async () => {
    setBusyId('sync-plans');
    notify(null, null);
    try {
      await initializeDefaultPlans();
      notify('Official 4 fixed-term plans synced.', null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to sync plans');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveRefCommission = async (comm: ReferralCommission) => {
    setBusyId(`rcom-${comm.commissionId}`);
    notify(null, null);
    try {
      await approveReferralCommission({
        commissionId: comm.commissionId,
        adminId: firebaseUser?.uid || 'ADMIN',
      });
      notify(
        `Credited $${comm.commissionAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} (${comm.ratePercent}% Tier ${comm.tier}) commission.`,
        null
      );
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to approve commission');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAllRefCommissions = async () => {
    if (pendingReferralCommissions.length === 0) return;
    setBusyId('rcom-all');
    notify(null, null);
    try {
      let count = 0;
      for (const comm of pendingReferralCommissions) {
        await approveReferralCommission({
          commissionId: comm.commissionId,
          adminId: firebaseUser?.uid || 'ADMIN',
        });
        count++;
      }
      notify(`Settled ${count} pending referral commission(s).`, null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to settle all commissions');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: { id: AdminTab; label: string; count?: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'deposits', label: 'Deposits', count: pendingDeposits.length, icon: ArrowUpRight },
    { id: 'withdrawals', label: 'Withdrawals', count: pendingWithdrawals.length, icon: ArrowDownLeft },
    { id: 'settlements', label: '5% Settlements', count: activeContracts.length, icon: Play },
    { id: 'users', label: 'Investors & Roles', count: users.length, icon: Users },
    { id: 'referrals', label: 'Referrals', count: referrals.length, icon: Share2 },
    { id: 'plans', label: 'Plans', count: plans.length, icon: TrendingUp },
    { id: 'ledger', label: 'Ledger & Audit', icon: FileText },
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden gap-3 animate-in fade-in duration-150 text-[#F4F4F5]">
      {/* Top Operations Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1C1C21] border border-[#2E2E36] flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Admin Operations Console
              </h1>
              <span className="text-[11px] font-medium text-[#4ADE80]">
                · Admin Privileges Verified
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              Deposit clearing, crypto payout authorization, daily 5% yield settlement, investor balances, and access roles.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user, hash, ID..."
              className="w-full bg-[#0C0C0E] border border-[#242428] focus:border-white rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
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
            onClick={handleRunMaturityEngine}
            className="bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] font-bold text-xs px-4 py-2 rounded-xl transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Notifications / Status Banner */}
      {(actionSuccess || actionError) && (
        <div
          className={`shrink-0 rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-3 border ${
            actionError
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-[#132219] border-[#234A31] text-[#86EFAC]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {actionError ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
            )}
            <span className="truncate">{actionError || actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => notify(null, null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 shrink-0">
        <div className="bg-[#141416] border border-[#242428] rounded-xl p-3">
          <span className="text-[11px] text-[#8E8E93] block">Active AUM</span>
          <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
            ${roundCurrency(activeAum).toLocaleString()}
          </span>
          <span className="text-[10px] text-[#71717A] tabular-nums">
            {activeContracts.length} active positions
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('deposits')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-xl p-3 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Pending Deposits</span>
          <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
            ${roundCurrency(pendingDepositsTotal).toLocaleString()}
          </span>
          <span className={`text-[10px] font-medium ${pendingDeposits.length > 0 ? 'text-amber-400' : 'text-[#71717A]'}`}>
            {pendingDeposits.length} awaiting review
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-xl p-3 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Pending Payouts</span>
          <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
            ${roundCurrency(pendingWithdrawalsTotal).toLocaleString()}
          </span>
          <span className={`text-[10px] font-medium ${pendingWithdrawals.length > 0 ? 'text-amber-400' : 'text-[#71717A]'}`}>
            {pendingWithdrawals.length} queued
          </span>
        </button>

        <div className="bg-[#141416] border border-[#242428] rounded-xl p-3">
          <span className="text-[11px] text-[#8E8E93] block">User Liquidity</span>
          <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
            ${roundCurrency(totalUserAvailable).toLocaleString()}
          </span>
          <span className="text-[10px] text-[#71717A] font-mono tabular-nums">
            ${roundCurrency(totalUserReserved).toLocaleString()} locked
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-xl p-3 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Accounts</span>
          <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
            {users.length}
          </span>
          <span className="text-[10px] text-[#4ADE80] font-medium">
            {adminCount} admin{adminCount === 1 ? '' : 's'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className="bg-[#141416] hover:bg-[#19191D] border border-[#242428] rounded-xl p-3 text-left transition cursor-pointer"
        >
          <span className="text-[11px] text-[#8E8E93] block">Ledger Proof</span>
          <span className={`text-base font-bold mt-0.5 block ${isLedgerBalanced ? 'text-[#4ADE80]' : 'text-rose-400'}`}>
            {isLedgerBalanced ? 'Balanced' : 'Imbalance'}
          </span>
          <span className="text-[10px] text-[#71717A] font-mono tabular-nums">
            {ledgerEntries.length} entries
          </span>
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 bg-[#141416] p-1 rounded-xl border border-[#242428] overflow-x-auto shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#EAEAEA] text-[#0A0A0B] font-semibold shadow-sm'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-[#1C1C20]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded ${
                    active ? 'bg-black/15 text-[#0A0A0B]' : 'bg-[#222228] text-[#D4D4D8]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Operations Body */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5 pb-4">
        {/* TAB 1: DEPOSITS QUEUE */}
        {activeTab === 'deposits' && (
          <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">Crypto Deposit Verification Queue</h2>
                <p className="text-xs text-[#8E8E93]">
                  Review submitted on-chain transfers and credit investor available cash atomically.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-lg border border-[#242428] self-start">
                {(['pending', 'completed', 'rejected', 'all'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setDepositFilter(status)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                      depositFilter === status
                        ? 'bg-white text-[#0A0A0B] font-semibold'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredDeposits.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
                No {depositFilter === 'all' ? '' : depositFilter} deposit requests match your filter.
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
                    {filteredDeposits.map((tx) => {
                      const owner = userMap[tx.userId];
                      return (
                        <tr key={tx.transactionId} className="hover:bg-[#19191D] transition">
                          <td className="py-3 px-3 font-mono font-semibold text-white whitespace-nowrap">
                            {tx.reference}
                            <span className="block text-[10px] font-normal text-[#71717A]">
                              {new Date(tx.createdAt).toLocaleDateString()}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-medium text-white block">
                              {owner?.fullName || tx.userId.slice(0, 12)}
                            </span>
                            <span className="text-[11px] text-[#8E8E93] block">
                              {owner?.email || 'Investor UID'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                            ${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-[#D4D4D8] whitespace-nowrap">
                            {tx.cryptoCurrency || 'USD'} · {tx.cryptoNetwork || 'On-Chain'}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#A1A1AA] max-w-[200px]">
                            <div className="truncate" title={tx.txHash || tx.proofNote || 'No hash provided'}>
                              {tx.txHash || tx.proofNote || '—'}
                            </div>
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
                            {tx.status === 'pending' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === tx.transactionId}
                                  onClick={() => {
                                    setApproveDepModal(tx);
                                    setDepTxHashInput(tx.txHash || '');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === tx.transactionId}
                                  onClick={() => setRejectDepModal(tx)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition cursor-pointer"
                                >
                                  Decline
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#71717A]">Reviewed</span>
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
        )}

        {/* TAB 2: WITHDRAWALS QUEUE */}
        {activeTab === 'withdrawals' && (
          <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">Crypto Withdrawal Authorization Queue</h2>
                <p className="text-xs text-[#8E8E93]">
                  Verify USDT TRC20 / Base USDC destination addresses and broadcast TXIDs or refund rejected requests.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-lg border border-[#242428] self-start">
                {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setWdFilter(status)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                      wdFilter === status
                        ? 'bg-white text-[#0A0A0B] font-semibold'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredWithdrawals.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
                No {wdFilter === 'all' ? '' : wdFilter} withdrawal requests found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Request ID</th>
                      <th className="py-2.5 px-3 font-medium">Investor</th>
                      <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-3 font-medium">Rail</th>
                      <th className="py-2.5 px-3 font-medium">Destination Address</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222226]">
                    {filteredWithdrawals.map((wd) => (
                      <tr key={wd.requestId} className="hover:bg-[#19191D] transition">
                        <td className="py-3 px-3 font-mono font-semibold text-white whitespace-nowrap">
                          {wd.requestId}
                          <span className="block text-[10px] font-normal text-[#71717A]">
                            {new Date(wd.requestedAt).toLocaleDateString()}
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
                              onClick={() => handleCopy(wd.requestId, wd.destination)}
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
                                onClick={() => {
                                  setApproveWdModal(wd);
                                  setWdTxHashInput('');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === wd.requestId}
                                onClick={() => setRejectWdModal(wd)}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-mono text-[#71717A]">
                              {wd.payoutTxHash ? `${wd.payoutTxHash.slice(0, 10)}...` : 'Settled'}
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
        )}

        {/* TAB 3: 5% DAILY SETTLEMENTS */}
        {activeTab === 'settlements' && (
          <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">5% Daily Yield &amp; Contract Positions</h2>
                <p className="text-xs text-[#8E8E93]">
                  Credit individual daily 5% yield cycles or execute full maturity settlement across positions.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-lg border border-[#242428] self-start">
                {(['active', 'matured', 'all'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setContractFilter(status)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                      contractFilter === status
                        ? 'bg-white text-[#0A0A0B] font-semibold'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredInvestments.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
                No {contractFilter === 'all' ? '' : contractFilter} contracts found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Contract</th>
                      <th className="py-2.5 px-3 font-medium">Investor</th>
                      <th className="py-2.5 px-3 font-medium text-right">Principal</th>
                      <th className="py-2.5 px-3 font-medium text-right">Daily 5%</th>
                      <th className="py-2.5 px-3 font-medium">Cycle Progress</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Operations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222226]">
                    {filteredInvestments.map((inv) => {
                      const owner = userMap[inv.userId];
                      const completed = inv.payoutsCompleted || 0;
                      const pct = Math.min(100, Math.round((completed / Math.max(1, inv.cyclesTotal)) * 100));
                      const dailyAmt = inv.dailyProfit || roundCurrency(inv.principal * 0.05);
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
                                  onClick={() => handleStepDailyPayout(inv)}
                                  className="px-2.5 py-1 rounded-lg bg-[#1F1F26] hover:bg-[#2A2A34] text-white border border-[#32323C] text-[11px] font-medium transition cursor-pointer"
                                >
                                  +1 Cycle
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === inv.investmentId}
                                  onClick={() => handleFastSettle(inv)}
                                  className="px-2.5 py-1 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer"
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
        )}

        {/* TAB 4: INVESTORS, WALLETS & FIRESTORE ISADMIN CONTROL */}
        {activeTab === 'users' && (
          <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">Investors, Wallets &amp; Admin Privileges</h2>
                <p className="text-xs text-[#8E8E93]">
                  Manage cash balances, KYC status, account suspension, and <span className="font-mono text-[#D4D4D8]">isAdmin</span> access roles.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-lg border border-[#242428] self-start">
                {(['all', 'admins', 'suspended'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setUserFilter(f)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                      userFilter === f
                        ? 'bg-white text-[#0A0A0B] font-semibold'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
                No matching investor records found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Investor</th>
                      <th className="py-2.5 px-3 font-medium text-right">Available</th>
                      <th className="py-2.5 px-3 font-medium text-right">Deposited</th>
                      <th className="py-2.5 px-3 font-medium">KYC</th>
                      <th className="py-2.5 px-3 font-medium">Access Role</th>
                      <th className="py-2.5 px-3 font-medium text-right">Operations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222226]">
                    {filteredUsers.map((u) => {
                      const uw = wallets[u.uid];
                      const userIsAdmin = Boolean(u.isAdmin === true || u.isadmin === true || u.role === 'admin');
                      const isSelf = u.uid === firebaseUser?.uid;
                      return (
                        <tr key={u.uid} className="hover:bg-[#19191D] transition">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-white">{u.fullName}</span>
                              {u.accountStatus === 'suspended' && (
                                <span className="text-[10px] text-rose-400 font-semibold">· Suspended</span>
                              )}
                            </div>
                            <span className="text-[11px] text-[#8E8E93] block">{u.email}</span>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-mono text-[#52525B]">{u.uid}</span>
                              {u.referralCode && (
                                <span className="text-[10px] font-mono text-[#A1A1AA] bg-[#1C1C21] px-1.5 py-0.5 rounded">
                                  Ref: {u.referralCode}
                                </span>
                              )}
                              {u.referredByUid && (
                                <span className="text-[10px] text-[#4ADE80] bg-[#18261E] px-1.5 py-0.5 rounded">
                                  Invited by {userMap[u.referredByUid]?.fullName || u.referredByCode || u.referredByUid.slice(0, 8)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white whitespace-nowrap">
                            ${(uw?.availableBalance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#A1A1AA] whitespace-nowrap">
                            ${(uw?.totalDeposited ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold capitalize ${
                                u.kycStatus === 'verified'
                                  ? 'text-[#4ADE80]'
                                  : u.kycStatus === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {u.kycStatus}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {userIsAdmin ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4ADE80]">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                isAdmin
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#8E8E93]">Investor</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustWalletUser(u);
                                  setAdjustMode('credit');
                                  setAdjustAmount('');
                                  setAdjustReason('Treasury balance credit');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer"
                              >
                                <WalletIcon className="w-3 h-3" />
                                <span>Adjust Funds</span>
                              </button>

                              {u.kycStatus !== 'verified' && (
                                <button
                                  type="button"
                                  disabled={busyId === `kyc-${u.uid}`}
                                  onClick={() => handleToggleKYC(u, 'verified')}
                                  className="px-2.5 py-1 rounded-lg bg-[#1F1F26] hover:bg-[#2A2A34] text-white border border-[#32323C] text-[11px] font-medium transition cursor-pointer"
                                >
                                  Verify KYC
                                </button>
                              )}

                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={busyId === `admin-${u.uid}`}
                                  onClick={() => handleToggleAdmin(u)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                                    userIsAdmin
                                      ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                                      : 'bg-[#1F1F26] hover:bg-[#2A2A34] text-[#D4D4D8] border-[#32323C]'
                                  }`}
                                >
                                  {userIsAdmin ? 'Revoke Admin' : 'Make Admin'}
                                </button>
                              )}

                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={busyId === `status-${u.uid}`}
                                  onClick={() => handleToggleAccountStatus(u)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                                    u.accountStatus === 'suspended'
                                      ? 'bg-[#18261E] text-[#4ADE80] border-[#234A31]'
                                      : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30'
                                  }`}
                                >
                                  {u.accountStatus === 'suspended' ? 'Activate' : 'Suspend'}
                                </button>
                              )}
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
        )}

        {/* TAB 4B: REFERRALS & COMMISSION TRACKING */}
        {activeTab === 'referrals' && (
          <div className="space-y-3">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#141416] border border-[#242428] rounded-xl p-3">
                <span className="text-[11px] text-[#8E8E93] block">Tracked Referrals</span>
                <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
                  {referrals.length}
                </span>
                <span className="text-[10px] text-[#71717A]">
                  {referrals.filter((r) => r.tier === 1).length} direct · {referrals.filter((r) => r.tier > 1).length} sub-tier
                </span>
              </div>
              <div className="bg-[#141416] border border-[#242428] rounded-xl p-3">
                <span className="text-[11px] text-[#8E8E93] block">Active Conversions</span>
                <span className="text-base font-bold text-[#4ADE80] font-mono tabular-nums mt-0.5 block">
                  {referrals.filter((r) => r.status === 'active').length}
                </span>
                <span className="text-[10px] text-[#71717A]">Deposited or invested</span>
              </div>
              <div className="bg-[#141416] border border-[#242428] rounded-xl p-3">
                <span className="text-[11px] text-[#8E8E93] block">Credited Payouts</span>
                <span className="text-base font-bold text-white font-mono tabular-nums mt-0.5 block">
                  $
                  {roundCurrency(
                    referralCommissions
                      .filter((c) => c.status === 'credited')
                      .reduce((sum, c) => sum + (c.commissionAmount || 0), 0)
                  ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-[#4ADE80]">Paid to partner wallets</span>
              </div>
              <div className="bg-[#141416] border border-[#242428] rounded-xl p-3">
                <span className="text-[11px] text-[#8E8E93] block">Pending Contract Commissions</span>
                <span className="text-base font-bold text-amber-300 font-mono tabular-nums mt-0.5 block">
                  $
                  {roundCurrency(
                    pendingReferralCommissions.reduce((sum, c) => sum + (c.commissionAmount || 0), 0)
                  ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-[#71717A]">
                  {pendingReferralCommissions.length} awaiting approval
                </span>
              </div>
            </div>

            {/* Pending Contract Commissions Queue */}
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
                    onClick={handleApproveAllRefCommissions}
                    className="px-3.5 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] text-xs font-bold transition cursor-pointer self-start"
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
                                onClick={() => handleApproveRefCommission(comm)}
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

            {/* Full Platform Referrals Ledger */}
            <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Platform Referral Attribution Ledger ({filteredReferrals.length})
                </h2>
                <p className="text-xs text-[#8E8E93]">
                  Every tracked referral relationship, deposit/investment volume, and credited commission across the platform.
                </p>
              </div>

              {filteredReferrals.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
                  No referral attributions recorded yet.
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
                              {new Date(r.createdAt).toLocaleDateString()}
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
        )}

        {/* TAB 5: INVESTMENT PLANS MANAGER */}
        {activeTab === 'plans' && (
          <div className="space-y-3">
            <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">Fixed-Term Plans Manager ({plans.length})</h2>
                <p className="text-xs text-[#8E8E93]">
                  Configure investment tiers, daily ROI percentages, and active offering availability.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === 'sync-plans'}
                  onClick={handleResetPlans}
                  className="text-xs bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 font-medium cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'sync-plans' ? 'animate-spin' : ''}`} />
                  <span>Re-Sync 4 Official Plans</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreatePlan(true)}
                  className="text-xs bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Plan</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {plans.map((p) => (
                <div key={p.planId} className="bg-[#141416] border border-[#242428] p-5 rounded-2xl space-y-3">
                  <div className="flex justify-between items-start gap-3">
                    <div>
                      <span className="text-[11px] font-mono text-[#8E8E93] block">
                        {p.durationDays}-Day Term · {p.cyclesTotal} Payouts
                      </span>
                      <h3 className="text-base font-bold text-white mt-0.5">{p.name}</h3>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-lg text-[#4ADE80]">
                      {p.dailyRate || p.rate}% / day
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-y border-[#222226] py-3 text-xs">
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
                      onClick={() => handleTogglePlanStatus(p)}
                      className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-[11px] font-medium transition cursor-pointer"
                    >
                      {p.status === 'active' ? 'Pause Plan' : 'Activate Plan'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: DOUBLE-ENTRY LEDGER & AUDIT TRAIL */}
        {activeTab === 'ledger' && (
          <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">
                  {ledgerSubTab === 'entries' ? 'Double-Entry Accounting Ledger' : 'Administrative & Custody Audit Trail'}
                </h2>
                <p className="text-xs text-[#8E8E93]">
                  {ledgerSubTab === 'entries'
                    ? 'Immutable debit and credit verification across treasury and investor accounts.'
                    : 'Chronological security log of administrative reviews, role changes, and settlements.'}
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                {ledgerSubTab === 'entries' && (
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="text-[#A1A1AA]">
                      DR <strong className="text-white">${roundCurrency(totalDebits).toLocaleString()}</strong>
                    </span>
                    <span className="text-[#A1A1AA]">
                      CR <strong className="text-white">${roundCurrency(totalCredits).toLocaleString()}</strong>
                    </span>
                    <span className={`font-semibold ${isLedgerBalanced ? 'text-[#4ADE80]' : 'text-rose-400'}`}>
                      {isLedgerBalanced ? 'Balanced' : 'Mismatch'}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-lg border border-[#242428]">
                  <button
                    type="button"
                    onClick={() => setLedgerSubTab('entries')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      ledgerSubTab === 'entries'
                        ? 'bg-white text-[#0A0A0B] font-semibold'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    Ledger ({ledgerEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerSubTab('audit')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      ledgerSubTab === 'audit'
                        ? 'bg-white text-[#0A0A0B] font-semibold'
                        : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    Audit Trail ({auditLogs.length})
                  </button>
                </div>
              </div>
            </div>

            {ledgerSubTab === 'entries' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Entry ID</th>
                      <th className="py-2.5 px-3 font-medium">Account</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium text-right">Debit (USD)</th>
                      <th className="py-2.5 px-3 font-medium text-right">Credit (USD)</th>
                      <th className="py-2.5 px-3 font-medium">Memo</th>
                      <th className="py-2.5 px-3 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222226]">
                    {filteredLedger.slice(0, 50).map((l) => (
                      <tr key={l.entryId} className="hover:bg-[#19191D] transition">
                        <td className="py-2.5 px-3 font-mono font-semibold text-white whitespace-nowrap">
                          {l.entryId}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#D4D4D8] whitespace-nowrap">
                          {userMap[l.accountId]?.email || l.accountId.slice(0, 18)}
                        </td>
                        <td className="py-2.5 px-3 uppercase font-mono text-[10px] font-bold">
                          <span className={l.entryType === 'debit' ? 'text-amber-300' : 'text-[#4ADE80]'}>
                            {l.entryType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                          {l.debit > 0 ? `$${l.debit.toLocaleString()}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                          {l.credit > 0 ? `$${l.credit.toLocaleString()}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#8E8E93] truncate max-w-xs" title={l.memo}>
                          {l.memo}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                          {new Date(l.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Action</th>
                      <th className="py-2.5 px-3 font-medium">Actor</th>
                      <th className="py-2.5 px-3 font-medium">Target</th>
                      <th className="py-2.5 px-3 font-medium">Metadata</th>
                      <th className="py-2.5 px-3 font-medium text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222226]">
                    {filteredAudit.slice(0, 50).map((log) => (
                      <tr key={log.logId} className="hover:bg-[#19191D] transition">
                        <td className="py-2.5 px-3 font-mono font-semibold text-white whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#D4D4D8] whitespace-nowrap">
                          {userMap[log.actorId]?.email || log.actorId.slice(0, 18)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#A1A1AA] whitespace-nowrap">
                          {log.targetId.slice(0, 20)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#8E8E93] truncate max-w-sm" title={log.metadata}>
                          {log.metadata}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL: APPROVE DEPOSIT */}
      {approveDepModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Approve &amp; Credit Deposit</h3>
            <p className="text-xs text-[#8E8E93]">
              Confirm on-chain receipt of{' '}
              <strong className="text-white font-mono">
                ${approveDepModal.amount.toLocaleString()}
              </strong>{' '}
              ({approveDepModal.cryptoCurrency} · {approveDepModal.cryptoNetwork}) for{' '}
              <strong className="text-white">{userMap[approveDepModal.userId]?.email || approveDepModal.userId}</strong>.
            </p>
            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1.5">
                Verified TX Hash (Optional)
              </label>
              <input
                type="text"
                value={depTxHashInput}
                onChange={(e) => setDepTxHashInput(e.target.value)}
                placeholder="Paste verified blockchain TXID"
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveDepModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === approveDepModal.transactionId}
                onClick={handleConfirmApproveDeposit}
                className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
              >
                {busyId === approveDepModal.transactionId ? 'Crediting...' : 'Approve & Credit Balance'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REJECT DEPOSIT */}
      {rejectDepModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Decline Deposit Request</h3>
            <p className="text-xs text-[#8E8E93]">
              Decline deposit <span className="font-mono text-white">{rejectDepModal.reference}</span> (${rejectDepModal.amount.toLocaleString()}). No funds will be credited.
            </p>
            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1.5">Reason</label>
              <textarea
                rows={3}
                value={depRejectReason}
                onChange={(e) => setDepRejectReason(e.target.value)}
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs text-white focus:border-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectDepModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectDepModal.transactionId}
                onClick={handleConfirmRejectDeposit}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Decline Deposit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: APPROVE WITHDRAWAL */}
      {approveWdModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Approve Crypto Withdrawal</h3>
            <div className="bg-[#0C0C0E] border border-[#222228] rounded-xl p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Amount</span>
                <span className="font-mono font-bold text-white">${approveWdModal.amount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Rail</span>
                <span className="text-[#D4D4D8]">{approveWdModal.cryptoCurrency || 'USDT'} ({approveWdModal.cryptoNetwork || 'TRC20'})</span>
              </div>
              <div className="pt-1">
                <span className="text-[#8E8E93] block">Destination</span>
                <span className="font-mono text-[11px] text-white break-all">{approveWdModal.destination}</span>
              </div>
            </div>
            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1.5">
                On-Chain Payout TXID (Optional)
              </label>
              <input
                type="text"
                value={wdTxHashInput}
                onChange={(e) => setWdTxHashInput(e.target.value)}
                placeholder="Paste transaction hash after broadcast"
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveWdModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === approveWdModal.requestId}
                onClick={handleConfirmApproveWithdrawal}
                className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
              >
                {busyId === approveWdModal.requestId ? 'Authorizing...' : 'Confirm Payout'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REJECT WITHDRAWAL */}
      {rejectWdModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Reject Crypto Withdrawal</h3>
            <p className="text-xs text-[#8E8E93]">
              Declining payout <span className="font-mono text-white">{rejectWdModal.requestId}</span> will automatically refund{' '}
              <strong className="text-white font-mono">${rejectWdModal.amount.toLocaleString()}</strong> to the investor&apos;s available balance.
            </p>
            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1.5">Reason for Rejection</label>
              <textarea
                rows={3}
                value={wdRejectReason}
                onChange={(e) => setWdRejectReason(e.target.value)}
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs text-white focus:border-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectWdModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectWdModal.requestId}
                onClick={handleConfirmRejectWithdrawal}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Rejection &amp; Refund
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADJUST USER WALLET BALANCE */}
      {adjustWalletUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmWalletAdjust}
            className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-white">Adjust Investor Balance</h3>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                {adjustWalletUser.fullName} ({adjustWalletUser.email}) · Current:{' '}
                <span className="font-mono text-white">
                  ${(wallets[adjustWalletUser.uid]?.availableBalance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#0C0C0E] border border-[#222228] rounded-xl">
              <button
                type="button"
                onClick={() => setAdjustMode('credit')}
                className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  adjustMode === 'credit' ? 'bg-[#EAEAEA] text-[#0A0A0B]' : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                Credit (+)
              </button>
              <button
                type="button"
                onClick={() => setAdjustMode('debit')}
                className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  adjustMode === 'debit' ? 'bg-rose-600 text-white' : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                Debit (-)
              </button>
            </div>

            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1.5">USD Amount</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                placeholder="1000.00"
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-sm font-mono text-white focus:border-white focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1.5">Audit Memo</label>
              <input
                type="text"
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustWalletUser(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === `wallet-${adjustWalletUser.uid}`}
                className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
              >
                {busyId === `wallet-${adjustWalletUser.uid}` ? 'Applying...' : 'Apply Ledger Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE CUSTOM PLAN */}
      {showCreatePlan && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomPlan}
            className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-3.5"
          >
            <h3 className="text-base font-bold text-white">Create Fixed-Term Plan</h3>
            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1">Plan Name</label>
              <input
                type="text"
                required
                value={newPlanName}
                onChange={(e) => setNewPlanName(e.target.value)}
                placeholder="ELITE 15D PLAN"
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#D4D4D8] font-medium block mb-1">Duration (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={newPlanDuration}
                  onChange={(e) => setNewPlanDuration(Number(e.target.value))}
                  className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-white focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8] font-medium block mb-1">Daily Rate (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  max={25}
                  required
                  value={newPlanRate}
                  onChange={(e) => setNewPlanRate(Number(e.target.value))}
                  className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#D4D4D8] font-medium block mb-1">Min Capital ($)</label>
                <input
                  type="number"
                  min={10}
                  required
                  value={newPlanMin}
                  onChange={(e) => setNewPlanMin(Number(e.target.value))}
                  className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-white focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8] font-medium block mb-1">Max Capital ($)</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={newPlanMax}
                  onChange={(e) => setNewPlanMax(Number(e.target.value))}
                  className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:border-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-[#D4D4D8] font-medium block mb-1">Strategy Class</label>
              <input
                type="text"
                value={newPlanAssetClass}
                onChange={(e) => setNewPlanAssetClass(e.target.value)}
                className="w-full bg-[#0C0C0E] border border-[#26262C] rounded-xl px-3.5 py-2 text-xs text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreatePlan(false)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'create-plan'}
                className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
              >
                {busyId === 'create-plan' ? 'Saving...' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
