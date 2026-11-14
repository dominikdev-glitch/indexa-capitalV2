import React, { useState, useEffect } from 'react';
import {
  ArrowUpRight,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  Copy,
  Check,
  Lock,
  Layers,
  ArrowDownLeft,
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  requestWithdrawal,
  roundCurrency,
} from '../services/financialEngine.ts';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { CryptoWalletInfo, WithdrawalRequest } from '../types/index.ts';
import { CryptoIcon, NetworkBadge } from './CryptoIcons.tsx';

export const WITHDRAWAL_PAYOUT_METHODS: CryptoWalletInfo[] = [
  {
    id: 'usdt_trc20',
    currency: 'USDT',
    name: 'Tether USDT',
    symbol: 'USDT',
    network: 'Tron (TRC20)',
    address: '',
    minDepositUsd: 20,
    confirmationsNeeded: 1,
    color: '#26A17B',
  },
  {
    id: 'usdc_base',
    currency: 'USDC',
    name: 'USD Coin',
    symbol: 'USDC',
    network: 'Base Network',
    address: '',
    minDepositUsd: 20,
    confirmationsNeeded: 1,
    color: '#0052FF',
  },
];

interface WithdrawViewProps {
  onSuccess?: () => void;
  setActiveTab?: (tab: string) => void;
}

