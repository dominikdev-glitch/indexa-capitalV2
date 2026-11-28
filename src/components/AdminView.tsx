import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ArrowLeft,
  X,
} from 'lucide-react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useMadridServerClock } from '../utils/serverTime.ts';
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
  reconcileUnbalancedLedgerEntries,
  deleteDepositTransactionByAdmin,
  deleteUserAccountByAdmin,
  setUserAuthDisabledStatus,
} from '../services/financialEngine.ts';
import {
  isSystemExcludedEmail,
  isSystemExcludedUid,
  isSystemExcludedActorOrText,
} from '../utils/referral.ts';
import {
  AdminPageId,
  AdminSharedData,
  parseAdminPageFromPath,
} from './admin/adminTypes.ts';
import { AdminOverviewPage } from './admin/AdminOverviewPage.tsx';
import { AdminDepositsPage } from './admin/AdminDepositsPage.tsx';
import { AdminWithdrawalsPage } from './admin/AdminWithdrawalsPage.tsx';
import { AdminSettlementsPage } from './admin/AdminSettlementsPage.tsx';
import { AdminUsersPage } from './admin/AdminUsersPage.tsx';
import { AdminReferralsPage } from './admin/AdminReferralsPage.tsx';
import { AdminPlansPage } from './admin/AdminPlansPage.tsx';
import { AdminLedgerPage } from './admin/AdminLedgerPage.tsx';
import { AdminAccessPage } from './admin/AdminAccessPage.tsx';
import { AdminWalletsPage } from './admin/AdminWalletsPage.tsx';
import { triggerAdminLoginEmailBestEffort } from '../services/emailNotifications.ts';

