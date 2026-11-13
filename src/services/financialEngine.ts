import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, auth } from '../firebase/config.ts';
import { handleFirestoreError, OperationType } from '../firebase/errors.ts';
import {
  UserProfile,
  Wallet,
  InvestmentPlan,
  PlanStatus,
  Investment,
  Transaction,
  LedgerEntry,
  WithdrawalRequest,
  AuditLog,
  NotificationItem,
  CryptoWalletInfo,
  ReferralCodeRecord,
  ReferralRecord,
  ReferralCommission,
} from '../types/index.ts';
import {
  getUserReferralCode,
  maskEmail,
  normalizeReferralCode,
} from '../utils/referral.ts';

/**
 * Strict currency rounding to prevent IEEE 754 floating point arithmetic leaks
 */
export function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Official Deposit Crypto Wallets for Indexa Capital (Indexacapitaltrades.com)
 */
export const OFFICIAL_CRYPTO_WALLETS: CryptoWalletInfo[] = [
  {
    id: 'btc',
    currency: 'BTC',
    name: 'Bitcoin',
    symbol: 'BTC',
    network: 'Bitcoin Native',
    address: 'bc1q9tk8k08ygxjhqmpyuc907ua9wtuy65e2asqpy8',
    minDepositUsd: 50,
    confirmationsNeeded: 2,
    color: '#F7931A',
  },
  {
    id: 'usdt_trc20',
    currency: 'USDT',
    name: 'Tether USDT (TRC20)',
    symbol: 'USDT',
    network: 'Tron (TRC20)',
    address: 'TTbYxKYrpQAnU3TDXesWygHif7BYtXDzMM',
    minDepositUsd: 50,
    confirmationsNeeded: 12,
    color: '#26A17B',
  },
  {
    id: 'usdt_erc20',
    currency: 'USDT',
    name: 'Tether USDT (ERC20)',
    symbol: 'USDT',
    network: 'Ethereum (ERC20)',
    address: '0xB65Ff29FD378e9151fc6cfe85c34AEC0Ca06dF02',
    minDepositUsd: 50,
    confirmationsNeeded: 10,
    color: '#26A17B',
  },
  {
    id: 'eth',
    currency: 'ETH',
    name: 'Ethereum',
    symbol: 'ETH',
    network: 'Ethereum Mainnet (ERC20)',
    address: '0xB65Ff29FD378e9151fc6cfe85c34AEC0Ca06dF02',
    minDepositUsd: 50,
    confirmationsNeeded: 12,
    color: '#627EEA',
  },
  {
    id: 'sol',
    currency: 'SOL',
    name: 'Solana',
    symbol: 'SOL',
    network: 'Solana Mainnet',
    address: 'CZReHitpYaPMfwroBWNXF7Ua4Ruxg5V37APzDSNWHndZ',
    minDepositUsd: 50,
    confirmationsNeeded: 32,
    color: '#14F195',
  },
  {
    id: 'trx',
    currency: 'TRX',
    name: 'Tron',
    symbol: 'TRX',
    network: 'Tron Network',
    address: 'TTbYxKYrpQAnU3TDXesWygHif7BYtXDzMM',
    minDepositUsd: 50,
    confirmationsNeeded: 10,
    color: '#FF0013',
  },
  {
    id: 'doge',
    currency: 'DOGE',
    name: 'Dogecoin',
    symbol: 'DOGE',
    network: 'Dogecoin Network',
    address: 'DRUcXh6nmJm8jgghg1t9zW5k8BJz3R7aYZ',
    minDepositUsd: 50,
    confirmationsNeeded: 6,
    color: '#C2A633',
  },
];

/**
 * 4 Official Fixed-Term Plans for Indexa Capital
 * Daily 5% profits across 10, 20, 30, and 40-day cycles.
 */
export const DEFAULT_PLANS: InvestmentPlan[] = [
  {
    planId: 'plan-lite-10d',
    name: 'LITE PLAN',
    tagline: '5% Daily for 10 Times • 10-Day Cycle',
    description: 'Entry-level fixed-term allocation with daily 5% automated returns credited 10 consecutive times. Total return 150% (50% net profit + principal).',
    minimumAmount: 50,
    maximumAmount: 4999,
    durationDays: 10,
    cyclesTotal: 10,
    dailyRate: 5,
    rate: 5,
    totalRoiPercent: 50,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: true,
    earlyWithdrawalPenaltyPercent: 5.0,
    riskLevel: 'low',
    status: 'active',
    assetClass: 'Quantitative Algorithmic Arbitrage',
  },
  {
    planId: 'plan-standard-20d',
    name: 'STANDARD PLAN',
    tagline: '5% Daily for 20 Times • 20-Day Cycle',
    description: 'Premier term yield with daily 5% returns credited 20 consecutive times. Doubles your capital with 100% net profit + principal (200% total return).',
    minimumAmount: 5000,
    maximumAmount: 49999,
    durationDays: 20,
    cyclesTotal: 20,
    dailyRate: 5,
    rate: 5,
    totalRoiPercent: 100,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: true,
    earlyWithdrawalPenaltyPercent: 5.0,
    riskLevel: 'moderate',
    status: 'active',
    assetClass: 'Multi-Chain Liquidity & Market Making',
  },
  {
    planId: 'plan-pro-30d',
    name: 'PRO PLAN',
    tagline: '5% Daily for 30 Times • 30-Day Cycle',
    description: 'High-tier institutional allocation with daily 5% returns credited 30 consecutive times. Generates 150% net profit + principal (250% total return).',
    minimumAmount: 50000,
    maximumAmount: 499999,
    durationDays: 30,
    cyclesTotal: 30,
    dailyRate: 5,
    rate: 5,
    totalRoiPercent: 150,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: false,
    riskLevel: 'institutional_grade',
    status: 'active',
    assetClass: 'Institutional Structured Yield Strategies',
  },
  {
    planId: 'plan-vip-40d',
    name: 'VIP PLAN',
    tagline: '5% Daily for 40 Times • 40-Day Cycle',
    description: 'Uncapped VIP capital facility with daily 5% returns credited 40 consecutive times. Unlocks 200% net profit + principal (300% total return).',
    minimumAmount: 500000,
    maximumAmount: 10000000,
    isUnlimitedMax: true,
    durationDays: 40,
    cyclesTotal: 40,
    dailyRate: 5,
    rate: 5,
    totalRoiPercent: 200,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: false,
    riskLevel: 'institutional_grade',
    status: 'active',
    assetClass: 'VIP OTC High-Frequency Prime Liquidity',
  },
];

/**
 * 4 Quantum Plans directly from quantumassests.live:
 * Beginners Plan, Quantum Plan, Frequency Plan, Mechanism Plan
 */
export const QUANTUM_PLANS: InvestmentPlan[] = [
  {
    planId: 'plan-quantum-beginners',
    name: 'BEGINNERS PLAN',
    tagline: '3% ROI • 24 Hours Duration',
    description: 'Fast-cycle entry allocation powered by Quantum automated exchange arbitrage. Earn 3% net ROI settled in 24 hours.',
    minimumAmount: 500,
    maximumAmount: 1999,
    durationDays: 1,
    cyclesTotal: 1,
    dailyRate: 3,
    rate: 3,
    totalRoiPercent: 3,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: '24_hours',
    earlyWithdrawalAllowed: true,
    riskLevel: 'low',
    status: 'active',
    assetClass: 'Cryptocurrency Arbitrage & Spot Liquidity',
  },
  {
    planId: 'plan-quantum-core',
    name: 'QUANTUM PLAN',
    tagline: '5% ROI • 5 Days Cycle',
    description: 'High-frequency cross-DEX trading with institutional order routing. Earn 5% total ROI over 5 days with guaranteed return.',
    minimumAmount: 2000,
    maximumAmount: 4999,
    durationDays: 5,
    cyclesTotal: 5,
    dailyRate: 1,
    rate: 5,
    totalRoiPercent: 5,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: true,
    riskLevel: 'low',
    status: 'active',
    assetClass: 'Cross-Exchange Automated Arbitrage',
  },
  {
    planId: 'plan-quantum-frequency',
    name: 'FREQUENCY PLAN',
    tagline: '7% ROI • 15 Days Cycle',
    description: 'Multi-pair algorithmic execution spanning Forex, Gold, and Crypto market depth. Delivers 7% ROI over 15 days.',
    minimumAmount: 5000,
    maximumAmount: 14999,
    durationDays: 15,
    cyclesTotal: 15,
    dailyRate: 0.467,
    rate: 7,
    totalRoiPercent: 7,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: true,
    riskLevel: 'moderate',
    status: 'active',
    assetClass: 'Quantitative Algorithmic Market Making',
  },
  {
    planId: 'plan-quantum-mechanism',
    name: 'MECHANISM PLAN',
    tagline: '10% ROI • 30 Days Cycle',
    description: 'Flagship institutional yield vault with unlimited capacity. Delivers 10% net ROI over 30 days with continuous risk-hedging.',
    minimumAmount: 25000,
    maximumAmount: 10000000,
    isUnlimitedMax: true,
    durationDays: 30,
    cyclesTotal: 30,
    dailyRate: 0.333,
    rate: 10,
    totalRoiPercent: 10,
    calculationMethod: 'daily_fixed_roi',
    payoutFrequency: 'daily',
    earlyWithdrawalAllowed: false,
    riskLevel: 'institutional_grade',
    status: 'active',
    assetClass: 'Institutional Structured Liquidity Facility',
  },
];

