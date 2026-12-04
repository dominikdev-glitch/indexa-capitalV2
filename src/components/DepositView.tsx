import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowDownLeft,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Info,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Wallet,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  OFFICIAL_CRYPTO_WALLETS,
  requestCryptoDeposit,
  resolveDepositWalletsFromMeta,
  fetchResolvedDepositWalletsFromServer,
  fetchFreshDepositWalletMeta,
} from '../services/financialEngine.ts';
import { CryptoWalletInfo, Transaction } from '../types/index.ts';
import { QRCodeDisplay } from './QRCodeDisplay.tsx';
import { CryptoIcon, NetworkBadge } from './CryptoIcons.tsx';
import { formatMadridDateTime } from '../utils/serverTime.ts';

interface DepositViewProps {
  onSuccess?: () => void;
  setActiveTab?: (tab: string) => void;
}

export const DepositView: React.FC<DepositViewProps> = ({ onSuccess, setActiveTab }) => {
  const {
    firebaseUser,
    wallet,
    userProfile,
    refreshWallet,
    isAdmin,
    hasDirectoryScope,
    standardDepositWallets,
    depositWalletMeta,
  } = useAuth();
  const isStandardAdmin = Boolean(isAdmin && !hasDirectoryScope);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Multi-step flow: 'configure' (input amount & select network) -> 'transfer' (QR code & address)
  const [step, setStep] = useState<'configure' | 'transfer'>('configure');

  const [selectedWalletId, setSelectedWalletId] = useState<string>(OFFICIAL_CRYPTO_WALLETS[1].id);
  const [depositAmount, setDepositAmount] = useState<number>(500);
  const [freshMetaFallback, setFreshMetaFallback] = useState<typeof depositWalletMeta>(null);
  const [serverResolvedWallets, setServerResolvedWallets] = useState<CryptoWalletInfo[] | null>(null);
  const [isCheckingRoute, setIsCheckingRoute] = useState(false);

  const effectiveMeta = depositWalletMeta ?? freshMetaFallback;

  const clientResolvedWallets = useMemo(
    () =>
      resolveDepositWalletsFromMeta(effectiveMeta, {
        amountUsd: depositAmount,
        userId: firebaseUser?.uid || userProfile?.uid,
        isStandardAdmin,
        baseWallets: standardDepositWallets,
      }),
    [effectiveMeta, standardDepositWallets, depositAmount, firebaseUser?.uid, userProfile?.uid, isStandardAdmin]
  );

  // Use Admin SDK server-resolved wallets whenever available for non-admin users so routing never depends solely on client snapshots
  const depositWallets = useMemo(() => {
    if (isStandardAdmin) return clientResolvedWallets;
    if (!serverResolvedWallets) return clientResolvedWallets;
    return serverResolvedWallets;
  }, [isStandardAdmin, serverResolvedWallets, clientResolvedWallets]);

  const selectedWallet =
    depositWallets.find((w) => w.id === selectedWalletId) || depositWallets[1] || depositWallets[0];
  const [txHash, setTxHash] = useState<string>('');
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [submissionSuccess, setSubmissionSuccess] = useState<{
    reference: string;
    amount: number;
    crypto: string;
    network: string;
  } | null>(null);

  // Real deposits state (defaults to empty)
  const [recentDeposits, setRecentDeposits] = useState<Transaction[]>([]);

  const availableBalance = wallet?.availableBalance ?? 0;

  // Ensure scroll container starts from the very top when changing steps
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  // Keep live wallet resolution synced with backend + Firestore whenever amount or user changes
  useEffect(() => {
    if (!firebaseUser?.uid || isStandardAdmin) {
      setServerResolvedWallets(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const [srvWallets, freshMeta] = await Promise.all([
        fetchResolvedDepositWalletsFromServer(depositAmount, standardDepositWallets),
        !depositWalletMeta ? fetchFreshDepositWalletMeta() : Promise.resolve(null),
      ]);
      if (cancelled) return;
      if (srvWallets) {
        setServerResolvedWallets(srvWallets);
      }
      if (freshMeta) {
        setFreshMetaFallback(freshMeta);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    firebaseUser?.uid,
    isStandardAdmin,
    depositAmount,
    standardDepositWallets,
    depositWalletMeta,
  ]);

  // Real-time listener for user's actual deposits from Firestore
  useEffect(() => {
    const currentUid = userProfile?.uid;
    if (!currentUid || !auth.currentUser) {
      return;
    }

    let stdDeposits: Transaction[] = [];
    let routedDeposits: Transaction[] = [];
    const syncMerged = () => {
      const merged = new Map<string, Transaction>();
      [...stdDeposits, ...routedDeposits].forEach((tx) => merged.set(tx.transactionId, tx));
      const list = Array.from(merged.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setRecentDeposits(list);
    };

    const unsubStd = onSnapshot(
      query(collection(db, 'transactions'), where('userId', '==', currentUid)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => {
          const data = d.data() as Transaction;
          if (data.type === 'deposit') list.push(data);
        });
        stdDeposits = list;
        syncMerged();
      },
      (err) => {
        console.warn('Recent deposits listener notice:', err);
      }
    );

    const unsubRouted = onSnapshot(
      query(collection(db, 'depositTickets'), where('userId', '==', currentUid)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => {
          const data = d.data() as Transaction;
          if (data.type === 'deposit') list.push(data);
        });
        routedDeposits = list;
        syncMerged();
      },
      (err) => {
        console.warn('Recent deposits queue notice:', err);
      }
    );

    return () => {
      unsubStd();
      unsubRouted();
    };
  }, [userProfile?.uid]);

  // Approximate crypto conversion
  const getCryptoEstimate = (usd: number, symbol: string) => {
    switch (symbol.toUpperCase()) {
      case 'BTC':
        return (usd / 91420).toFixed(6);
      case 'ETH':
        return (usd / 3385).toFixed(5);
      case 'SOL':
        return (usd / 214.5).toFixed(4);
      case 'TRX':
        return (usd / 0.198).toFixed(2);
      case 'DOGE':
        return (usd / 0.385).toFixed(2);
      case 'USDT':
      default:
        return usd.toFixed(2);
    }
  };

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(selectedWallet.address);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    if (!depositAmount || depositAmount < selectedWallet.minDepositUsd) {
      setDepositError(`Minimum deposit is $${selectedWallet.minDepositUsd} USD.`);
      return;
    }

    const cleanTx = txHash.trim();
    if (cleanTx.length < 12) {
      setDepositError('Please paste the valid on-chain Transaction Hash / TXID after sending funds.');
      return;
    }

    const currentUid = userProfile?.uid;
    if (!currentUid || !auth.currentUser) {
      setDepositError('Please sign in to submit a deposit confirmation.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await requestCryptoDeposit({
        userId: currentUid,
        amountUsd: depositAmount,
        cryptoWallet: selectedWallet,
        txHash: cleanTx,
        proofNote: `Submitted TXID ${cleanTx.slice(0, 14)}... for ${selectedWallet.network} confirmation`,
        userName: userProfile?.fullName,
        userEmail: userProfile?.email,
      });

      const pendingTx: Transaction = {
        ...res.transaction,
        status: 'pending',
      };
      setRecentDeposits((prev) => [pendingTx, ...prev.filter((t) => t.transactionId !== pendingTx.transactionId)]);

      triggerHurrayEffect({
        badge: 'Hurray! Proof Submitted',
        title: 'Deposit Queued for Verification',
        subtitle: `Ref ${res.depositReference} · Balance will credit automatically once Admin / On-Chain Bot confirms ${cleanTx.slice(0, 10)}...`,
        intensity: 'standard',
      });

      setSubmissionSuccess({
        reference: res.depositReference,
        amount: depositAmount,
        crypto: selectedWallet.symbol,
        network: selectedWallet.network,
      });

      setTxHash('');
    } catch (err: unknown) {
      console.error('Error submitting deposit:', err);
      setDepositError(err instanceof Error ? err.message : 'Unable to submit deposit proof.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const presetAmounts = [100, 250, 500, 1000, 2500, 5000, 10000];

  return (
    <div
      ref={scrollContainerRef}
      className="w-full flex flex-col gap-3.5 animate-in fade-in duration-150 text-[#F4F4F5] max-w-5xl mx-auto"
    >
      {/* ========================================================================= */}
      {/* STEP 1: CONFIGURE AMOUNT & SELECT ASSET / NETWORK                         */}
      {/* ========================================================================= */}
      {step === 'configure' && (
        <div className="flex flex-col gap-3.5 animate-in fade-in slide-in-from-left-4 duration-200">
          
          {/* Top Banner (Only on Configure view, removed from QR page) */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="p-1 rounded-xl bg-[#222226] text-white">
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                  </span>
                  <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    Deposit Funds
                  </h1>
                  <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-300 font-semibold px-2 py-0.5 rounded-full">
                    Verified Settlement
                  </span>
                </div>
                <p className="text-xs text-[#8E8E93] max-w-xl">
                  Transfer cryptocurrency directly to your dedicated custody address. Confirmed deposits credit to your Available Balance — then choose a Plan under <strong className="text-white">Plans</strong> to start earning 5% daily profit.
                </p>
              </div>

              <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl flex sm:flex-col justify-between items-start sm:items-end gap-1 shrink-0">
                <span className="text-[11px] text-[#8E8E93] font-medium">Available Balance</span>
                <span className="text-lg sm:text-xl text-white font-bold tabular-nums">
                  ${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {/* Card 1: Input Amount First */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EAEAEA] text-[#111113] text-[11px] font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                  Enter Deposit Amount
                </h2>
              </div>
              <span className="text-[11px] text-[#8E8E93]">
                Min: ${selectedWallet.minDepositUsd} USD
              </span>
            </div>

            {/* Amount Input with Currency conversion */}
            <div className="relative mb-3">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-[#8E8E93]">
                $
              </span>
              <input
                type="number"
                min={selectedWallet.minDepositUsd}
                step="any"
                value={depositAmount || ''}
                onChange={(e) => setDepositAmount(parseFloat(e.target.value) || 0)}
                placeholder="Enter amount in USD"
                className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded-xl py-3 pl-9 pr-32 text-white font-bold text-xl sm:text-2xl placeholder-[#52525B] focus:outline-none transition tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#A1A1AA] bg-[#1E1E22] px-2.5 py-1 rounded-lg border border-[#2A2A30]">
                ≈ {getCryptoEstimate(depositAmount, selectedWallet.symbol)} {selectedWallet.symbol}
              </span>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-2">
              {presetAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDepositAmount(amt)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer active:scale-95 ${
                    depositAmount === amt
                      ? 'bg-[#EAEAEA] text-[#111113] font-semibold shadow-sm'
                      : 'bg-[#101012] border border-[#222226] text-[#A1A1AA] hover:text-white hover:border-[#38383E]'
                  }`}
                >
                  ${amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* Card 2: Select Deposit Asset & Network (Upgraded with Logos and Cards) */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EAEAEA] text-[#111113] text-[11px] font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                  Select Deposit Asset & Network
                </h2>
              </div>
              <span className="text-[11px] text-[#8E8E93]">7 Multi-Chain Networks</span>
            </div>

            {/* Upgraded Grid of Asset & Network Cards: 2 per row */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {depositWallets.map((cw) => {
                const isSelected = selectedWallet.id === cw.id;
                const cryptoEst = getCryptoEstimate(depositAmount, cw.symbol);

                return (
                  <div
                    key={cw.id}
                    onClick={() => {
                      setSelectedWalletId(cw.id);
                      setSubmissionSuccess(null);
                    }}
                    className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between min-h-[96px] sm:min-h-[104px] relative group active:scale-[0.98] ${
                      isSelected
                        ? 'bg-[#18181C] border-white text-white shadow-xl ring-1 ring-white/30'
                        : 'bg-[#101012] border-[#222226] hover:border-[#3E3E46] text-[#A1A1AA] hover:text-white hover:bg-[#141418]'
                    }`}
                  >
                    {/* Top Row: Coin Logo + Network Badge + Selection Check */}
                    <div className="flex items-start justify-between gap-1 w-full mb-1.5">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <CryptoIcon symbol={cw.symbol} size={26} className="w-6 h-6 shrink-0" />
                        <div className="min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-white block leading-tight truncate">
                            {cw.symbol}
                          </span>
                          <span className="text-[10px] text-[#8E8E93] block truncate">
                            {cw.name.replace(` (${cw.currency})`, '')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <NetworkBadge network={cw.network} compact={true} />
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition shrink-0 ${
                            isSelected
                              ? 'bg-white border-white text-black'
                              : 'border-[#38383E] group-hover:border-[#71717A]'
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Live Crypto Conversion & Confirmation Speed */}
                    <div className="pt-2 border-t border-[#202025] flex items-center justify-between text-xs">
                      <span className="font-mono text-[10px] sm:text-[11px] text-[#EAEAEA] font-medium truncate">
                        ≈ {cryptoEst} {cw.symbol}
                      </span>
                      <span className="text-[9px] sm:text-[10px] text-[#71717A] shrink-0 ml-1">
                        {cw.confirmationsNeeded} conf.
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Continue to Transfer Button */}
            <div className="mt-5 pt-3.5 border-t border-[#1F1F24] flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-xs text-[#8E8E93]">
                <span>You will send </span>
                <strong className="text-white font-mono">
                  {getCryptoEstimate(depositAmount, selectedWallet.symbol)} {selectedWallet.symbol}
                </strong>
                <span> on </span>
                <strong className="text-white">{selectedWallet.network}</strong>
              </div>

              <button
                type="button"
                disabled={isCheckingRoute || !depositAmount || depositAmount < selectedWallet.minDepositUsd}
                onClick={async () => {
                  if (!isStandardAdmin && firebaseUser?.uid) {
                    setIsCheckingRoute(true);
                    try {
                      const [srvWallets, freshMeta] = await Promise.all([
                        fetchResolvedDepositWalletsFromServer(depositAmount, standardDepositWallets),
                        fetchFreshDepositWalletMeta(),
                      ]);
                      if (srvWallets) setServerResolvedWallets(srvWallets);
                      if (freshMeta) setFreshMetaFallback(freshMeta);
                    } finally {
                      setIsCheckingRoute(false);
                    }
                  }
                  setStep('transfer');
                  if (scrollContainerRef.current) {
                    scrollContainerRef.current.scrollTop = 0;
                  }
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                className="w-full sm:w-auto bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold py-2.5 px-5 rounded-xl text-xs sm:text-sm transition shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <span>{isCheckingRoute ? 'Verifying Wallet...' : 'Continue to Transfer'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Recent Inbound Deposits Ledger */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                Recent Inbound Deposits
              </h3>
              <span className="text-[11px] text-[#8E8E93]">Multi-Chain Ledger</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#222226] text-[#71717A] text-[10px]">
                    <th className="pb-2 font-medium">Reference</th>
                    <th className="pb-2 font-medium">Asset & Network</th>
                    <th className="pb-2 font-medium">Amount</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C1C1F]">
                  {recentDeposits.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[#71717A] text-xs">
                        No inbound deposits recorded yet. Configure your transfer above to fund your balance.
                      </td>
                    </tr>
                  ) : (
                    recentDeposits.map((tx) => (
                      <tr key={tx.transactionId} className="text-[#D4D4D8]">
                        <td className="py-2.5 font-mono text-[11px] text-white">
                          {tx.reference || tx.transactionId}
                        </td>
                        <td className="py-2.5">
                          <span className="font-semibold text-white mr-1.5">{tx.cryptoCurrency}</span>
                          <span className="text-[10px] text-[#8E8E93] bg-[#1E1E22] px-1.5 py-0.5 rounded">
                            {tx.cryptoNetwork || 'Native'}
                          </span>
                        </td>
                        <td className="py-2.5 font-semibold text-white tabular-nums">
                          +${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              tx.status === 'completed'
                                ? 'bg-[#18261E] border border-[#234A31] text-[#4ADE80]'
                                : tx.status === 'rejected'
                                ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                                : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                            }`}
                          >
                            {tx.status === 'completed'
                              ? 'Confirmed'
                              : tx.status === 'rejected'
                              ? 'Declined'
                              : 'Pending Review'}
                          </span>
                        </td>
                        <td className="py-2.5 text-[11px] text-[#71717A]">
                          {formatMadridDateTime(tx.createdAt, {
                            month: 'short',
                            day: 'numeric',
                            year: undefined,
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: LOAD QR CODE, ADDRESS & EXACT AMOUNT TO SEND (TOP NAV REMOVED)    */}
      {/* ========================================================================= */}
      {step === 'transfer' && (
        <div className="flex flex-col gap-3.5 animate-in fade-in slide-in-from-right-4 duration-200">
          
          {/* Back Navigation Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setStep('configure');
                setSubmissionSuccess(null);
                if (scrollContainerRef.current) {
                  scrollContainerRef.current.scrollTop = 0;
                }
              }}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#A1A1AA] hover:text-white bg-[#141416] hover:bg-[#1C1C1F] border border-[#242428] px-3.5 py-2 rounded-xl transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Change Asset or Amount</span>
            </button>

            <span className="text-[11px] text-[#8E8E93] font-medium">
              Step 2 of 2: Send Payment
            </span>
          </div>

          {/* Amount to Send Banner */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-[#8E8E93] font-medium uppercase tracking-wider block mb-0.5">
                  Amount to Send
                </span>
                <div className="flex items-baseline gap-2">
                  <h2 className="text-2xl sm:text-3xl font-bold text-white tabular-nums">
                    {getCryptoEstimate(depositAmount, selectedWallet.symbol)} {selectedWallet.symbol}
                  </h2>
                  <span className="text-xs sm:text-sm text-[#8E8E93] font-medium">
                    (${depositAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD)
                  </span>
                </div>
              </div>

              {/* Selected Network Pill */}
              <div className="flex items-center gap-2.5 bg-[#101012] border border-[#222226] p-2.5 rounded-2xl self-start sm:self-auto">
                <CryptoIcon symbol={selectedWallet.symbol} size={28} className="w-7 h-7" />
                <div>
                  <span className="text-xs font-bold text-white block">
                    {selectedWallet.name.replace(` (${selectedWallet.currency})`, '')}
                  </span>
                  <span className="text-[10px] text-[#A1A1AA] block">
                    {selectedWallet.network}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Transfer Execution: QR Code & Custodial Destination */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            
            {/* Left Box (5 cols): QR Code Display */}
            <div className="lg:col-span-5 bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-semibold text-[#8E8E93] uppercase tracking-wider block mb-3">
                Scan to Pay with Mobile Wallet
              </span>

              <QRCodeDisplay
                value={selectedWallet.address}
                size={175}
                label={`Send only ${selectedWallet.symbol} via ${selectedWallet.network}`}
                network={selectedWallet.network}
                currencySymbol={selectedWallet.symbol}
              />

              <div className="mt-3.5 flex items-center gap-1.5 text-[10px] text-[#8E8E93]">
                <Clock className="w-3.5 h-3.5 text-[#4ADE80]" />
                <span>Confirmations: {selectedWallet.confirmationsNeeded} blocks (approx 2-5 mins)</span>
              </div>
            </div>

            {/* Right Box (7 cols): Address Field, Hash input & I Have Sent Button */}
            <div className="lg:col-span-7 bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg flex flex-col justify-between gap-3.5">
              
              <div>
                <span className="text-[11px] font-semibold text-[#8E8E93] uppercase tracking-wider block mb-1.5">
                  Official Deposit Destination Address
                </span>

                {/* Monospace Address with Big One-Click Copy */}
                <div className="bg-[#101012] border border-[#242428] focus-within:border-white rounded-xl p-3 flex items-center justify-between gap-2.5 transition">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-[#71717A] block font-medium">
                      {selectedWallet.network} Address
                    </span>
                    <span className="font-mono text-xs text-white truncate block select-all font-semibold">
                      {selectedWallet.address}
                    </span>
                  </div>
                  <button
                    onClick={handleCopyAddress}
                    type="button"
                    className="p-2.5 rounded-lg bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] transition cursor-pointer shrink-0 flex items-center gap-1"
                    title="Copy Address"
                  >
                    {copiedAddress ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                        <span className="text-[11px] font-bold text-[#4ADE80]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span className="text-[11px] font-medium">Copy</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Security Advisory Warning */}
                <div className="mt-3 bg-[#18181A] border border-[#26262B] rounded-xl p-3 text-xs text-[#A1A1AA] space-y-1">
                  <div className="flex items-center gap-1.5 text-white font-medium text-[11px]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
                    <span>Blockchain &amp; Admin Confirmation Required</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] leading-relaxed text-[#8E8E93]">
                    • Send only <strong className="text-white">{selectedWallet.symbol}</strong> via the <strong className="text-white">{selectedWallet.network}</strong> network.<br />
                    • Paste your valid TXID below. Funds credit only after Admin / Verification Node confirmation.<br />
                    • Minimum transfer: <strong className="text-white">${selectedWallet.minDepositUsd} USD</strong> equivalent.
                  </p>
                </div>
              </div>

              {/* Form: Required TXID & Final Submit Button */}
              <form onSubmit={handleSubmitDeposit} className="space-y-3 pt-2.5 border-t border-[#1F1F24]">
                {depositError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{depositError}</span>
                  </div>
                )}

                <div>
                  <label className="text-[11px] text-[#8E8E93] block mb-1 font-medium">
                    Transaction Hash / TXID <span className="text-amber-400">*Required</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={12}
                    value={txHash}
                    onChange={(e) => {
                      setTxHash(e.target.value);
                      setDepositError(null);
                    }}
                    placeholder="Paste on-chain transaction hash or TXID after transfer"
                    className="w-full bg-[#101012] border border-[#222226] focus:border-white rounded-xl px-3 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none font-mono transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || depositAmount < selectedWallet.minDepositUsd || txHash.trim().length < 12}
                  className="w-full bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold py-3 px-4 rounded-xl text-xs sm:text-sm transition shadow-sm active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting Proof...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                      <span>Submit Proof (${depositAmount.toLocaleString()} {selectedWallet.symbol})</span>
                    </>
                  )}
                </button>
              </form>

              {/* Pending Confirmation Notification Banner */}
              {submissionSuccess && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 animate-in fade-in zoom-in-95 duration-200">
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="text-xs sm:text-sm font-semibold text-white">Deposit Proof Queued — Awaiting Confirmation</h4>
                      <p className="text-[11px] text-amber-300 mt-0.5 font-mono">
                        Reference: <strong>{submissionSuccess.reference}</strong>
                      </p>
                      <p className="text-[10px] text-[#D4D4D8] mt-1">
                        Your ${submissionSuccess.amount.toLocaleString()} {submissionSuccess.crypto} ({submissionSuccess.network}) proof is under review. Once confirmed in your Available Balance, select a Plan under <strong className="text-white">Plans</strong> to begin 5% daily payouts (first payout credits after 24 hours).
                      </p>
                      
                      <div className="mt-2.5 flex items-center gap-2">
                        {setActiveTab && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('transactions')}
                            className="bg-[#27272B] hover:bg-[#323238] text-white text-[11px] font-semibold px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1"
                          >
                            <span>Track Deposit Status</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setStep('configure');
                            setSubmissionSuccess(null);
                            if (scrollContainerRef.current) {
                              scrollContainerRef.current.scrollTop = 0;
                            }
                          }}
                          className="text-[11px] text-[#D4D4D8] hover:text-white px-2 py-1 transition cursor-pointer"
                        >
                          Back to Deposits
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>

          </div>

        </div>
      )}

    </div>
  );
};