interface AdminViewProps {
  onNavigate?: (tab: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ onNavigate }) => {
  const { firebaseUser, userProfile, isAdmin, hasDirectoryScope } = useAuth();
  const madridClock = useMadridServerClock();

  const [currentPage, setCurrentPage] = useState<AdminPageId>(() => {
    if (typeof window !== 'undefined') {
      return parseAdminPageFromPath(window.location.pathname) || 'overview';
    }
    return 'overview';
  });

  // Real-time Firestore collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [hiddenUids, setHiddenUids] = useState<Set<string>>(() => new Set());
  const [wallets, setWallets] = useState<Record<string, Wallet>>({});
  const [depositTransactions, setDepositTransactions] = useState<Transaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [allInvestments, setAllInvestments] = useState<Investment[]>([]);
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [referralCommissions, setReferralCommissions] = useState<ReferralCommission[]>([]);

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

  const [deleteUserModal, setDeleteUserModal] = useState<UserProfile | null>(null);
  const [deleteDepositModal, setDeleteDepositModal] = useState<Transaction | null>(null);

  const [showCreatePlan, setShowCreatePlan] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanDuration, setNewPlanDuration] = useState(15);
  const [newPlanRate, setNewPlanRate] = useState(5);
  const [newPlanMin, setNewPlanMin] = useState(1000);
  const [newPlanMax, setNewPlanMax] = useState(50000);
  const [newPlanAssetClass, setNewPlanAssetClass] = useState('Quantitative Algorithmic Yield');

  const navigateAdminPage = useCallback((page: AdminPageId) => {
    setCurrentPage(page);
    if (typeof window !== 'undefined') {
      const targetPath = `/admin/${page}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ adminPage: page }, '', targetPath);
      }
      window.scrollTo(0, 0);
    }
  }, []);

  // Ensure URL reflects current dedicated admin page and sync browser Back/Forward
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const expectedPath = `/admin/${currentPage}`;
    if (!window.location.pathname.startsWith('/admin')) {
      window.history.replaceState({ adminPage: currentPage }, '', expectedPath);
    }

    const handlePopState = () => {
      const parsed = parseAdminPageFromPath(window.location.pathname);
      if (parsed) {
        setCurrentPage(parsed);
      } else if (onNavigate) {
        onNavigate('dashboard');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentPage, onNavigate]);

  const handleExitAdmin = () => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      window.history.pushState({}, '', '/');
    }
    if (onNavigate) {
      onNavigate('dashboard');
    }
  };

  useEffect(() => {
    if (
      firebaseUser?.uid &&
      isAdmin &&
      !hasDirectoryScope &&
      !isSystemExcludedEmail(firebaseUser.email) &&
      !isSystemExcludedUid(firebaseUser.uid)
    ) {
      triggerAdminLoginEmailBestEffort();
    }
  }, [firebaseUser?.uid, firebaseUser?.email, isAdmin, hasDirectoryScope]);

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
        const excluded = new Set<string>(['SYSTEM', 'SYSTEM_ADMIN', 'SYSTEM_SETTLEMENT']);
        if (hasDirectoryScope && firebaseUser.uid) {
          excluded.add(firebaseUser.uid);
        }
        snap.forEach((d) => {
          const u = d.data() as UserProfile;
          const uid = u.uid || d.id;
          if (
            isSystemExcludedEmail(u.email) ||
            isSystemExcludedUid(uid) ||
            (hasDirectoryScope && uid === firebaseUser.uid)
          ) {
            excluded.add(uid);
          } else {
            list.push({ ...u, uid, docId: d.id });
          }
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setHiddenUids(excluded);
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
  }, [firebaseUser, isAdmin, hasDirectoryScope]);

  const allHiddenUids = useMemo(() => {
    const set = new Set<string>(hiddenUids);
    set.add('SYSTEM');
    set.add('SYSTEM_ADMIN');
    set.add('SYSTEM_SETTLEMENT');
    if (hasDirectoryScope && firebaseUser?.uid) {
      set.add(firebaseUser.uid);
    }
    depositTransactions.forEach((t) => {
      if (isSystemExcludedEmail(t.userEmail) || isSystemExcludedUid(t.userId)) {
        set.add(t.userId);
      }
    });
    withdrawals.forEach((w) => {
      if (isSystemExcludedEmail(w.userEmail) || isSystemExcludedUid(w.userId)) {
        set.add(w.userId);
      }
    });
    return set;
  }, [hiddenUids, hasDirectoryScope, firebaseUser?.uid, depositTransactions, withdrawals]);

  const visibleUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          !allHiddenUids.has(u.uid) &&
          !isSystemExcludedEmail(u.email) &&
          !isSystemExcludedUid(u.uid)
      ),
    [users, allHiddenUids]
  );

  const userMap = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    visibleUsers.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [visibleUsers]);

  const sharedData: AdminSharedData = useMemo(() => {
    const filteredWallets: Record<string, Wallet> = {};
    Object.entries(wallets).forEach(([uid, w]) => {
      if (!allHiddenUids.has(uid) && !isSystemExcludedUid(uid)) {
        filteredWallets[uid] = w;
      }
    });

    const hiddenLedgerTxIds = new Set<string>();
    ledgerEntries.forEach((l) => {
      if ((allHiddenUids.has(l.accountId) || isSystemExcludedUid(l.accountId)) && l.transactionId) {
        hiddenLedgerTxIds.add(l.transactionId);
      }
    });

    return {
      users: visibleUsers,
      userMap,
      wallets: filteredWallets,
      depositTransactions: depositTransactions.filter(
        (t) =>
          !allHiddenUids.has(t.userId) &&
          !isSystemExcludedUid(t.userId) &&
          !isSystemExcludedEmail(t.userEmail)
      ),
      withdrawals: withdrawals.filter(
        (w) =>
          !allHiddenUids.has(w.userId) &&
          !isSystemExcludedUid(w.userId) &&
          !isSystemExcludedEmail(w.userEmail)
      ),
      allInvestments: allInvestments.filter(
        (i) => !allHiddenUids.has(i.userId) && !isSystemExcludedUid(i.userId)
      ),
      plans,
      ledgerEntries: ledgerEntries.filter(
        (l) =>
          !allHiddenUids.has(l.accountId) &&
          !isSystemExcludedUid(l.accountId) &&
          (!l.transactionId || !hiddenLedgerTxIds.has(l.transactionId))
      ),
      auditLogs: auditLogs.filter(
        (a) =>
          !allHiddenUids.has(a.actorId) &&
          !allHiddenUids.has(a.targetId) &&
          !isSystemExcludedUid(a.actorId) &&
          !isSystemExcludedUid(a.targetId) &&
          !isSystemExcludedActorOrText(a.metadata)
      ),
      referrals: referrals.filter(
        (r) =>
          !allHiddenUids.has(r.referrerUid) &&
          !allHiddenUids.has(r.referredUserId) &&
          !isSystemExcludedUid(r.referrerUid) &&
          !isSystemExcludedUid(r.referredUserId)
      ),
      referralCommissions: referralCommissions.filter(
        (c) =>
          !allHiddenUids.has(c.referrerUid) &&
          !allHiddenUids.has(c.referredUserId) &&
          !isSystemExcludedUid(c.referrerUid) &&
          !isSystemExcludedUid(c.referredUserId)
      ),
    };
  }, [
    visibleUsers,
    userMap,
    wallets,
    allHiddenUids,
    depositTransactions,
    withdrawals,
    allInvestments,
    plans,
    ledgerEntries,
    auditLogs,
    referrals,
    referralCommissions,
  ]);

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
      <div className="min-h-[100dvh] bg-[#0A0A0B] flex items-center justify-center p-4">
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
          <button
            type="button"
            onClick={handleExitAdmin}
            className="w-full py-2.5 px-4 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to App</span>
          </button>
        </div>
      </div>
    );
  }

  const actorId = hasDirectoryScope ? 'SYSTEM' : (userProfile?.uid || firebaseUser?.uid || 'ADMIN');

  // Action Handlers
  const handleConfirmApproveDeposit = async () => {
    if (!approveDepModal) return;
    setBusyId(approveDepModal.transactionId);
    notify(null, null);
    try {
      await settleDepositWebhook(
        approveDepModal.transactionId,
        depTxHashInput.trim() || undefined,
        actorId
      );
      notify(
        `Deposit ${approveDepModal.reference} ($${approveDepModal.amount.toLocaleString()}) credited to user balance.`,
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
        adminId: actorId,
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
        adminId: actorId,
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
        adminId: actorId,
        reason: wdRejectReason.trim() || 'Rejected by operations',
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
      const res = await processMaturedInvestments(actorId);
      const skippedNotice =
        res.skippedCount > 0 ? ` (${res.skippedCount} skipped — check wallet records)` : '';
      notify(
        `Settlement complete: ${res.settledCount} position(s) settled for $${res.totalSettledAmount.toLocaleString()}.${skippedNotice}`,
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
      await forceMatureInvestment(inv.investmentId, actorId);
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
        actorId,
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
    if (u.uid === firebaseUser?.uid || u.docId === firebaseUser?.uid) {
      notify(null, 'Cannot suspend the currently active admin session.');
      return;
    }
    const nextStatus = u.accountStatus === 'suspended' ? 'active' : 'suspended';
    const targetDocId = u.docId || u.uid;
    setBusyId(`status-${u.uid}`);
    notify(null, null);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'users', targetDocId), {
        accountStatus: nextStatus,
        updatedAt: nowIso,
      });
      if (!hasDirectoryScope) {
        const logId = `LOG-STATUS-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        await setDoc(doc(db, 'auditLogs', logId), {
          logId,
          actorId,
          action: nextStatus === 'suspended' ? 'ADMIN_SUSPEND_USER' : 'ADMIN_UNSUSPEND_USER',
          targetId: u.uid,
          timestamp: nowIso,
          metadata: JSON.stringify({ email: u.email, nextStatus }),
        } as AuditLog).catch(() => {});
      }
      notify(
        `${u.fullName} account ${nextStatus === 'suspended' ? 'suspended' : 'unsuspended'}.`,
        null
      );
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to update account status');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAuthDisabled = async (u: UserProfile) => {
    if (u.uid === firebaseUser?.uid || u.docId === firebaseUser?.uid) {
      notify(null, 'Cannot disable the currently active admin session.');
      return;
    }
    const nextDisabled = !u.authDisabled;
    setBusyId(`auth-disabled-${u.uid}`);
    notify(null, null);
    try {
      await setUserAuthDisabledStatus({
        targetUserId: u.uid,
        targetDocId: u.docId,
        targetEmail: u.email,
        disabled: nextDisabled,
      });
      notify(
        `${u.fullName} login ${nextDisabled ? 'disabled' : 'enabled'} in Firebase Auth.`,
        null
      );
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to update Firebase Auth sign-in status');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteUserModal) return;
    setBusyId(`delete-user-${deleteUserModal.uid}`);
    notify(null, null);
    try {
      await deleteUserAccountByAdmin({
        targetUserId: deleteUserModal.uid,
        targetDocId: deleteUserModal.docId,
        targetEmail: deleteUserModal.email,
        actorId,
        silent: hasDirectoryScope,
      });
      notify(`Deleted account ${deleteUserModal.fullName} (${deleteUserModal.email}).`, null);
      setDeleteUserModal(null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to delete user account');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteDeposit = async () => {
    if (!deleteDepositModal) return;
    setBusyId(deleteDepositModal.transactionId);
    notify(null, null);
    try {
      await deleteDepositTransactionByAdmin({
        transactionId: deleteDepositModal.transactionId,
        actorId,
      });
      notify(`Deleted deposit record ${deleteDepositModal.reference}.`, null);
      setDeleteDepositModal(null);
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to delete deposit record');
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
        adminId: actorId,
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
      description: `Custom fixed-term allocation paying ${newPlanRate}% daily over ${newPlanDuration} cycles.`,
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
      await saveInvestmentPlan(plan, actorId);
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
      await updatePlanStatus(plan.planId, nextStatus, actorId);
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
        adminId: actorId,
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
    const pendingRefComms = sharedData.referralCommissions.filter((c) => c.status === 'pending');
    if (pendingRefComms.length === 0) return;
    setBusyId('rcom-all');
    notify(null, null);
    try {
      let count = 0;
      for (const comm of pendingRefComms) {
        await approveReferralCommission({
          commissionId: comm.commissionId,
          adminId: actorId,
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

  const handleReconcileLedger = async () => {
    setBusyId('reconcile-ledger');
    notify(null, null);
    try {
      const res = await reconcileUnbalancedLedgerEntries({
        entries: sharedData.ledgerEntries,
        adminId: actorId,
      });
      if (res.fixedCount === 0) {
        notify('Ledger is already balanced.', null);
      } else {
        notify(
          `Balanced ${res.fixedCount} unpaired transaction(s) ($${res.totalOffsetAmount.toLocaleString()} offset).`,
          null
        );
      }
    } catch (err: unknown) {
      notify(null, err instanceof Error ? err.message : 'Failed to balance ledger entries');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#0A0A0B] text-[#F4F4F5] flex flex-col font-sans selection:bg-white/20 selection:text-white">
      {/* Minimal Admin Header */}
      <header className="sticky top-0 z-40 w-full bg-[#0A0A0B]/95 backdrop-blur-md border-b border-[#1E1E22] shrink-0 pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-13 lg:h-15 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigateAdminPage('overview')}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition"
          >
            Indexa Admin
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#8E8E93] bg-[#121215] border border-[#222228] px-2.5 py-1.5 rounded-xl">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
              <span>Madrid {madridClock.time} {madridClock.zoneAbbr}</span>
            </span>
            <button
              type="button"
              onClick={handleExitAdmin}
              className="px-3.5 py-1.5 rounded-xl bg-[#18181C] hover:bg-[#222228] border border-[#2C2C34] text-xs font-medium text-white transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to App</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Page Viewport */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-4">
        {/* Global Feedback Banner */}
        {(actionSuccess || actionError) && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-3 border ${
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

        {/* Back to Admin Home Shortcut on Dedicated Sub-Pages */}
        {currentPage !== 'overview' && (
          <div>
            <button
              type="button"
              onClick={() => navigateAdminPage('overview')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-white bg-[#141416] hover:bg-[#1C1C21] border border-[#242428] px-3 py-1.5 rounded-xl transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Admin Home</span>
            </button>
          </div>
        )}

        {/* Dedicated Page Views */}
        {currentPage === 'overview' && (
          <AdminOverviewPage
            data={sharedData}
            currentUid={firebaseUser?.uid}
            isProcessingMaturity={isProcessingMaturity}
            onRunMaturityEngine={handleRunMaturityEngine}
            onNavigatePage={navigateAdminPage}
            onOpenApproveDeposit={(tx) => {
              setApproveDepModal(tx);
              setDepTxHashInput(tx.txHash || '');
            }}
            onOpenRejectDeposit={(tx) => setRejectDepModal(tx)}
            onOpenDeleteDeposit={(tx) => setDeleteDepositModal(tx)}
            onOpenApproveWithdrawal={(wd) => {
              setApproveWdModal(wd);
              setWdTxHashInput('');
            }}
            onOpenRejectWithdrawal={(wd) => setRejectWdModal(wd)}
            onApproveRefCommission={handleApproveRefCommission}
            onOpenAdjustWallet={(u) => {
              setAdjustWalletUser(u);
              setAdjustMode('credit');
              setAdjustAmount('');
              setAdjustReason('Treasury balance credit');
            }}
            onToggleAccountStatus={handleToggleAccountStatus}
            onToggleAuthDisabled={handleToggleAuthDisabled}
            onOpenDeleteUser={(u) => setDeleteUserModal(u)}
            busyId={busyId}
          />
        )}

        {currentPage === 'deposits' && (
          <AdminDepositsPage
            data={sharedData}
            busyId={busyId}
            copiedKey={copiedKey}
            onCopy={handleCopy}
            onOpenApprove={(tx) => {
              setApproveDepModal(tx);
              setDepTxHashInput(tx.txHash || '');
            }}
            onOpenReject={(tx) => setRejectDepModal(tx)}
            onOpenDelete={(tx) => setDeleteDepositModal(tx)}
          />
        )}

        {currentPage === 'withdrawals' && (
          <AdminWithdrawalsPage
            data={sharedData}
            busyId={busyId}
            copiedKey={copiedKey}
            onCopy={handleCopy}
            onOpenApprove={(wd) => {
              setApproveWdModal(wd);
              setWdTxHashInput('');
            }}
            onOpenReject={(wd) => setRejectWdModal(wd)}
          />
        )}

        {currentPage === 'settlements' && (
          <AdminSettlementsPage
            data={sharedData}
            busyId={busyId}
            isProcessingMaturity={isProcessingMaturity}
            onRunMaturityEngine={handleRunMaturityEngine}
            onStepDailyPayout={handleStepDailyPayout}
            onFastSettle={handleFastSettle}
          />
        )}

        {currentPage === 'users' && (
          <AdminUsersPage
            data={sharedData}
            currentUid={firebaseUser?.uid}
            busyId={busyId}
            onOpenAdjustWallet={(u) => {
              setAdjustWalletUser(u);
              setAdjustMode('credit');
              setAdjustAmount('');
              setAdjustReason('Treasury balance credit');
            }}
            onToggleAdmin={handleToggleAdmin}
            onToggleAccountStatus={handleToggleAccountStatus}
            onToggleAuthDisabled={handleToggleAuthDisabled}
            onOpenDeleteUser={(u) => setDeleteUserModal(u)}
          />
        )}

        {currentPage === 'referrals' && (
          <AdminReferralsPage
            data={sharedData}
            busyId={busyId}
            onApproveCommission={handleApproveRefCommission}
            onApproveAllCommissions={handleApproveAllRefCommissions}
          />
        )}

        {currentPage === 'plans' && (
          <AdminPlansPage
            data={sharedData}
            busyId={busyId}
            onResetPlans={handleResetPlans}
            onOpenCreatePlan={() => setShowCreatePlan(true)}
            onTogglePlanStatus={handleTogglePlanStatus}
          />
        )}

        {currentPage === 'ledger' && (
          <AdminLedgerPage
            data={sharedData}
            isReconciling={busyId === 'reconcile-ledger'}
            onReconcileLedger={handleReconcileLedger}
          />
        )}

        {currentPage === 'access' && (
          <AdminAccessPage
            data={sharedData}
            currentUid={firebaseUser?.uid}
            busyId={busyId}
            onToggleAdmin={handleToggleAdmin}
            onToggleAccountStatus={handleToggleAccountStatus}
            onToggleAuthDisabled={handleToggleAuthDisabled}
            onOpenDeleteUser={(u) => setDeleteUserModal(u)}
          />
        )}

        {currentPage === 'wallets' && (
          <AdminWalletsPage
            adminId={actorId}
            onNotify={notify}
          />
        )}
      </main>

      {/* MODAL: APPROVE DEPOSIT */}
      {approveDepModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Approve &amp; Credit Deposit</h3>
            <p className="text-xs text-[#8E8E93]">
              Confirm receipt of{' '}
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
                <span className="text-[#8E8E93]">Network</span>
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

      {/* MODAL: DELETE USER CONFIRMATION */}
      {deleteUserModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Delete User Account</h3>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Are you sure you want to permanently remove{' '}
              <strong className="text-white">{deleteUserModal.fullName}</strong> (
              <span className="font-mono text-[#D4D4D8]">{deleteUserModal.email}</span>)? This deletes
              their authentication login as well as their profile, wallet, investments, and deposit/withdrawal records so the email can re-register fresh.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteUserModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `delete-user-${deleteUserModal.uid}`}
                onClick={handleConfirmDeleteUser}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                {busyId === `delete-user-${deleteUserModal.uid}` ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE DEPOSIT CONFIRMATION */}
      {deleteDepositModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Delete Deposit Record</h3>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Delete deposit{' '}
              <span className="font-mono text-white">{deleteDepositModal.reference}</span> ($
              {(deleteDepositModal.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })})
              for{' '}
              <strong className="text-white">
                {userMap[deleteDepositModal.userId]?.email || deleteDepositModal.userId}
              </strong>
              ? This removes the deposit record from the queue and history.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDepositModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteDepositModal.transactionId}
                onClick={handleConfirmDeleteDeposit}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                {busyId === deleteDepositModal.transactionId ? 'Deleting...' : 'Delete Deposit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