export const ALL_INVESTMENT_PLANS: InvestmentPlan[] = [
  ...DEFAULT_PLANS,
  ...QUANTUM_PLANS,
];

/**
 * Official Platform Statistics from quantumassests.live
 */
export const QUANTUM_STATISTICS = {
  monthlyWithdrawals: '$26,345,784.62',
  monthlyWithdrawalsGrowth: '+0.19%',
  membersCount: '59,800+',
  successfulTrades: '874K+',
  totalPaidOut: '$920M+',
  monthlyVolume: '28M+',
  tradersWorldwide: '22M+',
  countriesSupported: '100+',
  regulatedBy: 'Regulated by CFA & Global Authorities',
  zeroCommission: 'Zero-commission stock & asset trading',
};

/**
 * Intelligent Bot & Arbitrage Strategies from quantumassests.live
 */
export const QUANTUM_BOT_STRATEGIES = [
  {
    id: 'bot-triangular-arb',
    name: 'Triangular Crypto Arbitrage Bot',
    type: 'triangular_arbitrage',
    winRate: 98.4,
    dailyAverageReturn: 3.2,
    activePairs: ['BTC/USDT', 'ETH/BTC', 'ETH/USDT'],
    executionSpeed: '12ms',
    minCapital: 500,
    riskRating: 'Low',
    description: 'Exploits real-time cross-rate pricing inefficiencies across Binance, Kraken, and Coinbase instantly.',
  },
  {
    id: 'bot-statistical-arb',
    name: 'Statistical Mean-Reversion Bot',
    type: 'statistical_arbitrage',
    winRate: 94.8,
    dailyAverageReturn: 4.5,
    activePairs: ['SOL/USDT', 'AVAX/USDT', 'TRX/USDT'],
    executionSpeed: '18ms',
    minCapital: 2000,
    riskRating: 'Low',
    description: 'Multi-pair correlation analysis executing simultaneous long/short spread captures during volatility.',
  },
  {
    id: 'bot-hft-market-making',
    name: 'Quantum High-Frequency Market Maker',
    type: 'market_making',
    winRate: 99.1,
    dailyAverageReturn: 5.0,
    activePairs: ['BTC/USD', 'EUR/USD', 'XAU/USD'],
    executionSpeed: '8ms',
    minCapital: 5000,
    riskRating: 'Low',
    description: 'Provides continuous liquidity across bid-ask spreads on major order books, capturing micro-rebates.',
  },
];

/**
 * Mining Machine Leasing (Cloud Hashrate) from quantumassests.live
 */
export const QUANTUM_MINING_MACHINES = [
  {
    id: 'miner-antminer-s19xp',
    name: 'Bitmain Antminer S19 XP',
    crypto: 'Bitcoin (BTC)',
    hashrate: '140 TH/s',
    powerConsumption: '3010W',
    leaseCost: 1200,
    dailyYieldEstimate: 28.50,
    contractDurationDays: 30,
    status: 'available',
    efficiency: '21.5 J/TH',
  },
  {
    id: 'miner-kaspa-ks3',
    name: 'IceRiver Kaspa KS3 ASIC',
    crypto: 'Kaspa (KAS)',
    hashrate: '8.2 TH/s',
    powerConsumption: '3200W',
    leaseCost: 2400,
    dailyYieldEstimate: 64.00,
    contractDurationDays: 30,
    status: 'available',
    efficiency: '0.39 J/GH',
  },
  {
    id: 'miner-iceriver-etc',
    name: 'IceRiver ETC Pro Hash Rig',
    crypto: 'Ethereum Classic (ETC)',
    hashrate: '5.8 GH/s',
    powerConsumption: '1900W',
    leaseCost: 850,
    dailyYieldEstimate: 19.20,
    contractDurationDays: 30,
    status: 'available',
    efficiency: '0.32 W/MH',
  },
];

/**
 * Smart Portfolios (Thematic In-Depth Portfolios) from quantumassests.live
 */
export const QUANTUM_SMART_PORTFOLIOS = [
  {
    id: 'sp-crypto-titans',
    name: 'Crypto Titans Portfolio',
    category: 'Crypto Titans',
    expectedAnnualReturn: '+184% APY',
    minInvestment: 1000,
    riskProfile: 'Growth',
    description: 'Thematic exposure to the foundational networks powering digital assets and institutional liquidity.',
    holdings: [
      { symbol: 'BTC', allocationPercent: 55, name: 'Bitcoin Network' },
      { symbol: 'ETH', allocationPercent: 30, name: 'Ethereum Proof-of-Stake' },
      { symbol: 'SOL', allocationPercent: 15, name: 'Solana High-Throughput' },
    ],
  },
  {
    id: 'sp-ai-robotics',
    name: 'AI & Robotics Foundry',
    category: 'AI & Robotics',
    expectedAnnualReturn: '+142% APY',
    minInvestment: 2500,
    riskProfile: 'Growth',
    description: 'Diversified stake in generative intelligence semiconductors, hardware accelerators, and autonomous robotics.',
    holdings: [
      { symbol: 'NVDA', allocationPercent: 40, name: 'Nvidia Corp' },
      { symbol: 'TSM', allocationPercent: 25, name: 'Taiwan Semiconductor' },
      { symbol: 'MSFT', allocationPercent: 20, name: 'Microsoft Copilot' },
      { symbol: 'PLTR', allocationPercent: 15, name: 'Palantir Technologies' },
    ],
  },
  {
    id: 'sp-energy-supercycle',
    name: 'Energy & Commodity Supercycle',
    category: 'Energy Supercycle',
    expectedAnnualReturn: '+96% APY',
    minInvestment: 5000,
    riskProfile: 'Balanced',
    description: 'Resilient physical asset exposure tracking global energy infrastructure, refined petroleum, and strategic metals.',
    holdings: [
      { symbol: 'COP', allocationPercent: 35, name: 'ConocoPhillips' },
      { symbol: 'XOM', allocationPercent: 30, name: 'ExxonMobil Corp' },
      { symbol: 'XAU', allocationPercent: 25, name: 'Physical Gold Bullion' },
      { symbol: 'URA', allocationPercent: 10, name: 'Global Uranium Energy' },
    ],
  },
];

/**
 * Live Market Overview Assets from quantumassests.live (Forex, Crypto, Stocks)
 */
export const QUANTUM_MARKET_ASSETS = [
  { symbol: 'BTC/USD', name: 'Bitcoin', type: 'crypto', price: 91420.50, change24h: 3.42, high24h: 92850, low24h: 89400 },
  { symbol: 'ETH/USD', name: 'Ethereum', type: 'crypto', price: 3385.20, change24h: 2.18, high24h: 3450, low24h: 3290 },
  { symbol: 'SOL/USD', name: 'Solana', type: 'crypto', price: 214.80, change24h: 6.75, high24h: 219, low24h: 198 },
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', type: 'forex', price: 1.0842, change24h: 0.15, high24h: 1.0870, low24h: 1.0820 },
  { symbol: 'GBP/USD', name: 'British Pound / USD', type: 'forex', price: 1.2915, change24h: -0.22, high24h: 1.2960, low24h: 1.2890 },
  { symbol: 'COP', name: 'ConocoPhillips', type: 'stock', price: 112.40, change24h: 1.84, high24h: 114.20, low24h: 110.80 },
  { symbol: 'NVDA', name: 'Nvidia Corp', type: 'stock', price: 138.25, change24h: 4.12, high24h: 141.00, low24h: 134.50 },
  { symbol: 'XAU/USD', name: 'Gold Bullion Ounce', type: 'commodity', price: 2684.50, change24h: 0.94, high24h: 2695, low24h: 2665 },
];

/**
 * Comprehensive FAQ Section from quantumassests.live
 */
export const QUANTUM_FAQS = [
  {
    category: 'General',
    question: 'What is cryptocurrency arbitrage trading?',
    answer: 'Cryptocurrency arbitrage trading involves exploiting price differences for the same asset across different exchanges. Our automated Quantum engine scans global order books (Binance, Kraken, Coinbase, OKX) and executes simultaneous buy and sell orders with sub-second execution.',
  },
  {
    category: 'General',
    question: 'How do I get started on your platform?',
    answer: 'Sign up on our website, complete the one-click identity verification process, and deposit funds using your preferred cryptocurrency (BTC, USDT, ETH, SOL, TRX, DOGE) to start activating trade plans or automated bots.',
  },
  {
    category: 'General',
    question: 'Is my personal and financial information secure?',
    answer: 'Yes, we employ top-tier security practices including SHA-256 military-grade encryption, cold storage custody, and optional two-factor authentication (2FA) to protect all user accounts and assets.',
  },
  {
    category: 'Investing',
    question: 'What are the Quantum Investment Plans?',
    answer: 'We offer the Beginners Plan (3% ROI in 24 hours), Quantum Plan (5% ROI in 5 days), Frequency Plan (7% ROI in 15 days), and Mechanism Plan (10% ROI in 30 days), as well as our 5% Daily ROI cycles.',
  },
  {
    category: 'Investing',
    question: 'Can I automate my trades using bots?',
    answer: 'Yes, our platform provides Intelligent Trading Bots that execute triangular and statistical arbitrage strategies around the clock with zero manual intervention required.',
  },
  {
    category: 'Investing',
    question: 'Can I withdraw my investment funds at any time?',
    answer: 'Yes, principal capital is released immediately upon cycle maturity, and available liquid balances can be withdrawn at any time to your personal wallet address.',
  },
  {
    category: 'Partnership',
    question: 'Do you offer a referral and affiliate program?',
    answer: 'Yes, our institutional partnership and referral program rewards members with instant multi-tier commissions for referring new active traders and liquidity providers.',
  },
  {
    category: 'Payouts',
    question: 'When are profits credited to my account?',
    answer: 'Profits from daily yield plans and automated bot trades are credited directly to your Available Balance every 24 hours automatically.',
  },
  {
    category: 'Payouts',
    question: 'What payout methods and currencies are supported?',
    answer: 'We support instant crypto payouts across Bitcoin (BTC), Tether USDT (TRC20 & ERC20), Ethereum (ETH), Solana (SOL), Tron (TRX), and Dogecoin (DOGE).',
  },
];

