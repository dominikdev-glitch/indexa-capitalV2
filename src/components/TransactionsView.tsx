import React, { useState, useEffect } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  TrendingUp,
  CheckCircle2,
  Copy,
  Check,
  History,
  Clock,
  XCircle,
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Transaction } from '../types/index.ts';
import { formatMadridDateTime } from '../utils/serverTime.ts';

export const TransactionsView: React.FC = () => {
  const { userProfile } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filter, setFilter] = useState<'all' | 'deposits' | 'yields' | 'withdrawals'>('all');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [copied, setCopied] = useState(false);

  const currentUid = userProfile?.uid;

  useEffect(() => {
    if (!currentUid || !auth.currentUser) {
      setTransactions([]);
      return;
    }

    let stdList: Transaction[] = [];
    let routedList: Transaction[] = [];
    const syncMerged = () => {
      const merged = new Map<string, Transaction>();
      [...stdList, ...routedList].forEach((tx) => merged.set(tx.transactionId, tx));
      const liveList = Array.from(merged.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setTransactions(liveList);
    };

    const unsubStd = onSnapshot(
      query(collection(db, 'transactions'), where('userId', '==', currentUid)),
      (snap) => {
        const liveList: Transaction[] = [];
        snap.forEach((d) => liveList.push(d.data() as Transaction));
        stdList = liveList;
        syncMerged();
      },
      (err) => {
        console.warn('Transactions notice:', err);
      }
    );

    const unsubRouted = onSnapshot(
      query(collection(db, 'depositTickets'), where('userId', '==', currentUid)),
      (snap) => {
        const liveList: Transaction[] = [];
        snap.forEach((d) => liveList.push(d.data() as Transaction));
        routedList = liveList;
        syncMerged();
      },
      (err) => {
        console.warn('Transactions queue notice:', err);
      }
    );

    return () => {
      unsubStd();
      unsubRouted();
    };
  }, [currentUid]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const filtered = transactions.filter((tx) => {
    if (filter === 'deposits') return tx.type === 'deposit';
    if (filter === 'yields') return tx.type === 'daily_roi_payout' || tx.type === 'maturity_payout';
    if (filter === 'withdrawals') return tx.type === 'withdrawal';
    return true;
  });

  const getTxTitle = (tx: Transaction) => {
    if (tx.type === 'deposit') {
      return tx.cryptoCurrency ? `${tx.cryptoCurrency} Deposit` : 'Account Deposit';
    }
    if (tx.type === 'daily_roi_payout') {
      return '5% Daily Return';
    }
    if (tx.type === 'maturity_payout') {
      return 'Plan Maturity Payout';
    }
    if (tx.type === 'referral_commission') {
      return 'Partner Commission';
    }
    if (tx.type === 'withdrawal') {
      return 'Withdrawal';
    }
    return tx.type.replace(/_/g, ' ');
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '—';
    return formatMadridDateTime(dateStr, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      includeZone: true,
    });
  };

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 max-w-4xl mx-auto text-[#F4F4F5]">
      
      {/* Header Matching Reference Screenshot */}
      <div className="flex flex-col gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Activity
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            History of your deposits, 5% daily yields, and account activity
          </p>
        </div>

        {/* Minimal Rounded Pill Filter Bar */}
        <div className="inline-flex items-center bg-[#141416] p-1 rounded-2xl border border-[#242428] self-start">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              filter === 'all'
                ? 'bg-white text-[#111113] shadow-sm'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setFilter('deposits')}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              filter === 'deposits'
                ? 'bg-white text-[#111113] shadow-sm'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Deposits
          </button>
          <button
            onClick={() => setFilter('yields')}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              filter === 'yields'
                ? 'bg-white text-[#111113] shadow-sm'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Yields
          </button>
          <button
            onClick={() => setFilter('withdrawals')}
            className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              filter === 'withdrawals'
                ? 'bg-white text-[#111113] shadow-sm'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Withdrawals
          </button>
        </div>
      </div>

      {/* Main Activity Card (Exact Match to User Screenshot) */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-3 sm:p-4 shadow-xl divide-y divide-[#1F1F24]">
        {filtered.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#1C1C1F] border border-[#2E2E34] flex items-center justify-center mx-auto mb-3">
              <History className="w-6 h-6 text-[#8E8E93]" />
            </div>
            <h3 className="text-base font-semibold text-white">No Activity Recorded Yet</h3>
            <p className="text-xs text-[#8E8E93] mt-1 max-w-xs mx-auto">
              Your deposits, 5% daily yields, and withdrawals will appear here automatically.
            </p>
          </div>
        ) : (
          filtered.map((tx) => {
            const isDeposit = tx.type === 'deposit';
            const isYield =
              tx.type === 'daily_roi_payout' ||
              tx.type === 'maturity_payout' ||
              tx.type === 'referral_commission';

            return (
              <div
                key={tx.transactionId}
                onClick={() => setSelectedTx(tx)}
                className="p-3 sm:p-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1E] transition rounded-2xl cursor-pointer"
              >
              {/* Left: Green Icon Box & Title */}
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    isDeposit || isYield
                      ? 'bg-[#0E2417] text-[#4ADE80] border border-[#173E27]'
                      : 'bg-[#1C1C1F] text-[#A1A1AA] border border-[#2E2E34]'
                  }`}
                >
                  {isDeposit ? (
                    <ArrowDownLeft className="w-5 h-5 text-[#4ADE80]" />
                  ) : isYield ? (
                    <TrendingUp className="w-5 h-5 text-[#4ADE80]" />
                  ) : (
                    <ArrowUpRight className="w-5 h-5 text-[#A1A1AA]" />
                  )}
                </div>

                <div className="min-w-0">
                  <span className="text-sm font-semibold text-white block truncate">
                    {getTxTitle(tx)}
                  </span>
                  <span className="text-xs text-[#71717A] block mt-0.5 truncate">
                    {formatDate(tx.createdAt)}
                  </span>
                </div>
              </div>

              {/* Right: Positive Amount & Status */}
              <div className="text-right shrink-0">
                <span
                  className={`text-sm sm:text-base font-semibold block tabular-nums ${
                    isDeposit || isYield ? 'text-[#4ADE80]' : 'text-white'
                  }`}
                >
                  {isDeposit || isYield ? '+' : '-'}${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <div className="flex items-center justify-end gap-1.5 mt-0.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      tx.status === 'pending'
                        ? 'bg-amber-400'
                        : tx.status === 'rejected'
                        ? 'bg-[#F87171]'
                        : 'bg-[#4ADE80]'
                    }`}
                  />
                  <span
                    className={`text-[11px] capitalize ${
                      tx.status === 'pending'
                        ? 'text-amber-400'
                        : tx.status === 'rejected'
                        ? 'text-[#F87171]'
                        : 'text-[#71717A]'
                    }`}
                  >
                    {tx.status === 'pending'
                      ? 'Pending Review'
                      : tx.status === 'rejected'
                      ? 'Declined'
                      : 'Completed'}
                  </span>
                </div>
              </div>
            </div>
          );
        })
      )}
      </div>

      {/* Simple Details Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-sm w-full p-5 text-xs animate-in zoom-in-95 duration-150">
            <div className="text-center pb-4 border-b border-[#1F1F24]">
              <div
                className={`w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center ${
                  selectedTx.type === 'deposit' ||
                  selectedTx.type === 'daily_roi_payout' ||
                  selectedTx.type === 'maturity_payout' ||
                  selectedTx.type === 'referral_commission'
                    ? 'bg-[#0E2417] text-[#4ADE80] border border-[#173E27]'
                    : 'bg-[#1C1C1F] text-[#A1A1AA] border border-[#2E2E34]'
                }`}
              >
                {selectedTx.type === 'deposit' ? (
                  <ArrowDownLeft className="w-6 h-6 text-[#4ADE80]" />
                ) : selectedTx.type === 'daily_roi_payout' ||
                  selectedTx.type === 'maturity_payout' ||
                  selectedTx.type === 'referral_commission' ? (
                  <TrendingUp className="w-6 h-6 text-[#4ADE80]" />
                ) : (
                  <ArrowUpRight className="w-6 h-6" />
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-white tabular-nums tracking-tight">
                {selectedTx.type === 'deposit' ||
                selectedTx.type === 'daily_roi_payout' ||
                selectedTx.type === 'maturity_payout' ||
                selectedTx.type === 'referral_commission'
                  ? '+'
                  : '-'}
                ${selectedTx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h2>
              <span className="text-xs text-[#8E8E93] mt-0.5 block">
                {getTxTitle(selectedTx)}
              </span>
            </div>

            <div className="py-4 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#71717A]">Status</span>
                {selectedTx.status === 'pending' ? (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-semibold bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full text-[11px]">
                    <Clock className="w-3 h-3" />
                    <span>Pending Review</span>
                  </span>
                ) : selectedTx.status === 'rejected' ? (
                  <span className="inline-flex items-center gap-1 text-[#F87171] font-semibold bg-rose-500/10 border border-rose-500/30 px-2 py-0.5 rounded-full text-[11px]">
                    <XCircle className="w-3 h-3" />
                    <span>Declined</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#4ADE80] font-semibold bg-[#0E2417] border border-[#173E27] px-2 py-0.5 rounded-full text-[11px]">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Completed</span>
                  </span>
                )}
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-[#71717A]">Date</span>
                <span className="text-white font-medium">{formatDate(selectedTx.createdAt)}</span>
              </div>

              {selectedTx.cryptoCurrency && (
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#71717A]">Asset</span>
                  <span className="text-white font-medium">
                    {selectedTx.cryptoCurrency} {selectedTx.cryptoNetwork ? `(${selectedTx.cryptoNetwork})` : ''}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-xs">
                <span className="text-[#71717A]">Reference</span>
                <button
                  onClick={() => handleCopy(selectedTx.reference || selectedTx.transactionId)}
                  className="text-white hover:text-[#EAEAEA] font-mono flex items-center gap-1 cursor-pointer"
                  title="Copy reference"
                >
                  <span>{selectedTx.reference || selectedTx.transactionId.slice(0, 12)}</span>
                  {copied ? (
                    <Check className="w-3 h-3 text-[#4ADE80]" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#71717A]" />
                  )}
                </button>
              </div>
            </div>

            <button
              onClick={() => setSelectedTx(null)}
              className="w-full bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold py-2.5 rounded-xl text-xs transition cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