export const WithdrawView: React.FC<WithdrawViewProps> = ({ onSuccess, setActiveTab }) => {
  const { wallet, userProfile, refreshWallet } = useAuth();

  const [selectedAsset, setSelectedAsset] = useState<CryptoWalletInfo>(WITHDRAWAL_PAYOUT_METHODS[0]);
  const [withdrawAmount, setWithdrawAmount] = useState<number>(100);
  const [destinationAddress, setDestinationAddress] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recentWithdrawals, setRecentWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [submissionReceipt, setSubmissionReceipt] = useState<WithdrawalRequest | null>(null);

  const availableBalance = wallet?.availableBalance ?? 0;
  const minWithdrawal = 20; // $20 minimum withdrawal
  const isInsufficient = withdrawAmount > availableBalance;
  const isBelowMin = withdrawAmount < minWithdrawal;

  // Listen to live user withdrawal requests from Firestore
  useEffect(() => {
    const currentUid = userProfile?.uid;
    if (!currentUid || !auth.currentUser) return;

    const wdRef = collection(db, 'withdrawalRequests');
    const qWd = query(wdRef, where('userId', '==', currentUid));

    const unsub = onSnapshot(
      qWd,
      (snap) => {
        const list: WithdrawalRequest[] = [];
        snap.forEach((d) => list.push(d.data() as WithdrawalRequest));
        list.sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
        setRecentWithdrawals(list);
      },
      (err) => {
        console.warn('Withdrawals snapshot notice:', err);
      }
    );

    return () => unsub();
  }, [userProfile?.uid]);

  const handleSetPercentage = (pct: number) => {
    if (availableBalance <= 0) return;
    const calc = roundCurrency((availableBalance * pct) / 100);
    setWithdrawAmount(calc);
    setErrorMessage(null);
  };

  const handlePasteAddress = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDestinationAddress(text.trim());
      }
    } catch {
      // Browser clipboard permission denied or not supported
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!withdrawAmount || withdrawAmount <= 0) {
      setErrorMessage('Please enter a valid withdrawal amount.');
      return;
    }

    if (withdrawAmount < minWithdrawal) {
      setErrorMessage(`Minimum withdrawal is $${minWithdrawal}.00 USD.`);
      return;
    }

    if (isInsufficient) {
      setErrorMessage(`Insufficient balance. You have $${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })} available.`);
      return;
    }

    if (!destinationAddress || destinationAddress.trim().length < 15) {
      setErrorMessage(`Please enter a valid destination address for ${selectedAsset.name}.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const currentUid = userProfile?.uid || 'investor-guest';
      const userEmail = userProfile?.email || 'investor@indexacapitaltrades.com';
      const userName = userProfile?.fullName || 'Investor';

      const res = await requestWithdrawal({
        userId: currentUid,
        userEmail,
        userName,
        amount: withdrawAmount,
        destination: destinationAddress.trim(),
        cryptoCurrency: selectedAsset.symbol,
        cryptoNetwork: selectedAsset.network,
      });

      // Update local wallet state
      if (refreshWallet) {
        await refreshWallet();
      }

      setSubmissionReceipt(res);

      triggerHurrayEffect({
        badge: 'Hurray! Payout Queued',
        title: `$${withdrawAmount.toLocaleString()} Withdrawal Submitted`,
        subtitle: `Settlement request dispatched to ${selectedAsset.symbol} (${selectedAsset.network}).`,
        intensity: 'grand',
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit withdrawal request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 text-[#F4F4F5] max-w-5xl mx-auto">
      
      {/* Top Banner: Available Balance & Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 rounded-xl bg-[#222226] text-white">
                <ArrowUpRight className="w-4 h-4 text-[#4ADE80]" />
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Withdraw Funds
              </h1>
              <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] font-semibold px-2 py-0.5 rounded-full">
                Zero Surcharge
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] max-w-xl">
              Transfer your available balance and daily accrued returns directly to your external wallet. Settlements are processed across blockchain networks.
            </p>
          </div>

          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl flex sm:flex-col justify-between items-start sm:items-end gap-1 shrink-0">
            <span className="text-[11px] text-[#8E8E93] font-medium">Available Balance</span>
            <span className="text-lg sm:text-2xl text-white font-bold tabular-nums">
              ${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* Confirmation Receipt State */}
      {submissionReceipt ? (
        <div className="bg-[#141416] border border-[#242428] rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center gap-4 animate-in zoom-in-95 duration-200">
          <div className="w-14 h-14 rounded-full bg-[#18261E] border border-[#234A31] flex items-center justify-center text-[#4ADE80]">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <span className="text-[11px] text-[#4ADE80] uppercase tracking-wider font-semibold block mb-1">
              Withdrawal Authorized
            </span>
            <h2 className="text-2xl sm:text-3xl text-white font-bold tracking-tight tabular-nums">
              ${submissionReceipt.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} USD
            </h2>
            <p className="text-xs text-[#8E8E93] mt-1 max-w-md mx-auto">
              Your payout request has been queued for blockchain dispatch to your {submissionReceipt.cryptoCurrency} ({submissionReceipt.cryptoNetwork}) custody address.
            </p>
          </div>

          {/* Details Breakdown */}
          <div className="w-full max-w-md bg-[#101012] border border-[#222226] rounded-2xl p-4 text-xs space-y-2.5 text-left">
            <div className="flex justify-between items-center">
              <span className="text-[#71717A]">Reference ID:</span>
              <span className="font-mono text-white text-[11px]">{submissionReceipt.requestId}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#71717A]">Target Network:</span>
              <span className="text-white font-medium">{submissionReceipt.cryptoCurrency} • {submissionReceipt.cryptoNetwork}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#71717A]">Destination Address:</span>
              <span className="font-mono text-[#D4D4D8] text-[10px] truncate max-w-[200px]" title={submissionReceipt.destination}>
                {submissionReceipt.destination}
              </span>
            </div>
            <div className="flex justify-between items-center border-t border-[#1C1C1F] pt-2">
              <span className="text-[#71717A]">Status:</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full font-semibold">
                <Clock className="w-3 h-3" />
                Processing Clearance
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={() => {
                setSubmissionReceipt(null);
                setDestinationAddress('');
                setWithdrawAmount(100);
              }}
              className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-4 py-2.5 rounded-xl font-medium transition cursor-pointer"
            >
              New Withdrawal
            </button>
            <button
              onClick={() => setActiveTab && setActiveTab('transactions')}
              className="text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-5 py-2.5 rounded-xl transition cursor-pointer flex items-center gap-1.5"
            >
              <span>View Activity</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        /* Main Withdrawal Form */
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          
          {/* Card 1: Asset & Network Selector (USDT TRC20 / Base USDC Only) */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EAEAEA] text-[#111113] text-[11px] font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                  Select Payout Method
                </h2>
              </div>
              <span className="text-[11px] text-[#4ADE80] font-medium">USDT TRC20 & Base USDC</span>
            </div>

            {/* Exactly 2 Payout Networks: USDT TRC20 & Base USDC */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {WITHDRAWAL_PAYOUT_METHODS.map((w) => {
                const isSelected = selectedAsset.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setSelectedAsset(w);
                      setErrorMessage(null);
                    }}
                    className={`relative p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 active:scale-98 ${
                      isSelected
                        ? 'bg-[#18181D] border-white ring-2 ring-white/60 shadow-lg shadow-black/50'
                        : 'bg-[#101012] border-[#222226] hover:border-[#38383E] hover:bg-[#141417]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <CryptoIcon symbol={w.symbol} size={30} className="w-7.5 h-7.5" />
                      <NetworkBadge network={w.network} compact={true} />
                    </div>

                    <div>
                      <span className="text-xs sm:text-sm font-bold text-white block">
                        {w.name}
                      </span>
                      <span className="text-[10px] sm:text-[11px] text-[#8E8E93] block truncate mt-0.5">
                        {w.network}
                      </span>
                    </div>

                    {isSelected && (
                      <span className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-white text-black flex items-center justify-center shadow-md">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 2: Enter Amount */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EAEAEA] text-[#111113] text-[11px] font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                  Withdrawal Amount
                </h2>
              </div>
              <span className="text-[11px] text-[#8E8E93]">
                Min: ${minWithdrawal}.00 USD
              </span>
            </div>

            {/* Input Field */}
            <div className="relative mb-3">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-[#8E8E93]">
                $
              </span>
              <input
                type="number"
                min={minWithdrawal}
                max={availableBalance > 0 ? availableBalance : undefined}
                step="any"
                value={withdrawAmount || ''}
                onChange={(e) => {
                  setWithdrawAmount(parseFloat(e.target.value) || 0);
                  setErrorMessage(null);
                }}
                className={`w-full bg-[#101012] border rounded-2xl pl-8 pr-20 py-3 text-lg font-bold tabular-nums text-white focus:outline-none transition ${
                  isInsufficient
                    ? 'border-rose-500/60 focus:border-rose-500'
                    : 'border-[#242428] focus:border-[#4ADE80]'
                }`}
                placeholder="0.00"
                required
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#8E8E93]">
                USD
              </span>
            </div>

            {/* Quick Percentage Presets */}
            <div className="flex items-center gap-2">
              {[25, 50, 75, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => handleSetPercentage(pct)}
                  className="flex-1 py-1.5 rounded-xl text-xs font-semibold bg-[#101012] hover:bg-[#1C1C1F] text-[#D4D4D8] border border-[#222226] transition cursor-pointer"
                >
                  {pct === 100 ? 'MAX' : `${pct}%`}
                </button>
              ))}
            </div>

            {isInsufficient && (
              <p className="text-xs text-[#F87171] mt-2 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Amount exceeds available balance (${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}).</span>
              </p>
            )}
          </div>

          {/* Card 3: Destination Address */}
          <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EAEAEA] text-[#111113] text-[11px] font-bold flex items-center justify-center">
                  3
                </span>
                <h2 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                  Your Receiving {selectedAsset.symbol} Address
                </h2>
              </div>
              <span className="text-[10px] text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-2 py-0.5 rounded-full font-medium">
                {selectedAsset.network}
              </span>
            </div>

            <div className="relative mb-2">
              <input
                type="text"
                value={destinationAddress}
                onChange={(e) => {
                  setDestinationAddress(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder={`Paste your ${selectedAsset.symbol} (${selectedAsset.network}) address`}
                className="w-full bg-[#101012] border border-[#242428] focus:border-[#4ADE80] rounded-2xl pl-3.5 pr-20 py-3 text-xs font-mono text-white focus:outline-none transition"
                required
              />
              <button
                type="button"
                onClick={handlePasteAddress}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-2.5 py-1.5 rounded-xl transition cursor-pointer font-medium"
              >
                Paste
              </button>
            </div>

            <div className="flex items-start gap-1.5 text-[11px] text-[#8E8E93]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80] shrink-0 mt-0.5" />
              <span>
                Ensure the destination address is configured for the <strong>{selectedAsset.network}</strong> network. Indexa Capital enforces automated cryptographic pre-validation.
              </span>
            </div>
          </div>

          {/* Error Notice */}
          {errorMessage && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-[#F87171] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Fee & Settlement Summary Box */}
          <div className="bg-[#101012] border border-[#222226] rounded-2xl p-3.5 text-xs flex flex-col gap-2">
            <div className="flex justify-between items-center text-[#8E8E93]">
              <span>Withdrawal Amount:</span>
              <span className="text-white font-medium">${withdrawAmount.toFixed(2)} USD</span>
            </div>
            <div className="flex justify-between items-center text-[#8E8E93]">
              <span>Network Surcharge:</span>
              <span className="text-[#4ADE80] font-semibold">$0.00 (0.00% Free)</span>
            </div>
            <div className="flex justify-between items-center border-t border-[#1C1C1F] pt-2 text-white font-semibold">
              <span>Total Dispatched:</span>
              <span className="text-base font-bold text-[#4ADE80] tabular-nums">${withdrawAmount.toFixed(2)} USD</span>
            </div>
          </div>

          {/* Action Button */}
          <button
            type="submit"
            disabled={isSubmitting || isInsufficient || isBelowMin}
            className={`w-full py-3.5 px-4 rounded-2xl font-semibold text-xs sm:text-sm transition shadow-lg flex items-center justify-center gap-2 cursor-pointer ${
              isSubmitting || isInsufficient || isBelowMin
                ? 'bg-[#1C1C1F] text-[#71717A] border border-[#2E2E34] cursor-not-allowed'
                : 'bg-[#EAEAEA] hover:bg-white text-[#111113] active:scale-[0.99]'
            }`}
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-[#71717A] border-t-white rounded-full animate-spin" />
                <span>Authorizing Payout...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Request Payout of ${withdrawAmount.toFixed(2)} USD</span>
              </>
            )}
          </button>
        </form>
      )}

      {/* Historical Payout Ledger Table */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
            Withdrawal History
          </h3>
          <span className="text-[11px] text-[#8E8E93]">Multi-Chain Payout Ledger</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#222226] text-[#71717A] text-[10px]">
                <th className="pb-2 font-medium">Reference</th>
                <th className="pb-2 font-medium">Asset & Network</th>
                <th className="pb-2 font-medium">Amount</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Destination</th>
                <th className="pb-2 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C1C1F]">
              {recentWithdrawals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#71717A] text-xs">
                    No withdrawal requests recorded yet.
                  </td>
                </tr>
              ) : (
                recentWithdrawals.map((wd) => (
                  <tr key={wd.requestId} className="text-[#D4D4D8]">
                    <td className="py-2.5 font-mono text-[11px] text-white">
                      {wd.requestId}
                    </td>
                    <td className="py-2.5">
                      <span className="font-semibold text-white mr-1.5">{wd.cryptoCurrency}</span>
                      <span className="text-[10px] text-[#8E8E93] bg-[#1E1E22] px-1.5 py-0.5 rounded">
                        {wd.cryptoNetwork || 'Native'}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-white tabular-nums">
                      -${wd.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          wd.status === 'approved'
                            ? 'bg-[#18261E] border border-[#234A31] text-[#4ADE80]'
                            : wd.status === 'rejected'
                            ? 'bg-rose-500/10 border border-rose-500/30 text-[#F87171]'
                            : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                        }`}
                      >
                        {wd.status === 'approved'
                          ? 'Completed'
                          : wd.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending'}
                      </span>
                    </td>
                    <td className="py-2.5 font-mono text-[10px] text-[#8E8E93] truncate max-w-[120px]" title={wd.destination}>
                      {wd.destination ? `${wd.destination.slice(0, 6)}...${wd.destination.slice(-4)}` : '—'}
                    </td>
                    <td className="py-2.5 text-[11px] text-[#71717A]">
                      {new Date(wd.requestedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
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
  );
};