/**
 * Calculate expected maturity return based on plan rules (5% daily * cycles)
 */
export function calculateInvestmentReturn(
  principal: number,
  plan: InvestmentPlan
): { dailyProfit: number; totalProfit: number; totalMaturityPayout: number } {
  const p = Math.max(0, principal);
  const dailyProfit = roundCurrency(p * (plan.dailyRate / 100));
  const totalProfit = roundCurrency(dailyProfit * plan.cyclesTotal);
  const totalMaturityPayout = roundCurrency(p + totalProfit);

  return { dailyProfit, totalProfit, totalMaturityPayout };
}

/**
 * Accrued return calculation based on elapsed time and daily 5% payouts
 */
export function calculateAccruedReturn(
  principal: number,
  startDateStr: string,
  cyclesTotal: number,
  payoutsCompletedStored?: number
): { accruedProfit: number; payoutsCompleted: number; daysRemaining: number } {
  const start = new Date(startDateStr).getTime();
  const now = Date.now();
  const elapsedDays = Math.max(0, (now - start) / (1000 * 60 * 60 * 24));
  const calculatedPayouts = Math.min(cyclesTotal, Math.floor(elapsedDays));
  const payoutsCompleted = Math.max(payoutsCompletedStored || 0, calculatedPayouts);
  const dailyProfit = roundCurrency(principal * 0.05);
  const accruedProfit = roundCurrency(payoutsCompleted * dailyProfit);
  const daysRemaining = Math.max(0, cyclesTotal - payoutsCompleted);

  return { accruedProfit, payoutsCompleted, daysRemaining };
}

/**
 * Seed or update official plans in Firestore
 */
export async function initializeDefaultPlans(): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const batch = writeBatch(db);
    for (const plan of DEFAULT_PLANS) {
      const dRef = doc(db, 'investmentPlans', plan.planId);
      batch.set(dRef, plan, { merge: true });
    }
    await batch.commit();
  } catch (error) {
    console.warn('Plans initialization notice:', error);
  }
}

/**
 * Fetch or bootstrap user wallet (USD)
 */
export async function getOrCreateWallet(userId: string): Promise<Wallet> {
  const defaultWallet: Wallet = {
    userId,
    currency: 'USD',
    availableBalance: 0,
    reservedBalance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    updatedAt: new Date().toISOString(),
  };

  // If running in demo mode or user is not logged in to Firebase Auth, return local wallet directly
  if (!auth.currentUser || userId.startsWith('demo-')) {
    return defaultWallet;
  }

  const walletRef = doc(db, 'wallets', userId);
  try {
    const snap = await getDoc(walletRef);
    if (snap.exists()) {
      return snap.data() as Wallet;
    }
    const newWallet: Wallet = {
      userId,
      currency: 'USD',
      availableBalance: 0,
      reservedBalance: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(walletRef, newWallet);
    return newWallet;
  } catch (error) {
    console.warn('Wallet fetch notice:', error);
    return defaultWallet;
  }
}

/**
 * Create a new fixed-term investment position (5% Daily Cycle)
 */
export async function createInvestmentPosition(params: {
  userId: string;
  plan: InvestmentPlan;
  amount: number;
}): Promise<Investment> {
  const { userId, plan, amount } = params;
  const roundedAmount = roundCurrency(amount);

  if (roundedAmount < plan.minimumAmount) {
    throw new Error(`Minimum allocation for ${plan.name} is $${plan.minimumAmount.toLocaleString()}`);
  }
  if (!plan.isUnlimitedMax && roundedAmount > plan.maximumAmount) {
    throw new Error(`Maximum allocation for ${plan.name} is $${plan.maximumAmount.toLocaleString()}`);
  }

  const walletRef = doc(db, 'wallets', userId);
  const walletSnap = await getDoc(walletRef);
  if (!walletSnap.exists()) {
    throw new Error('Wallet not found');
  }
  const currentWallet = walletSnap.data() as Wallet;

  if (currentWallet.availableBalance < roundedAmount) {
    throw new Error(`Insufficient available funds. Required: $${roundedAmount.toLocaleString()}, Available: $${currentWallet.availableBalance.toLocaleString()}`);
  }

  const { dailyProfit, totalProfit, totalMaturityPayout } = calculateInvestmentReturn(roundedAmount, plan);

  const startDate = new Date();
  const maturityDate = new Date(startDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
  const nextPayoutDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);

  const investmentId = `IDX-INV-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const transactionId = `TX-${Date.now()}`;
  const ledgerDebitId = `LED-DR-${Date.now()}`;
  const ledgerCreditId = `LED-CR-${Date.now()}`;
  const nowIso = new Date().toISOString();

  const newInvestment: Investment = {
    investmentId,
    userId,
    planId: plan.planId,
    planName: plan.name,
    principal: roundedAmount,
    dailyRate: 5,
    dailyProfit,
    rateSnapshot: plan.dailyRate,
    durationDays: plan.durationDays,
    cyclesTotal: plan.cyclesTotal,
    payoutsCompleted: 0,
    expectedReturn: totalProfit,
    totalMaturityPayout,
    accruedReturns: 0,
    startDate: startDate.toISOString(),
    maturityDate: maturityDate.toISOString(),
    nextPayoutDate: nextPayoutDate.toISOString(),
    status: 'active',
    createdAt: nowIso,
    assetClass: plan.assetClass,
  };

  const newTransaction: Transaction = {
    transactionId,
    userId,
    type: 'investment_lock',
    amount: roundedAmount,
    currency: 'USD',
    status: 'completed',
    reference: investmentId,
    description: `Allocated $${roundedAmount.toLocaleString()} into ${plan.name} (5% Daily x ${plan.cyclesTotal} Days)`,
    createdAt: nowIso,
    completedAt: nowIso,
  };

  // Double-Entry Ledger
  const debitEntry: LedgerEntry = {
    entryId: ledgerDebitId,
    accountId: userId,
    transactionId,
    entryType: 'debit',
    debit: roundedAmount,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `DEBIT Reserved Capital: ${plan.name} (${plan.cyclesTotal}-Day Cycle)`,
  };

  const creditEntry: LedgerEntry = {
    entryId: ledgerCreditId,
    accountId: userId,
    transactionId,
    entryType: 'credit',
    debit: 0,
    credit: roundedAmount,
    currency: 'USD',
    createdAt: nowIso,
    memo: `CREDIT Available Liquidity Outflow: ${plan.name}`,
  };

  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: userId,
    action: 'CREATE_INVESTMENT',
    targetId: investmentId,
    timestamp: nowIso,
    metadata: JSON.stringify({
      planName: plan.name,
      principal: roundedAmount,
      dailyProfit,
      totalProfit,
      cycles: plan.cyclesTotal,
    }),
  };

  const notification: NotificationItem = {
    id: `NOTIF-${Date.now()}`,
    userId,
    title: `${plan.name} Activated`,
    message: `Successfully allocated $${roundedAmount.toLocaleString()}. 5% daily return ($${dailyProfit.toLocaleString()}) will be paid for ${plan.cyclesTotal} cycles.`,
    type: 'investment',
    read: false,
    createdAt: nowIso,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'investments', investmentId), newInvestment);
  batch.update(walletRef, {
    availableBalance: roundCurrency(currentWallet.availableBalance - roundedAmount),
    reservedBalance: roundCurrency(currentWallet.reservedBalance + roundedAmount),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'transactions', transactionId), newTransaction);
  batch.set(doc(db, 'ledgerEntries', ledgerDebitId), debitEntry);
  batch.set(doc(db, 'ledgerEntries', ledgerCreditId), creditEntry);
  batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  batch.set(doc(db, 'notifications', notification.id), notification);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `investments/${investmentId}`);
  }

  // Track referral investment volume & record pending contract-activation commission for admin/partner visibility
  try {
    const userSnap = await getDoc(doc(db, 'users', userId));
    const userData = userSnap.exists() ? (userSnap.data() as UserProfile) : null;
    const refsSnap = await getDocs(
      query(collection(db, 'referrals'), where('referredUserId', '==', userId))
    );

    if (!refsSnap.empty || userData?.referredByUid) {
      const refBatch = writeBatch(db);
      refsSnap.forEach((rDoc) => {
        const rData = rDoc.data() as ReferralRecord;
        refBatch.update(rDoc.ref, {
          status: 'active',
          activeAllocationsCount: (rData.activeAllocationsCount || 0) + 1,
          totalInvestedVolume: roundCurrency((rData.totalInvestedVolume || 0) + roundedAmount),
          updatedAt: nowIso,
        });
      });

      const tiers: Array<{ tier: 1 | 2 | 3; uid?: string; rate: number }> = [
        { tier: 1, uid: userData?.referredByUid, rate: 10 },
        { tier: 2, uid: userData?.referredTier2Uid, rate: 3 },
        { tier: 3, uid: userData?.referredTier3Uid, rate: 2 },
      ];

      for (const t of tiers) {
        if (!t.uid || t.uid === userId) continue;
        const commAmount = roundCurrency(roundedAmount * (t.rate / 100));
        if (commAmount <= 0) continue;
        const commissionId = `RCOM-${Date.now()}-T${t.tier}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        const commDoc: ReferralCommission = {
          commissionId,
          referrerUid: t.uid,
          referredUserId: userId,
          referredName: userData?.fullName || 'Partner Investor',
          tier: t.tier,
          ratePercent: t.rate,
          sourceType: 'investment',
          sourceId: investmentId,
          sourceAmount: roundedAmount,
          commissionAmount: commAmount,
          status: 'pending',
          createdAt: nowIso,
        };
        refBatch.set(doc(db, 'referralCommissions', commissionId), commDoc);
      }

      await refBatch.commit();
    }
  } catch (refErr) {
    console.warn('Referral investment tracking notice:', refErr);
  }

  return newInvestment;
}

