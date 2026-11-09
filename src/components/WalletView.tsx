import React, { useState, useEffect } from 'react';
import {
  Wallet as WalletIcon,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  ShieldCheck,
  History,
  Sparkles,
  Coins,
  QrCode,
  Zap,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Transaction, CryptoWalletInfo } from '../types/index.ts';
import {
  OFFICIAL_CRYPTO_WALLETS,
  requestCryptoDeposit,
  settleDepositWebhook,
  requestWithdrawal,
  roundCurrency,
} from '../services/financialEngine.ts';
import { QRCodeDisplay } from './QRCodeDisplay.tsx';

interface WalletViewProps {
  initialDepositOpen?: boolean;
  initialWithdrawOpen?: boolean;
  onOpenTransactions?: () => void;
}

export const WalletView: React.FC<WalletViewProps> = ({
  initialDepositOpen = false,
  initialWithdrawOpen = false,
  onOpenTransactions,
}) => {
  const { wallet, userProfile } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [depositModalOpen, setDepositModalOpen] = useState(initialDepositOpen);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(initialWithdrawOpen);

  // Selected Crypto for Deposit
  const [selectedCrypto, setSelectedCrypto] = useState<CryptoWalletInfo>(OFFICIAL_CRYPTO_WALLETS[1]); // default USDT TRC20
  const [depositAmountUsd, setDepositAmountUsd] = useState<number>(500);
  const [depositTxHash, setDepositTxHash] = useState<string>('');
  const [activeDepositData, setActiveDepositData] = useState<{
    transactionId: string;
    reference: string;
  } | null>(null);

  // Withdrawal Form State
  const [withdrawCrypto, setWithdrawCrypto] = useState<CryptoWalletInfo>(OFFICIAL_CRYPTO_WALLETS[1]);
  const [withdrawAmount, setWithdrawAmount] = useState<number>(100);
  const [withdrawAddress, setWithdrawAddress] = useState<string>('');

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [filterType, setFilterType] = useState<string>('all');

  const currentUid = userProfile?.uid;

  useEffect(() => {
    if (initialDepositOpen) setDepositModalOpen(true);
    if (initialWithdrawOpen) setWithdrawModalOpen(true);
  }, [initialDepositOpen, initialWithdrawOpen]);

  useEffect(() => {
    if (!currentUid || currentUid.startsWith('demo-') || !auth.currentUser) {
      setTransactions([
        {
          transactionId: 'tx-demo-001',
          userId: currentUid || 'demo-investor-001',
          type: 'deposit',
          amount: 50000,
          currency: 'USD',
          cryptoCurrency: 'USDT (TRC20)',
          status: 'completed',
          reference: 'REF-DEP-001',
          txHash: '0x3f98a28e932b13fa2382f12938ab8248d2813',
          createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
          description: 'Institutional Liquidity Funding (USDT TRC20)',
        },
        {
          transactionId: 'tx-demo-002',
          userId: currentUid || 'demo-investor-001',
          type: 'daily_roi_payout',
          amount: 2500,
          currency: 'USD',
          cryptoCurrency: 'USD',
          status: 'completed',
          reference: 'REF-ROI-002',
          createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
          description: '5% Daily Accrual Payout',
        },
      ]);
      return;
    }

    const txRef = collection(db, 'transactions');
    const q = query(txRef, where('userId', '==', currentUid), orderBy('createdAt', 'desc'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => list.push(d.data() as Transaction));
        setTransactions(list);
      },
      (err) => {
        console.warn('Transactions listener notice:', err);
      }
    );

    return () => unsub();
  }, [currentUid]);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleInitiateDeposit = async () => {
    if (!currentUid) return;
    setIsSubmitting(true);
    setFeedbackMessage(null);
    try {
      const res = await requestCryptoDeposit({
        userId: currentUid,
        amountUsd: depositAmountUsd,
        cryptoWallet: selectedCrypto,
        txHash: depositTxHash,
      });
      setActiveDepositData({
        transactionId: res.transaction.transactionId,
        reference: res.depositReference,
      });
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || 'Deposit initiation failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSimulateOnChainClearing = async () => {
    if (!activeDepositData) return;
    setIsSubmitting(true);
    try {
      await settleDepositWebhook(activeDepositData.transactionId, depositTxHash || `0x${Math.random().toString(36).substring(2, 14)}`);
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
      });
      setFeedbackMessage({
        type: 'success',
        text: `Deposit Confirmed: $${depositAmountUsd.toLocaleString()} successfully credited to your available balance.`,
      });
      setTimeout(() => {
        setActiveDepositData(null);
        setDepositModalOpen(false);
        setFeedbackMessage(null);
        setDepositTxHash('');
      }, 1500);
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || 'Settlement error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteWithdrawal = async () => {
    if (!currentUid || !userProfile) return;
    const available = wallet?.availableBalance ?? 0;
    if (withdrawAmount > available) {
      setFeedbackMessage({
        type: 'error',
        text: `Insufficient available balance ($${available.toLocaleString()})`,
      });
      return;
    }
    if (withdrawAmount < 20) {
      setFeedbackMessage({ type: 'error', text: 'Minimum withdrawal amount is $20' });
      return;
    }
    if (!withdrawAddress.trim()) {
      setFeedbackMessage({ type: 'error', text: 'Please enter your destination wallet address' });
      return;
    }

    setIsSubmitting(true);
    setFeedbackMessage(null);

    try {
      await requestWithdrawal({
        userId: currentUid,
        userEmail: userProfile.email,
        userName: userProfile.fullName,
        amount: withdrawAmount,
        destination: withdrawAddress,
        cryptoCurrency: withdrawCrypto.symbol,
        cryptoNetwork: withdrawCrypto.network,
      });

      confetti({
        particleCount: 50,
        spread: 45,
        origin: { y: 0.7 },
      });

      setFeedbackMessage({
        type: 'success',
        text: `Withdrawal request for $${withdrawAmount.toLocaleString()} to ${withdrawCrypto.symbol} placed in dispatch queue.`,
      });
      setTimeout(() => {
        setWithdrawModalOpen(false);
        setFeedbackMessage(null);
        setWithdrawAddress('');
      }, 1800);
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || 'Withdrawal request failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (filterType === 'all') return true;
    return tx.type === filterType;
  });

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden gap-2.5 sm:gap-3 animate-in fade-in duration-200">
      {/* Header & Quick Action Buttons */}
      <div className="bg-[#141416] border border-[#242428] rounded-lg p-3 sm:p-4 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#EAEAEA]" />
            <h1 className="text-base sm:text-lg font-bold text-white tracking-tight ">
              Multi-Chain Crypto Custody & Treasury
            </h1>
            <span className="text-[10px]  text-[#EAEAEA] bg-[#222226] border border-[#2E2E34] px-1.5 py-0.2 rounded">
              0% Fee Rails
            </span>
          </div>
          <p className="text-[11px] text-[#8E8E93]  mt-0.5">
            Deposit BTC, USDT (TRC20/ERC20), ETH, SOL, TRX, or DOGE directly to official Indexa Capital company wallets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setDepositModalOpen(true);
              setActiveDepositData(null);
              setFeedbackMessage(null);
            }}
            className="text-xs  bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white px-3.5 py-1.5 rounded font-semibold transition flex items-center gap-1.5 shadow-md shadow-sky-600/20"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Deposit Crypto
          </button>
          <button
            onClick={() => {
              setWithdrawModalOpen(true);
              setFeedbackMessage(null);
            }}
            className="text-xs  bg-[#101012] hover:bg-[#1C1C1F] text-slate-200 px-3.5 py-1.5 rounded font-semibold transition flex items-center gap-1.5 border border-[#242428]"
          >
            <ArrowDownLeft className="w-3.5 h-3.5 text-blue-400" />
            Withdraw
          </button>
        </div>
      </div>

      {/* Balance Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0 text-xs ">
        <div className="bg-[#141416] border border-[#242428] p-2.5 rounded-lg">
          <span className="text-[10px] uppercase text-[#8E8E93] block mb-0.5">
            Available Liquidity
          </span>
          <div className="text-base sm:text-lg font-bold text-[#EAEAEA]">
            ${(wallet?.availableBalance ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[9px] text-[#8E8E93] mt-0.5 block">
            Ready to invest into 5% daily plans
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] p-2.5 rounded-lg">
          <span className="text-[10px] uppercase text-[#8E8E93] block mb-0.5">
            Reserved in Active Plans
          </span>
          <div className="text-base sm:text-lg font-bold text-white">
            ${(wallet?.reservedBalance ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[9px] text-[#8E8E93] mt-0.5 block">
            Currently earning 5% daily profits
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] p-2.5 rounded-lg">
          <span className="text-[10px] uppercase text-[#8E8E93] block mb-0.5">
            Total Crypto Deposited
          </span>
          <div className="text-base sm:text-lg font-bold text-slate-200">
            ${(wallet?.totalDeposited ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[9px] text-[#8E8E93] mt-0.5 block">
            Verified blockchain inflows
          </span>
        </div>

        <div className="bg-[#141416] border border-[#242428] p-2.5 rounded-lg">
          <span className="text-[10px] uppercase text-[#8E8E93] block mb-0.5">
            Total Withdrawn
          </span>
          <div className="text-base sm:text-lg font-bold text-slate-200">
            ${(wallet?.totalWithdrawn ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[9px] text-[#8E8E93] mt-0.5 block">
            Dispatched to personal wallets
          </span>
        </div>
      </div>

      {/* Official Company Deposit Wallets Fast View */}
      <div className="flex-1 min-h-0 bg-[#141416] border border-[#242428] rounded-lg p-3 sm:p-4 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between mb-2 shrink-0">
          <div>
            <h2 className="text-xs font-semibold text-white  uppercase tracking-wide">
              Official Indexa Capital Multi-Chain Deposit Addresses
            </h2>
            <p className="text-[10px] text-[#8E8E93] ">
              Always verify the network before sending funds. Payments are credited automatically upon network confirmation.
            </p>
          </div>
          <button
            onClick={() => {
              setDepositModalOpen(true);
              setActiveDepositData(null);
            }}
            className="text-xs  text-[#EAEAEA] hover:text-white flex items-center gap-1"
          >
            Deposit Modal (QR Code) →
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
          {OFFICIAL_CRYPTO_WALLETS.map((cw) => (
            <div
              key={cw.id}
              className="p-2.5 bg-[#101012] border border-[#242428] hover:border-slate-700 rounded-lg text-xs  transition flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: cw.color }}
                  />
                  {cw.name}
                </span>
                <span className="text-[9px] text-[#EAEAEA] bg-[#222226] px-1.5 py-0.2 rounded border border-[#2E2E34]">
                  {cw.network}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1 bg-[#141416] p-1.5 rounded border border-[#242428] mt-1">
                <span className="text-[#D4D4D8] text-[10px] truncate select-all ">
                  {cw.address}
                </span>
                <button
                  onClick={() => handleCopy(cw.address, cw.id)}
                  className="p-0.5 hover:text-white text-[#8E8E93] transition"
                  title="Copy address"
                >
                  {copiedField === cw.id ? (
                    <Check className="w-3.5 h-3.5 text-[#EAEAEA]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Ledger Navigation Bar */}
      <div className="bg-[#141416] border border-[#242428] rounded-lg p-2.5 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2  text-xs">
        <div className="flex items-center gap-2 text-[#8E8E93]">
          <History className="w-4 h-4 text-[#EAEAEA]" />
          <span>Ledger: {transactions.length} Recorded Transactions (Deposits, Yields, Withdrawals)</span>
        </div>
        {onOpenTransactions && (
          <button
            onClick={onOpenTransactions}
            className="text-xs bg-[#101012] hover:bg-[#1C1C1F] text-[#EAEAEA] border border-[#2E2E34] px-3 py-1 rounded transition flex items-center gap-1 font-semibold"
          >
            Open Full Ledger & Receipts →
          </button>
        )}
      </div>

      {/* Crypto Deposit Modal with QR Code */}
      {depositModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-xl max-w-lg w-full p-4 sm:p-6 text-xs  animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#242428] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <ArrowUpRight className="w-5 h-5 text-[#EAEAEA]" />
                <div>
                  <h3 className="text-base font-bold text-white font-sans">Cryptocurrency Deposit</h3>
                  <span className="text-[10px] text-[#8E8E93] block ">
                    Indexa Capital Multi-Chain Custody
                  </span>
                </div>
              </div>
              <button
                onClick={() => setDepositModalOpen(false)}
                className="text-[#8E8E93] hover:text-white text-lg p-1"
              >
                ✕
              </button>
            </div>

            {feedbackMessage && (
              <div
                className={`mb-4 p-3 rounded flex items-center gap-2 ${
                  feedbackMessage.type === 'success'
                    ? 'bg-[#222226] border border-[#2E2E34] text-white'
                    : 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                }`}
              >
                {feedbackMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedbackMessage.text}</span>
              </div>
            )}

            {!activeDepositData ? (
              <div className="space-y-4">
                {/* Crypto Asset Selector */}
                <div>
                  <label className="text-[#D4D4D8] block mb-1 ">Select Deposit Cryptocurrency</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {OFFICIAL_CRYPTO_WALLETS.map((cw) => {
                      const isSel = selectedCrypto.id === cw.id;
                      return (
                        <button
                          key={cw.id}
                          type="button"
                          onClick={() => setSelectedCrypto(cw)}
                          className={`p-2 rounded border text-left transition flex items-center gap-2 ${
                            isSel
                              ? 'bg-sky-500/15 border-sky-500 text-white'
                              : 'bg-[#101012] border-[#242428] text-[#8E8E93] hover:text-white'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cw.color }} />
                          <div className="truncate">
                            <span className="font-bold block text-[11px]">{cw.symbol}</span>
                            <span className="text-[9px] text-[#8E8E93] block truncate">{cw.network}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Amount in USD */}
                <div>
                  <label className="text-[#D4D4D8] block mb-1 ">Expected Deposit Value (USD)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-[#8E8E93] text-sm">$</span>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      value={depositAmountUsd}
                      onChange={(e) => setDepositAmountUsd(Number(e.target.value))}
                      className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded p-2.5 pl-8 text-white text-base  focus:outline-none"
                    />
                  </div>
                  <span className="text-[10px] text-[#8E8E93] mt-1 block">
                    Minimum deposit: $50 (Eligible for Lite, Standard, Pro, or VIP plans)
                  </span>
                </div>

                {/* Quick Presets */}
                <div className="grid grid-cols-4 gap-2">
                  {[100, 500, 5000, 50000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepositAmountUsd(amt)}
                      className="bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] py-1 text-[#D4D4D8] rounded text-center transition text-[10px]"
                    >
                      ${amt.toLocaleString()}
                    </button>
                  ))}
                </div>

                {/* Optional TXID */}
                <div>
                  <label className="text-[#D4D4D8] block mb-1 ">
                    Transaction Hash / TXID (Optional)
                  </label>
                  <input
                    type="text"
                    value={depositTxHash}
                    onChange={(e) => setDepositTxHash(e.target.value)}
                    placeholder="Enter on-chain transaction ID if already sent"
                    className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded p-2.5 text-white  text-base focus:outline-none"
                  />
                </div>

                {/* QR Code and Address preview */}
                <QRCodeDisplay
                  value={selectedCrypto.address}
                  network={selectedCrypto.network}
                  label={`Official ${selectedCrypto.name} Deposit Address`}
                />

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDepositModalOpen(false)}
                    className="w-1/3 bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] text-[#D4D4D8] py-2.5 rounded  transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || depositAmountUsd < 50}
                    onClick={handleInitiateDeposit}
                    className="w-2/3 bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white  font-semibold py-2.5 rounded transition shadow-md shadow-sky-600/20"
                  >
                    {isSubmitting ? 'Registering Order...' : 'Confirm Deposit Details'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-[#222226] border border-[#2E2E34] rounded text-white text-xs">
                  Deposit order registered! Send <strong>${depositAmountUsd.toLocaleString()} USD</strong> equivalent in {selectedCrypto.name} to the address below.
                </div>

                <QRCodeDisplay
                  value={selectedCrypto.address}
                  network={selectedCrypto.network}
                  label={`Send exactly to this ${selectedCrypto.network} Address`}
                />

                <div className="bg-[#101012] border border-[#242428] rounded p-3 space-y-2 text-[#D4D4D8]">
                  <div className="flex justify-between items-center py-1 border-b border-[#242428]">
                    <span className="text-[#8E8E93]">Order Reference:</span>
                    <span className="text-[#EAEAEA] font-bold">{activeDepositData.reference}</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-[#242428]">
                    <span className="text-[#8E8E93]">Asset & Network:</span>
                    <span className="text-white font-semibold">{selectedCrypto.name} ({selectedCrypto.network})</span>
                  </div>
                  <div className="flex justify-between items-center py-1">
                    <span className="text-[#8E8E93]">Confirmations Required:</span>
                    <span className="text-white">{selectedCrypto.confirmationsNeeded} Block Confirmations</span>
                  </div>
                </div>

                {/* Instant Simulation Tool */}
                <div className="p-3 bg-blue-950/20 border border-blue-900/40 rounded space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-blue-300 font-semibold text-[11px] flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Blockchain Confirmation Simulator
                    </span>
                    <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1 rounded">Dev Engine</span>
                  </div>
                  <p className="text-[10px] text-[#8E8E93]">
                    Simulate the on-chain webhook clearing to immediately verify the transaction and credit ${depositAmountUsd.toLocaleString()} to your balance.
                  </p>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleSimulateOnChainClearing}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white py-2 rounded  font-semibold transition"
                  >
                    {isSubmitting ? 'Clearing via Node...' : 'Simulate On-Chain Confirmation'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Crypto Withdrawal Modal */}
      {withdrawModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-lg max-w-lg w-full p-6 text-xs  animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-[#242428] pb-3 mb-4">
              <div className="flex items-center gap-2">
                <ArrowDownLeft className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="text-base font-bold text-white font-sans">Crypto Withdrawal</h3>
                  <span className="text-[10px] text-[#8E8E93] block ">
                    Available Balance: ${(wallet?.availableBalance ?? 0).toLocaleString()}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setWithdrawModalOpen(false)}
                className="text-[#8E8E93] hover:text-white text-lg p-1"
              >
                ✕
              </button>
            </div>

            {feedbackMessage && (
              <div
                className={`mb-4 p-3 rounded flex items-center gap-2 ${
                  feedbackMessage.type === 'success'
                    ? 'bg-[#222226] border border-[#2E2E34] text-white'
                    : 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                }`}
              >
                {feedbackMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedbackMessage.text}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-[#D4D4D8] block mb-1 ">Select Payout Crypto</label>
                <select
                  value={withdrawCrypto.id}
                  onChange={(e) => {
                    const found = OFFICIAL_CRYPTO_WALLETS.find((w) => w.id === e.target.value);
                    if (found) setWithdrawCrypto(found);
                  }}
                  className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded p-2.5 text-white  focus:outline-none"
                >
                  {OFFICIAL_CRYPTO_WALLETS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.network})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[#D4D4D8] block mb-1 ">Withdrawal Amount (USD)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-[#8E8E93] text-sm">$</span>
                  <input
                    type="number"
                    min={20}
                    max={wallet?.availableBalance ?? 0}
                    step={10}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                    className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded p-2.5 pl-8 text-white text-base  focus:outline-none"
                  />
                </div>
                <div className="flex justify-between text-[10px] text-[#8E8E93] mt-1">
                  <span>Available: ${(wallet?.availableBalance ?? 0).toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(wallet?.availableBalance ?? 0)}
                    className="text-[#EAEAEA] hover:underline"
                  >
                    Withdraw Full Balance
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[#D4D4D8] block mb-1 ">
                  Destination {withdrawCrypto.symbol} ({withdrawCrypto.network}) Wallet Address
                </label>
                <input
                  type="text"
                  value={withdrawAddress}
                  onChange={(e) => setWithdrawAddress(e.target.value)}
                  placeholder={`Enter your ${withdrawCrypto.symbol} address`}
                  className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded p-2.5 text-white  text-base focus:outline-none"
                />
              </div>

              <div className="bg-[#101012] border border-[#242428] rounded p-3 text-[11px] text-[#8E8E93] space-y-1">
                <div className="flex items-center gap-1.5 text-[#D4D4D8] font-semibold">
                  <ShieldCheck className="w-4 h-4 text-[#EAEAEA]" />
                  <span>On-Chain Dispatch Security</span>
                </div>
                <p>
                  Crypto withdrawals are screened by automated compliance nodes and processed promptly to your external blockchain wallet.
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(false)}
                  className="w-1/3 bg-[#101012] hover:bg-[#1C1C1F] border border-[#242428] text-[#D4D4D8] py-2.5 rounded  transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || withdrawAmount <= 0 || withdrawAmount > (wallet?.availableBalance ?? 0) || !withdrawAddress.trim()}
                  onClick={handleExecuteWithdrawal}
                  className={`w-2/3 py-2.5 rounded  font-semibold transition ${
                    isSubmitting || withdrawAmount <= 0 || withdrawAmount > (wallet?.availableBalance ?? 0) || !withdrawAddress.trim()
                      ? 'bg-slate-800 text-[#71717A] cursor-not-allowed'
                      : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/20'
                  }`}
                >
                  {isSubmitting ? 'Submitting Request...' : 'Submit Crypto Withdrawal'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