/**
 * Request Crypto Deposit to Official Wallets
 */
export async function requestCryptoDeposit(params: {
  userId: string;
  amountUsd: number;
  cryptoWallet: CryptoWalletInfo;
  txHash?: string;
  proofNote?: string;
}): Promise<{ transaction: Transaction; depositReference: string }> {
  const { userId, amountUsd, cryptoWallet, txHash, proofNote } = params;
  const roundedAmount = roundCurrency(amountUsd);
  const nowIso = new Date().toISOString();
  const depositReference = `IDX-DEP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const transactionId = `TX-${Date.now()}`;

  const transaction: Transaction = {
    transactionId,
    userId,
    type: 'deposit',
    amount: roundedAmount,
    currency: 'USD',
    status: 'pending',
    reference: depositReference,
    cryptoCurrency: cryptoWallet.currency,
    cryptoNetwork: cryptoWallet.network,
    cryptoAddress: cryptoWallet.address,
    txHash: txHash || '',
    proofNote: proofNote || '',
    description: `Crypto Deposit via ${cryptoWallet.name} (${cryptoWallet.network}) to ${cryptoWallet.address.substring(0, 10)}...`,
    createdAt: nowIso,
  };

  if (!auth.currentUser || userId.startsWith('demo-')) {
    return { transaction, depositReference };
  }

  try {
    await setDoc(doc(db, 'transactions', transactionId), transaction);
    return { transaction, depositReference };
  } catch (error) {
    console.warn('Crypto deposit firestore fallback:', error);
    return { transaction, depositReference };
  }
}

/**
 * Settle / Verify Inbound Crypto Deposit Webhook or Admin Approval
 */
export async function settleDepositWebhook(
  transactionId: string,
  txHashOverride?: string,
  adminActorId?: string
): Promise<void> {
  const txRef = doc(db, 'transactions', transactionId);
  const snap = await getDoc(txRef);
  if (!snap.exists()) {
    throw new Error('Transaction record not found');
  }
  const tx = snap.data() as Transaction;
  if (tx.status === 'completed') {
    return; // idempotent
  }

  const walletRef = doc(db, 'wallets', tx.userId);
  const walletSnap = await getDoc(walletRef);
  const currentWallet = walletSnap.exists()
    ? (walletSnap.data() as Wallet)
    : {
        userId: tx.userId,
        currency: 'USD',
        availableBalance: 0,
        reservedBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        updatedAt: new Date().toISOString(),
      };

  const nowIso = new Date().toISOString();
  const ledgerDebitId = `LED-DR-${Date.now()}`;
  const ledgerCreditId = `LED-CR-${Date.now()}`;

  const debitEntry: LedgerEntry = {
    entryId: ledgerDebitId,
    accountId: `CENTRAL_VAULT_${tx.cryptoCurrency || 'USDT'}`,
    transactionId,
    entryType: 'debit',
    debit: tx.amount,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Inbound on-chain transfer settled on ${tx.cryptoNetwork || 'Blockchain'} (${tx.reference})`,
  };

  const creditEntry: LedgerEntry = {
    entryId: ledgerCreditId,
    accountId: tx.userId,
    transactionId,
    entryType: 'credit',
    debit: 0,
    credit: tx.amount,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Deposit credited to investor liquidity for ${tx.reference}`,
  };

  const notification: NotificationItem = {
    id: `NOTIF-${Date.now()}`,
    userId: tx.userId,
    title: 'Crypto Deposit Cleared',
    message: `Your deposit of $${tx.amount.toLocaleString()} via ${tx.cryptoCurrency || 'Crypto'} has been confirmed and credited to your available balance.`,
    type: 'deposit',
    read: false,
    createdAt: nowIso,
  };

  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: adminActorId || auth.currentUser?.uid || 'CUSTODY_SETTLEMENT',
    action: 'SETTLE_CRYPTO_DEPOSIT',
    targetId: transactionId,
    timestamp: nowIso,
    metadata: JSON.stringify({
      amount: tx.amount,
      reference: tx.reference,
      cryptoCurrency: tx.cryptoCurrency,
      txHash: txHashOverride || tx.txHash,
    }),
  };

  const batch = writeBatch(db);
  batch.update(txRef, {
    status: 'completed',
    completedAt: nowIso,
    ...(txHashOverride ? { txHash: txHashOverride } : {}),
  });
  batch.set(walletRef, {
    ...currentWallet,
    availableBalance: roundCurrency(currentWallet.availableBalance + tx.amount),
    totalDeposited: roundCurrency(currentWallet.totalDeposited + tx.amount),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'ledgerEntries', ledgerDebitId), debitEntry);
  batch.set(doc(db, 'ledgerEntries', ledgerCreditId), creditEntry);
  batch.set(doc(db, 'notifications', notification.id), notification);
  batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);

  // Instant Multi-Tier Referral Commissions on Approved Deposit (Tier 1: 10%, Tier 2: 3%, Tier 3: 2%)
  try {
    const depositorSnap = await getDoc(doc(db, 'users', tx.userId));
    if (depositorSnap.exists()) {
      const depositor = depositorSnap.data() as UserProfile;
      const tiers: Array<{ tier: 1 | 2 | 3; uid?: string; rate: number }> = [
        { tier: 1, uid: depositor.referredByUid, rate: 10 },
        { tier: 2, uid: depositor.referredTier2Uid, rate: 3 },
        { tier: 3, uid: depositor.referredTier3Uid, rate: 2 },
      ];

      for (const t of tiers) {
        if (!t.uid || t.uid === tx.userId) continue;
        const commAmount = roundCurrency(tx.amount * (t.rate / 100));
        if (commAmount <= 0) continue;

        const refWalletRef = doc(db, 'wallets', t.uid);
        const refWalletSnap = await getDoc(refWalletRef);
        const refWallet: Wallet = refWalletSnap.exists()
          ? (refWalletSnap.data() as Wallet)
          : {
              userId: t.uid,
              currency: 'USD',
              availableBalance: 0,
              reservedBalance: 0,
              totalDeposited: 0,
              totalWithdrawn: 0,
              updatedAt: nowIso,
            };

        const commId = `RCOM-${Date.now()}-T${t.tier}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        const commTxId = `TX-REF-${Date.now()}-T${t.tier}`;
        const commLedDr = `LED-DR-REF-${Date.now()}-T${t.tier}`;
        const commLedCr = `LED-CR-REF-${Date.now()}-T${t.tier}`;
        const commNotifId = `NOTIF-REF-${Date.now()}-T${t.tier}`;

        batch.set(refWalletRef, {
          ...refWallet,
          availableBalance: roundCurrency(refWallet.availableBalance + commAmount),
          updatedAt: nowIso,
        });

        batch.set(doc(db, 'transactions', commTxId), {
          transactionId: commTxId,
          userId: t.uid,
          type: 'referral_commission',
          amount: commAmount,
          currency: 'USD',
          status: 'completed',
          reference: commId,
          description: `Tier ${t.tier} Partner Commission (${t.rate}%) from ${depositor.fullName || 'Partner'} deposit (${tx.reference})`,
          createdAt: nowIso,
          completedAt: nowIso,
        } as Transaction);

        batch.set(doc(db, 'ledgerEntries', commLedDr), {
          entryId: commLedDr,
          accountId: 'INDEXA_PARTNER_POOL',
          transactionId: commTxId,
          entryType: 'debit',
          debit: commAmount,
          credit: 0,
          currency: 'USD',
          createdAt: nowIso,
          memo: `Tier ${t.tier} referral commission payout (${commId})`,
        } as LedgerEntry);

        batch.set(doc(db, 'ledgerEntries', commLedCr), {
          entryId: commLedCr,
          accountId: t.uid,
          transactionId: commTxId,
          entryType: 'credit',
          debit: 0,
          credit: commAmount,
          currency: 'USD',
          createdAt: nowIso,
          memo: `Tier ${t.tier} partner commission credited (${commId})`,
        } as LedgerEntry);

        batch.set(doc(db, 'notifications', commNotifId), {
          id: commNotifId,
          userId: t.uid,
          title: `${t.rate}% Partner Commission Credited`,
          message: `You earned $${commAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} (Tier ${t.tier}) from your referred partner's $${tx.amount.toLocaleString()} deposit.`,
          type: 'system',
          read: false,
          createdAt: nowIso,
        } as NotificationItem);

        const referralId = `${t.uid}_${tx.userId}`;
        const referralRef = doc(db, 'referrals', referralId);
        const referralSnap = await getDoc(referralRef);
        const existingRef = referralSnap.exists() ? (referralSnap.data() as ReferralRecord) : null;

        batch.set(
          referralRef,
          {
            referralId,
            referrerUid: t.uid,
            referrerCode: getUserReferralCode(t.uid),
            referredUserId: tx.userId,
            referredPartnerCode: getUserReferralCode(tx.userId, depositor.referralCode),
            referredName: depositor.fullName || 'Partner Investor',
            referredMaskedEmail: maskEmail(depositor.email),
            tier: t.tier,
            commissionRate: t.rate,
            referralCodeUsed: depositor.referredByCode || getUserReferralCode(t.uid),
            status: 'active',
            activeAllocationsCount: existingRef?.activeAllocationsCount || 0,
            totalDepositedVolume: roundCurrency((existingRef?.totalDepositedVolume || 0) + tx.amount),
            totalInvestedVolume: existingRef?.totalInvestedVolume || 0,
            commissionEarned: roundCurrency((existingRef?.commissionEarned || 0) + commAmount),
            createdAt: existingRef?.createdAt || nowIso,
            updatedAt: nowIso,
          } as ReferralRecord,
          { merge: true }
        );

        batch.set(doc(db, 'referralCommissions', commId), {
          commissionId: commId,
          referrerUid: t.uid,
          referredUserId: tx.userId,
          referredName: depositor.fullName || 'Partner Investor',
          tier: t.tier,
          ratePercent: t.rate,
          sourceType: 'deposit',
          sourceId: transactionId,
          sourceAmount: tx.amount,
          commissionAmount: commAmount,
          status: 'credited',
          createdAt: nowIso,
          creditedAt: nowIso,
          creditedBy: adminActorId || auth.currentUser?.uid || 'SYSTEM',
        } as ReferralCommission);
      }
    }
  } catch (refCommErr) {
    console.warn('Referral deposit commission notice:', refCommErr);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${transactionId}`);
  }
}

/**
 * Claim or Trigger a Single 5% Daily ROI Payout for an active investment
 */
export async function claimDailyPayout(investmentId: string): Promise<{
  paidAmount: number;
  newPayoutsCount: number;
  isFullyMatured: boolean;
}> {
  const invRef = doc(db, 'investments', investmentId);
  const snap = await getDoc(invRef);
  if (!snap.exists()) {
    throw new Error('Investment position not found');
  }
  const inv = snap.data() as Investment;
  if (inv.status !== 'active') {
    throw new Error(`Investment is already ${inv.status}`);
  }

  const currentCount = inv.payoutsCompleted || 0;
  if (currentCount >= inv.cyclesTotal) {
    throw new Error('All cycles for this plan have already been paid');
  }

  const dailyProfit = roundCurrency(inv.principal * 0.05);
  const newPayoutsCount = currentCount + 1;
  const isFullyMatured = newPayoutsCount >= inv.cyclesTotal;

  const nowIso = new Date().toISOString();
  const txId = `TX-DAILY-${Date.now()}`;
  const ledgerDr = `LED-DR-DAILY-${Date.now()}`;
  const ledgerCr = `LED-CR-DAILY-${Date.now()}`;

  const walletRef = doc(db, 'wallets', inv.userId);
  const walletSnap = await getDoc(walletRef);
  const wallet = walletSnap.data() as Wallet;

  const batch = writeBatch(db);

  // If fully matured, also return the principal!
  const payoutTotalToUser = isFullyMatured ? roundCurrency(dailyProfit + inv.principal) : dailyProfit;

  batch.update(invRef, {
    payoutsCompleted: newPayoutsCount,
    accruedReturns: roundCurrency((inv.accruedReturns || 0) + dailyProfit),
    lastPayoutDate: nowIso,
    status: isFullyMatured ? 'matured' : 'active',
    ...(isFullyMatured ? { settledAt: nowIso, settlementReference: `SETTLE-${inv.investmentId}` } : {}),
  });

  batch.update(walletRef, {
    availableBalance: roundCurrency(wallet.availableBalance + payoutTotalToUser),
    ...(isFullyMatured ? { reservedBalance: roundCurrency(Math.max(0, wallet.reservedBalance - inv.principal)) } : {}),
    updatedAt: nowIso,
  });

  const tx: Transaction = {
    transactionId: txId,
    userId: inv.userId,
    type: isFullyMatured ? 'maturity_payout' : 'daily_roi_payout',
    amount: payoutTotalToUser,
    currency: 'USD',
    status: 'completed',
    reference: `${inv.investmentId}-DAY-${newPayoutsCount}`,
    description: isFullyMatured
      ? `Final Cycle & Principal Return: ${inv.planName} (Cycle ${newPayoutsCount}/${inv.cyclesTotal} + $${inv.principal.toLocaleString()} Principal)`
      : `Daily 5% ROI: ${inv.planName} (Cycle ${newPayoutsCount} of ${inv.cyclesTotal})`,
    createdAt: nowIso,
    completedAt: nowIso,
  };
  batch.set(doc(db, 'transactions', txId), tx);

  batch.set(doc(db, 'ledgerEntries', ledgerDr), {
    entryId: ledgerDr,
    accountId: 'INDEXA_TRADING_RESERVE',
    transactionId: txId,
    entryType: 'debit',
    debit: payoutTotalToUser,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Yield distribution for ${inv.investmentId} cycle ${newPayoutsCount}`,
  } as LedgerEntry);

  batch.set(doc(db, 'ledgerEntries', ledgerCr), {
    entryId: ledgerCr,
    accountId: inv.userId,
    transactionId: txId,
    entryType: 'credit',
    debit: 0,
    credit: payoutTotalToUser,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Daily 5% profit credited to user balance for ${inv.investmentId}`,
  } as LedgerEntry);

  batch.set(doc(db, 'notifications', `NOTIF-${Date.now()}`), {
    id: `NOTIF-${Date.now()}`,
    userId: inv.userId,
    title: isFullyMatured ? 'Plan Completed & Settled' : 'Daily 5% ROI Credited',
    message: isFullyMatured
      ? `Congratulations! ${inv.planName} has completed all ${inv.cyclesTotal} cycles. $${payoutTotalToUser.toLocaleString()} credited to your balance.`
      : `Received 5% daily profit ($${dailyProfit.toLocaleString()}) for cycle ${newPayoutsCount}/${inv.cyclesTotal}.`,
    type: isFullyMatured ? 'maturity' : 'investment',
    read: false,
    createdAt: nowIso,
  } as NotificationItem);

  await batch.commit();

  return { paidAmount: payoutTotalToUser, newPayoutsCount, isFullyMatured };
}

/**
 * Automated Maturity Processing Engine
 * Settle all matured investments or execute due daily returns
 */
export async function processMaturedInvestments(actorId: string = 'SCHEDULED_MATURITY_ENGINE'): Promise<{
  settledCount: number;
  totalSettledAmount: number;
}> {
  const investmentsRef = collection(db, 'investments');
  const q = query(investmentsRef, where('status', '==', 'active'));

  try {
    const snap = await getDocs(q);
    let settledCount = 0;
    let totalSettledAmount = 0;

    for (const docSnap of snap.docs) {
      const inv = docSnap.data() as Investment;
      const matDate = new Date(inv.maturityDate);
      const isPastMaturity = matDate <= new Date();

      if (isPastMaturity || (inv.payoutsCompleted || 0) < inv.cyclesTotal) {
        // Fast finish or daily credit
        const remainingPayouts = inv.cyclesTotal - (inv.payoutsCompleted || 0);
        const dailyProfit = roundCurrency(inv.principal * 0.05);
        const remainingYield = roundCurrency(dailyProfit * remainingPayouts);
        const totalPayout = roundCurrency(remainingYield + inv.principal);

        const walletRef = doc(db, 'wallets', inv.userId);
        const walletSnap = await getDoc(walletRef);
        if (!walletSnap.exists()) continue;
        const wallet = walletSnap.data() as Wallet;

        const nowIso = new Date().toISOString();
        const txId = `TX-SETTLE-${Date.now()}`;
        const settlementRef = `SETTLE-${inv.investmentId}-${Date.now().toString().slice(-4)}`;

        const batch = writeBatch(db);
        batch.update(doc(db, 'investments', inv.investmentId), {
          status: 'matured',
          payoutsCompleted: inv.cyclesTotal,
          accruedReturns: inv.expectedReturn,
          settledAt: nowIso,
          settlementReference: settlementRef,
        });

        batch.update(walletRef, {
          availableBalance: roundCurrency(wallet.availableBalance + totalPayout),
          reservedBalance: roundCurrency(Math.max(0, wallet.reservedBalance - inv.principal)),
          updatedAt: nowIso,
        });

        batch.set(doc(db, 'transactions', txId), {
          transactionId: txId,
          userId: inv.userId,
          type: 'maturity_payout',
          amount: totalPayout,
          currency: 'USD',
          status: 'completed',
          reference: settlementRef,
          description: `Full Maturity Settlement: ${inv.planName} (${inv.cyclesTotal} Cycles x 5% Daily + Principal)`,
          createdAt: nowIso,
          completedAt: nowIso,
        } as Transaction);

        batch.set(doc(db, 'notifications', `NOTIF-${Date.now()}`), {
          id: `NOTIF-${Date.now()}`,
          userId: inv.userId,
          title: 'Full Investment Cycle Matured',
          message: `${inv.planName} completed all cycles. $${totalPayout.toLocaleString()} has been credited to your available balance.`,
          type: 'maturity',
          read: false,
          createdAt: nowIso,
        } as NotificationItem);

        await batch.commit();
        settledCount++;
        totalSettledAmount += totalPayout;
      }
    }

    return { settledCount, totalSettledAmount: roundCurrency(totalSettledAmount) };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'investments');
  }
}

/**
 * Force mature or fast forward position (Developer testing)
 */
export async function forceMatureInvestment(investmentId: string, adminId: string): Promise<void> {
  const invRef = doc(db, 'investments', investmentId);
  const snap = await getDoc(invRef);
  if (!snap.exists()) {
    throw new Error('Investment not found');
  }
  const inv = snap.data() as Investment;
  if (inv.status !== 'active') {
    throw new Error(`Investment is already ${inv.status}`);
  }

  const pastDate = new Date(Date.now() - 5000).toISOString();
  await updateDoc(invRef, { maturityDate: pastDate });
  await processMaturedInvestments(adminId);
}

/**
 * Request Crypto Withdrawal
 */
export async function requestWithdrawal(params: {
  userId: string;
  userEmail: string;
  userName: string;
  amount: number;
  destination: string;
  cryptoCurrency?: string;
  cryptoNetwork?: string;
}): Promise<WithdrawalRequest> {
  const { userId, userEmail, userName, amount, destination, cryptoCurrency, cryptoNetwork } = params;
  const roundedAmount = roundCurrency(amount);

  const walletRef = doc(db, 'wallets', userId);
  const snap = await getDoc(walletRef);
  if (!snap.exists()) {
    throw new Error('Wallet not found');
  }
  const wallet = snap.data() as Wallet;

  if (wallet.availableBalance < roundedAmount) {
    throw new Error(`Insufficient available balance ($${wallet.availableBalance.toLocaleString()}) for withdrawal.`);
  }

  const requestId = `WD-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const txId = `TX-${Date.now()}`;
  const nowIso = new Date().toISOString();

  const wdRequest: WithdrawalRequest = {
    requestId,
    userId,
    userEmail,
    userName,
    amount: roundedAmount,
    currency: 'USD',
    cryptoCurrency: cryptoCurrency || 'USDT',
    cryptoNetwork: cryptoNetwork || 'TRC20',
    destination,
    status: 'pending',
    requestedAt: nowIso,
  };

  const tx: Transaction = {
    transactionId: txId,
    userId,
    type: 'withdrawal',
    amount: roundedAmount,
    currency: 'USD',
    status: 'pending',
    reference: requestId,
    cryptoCurrency: cryptoCurrency || 'USDT',
    cryptoNetwork: cryptoNetwork || 'TRC20',
    cryptoAddress: destination,
    description: `Withdrawal of $${roundedAmount.toLocaleString()} to ${cryptoCurrency || 'Crypto'} address ${destination.substring(0, 8)}...`,
    createdAt: nowIso,
  };

  // Immediate deduction from available balance
  const batch = writeBatch(db);
  batch.set(doc(db, 'withdrawalRequests', requestId), wdRequest);
  batch.set(doc(db, 'transactions', txId), tx);
  batch.update(walletRef, {
    availableBalance: roundCurrency(wallet.availableBalance - roundedAmount),
    updatedAt: nowIso,
  });

  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: userId,
    action: 'REQUEST_CRYPTO_WITHDRAWAL',
    targetId: requestId,
    timestamp: nowIso,
    metadata: JSON.stringify({ amount: roundedAmount, destination, cryptoCurrency }),
  };
  batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);

  try {
    await batch.commit();
    return wdRequest;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawalRequests/${requestId}`);
  }
}

/**
 * Approve Crypto Withdrawal (Admin)
 */
export async function approveWithdrawal(params: {
  requestId: string;
  adminId: string;
  payoutReference?: string;
  payoutTxHash?: string;
}): Promise<void> {
  const { requestId, adminId, payoutReference, payoutTxHash } = params;
  const wdRef = doc(db, 'withdrawalRequests', requestId);
  const snap = await getDoc(wdRef);
  if (!snap.exists()) {
    throw new Error('Withdrawal request not found');
  }
  const wd = snap.data() as WithdrawalRequest;
  if (wd.status !== 'pending') {
    throw new Error(`Withdrawal request is already ${wd.status}`);
  }

  const nowIso = new Date().toISOString();
  const walletRef = doc(db, 'wallets', wd.userId);
  const walletSnap = await getDoc(walletRef);
  const currentWallet = walletSnap.data() as Wallet;

  const ledgerDebitId = `LED-DR-${Date.now()}`;
  const ledgerCreditId = `LED-CR-${Date.now()}`;

  const debitEntry: LedgerEntry = {
    entryId: ledgerDebitId,
    accountId: wd.userId,
    transactionId: requestId,
    entryType: 'debit',
    debit: wd.amount,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `On-chain payout dispatched to ${wd.destination} (TXID: ${payoutTxHash || 'CONFIRMED'})`,
  };

  const creditEntry: LedgerEntry = {
    entryId: ledgerCreditId,
    accountId: 'INDEXA_PAYOUT_HOT_WALLET',
    transactionId: requestId,
    entryType: 'credit',
    debit: 0,
    credit: wd.amount,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Treasury Outflow for ${wd.requestId}`,
  };

  const notification: NotificationItem = {
    id: `NOTIF-${Date.now()}`,
    userId: wd.userId,
    title: 'Withdrawal Approved & Dispatched',
    message: `Your withdrawal of $${wd.amount.toLocaleString()} to ${wd.destination.substring(0, 10)}... has been broadcast to the network. TXID: ${payoutTxHash || payoutReference}.`,
    type: 'withdrawal',
    read: false,
    createdAt: nowIso,
  };

  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: adminId,
    action: 'APPROVE_CRYPTO_WITHDRAWAL',
    targetId: requestId,
    timestamp: nowIso,
    metadata: JSON.stringify({ amount: wd.amount, destination: wd.destination, txHash: payoutTxHash }),
  };

  const matchingTxSnap = await getDocs(
    query(collection(db, 'transactions'), where('reference', '==', requestId))
  );

  const batch = writeBatch(db);
  const resolvedTxHash = payoutTxHash || `0x${Math.random().toString(36).substring(2, 14)}`;
  batch.update(wdRef, {
    status: 'approved',
    reviewedAt: nowIso,
    reviewedBy: adminId,
    payoutReference: payoutReference || `PAY-${Date.now()}`,
    payoutTxHash: resolvedTxHash,
  });
  matchingTxSnap.forEach((txDoc) => {
    batch.update(txDoc.ref, {
      status: 'completed',
      completedAt: nowIso,
      txHash: resolvedTxHash,
    });
  });
  batch.update(walletRef, {
    totalWithdrawn: roundCurrency((currentWallet?.totalWithdrawn || 0) + wd.amount),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'ledgerEntries', ledgerDebitId), debitEntry);
  batch.set(doc(db, 'ledgerEntries', ledgerCreditId), creditEntry);
  batch.set(doc(db, 'notifications', notification.id), notification);
  batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawalRequests/${requestId}`);
  }
}

/**
 * Reject Withdrawal and refund funds
 */
export async function rejectWithdrawal(params: {
  requestId: string;
  adminId: string;
  reason: string;
}): Promise<void> {
  const { requestId, adminId, reason } = params;
  const wdRef = doc(db, 'withdrawalRequests', requestId);
  const snap = await getDoc(wdRef);
  if (!snap.exists()) {
    throw new Error('Withdrawal request not found');
  }
  const wd = snap.data() as WithdrawalRequest;
  if (wd.status !== 'pending') {
    throw new Error(`Withdrawal request is already ${wd.status}`);
  }

  const nowIso = new Date().toISOString();
  const walletRef = doc(db, 'wallets', wd.userId);
  const walletSnap = await getDoc(walletRef);
  const currentWallet = walletSnap.data() as Wallet;

  const notification: NotificationItem = {
    id: `NOTIF-${Date.now()}`,
    userId: wd.userId,
    title: 'Withdrawal Request Rejected',
    message: `Your withdrawal of $${wd.amount.toLocaleString()} was not approved. Reason: ${reason}. Funds have been refunded to your available balance.`,
    type: 'withdrawal',
    read: false,
    createdAt: nowIso,
  };

  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: adminId,
    action: 'REJECT_WITHDRAWAL',
    targetId: requestId,
    timestamp: nowIso,
    metadata: JSON.stringify({ reason }),
  };

  const matchingTxSnap = await getDocs(
    query(collection(db, 'transactions'), where('reference', '==', requestId))
  );

  const batch = writeBatch(db);
  batch.update(wdRef, {
    status: 'rejected',
    reviewedAt: nowIso,
    reviewedBy: adminId,
    rejectionReason: reason,
  });
  matchingTxSnap.forEach((txDoc) => {
    batch.update(txDoc.ref, {
      status: 'rejected',
      description: `Withdrawal Rejected & Refunded: ${reason}`,
    });
  });
  batch.update(walletRef, {
    availableBalance: roundCurrency((currentWallet?.availableBalance || 0) + wd.amount),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'notifications', notification.id), notification);
  batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawalRequests/${requestId}`);
  }
}

/**
 * Reject a pending Crypto Deposit (Admin)
 */
export async function rejectCryptoDeposit(params: {
  transactionId: string;
  adminId: string;
  reason: string;
}): Promise<void> {
  const { transactionId, adminId, reason } = params;
  const txRef = doc(db, 'transactions', transactionId);
  const snap = await getDoc(txRef);
  if (!snap.exists()) {
    throw new Error('Deposit transaction not found');
  }
  const tx = snap.data() as Transaction;
  if (tx.status !== 'pending') {
    throw new Error(`Deposit is already ${tx.status}`);
  }

  const nowIso = new Date().toISOString();
  const notification: NotificationItem = {
    id: `NOTIF-${Date.now()}`,
    userId: tx.userId,
    title: 'Deposit Request Declined',
    message: `Your deposit request (${tx.reference}) for $${tx.amount.toLocaleString()} was declined. Reason: ${reason}`,
    type: 'deposit',
    read: false,
    createdAt: nowIso,
  };

  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: adminId,
    action: 'REJECT_CRYPTO_DEPOSIT',
    targetId: transactionId,
    timestamp: nowIso,
    metadata: JSON.stringify({ amount: tx.amount, reference: tx.reference, reason }),
  };

  const batch = writeBatch(db);
  batch.update(txRef, {
    status: 'rejected',
    proofNote: reason,
  });
  batch.set(doc(db, 'notifications', notification.id), notification);
  batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${transactionId}`);
  }
}

/**
 * Direct Admin Wallet Balance Credit / Debit Adjustment
 */
export async function adjustUserWalletBalance(params: {
  targetUserId: string;
  adminId: string;
  mode: 'credit' | 'debit';
  amount: number;
  reason: string;
}): Promise<void> {
  const { targetUserId, adminId, mode, amount, reason } = params;
  const roundedAmount = roundCurrency(amount);
  if (roundedAmount <= 0) {
    throw new Error('Adjustment amount must be greater than $0.00');
  }

  const nowIso = new Date().toISOString();
  const walletRef = doc(db, 'wallets', targetUserId);
  const walletSnap = await getDoc(walletRef);
  const currentWallet: Wallet = walletSnap.exists()
    ? (walletSnap.data() as Wallet)
    : {
        userId: targetUserId,
        currency: 'USD',
        availableBalance: 0,
        reservedBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        updatedAt: nowIso,
      };

  if (mode === 'debit' && currentWallet.availableBalance < roundedAmount) {
    throw new Error(
      `Cannot debit $${roundedAmount.toLocaleString()} — available balance is $${currentWallet.availableBalance.toLocaleString()}`
    );
  }

  const nextBalance =
    mode === 'credit'
      ? roundCurrency(currentWallet.availableBalance + roundedAmount)
      : roundCurrency(currentWallet.availableBalance - roundedAmount);

  const txId = `TX-ADJ-${Date.now()}`;
  const ledgerDrId = `LED-DR-ADJ-${Date.now()}`;
  const ledgerCrId = `LED-CR-ADJ-${Date.now()}`;
  const refCode = `ADM-${Date.now().toString().slice(-6)}`;

  const batch = writeBatch(db);
  batch.set(walletRef, {
    ...currentWallet,
    availableBalance: nextBalance,
    ...(mode === 'credit'
      ? { totalDeposited: roundCurrency(currentWallet.totalDeposited + roundedAmount) }
      : {}),
    updatedAt: nowIso,
  });

  batch.set(doc(db, 'transactions', txId), {
    transactionId: txId,
    userId: targetUserId,
    type: mode === 'credit' ? 'deposit' : 'fee',
    amount: roundedAmount,
    currency: 'USD',
    status: 'completed',
    reference: refCode,
    description: `${mode === 'credit' ? 'Treasury Credit' : 'Balance Adjustment'}: ${reason}`,
    createdAt: nowIso,
    completedAt: nowIso,
  } as Transaction);

  batch.set(doc(db, 'ledgerEntries', ledgerDrId), {
    entryId: ledgerDrId,
    accountId: mode === 'credit' ? 'INDEXA_TREASURY_OPS' : targetUserId,
    transactionId: txId,
    entryType: 'debit',
    debit: roundedAmount,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Admin adjustment (${mode}): ${reason}`,
  } as LedgerEntry);

  batch.set(doc(db, 'ledgerEntries', ledgerCrId), {
    entryId: ledgerCrId,
    accountId: mode === 'credit' ? targetUserId : 'INDEXA_TREASURY_OPS',
    transactionId: txId,
    entryType: 'credit',
    debit: 0,
    credit: roundedAmount,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Admin adjustment (${mode}): ${reason}`,
  } as LedgerEntry);

  batch.set(doc(db, 'notifications', `NOTIF-${Date.now()}`), {
    id: `NOTIF-${Date.now()}`,
    userId: targetUserId,
    title: mode === 'credit' ? 'Account Balance Credited' : 'Account Balance Adjusted',
    message:
      mode === 'credit'
        ? `$${roundedAmount.toLocaleString()} has been credited to your available balance. Note: ${reason}`
        : `$${roundedAmount.toLocaleString()} adjustment applied to your available balance. Note: ${reason}`,
    type: 'system',
    read: false,
    createdAt: nowIso,
  } as NotificationItem);

  batch.set(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
    logId: `LOG-${Date.now()}`,
    actorId: adminId,
    action: mode === 'credit' ? 'ADMIN_WALLET_CREDIT' : 'ADMIN_WALLET_DEBIT',
    targetId: targetUserId,
    timestamp: nowIso,
    metadata: JSON.stringify({ amount: roundedAmount, reason, nextBalance }),
  } as AuditLog);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wallets/${targetUserId}`);
  }
}

/**
 * Grant or Revoke Firestore `isAdmin` status for a user
 */
export async function setUserAdminStatus(params: {
  targetUserId: string;
  targetEmail: string;
  makeAdmin: boolean;
  actorId: string;
}): Promise<void> {
  const { targetUserId, targetEmail, makeAdmin, actorId } = params;
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'users', targetUserId), {
      isAdmin: makeAdmin,
      isadmin: makeAdmin,
      role: makeAdmin ? 'admin' : 'investor',
      updatedAt: nowIso,
    });

    const adminRef = doc(db, 'admins', targetUserId);
    if (makeAdmin) {
      await setDoc(
        adminRef,
        {
          uid: targetUserId,
          email: targetEmail,
          assignedAt: nowIso,
        },
        { merge: true }
      );
    } else {
      await deleteDoc(adminRef);
    }

    await setDoc(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
      logId: `LOG-${Date.now()}`,
      actorId,
      action: makeAdmin ? 'GRANT_ISADMIN' : 'REVOKE_ISADMIN',
      targetId: targetUserId,
      timestamp: nowIso,
      metadata: JSON.stringify({ targetEmail, isAdmin: makeAdmin }),
    } as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUserId}`);
  }
}

/**
 * Create or Update an Investment Plan in Firestore
 */
export async function saveInvestmentPlan(plan: InvestmentPlan, actorId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'investmentPlans', plan.planId), plan, { merge: true });
    await setDoc(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
      logId: `LOG-${Date.now()}`,
      actorId,
      action: 'SAVE_INVESTMENT_PLAN',
      targetId: plan.planId,
      timestamp: nowIso,
      metadata: JSON.stringify({ name: plan.name, durationDays: plan.durationDays, status: plan.status }),
    } as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `investmentPlans/${plan.planId}`);
  }
}

export async function updatePlanStatus(
  planId: string,
  status: PlanStatus,
  actorId: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'investmentPlans', planId), { status });
    await setDoc(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
      logId: `LOG-${Date.now()}`,
      actorId,
      action: 'UPDATE_PLAN_STATUS',
      targetId: planId,
      timestamp: nowIso,
      metadata: JSON.stringify({ status }),
    } as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `investmentPlans/${planId}`);
  }
}

/**
 * Ensure user's own referral code directory document exists in `/referralCodes/{code}`
 * and optionally resolve & bind a pending referral code on registration.
 */
export async function syncUserReferralAttribution(params: {
  userId: string;
  fullName: string;
  email: string;
  existingProfile?: UserProfile | null;
  pendingReferralCode?: string | null;
}): Promise<{
  myCode: string;
  referredByCode?: string;
  referredByUid?: string;
  referredTier2Uid?: string;
  referredTier3Uid?: string;
}> {
  const { userId, fullName, email, existingProfile, pendingReferralCode } = params;
  const nowIso = new Date().toISOString();
  const myCode = getUserReferralCode(userId, existingProfile?.referralCode);

  let referredByCode = existingProfile?.referredByCode;
  let referredByUid = existingProfile?.referredByUid;
  let referredTier2Uid = existingProfile?.referredTier2Uid;
  let referredTier3Uid = existingProfile?.referredTier3Uid;

  const cleanPending = normalizeReferralCode(pendingReferralCode);

  // Bind referral only if not already attributed and a valid non-self referral code was used
  if (!referredByUid && cleanPending && cleanPending !== myCode) {
    try {
      const codeSnap = await getDoc(doc(db, 'referralCodes', cleanPending));
      if (codeSnap.exists()) {
        const codeData = codeSnap.data() as ReferralCodeRecord;
        if (codeData.ownerUid && codeData.ownerUid !== userId) {
          referredByCode = codeData.code;
          referredByUid = codeData.ownerUid;
          if (codeData.uplineUid && codeData.uplineUid !== userId) {
            referredTier2Uid = codeData.uplineUid;
          }
          if (codeData.uplineTier2Uid && codeData.uplineTier2Uid !== userId) {
            referredTier3Uid = codeData.uplineTier2Uid;
          }

          const tiers: Array<{ tier: 1 | 2 | 3; uid?: string; rate: number }> = [
            { tier: 1, uid: referredByUid, rate: 10 },
            { tier: 2, uid: referredTier2Uid, rate: 3 },
            { tier: 3, uid: referredTier3Uid, rate: 2 },
          ];

          const batch = writeBatch(db);
          for (const t of tiers) {
            if (!t.uid || t.uid === userId) continue;
            const referralId = `${t.uid}_${userId}`;
            const refRecord: ReferralRecord = {
              referralId,
              referrerUid: t.uid,
              referrerCode: t.tier === 1 ? codeData.code : getUserReferralCode(t.uid),
              referredUserId: userId,
              referredPartnerCode: myCode,
              referredName: fullName || 'Partner Investor',
              referredMaskedEmail: maskEmail(email),
              tier: t.tier,
              commissionRate: t.rate,
              referralCodeUsed: codeData.code,
              status: 'registered',
              activeAllocationsCount: 0,
              totalDepositedVolume: 0,
              totalInvestedVolume: 0,
              commissionEarned: 0,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            batch.set(doc(db, 'referrals', referralId), refRecord);
          }

          batch.set(doc(db, 'auditLogs', `LOG-REF-${Date.now()}`), {
            logId: `LOG-REF-${Date.now()}`,
            actorId: userId,
            action: 'REFERRAL_ATTRIBUTED',
            targetId: referredByUid,
            timestamp: nowIso,
            metadata: JSON.stringify({
              codeUsed: codeData.code,
              referredUserId: userId,
              tier1: referredByUid,
              tier2: referredTier2Uid || null,
              tier3: referredTier3Uid || null,
            }),
          } as AuditLog);

          await batch.commit();
        }
      }
    } catch (err) {
      console.warn('Referral binding notice:', err);
    }
  }

  // Ensure `/referralCodes/{myCode}` exists (create once; rules restrict update to admins)
  try {
    const myCodeRef = doc(db, 'referralCodes', myCode);
    const myCodeSnap = await getDoc(myCodeRef);
    if (!myCodeSnap.exists()) {
      const codeRecord: ReferralCodeRecord = {
        code: myCode,
        ownerUid: userId,
        ...(referredByUid ? { uplineUid: referredByUid } : {}),
        ...(referredTier2Uid ? { uplineTier2Uid: referredTier2Uid } : {}),
        createdAt: nowIso,
      };
      await setDoc(myCodeRef, codeRecord);
    }
  } catch (err) {
    console.warn('Referral code directory sync notice:', err);
  }

  // Backfill `users/{userId}` if existing user lacked referralCode or just bound referral
  if (existingProfile) {
    const needsCodeUpdate = !existingProfile.referralCode;
    const needsRefBind = Boolean(referredByUid && !existingProfile.referredByUid);
    if (needsCodeUpdate || needsRefBind) {
      try {
        await updateDoc(doc(db, 'users', userId), {
          ...(needsCodeUpdate ? { referralCode: myCode } : {}),
          ...(needsRefBind
            ? {
                referredByCode,
                referredByUid,
                ...(referredTier2Uid ? { referredTier2Uid } : {}),
                ...(referredTier3Uid ? { referredTier3Uid } : {}),
              }
            : {}),
          updatedAt: nowIso,
        });
      } catch (err) {
        console.warn('User referral field sync notice:', err);
      }
    }
  }

  return {
    myCode,
    referredByCode,
    referredByUid,
    referredTier2Uid,
    referredTier3Uid,
  };
}

/**
 * Approve & credit a pending referral commission event (Admin)
 */
export async function approveReferralCommission(params: {
  commissionId: string;
  adminId: string;
}): Promise<void> {
  const { commissionId, adminId } = params;
  const commRef = doc(db, 'referralCommissions', commissionId);
  const commSnap = await getDoc(commRef);
  if (!commSnap.exists()) {
    throw new Error('Commission record not found');
  }
  const comm = commSnap.data() as ReferralCommission;
  if (comm.status === 'credited') {
    return;
  }

  const nowIso = new Date().toISOString();
  const walletRef = doc(db, 'wallets', comm.referrerUid);
  const walletSnap = await getDoc(walletRef);
  const currentWallet: Wallet = walletSnap.exists()
    ? (walletSnap.data() as Wallet)
    : {
        userId: comm.referrerUid,
        currency: 'USD',
        availableBalance: 0,
        reservedBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        updatedAt: nowIso,
      };

  const txId = `TX-REF-${Date.now()}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
  const ledDr = `LED-DR-REF-${Date.now()}`;
  const ledCr = `LED-CR-REF-${Date.now()}`;
  const notifId = `NOTIF-REF-${Date.now()}`;

  const referralId = `${comm.referrerUid}_${comm.referredUserId}`;
  const referralRef = doc(db, 'referrals', referralId);
  const referralSnap = await getDoc(referralRef);
  const existingRef = referralSnap.exists() ? (referralSnap.data() as ReferralRecord) : null;

  const batch = writeBatch(db);
  batch.update(commRef, {
    status: 'credited',
    creditedAt: nowIso,
    creditedBy: adminId,
  });

  batch.set(walletRef, {
    ...currentWallet,
    availableBalance: roundCurrency(currentWallet.availableBalance + comm.commissionAmount),
    updatedAt: nowIso,
  });

  batch.set(doc(db, 'transactions', txId), {
    transactionId: txId,
    userId: comm.referrerUid,
    type: 'referral_commission',
    amount: comm.commissionAmount,
    currency: 'USD',
    status: 'completed',
    reference: comm.commissionId,
    description: `Tier ${comm.tier} Partner Commission (${comm.ratePercent}%) from ${comm.referredName} (${comm.sourceId})`,
    createdAt: nowIso,
    completedAt: nowIso,
  } as Transaction);

  batch.set(doc(db, 'ledgerEntries', ledDr), {
    entryId: ledDr,
    accountId: 'INDEXA_PARTNER_POOL',
    transactionId: txId,
    entryType: 'debit',
    debit: comm.commissionAmount,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Partner commission payout (${comm.commissionId})`,
  } as LedgerEntry);

  batch.set(doc(db, 'ledgerEntries', ledCr), {
    entryId: ledCr,
    accountId: comm.referrerUid,
    transactionId: txId,
    entryType: 'credit',
    debit: 0,
    credit: comm.commissionAmount,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Partner commission credited (${comm.commissionId})`,
  } as LedgerEntry);

  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: comm.referrerUid,
    title: `${comm.ratePercent}% Partner Commission Credited`,
    message: `Credited $${comm.commissionAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} (Tier ${comm.tier}) from ${comm.referredName}'s allocation.`,
    type: 'system',
    read: false,
    createdAt: nowIso,
  } as NotificationItem);

  if (existingRef) {
    batch.update(referralRef, {
      commissionEarned: roundCurrency((existingRef.commissionEarned || 0) + comm.commissionAmount),
      status: 'active',
      updatedAt: nowIso,
    });
  }

  batch.set(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
    logId: `LOG-${Date.now()}`,
    actorId: adminId,
    action: 'APPROVE_REFERRAL_COMMISSION',
    targetId: comm.commissionId,
    timestamp: nowIso,
    metadata: JSON.stringify({
      referrerUid: comm.referrerUid,
      referredUserId: comm.referredUserId,
      amount: comm.commissionAmount,
      tier: comm.tier,
    }),
  } as AuditLog);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `referralCommissions/${commissionId}`);
  }
}
